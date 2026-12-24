'use client';

import {
  useCallback, useEffect, useMemo, useRef, useState,
  type CSSProperties, type PointerEvent as RPointerEvent,
} from 'react';
import { useStudioPipeline, DecodePool } from './useStudioPipeline';
import {
  clamp, even, formatBytes, formatClock, formatTime,
  makeTestChart, canvasToBlob, probeRecorder, recorderCaps, probeWebCodecs,
  WebMMuxer, opusHead, descBytes, validateWebM,
  type ShaderId, type ChainParams, type VideoCodec, type FrameSource,
} from './studioEngine';

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  'http://localhost:4000'
).trim().replace(/\/+$/, '');

const SESSION_KEY = 'rx_studio_session';
const PARAMS_KEY = 'rx_studio_params_v10';
const VIEW_KEY = 'rx_studio_view';
const HISTORY_KEY = 'rx_studio_history_v10';
const PRESET_KEY = 'rx_studio_user_presets';
const ADVISORY_BYTES = 2 * 1024 * 1024 * 1024;

type NeuralId = 'basicvsr++' | 'fbcnn';
type EngineId = ShaderId | NeuralId;
type Tier = 'demo' | 'free' | 'premium' | 'desktop';
type Resolution = 'source' | 480 | 720 | 1080 | 1440 | 2160;
type ExportMode = 'offline' | 'live';
type QualityMode = 'speed' | 'balanced' | 'performance';
type MediaKind = 'image' | 'video';

type EngineSpec = {
  id: EngineId; name: string; family: string; note: string; detail: string;
  live: boolean; speed: number; quality: number; accent: string;
};

const ENGINES: readonly EngineSpec[] = [
  {
    id: 'robidouxsharp', name: 'EWA · RobidouxSharp', family: 'Keys cubic · B 0.262 / C 0.369',
    note: 'Tighter support. Edge bite without Lanczos ringing.',
    detail: 'RobidouxSharp Keys cubic under an elliptical-weighted-average gather. Sharper lobes than plain Robidoux — first choice for live action and sources that need more edge definition.',
    live: true, speed: 90, quality: 88, accent: '#22d3ee',
  },
  {
    id: 'robidoux', name: 'EWA · Robidoux', family: 'Keys cubic · B 0.378 / C 0.311',
    note: 'Softer lobes. Does not amplify compression artefacts.',
    detail: 'Robidoux Keys cubic under the same EWA gather. Gentler lobes — best on noisy, archival or low-bitrate sources.',
    live: true, speed: 92, quality: 80, accent: '#c084fc',
  },
  {
    id: 'fsr', name: 'FSR 1.0', family: 'EASU → RCAS',
    note: 'Edge-directed upsample, then robust contrast sharpen.',
    detail: 'EASU builds an anisotropic lanczos2 kernel oriented by the local luma gradient, then RCAS sharpens without halos. Two draw calls — the cheapest restoring path, and the default.',
    live: true, speed: 96, quality: 84, accent: '#a3e635',
  },
  {
    id: 'basicvsr++', 
    name: 'BasicVSR++', 
    family: 'Bidirectional · Temporal · Video',
    note: 'Processes frame sequences to eliminate temporal flickering.',
    detail: 'Uses bidirectional propagation to share information across frames. The ultimate choice for restoring compressed video without the shimmering artifacts of frame-by-frame upscalers.',
    live: false, speed: 45, quality: 96, accent: '#e879f9',
  },
  {
    id: 'fbcnn', 
    name: 'FBCNN', 
    family: 'Blind CNN · Deblocking · Artifact Removal',
    note: 'Targets compression blocks and ringing from AV1/VP9.',
    detail: 'Specifically trained to estimate and remove compression artifacts. Run this as a pre-pass to smooth out macroblocking before applying the shader chain.',
    live: false, speed: 75, quality: 88, accent: '#fbbf24',
  },
];

const SHADERS = ENGINES.filter((e) => e.live);
const DEFAULT_SHADER: ShaderId = 'fsr';
const engineSpec = (id: EngineId) => ENGINES.find((e) => e.id === id) ?? ENGINES[0];
const isShaderId = (v: unknown): v is ShaderId =>
  v === 'robidouxsharp' || v === 'robidoux' || v === 'fsr';

type Params = ChainParams & {
  scale: 1 | 2 | 4;
  format: 'png' | 'jpeg' | 'webp';
  quality: number;
  optimize: boolean;
  codec: VideoCodec;
  fps: 12 | 24 | 30 | 48 | 60;
  bitrate: number;
  resolution: Resolution;
  maxSide: number;
  speed: 0.5 | 1 | 1.5 | 2;
  audio: boolean;
  monitor: boolean;
  decodeLanes: number;
  exportMode: ExportMode;
  qualityMode: QualityMode;
};

const DEFAULTS: Params = {
  shader: DEFAULT_SHADER, doRestore: true, antiring: 70,
  denoise: 0, deband: 8, contrast: 2, saturation: 2, sharpen: 18, grain: 0,
  scale: 2, format: 'webp', quality: 88, optimize: true,
  codec: 'av1', fps: 30, bitrate: 6, resolution: 720, maxSide: 1920,
  speed: 1, audio: true, monitor: false, decodeLanes: 3,
  exportMode: 'offline', qualityMode: 'balanced',
};

const MODE_PATCH: Record<QualityMode, Partial<Params>> = {
  speed: { resolution: 720, fps: 24, bitrate: 4, denoise: 0, sharpen: 0, deband: 6, grain: 0, contrast: 0, saturation: 0, shader: 'fsr', exportMode: 'live' },
  balanced: { resolution: 720, fps: 30, bitrate: 6, denoise: 0, sharpen: 18, deband: 8, grain: 0, contrast: 2, saturation: 2, shader: 'fsr', exportMode: 'offline' },
  performance: { resolution: 1080, fps: 30, bitrate: 14, denoise: 24, sharpen: 38, deband: 20, shader: 'robidouxsharp', exportMode: 'offline' },
};

const LOOKS: { id: string; name: string; hint: string; patch: Partial<Params> }[] = [
  { id: 'cinema', name: 'Cinema', hint: 'Live action, 1080p and up', patch: { shader: 'robidouxsharp', antiring: 85, denoise: 18, deband: 14, contrast: 4, saturation: 5, sharpen: 30, grain: 0 } },
  { id: 'archival', name: 'Archival', hint: 'Noisy, old, low bitrate', patch: { shader: 'robidoux', antiring: 70, denoise: 48, deband: 30, contrast: 5, saturation: 4, sharpen: 24, grain: 4 } },
  { id: 'lineart', name: 'Line art', hint: 'Anime, flat fills, hard edges', patch: { shader: 'fsr', antiring: 75, denoise: 26, deband: 30, contrast: 6, saturation: 10, sharpen: 48, grain: 0 } },
  { id: 'screen', name: 'Screen / text', hint: 'Preserve glyphs, kill banding', patch: { shader: 'fsr', antiring: 90, denoise: 0, deband: 46, contrast: 3, saturation: 0, sharpen: 62, grain: 0 } },
  { id: 'film', name: 'Film grain', hint: 'Soft grade, synthetic grain', patch: { shader: 'robidoux', antiring: 65, denoise: 30, deband: 22, contrast: 9, saturation: -6, sharpen: 22, grain: 26 } },
  { id: 'flat', name: 'Neutral', hint: 'Resample only, no shaping', patch: { denoise: 0, deband: 0, contrast: 0, saturation: 0, sharpen: 0, grain: 0 } },
];

type View = { split: number; zoom: number; grid: boolean; checker: boolean; panX: number; panY: number };
const DEFAULT_VIEW: View = { split: 50, zoom: 1, grid: false, checker: true, panX: 0, panY: 0 };

type Session = { email: string; tier: Tier; demo: boolean };
type Source = {
  kind: MediaKind; file: File; url: string;
  width: number; height: number; duration: number; bitmap: ImageBitmap | null;
};
type Job = {
  status: 'idle' | 'running' | 'done' | 'error';
  stage: string; progress: number; elapsed: number;
  error: string | null; notice: string | null;
  shaderUsed: string | null; exact: boolean;
  codec: VideoCodec | null; path: ExportMode | null;
  outW: number; outH: number; bytes: number; url: string | null;
  kind: MediaKind | null; frames: number; total: number; renderFps: number;
};
const IDLE: Job = {
  status: 'idle', stage: '', progress: 0, elapsed: 0, error: null, notice: null,
  shaderUsed: null, exact: false, codec: null, path: null,
  outW: 0, outH: 0, bytes: 0, url: null, kind: null, frames: 0, total: 0, renderFps: 0,
};

type HistoryItem = {
  id: string; name: string; thumb: string; params: Params;
  srcBytes: number; outBytes: number; w: number; h: number;
  kind: MediaKind; shader: string | null; codec: VideoCodec | null;
};
type UserPreset = { id: string; name: string; patch: Partial<Params> };

function readJSON<T>(key: string, fb: T): T {
  if (typeof window === 'undefined') return fb;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fb;
    const p = JSON.parse(raw);
    if (p && typeof p === 'object' && !Array.isArray(p)) {
      return { ...(fb as object), ...(p as object) } as T;
    }
    return fb;
  } catch { return fb; }
}
function writeJSON(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* quota */ }
}
function targetDims(src: Source, p: Params) {
  if (src.kind === 'image') {
    const s = Math.min(1, p.maxSide / Math.max(src.width * p.scale, src.height * p.scale));
    return { w: even(src.width * p.scale * s), h: even(src.height * p.scale * s) };
  }
  const byRes = p.resolution === 'source' ? Math.max(src.width, src.height) : p.resolution;
  const cap = Math.min(byRes, p.maxSide);
  const s = Math.min(1, cap / Math.max(src.width, src.height));
  return { w: even(src.width * s), h: even(src.height * s) };
}
function audioBudget() {
  const gb = (navigator as unknown as { deviceMemory?: number })?.deviceMemory ?? 4;
  return Math.max(256, Math.min(3072, gb * 256)) * 1024 * 1024;
}

/* ── sound ───────────────────────────────────────────────────────────────── */

class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;
  private ensure() {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const C = window.AudioContext
          || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!C) return null;
        this.ctx = new C();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch { return null; }
  }
  tone(f: number, d = 0.07, t: OscillatorType = 'sine', g = 0.022) {
    if (this.muted) return;
    const c = this.ensure();
    if (!c) return;
    const now = c.currentTime;
    const o = c.createOscillator();
    const gain = c.createGain();
    o.type = t;
    o.frequency.setValueAtTime(f, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(g, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + d);
    o.connect(gain);
    gain.connect(c.destination);
    o.start(now);
    o.stop(now + d + 0.03);
  }
  tick() { this.tone(1180, 0.03, 'square', 0.009); }
  select() { this.tone(660, 0.07, 'triangle', 0.019); }
  open() { this.tone(392, 0.08); setTimeout(() => this.tone(587, 0.09, 'sine', 0.017), 55); }
  success() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => this.tone(f, 0.22, 'triangle', 0.018), i * 72));
  }
  fail() {
    this.tone(196, 0.2, 'sawtooth', 0.016);
    setTimeout(() => this.tone(147, 0.26, 'sine', 0.016), 85);
  }
  close() { this.ctx?.close().catch(() => undefined); this.ctx = null; }
}

/* ── icons ───────────────────────────────────────────────────────────────── */

const svg = (path: React.ReactNode) =>
  function Icon({ size = 16 }: { size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {path}
      </svg>
    );
  };

const IBolt = svg(<path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" />);
const IFolder = svg(<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />);
const IDown = svg(<><path d="M12 3v12" /><path d="m7 11 5 5 5-5" /><path d="M4 20h16" /></>);
const IPlay = svg(<path d="M7 4.5 19 12 7 19.5Z" />);
const IPause = svg(<path d="M8.5 4.5v15M15.5 4.5v15" />);
const IReset = svg(<><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" /><path d="M3 4v5h5" /></>);
const IDice = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></>);
const ISound = svg(<><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" /><path d="M16 9a4.5 4.5 0 0 1 0 6" /><path d="M18.8 6.4a8 8 0 0 1 0 11.2" /></>);
const IMute = svg(<><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" /><path d="m16.5 9.5 5 5M21.5 9.5l-5 5" /></>);
const IGrid = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" /></>);
const ICheck = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M3.5 12h8.5v8.5M12 3.5V12h8.5" /></>);
const ISplit = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M12 3.5v17" /><path d="m8.6 10-2 2 2 2M15.4 10l2 2-2 2" /></>);
const IZin = svg(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="M20 20l-4.6-4.6M10.5 7.8v5.4M7.8 10.5h5.4" /></>);
const IZout = svg(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="M20 20l-4.6-4.6M7.8 10.5h5.4" /></>);
const IFit = svg(<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />);
const ILock = svg(<><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9" /><circle cx="12" cy="15.4" r="1.2" fill="currentColor" /></>);
const IChip = svg(<><rect x="6.5" y="6.5" width="11" height="11" rx="2" /><path d="M10 3v3.5M14 3v3.5M10 17.5V21M14 17.5V21M3 10h3.5M3 14h3.5M17.5 10H21M17.5 14H21" /></>);
const ITrash = svg(<><path d="M4.5 6.5h15M9.5 6.5V4.8a1.3 1.3 0 0 1 1.3-1.3h2.4a1.3 1.3 0 0 1 1.3 1.3v1.7" /><path d="M6.5 6.5 7.4 20a1.4 1.4 0 0 0 1.4 1.3h6.4a1.4 1.4 0 0 0 1.4-1.3l.9-13.5" /></>);
const IKey = svg(<><circle cx="8" cy="12" r="4" /><path d="M12 12h9M17.5 12v3.2M20 12v2.2" /></>);
const IOut = svg(<><path d="M14 4.5h4.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H14" /><path d="M10 8.5 6 12l4 3.5M6 12h9" /></>);
const ISpark = svg(<><path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9Z" /><path d="M18.5 3.5v3M20 5h-3" /></>);
const IWave = svg(<path d="M2 12h3l2.2-6 3 13 3-9.5 2.3 5.5H22" />);
const IClose = svg(<path d="m6 6 12 12M18 6 6 18" />);
const IInstall = svg(<><rect x="4" y="3.5" width="16" height="17" rx="2.5" /><path d="M12 7.5v7M9 11.5l3 3 3-3" /></>);
const IFilm = svg(<><rect x="2.5" y="4.5" width="19" height="15" rx="2" /><path d="M7 4.5v15M17 4.5v15M2.5 12h19M2.5 8.2h4.5M2.5 15.8h4.5M17 8.2h4.5M17 15.8h4.5" /></>);
const IImage = svg(<><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="9.5" r="1.6" /><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5" /></>);
const IBack = svg(<><path d="M18 5.5v13L8.5 12Z" /><path d="M6 5.5v13" /></>);
const IFwd = svg(<><path d="M6 5.5v13L15.5 12Z" /><path d="M18 5.5v13" /></>);
const IIn = svg(<><path d="M4 4v16" /><path d="M9 12h11M15 8l4 4-4 4" /></>);
const IOutPt = svg(<><path d="M20 4v16" /><path d="M4 12h11M11 8l4 4-4 4" /></>);
const ICut = svg(<><circle cx="6" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><path d="M8.2 7.6 20 18M8.2 16.4 20 6" /></>);
const IClock = svg(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
const ILayers = svg(<><path d="m12 3 8.5 4.5L12 12 3.5 7.5Z" /><path d="m3.5 12 8.5 4.5L20.5 12" /><path d="m3.5 16.5 8.5 4.5 8.5-4.5" /></>);
const ISave = svg(<><path d="M5 4.5h11L19.5 8v11a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V6A1.5 1.5 0 0 1 6 4.5Z" /><path d="M8 4.5v5h7v-5M8 20.5v-6h8v6" /></>);

/* ── atoms ───────────────────────────────────────────────────────────────── */

const TONES: Record<string, string> = {
  neutral: 'border-white/12 bg-white/[.04] text-[#c9b3a3]',
  orange: 'border-[#f97316]/40 bg-[#f97316]/12 text-[#fdba74]',
  violet: 'border-[#c084fc]/40 bg-[#c084fc]/12 text-[#d8b4fe]',
  cyan: 'border-[#22d3ee]/40 bg-[#22d3ee]/12 text-[#67e8f9]',
  lime: 'border-[#a3e635]/40 bg-[#a3e635]/12 text-[#bef264]',
  red: 'border-[#fb7185]/40 bg-[#fb7185]/12 text-[#fda4af]',
  amber: 'border-[#fbbf24]/40 bg-[#fbbf24]/12 text-[#fcd34d]',
};

function Chip({ children, tone = 'neutral' }: { children: React.ReactNode; tone?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[3px] text-[10px] font-medium tracking-wide ${TONES[tone] ?? TONES.neutral}`}>
      {children}
    </span>
  );
}

function Panel({ title, icon, right, children }: {
  title: string; icon?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/[.07] bg-[#1c140f]/80">
      <header className="flex items-center gap-2 border-b border-white/[.06] px-3.5 py-2.5">
        <span className="text-[#f97316]">{icon}</span>
        <h2 className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#c9b3a3]">{title}</h2>
        <div className="ml-auto flex items-center gap-1.5">{right}</div>
      </header>
      <div className="p-3.5">{children}</div>
    </section>
  );
}

function Slider({ label, value, min, max, step = 1, unit = '', accent = '#f97316', onChange, onCommit, hint, disabled }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string;
  accent?: string; onChange: (v: number) => void; onCommit?: () => void; hint?: string; disabled?: boolean;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className={`block select-none ${disabled ? 'opacity-40' : ''}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-[#c9b3a3]">{label}</span>
        <span className="font-mono text-[11px] tabular-nums" style={{ color: accent }}>
          {value > 0 && min < 0 ? '+' : ''}{value}{unit}
        </span>
      </div>
      <input type="range" className="rx-range" min={min} max={max} step={step} value={value}
        aria-label={label} disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit} onKeyUp={onCommit}
        style={{ '--pct': `${pct}%`, '--accent': accent } as CSSProperties} />
      {hint ? <p className="mt-1 text-[10px] leading-snug text-[#8d7566]">{hint}</p> : null}
    </label>
  );
}

function Toggle({ label, on, onClick, icon, disabled }: {
  label: string; on: boolean; onClick: () => void; icon?: React.ReactNode; disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} disabled={disabled}
      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] transition disabled:opacity-40 ${
        on ? 'border-[#f97316]/45 bg-[#f97316]/12 text-[#fdba74]'
          : 'border-white/10 bg-white/[.03] text-[#8d7566] hover:border-white/20 hover:text-[#c9b3a3]'}`}>
      {icon}{label}
    </button>
  );
}

function Segmented<T extends string | number>({ label, value, options, onChange, accent = '#f97316', disabled }: {
  label?: string; value: T; options: { v: T; l: string }[];
  onChange: (v: T) => void; accent?: string; disabled?: boolean;
}) {
  return (
    <div className={disabled ? 'opacity-40' : ''}>
      {label ? <p className="mb-1.5 text-[11px] font-medium text-[#c9b3a3]">{label}</p> : null}
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0,1fr))` }}>
        {options.map((o) => {
          const on = o.v === value;
          return (
            <button key={String(o.v)} type="button" disabled={disabled} onClick={() => onChange(o.v)}
              className="rounded-lg border py-1.5 font-mono text-[10.5px] transition"
              style={on
                ? { borderColor: `${accent}80`, background: `${accent}1f`, color: accent }
                : { borderColor: 'rgba(255,255,255,.07)', background: 'rgba(255,255,255,.02)', color: '#8d7566' }}>
              {o.l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Meter({ value, accent, label, muted }: { value: number; accent: string; label: string; muted?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 shrink-0 text-[9.5px] uppercase tracking-wider text-[#8d7566]">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[.06]">
        <div className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${clamp(value, 0, 100)}%`, background: muted ? '#5c4b41' : accent }} />
      </div>
      <span className="w-7 shrink-0 text-right font-mono text-[9.5px] text-[#c9b3a3]">{Math.round(value)}</span>
    </div>
  );
}

function Ambient() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let t = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const dots = Array.from({ length: 46 }, () => ({
      x: Math.random(), y: Math.random(), s: 0.25 + Math.random() * 0.9,
      r: 0.6 + Math.random() * 1.8, h: Math.random(),
    }));
    const resize = () => {
      const w = c.clientWidth || 1;
      const h = c.clientHeight || 1;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(c);
    const hues = ['249,115,22', '192,132,252', '34,211,238', '232,121,249', '163,230,53'];
    const draw = () => {
      const w = c.clientWidth || 1;
      const h = c.clientHeight || 1;
      t += 0.004;
      ctx.clearRect(0, 0, w, h);
      for (let l = 0; l < 4; l++) {
        ctx.beginPath();
        const amp = 22 + l * 15;
        const yb = h * (0.3 + l * 0.15);
        for (let x = 0; x <= w; x += 8) {
          const y = yb + Math.sin(x * 0.0055 + t * (1 + l * 0.35) + l) * amp
            + Math.sin(x * 0.013 - t * 0.7) * (amp * 0.32);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${hues[l % hues.length]},0.16)`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      for (const d of dots) {
        d.x += d.s * 0.0004;
        if (d.x > 1.05) d.x = -0.05;
        const px = d.x * w;
        const py = (d.y + Math.sin(t * 0.6 + d.h * 9) * 0.014) * h;
        ctx.beginPath();
        ctx.arc(px, py, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${hues[Math.floor(d.h * hues.length) % hues.length]},0.42)`;
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const onVis = () => {
      cancelAnimationFrame(raf);
      if (!document.hidden) raf = requestAnimationFrame(draw);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

/* ── lock screen ─────────────────────────────────────────────────────────── */

function LockScreen({ onSession, sfx, muted, onMute, installEvt, onInstall, standalone, caps }: {
  onSession: (s: Session) => void; sfx: Sfx; muted: boolean; onMute: () => void;
  installEvt: { prompt: () => void } | null; onInstall: () => void; standalone: boolean;
  caps: { av1: string | null; vp9: string | null; webcodecs: boolean };
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [locked, setLocked] = useState<Tier | null>(null);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setLocked(null);
    if (!email.trim() || !password) {
      setErr('Enter your account email and password.');
      sfx.fail();
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || `Sign-in failed (${res.status})`);
      const token: string | undefined = data?.token || data?.accessToken;
      if (!token) throw new Error('No session token returned by the API.');
      const me = await fetch(`${API_BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
      const md = await me.json().catch(() => ({}));
      const tier: Tier = (md?.user?.tier || data?.user?.tier || 'free') as Tier;
      localStorage.setItem('token', token);
      localStorage.setItem('tier', tier);
      if (tier !== 'premium' && tier !== 'desktop') { setLocked(tier); sfx.fail(); return; }
      sfx.success();
      onSession({ email: md?.user?.email || email.trim(), tier, demo: false });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not reach the ReaganXS API.');
      sfx.fail();
    } finally { setBusy(false); }
  };

  const features = [
    { i: <ILayers size={15} />, t: 'Fused GPU chain', d: 'Denoise · resample · grade · sharpen in 1–3 passes' },
    { i: <IClock size={15} />, t: 'No duplicated frames', d: 'Offline render · exact 1/fps timestamps' },
    { i: <IChip size={15} />, t: caps.webcodecs ? 'WebCodecs ready' : 'Recorder fallback', d: caps.av1 ? `AV1 · ${caps.av1}` : caps.vp9 ? 'VP9 ready' : 'No encoder in this browser' },
    { i: <ISpark size={15} />, t: 'Two neural slots', d: 'Real-ESRGAN and Real-CUGAN reserved' },
  ];

  return (
    <div className="rx-root relative flex h-full w-full flex-col overflow-hidden bg-[#120d0a] text-[#f7ece4]">
      <div className="pointer-events-none absolute inset-0" style={{
        background: 'radial-gradient(1100px 620px at 12% -8%, rgba(249,115,22,.22), transparent 62%), radial-gradient(900px 560px at 88% 12%, rgba(192,132,252,.20), transparent 60%), radial-gradient(760px 620px at 62% 108%, rgba(34,211,238,.14), transparent 62%), linear-gradient(168deg,#160f0b 0%,#120d0a 48%,#0d0908 100%)',
      }} />
      <div className="pointer-events-none absolute inset-0 opacity-60"><Ambient /></div>
      <div className="rx-grain pointer-events-none absolute inset-0" />

      <header className="relative z-10 flex h-11 shrink-0 items-center gap-3 border-b border-white/[.07] bg-[#160f0b]/70 px-4 backdrop-blur-xl">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#fb7185]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#a3e635]/80" />
        </div>
        <span className="ml-1 text-[12px] font-semibold tracking-tight">
          Reagan<span className="text-[#c084fc]">XS</span> Studio
        </span>
        <Chip tone="lime"><ILayers size={10} /> GPU KERNELS</Chip>
        <div className="ml-auto flex items-center gap-2">
          {installEvt && !standalone ? (
            <button type="button" onClick={onInstall}
              className="flex items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-2.5 py-1 text-[11px] text-[#d8b4fe] transition hover:bg-[#c084fc]/20">
              <IInstall size={13} /> Install
            </button>
          ) : null}
          <button type="button" onClick={onMute}
            aria-label={muted ? 'Unmute interface sound' : 'Mute interface sound'}
            className={`rounded-lg border p-1.5 transition ${muted ? 'border-white/10 bg-white/[.03] text-[#8d7566]' : 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#67e8f9]'}`}>
            {muted ? <IMute size={14} /> : <ISound size={14} />}
          </button>
        </div>
      </header>

      <div className="rx-scroll relative z-10 flex-1 overflow-y-auto">
        <div className="mx-auto grid min-h-full w-full max-w-6xl items-center gap-10 px-6 py-10 lg:grid-cols-[1.05fr_.95fr]">
          <div className="space-y-7">
            <div className="space-y-4">
              <Chip tone="violet"><ILock size={11} /> PREMIUM GATE</Chip>
              <h1 className="text-[40px] font-semibold leading-[1.05] tracking-tight sm:text-[52px]">
                Two draw calls.
                <br />
                <span className="bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] bg-clip-text text-transparent">
                  Zero pixel readback.
                </span>
              </h1>
              <p className="max-w-lg text-[15px] leading-relaxed text-[#c9b3a3]">
                The whole restoration chain is fused into WebGL2 shaders, so the interface never
                stalls while frames render. Three video lanes seek in parallel ahead of the encoder.
                <strong className="text-[#f7ece4]"> AV1 first, VP9 fallback</strong>, Opus audio,
                never VP8 or H.264. Nothing is uploaded.
              </p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {features.map((f) => (
                <div key={f.t}
                  className="rounded-xl border border-white/[.07] bg-white/[.025] p-3.5 backdrop-blur-sm transition hover:border-[#f97316]/30 hover:bg-white/[.05]">
                  <div className="mb-1.5 flex items-center gap-2 text-[#f97316]">
                    {f.i}<span className="text-[12.5px] font-semibold text-[#f7ece4]">{f.t}</span>
                  </div>
                  <p className="text-[11.5px] leading-snug text-[#8d7566]">{f.d}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Chip tone="lime">AV1 · VP9 · OPUS</Chip>
              <Chip tone="cyan">0 BYTES UPLOADED</Chip>
              <Chip tone="red">NO VP8 · NO H.264</Chip>
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-3 rounded-[26px] opacity-60 blur-2xl" style={{
              background: 'conic-gradient(from 210deg, rgba(249,115,22,.35), rgba(232,121,249,.3), rgba(34,211,238,.28), rgba(163,230,53,.22), rgba(249,115,22,.35))',
            }} />
            <div className="relative rounded-[22px] border border-white/[.1] bg-[#1a120d]/90 p-6 backdrop-blur-2xl">
              <div className="mb-5 flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#f97316] to-[#e879f9] text-black">
                  <IBolt size={18} />
                </div>
                <div>
                  <h2 className="text-[15px] font-semibold leading-tight">Sign in to Studio</h2>
                  <p className="text-[11px] text-[#8d7566]">Premium or Desktop entitlement required</p>
                </div>
              </div>
              <form onSubmit={signIn} className="space-y-3">
                <div>
                  <label htmlFor="rx-email" className="mb-1.5 block text-[11px] font-medium text-[#c9b3a3]">Account email</label>
                  <input id="rx-email" type="email" autoComplete="username" value={email}
                    onChange={(e) => setEmail(e.target.value)} placeholder="you@studio.com"
                    className="w-full rounded-xl border border-white/10 bg-[#120d0a] px-3.5 py-2.5 text-[13px] outline-none transition placeholder:text-[#6d5a4e] focus:border-[#f97316]/60 focus:ring-2 focus:ring-[#f97316]/20" />
                </div>
                <div>
                  <label htmlFor="rx-pass" className="mb-1.5 block text-[11px] font-medium text-[#c9b3a3]">Password</label>
                  <input id="rx-pass" type="password" autoComplete="current-password" value={password}
                    onChange={(e) => setPassword(e.target.value)} placeholder="••••••••"
                    className="w-full rounded-xl border border-white/10 bg-[#120d0a] px-3.5 py-2.5 text-[13px] outline-none transition placeholder:text-[#6d5a4e] focus:border-[#c084fc]/60 focus:ring-2 focus:ring-[#c084fc]/20" />
                </div>
                {err ? (
                  <p className="rounded-xl border border-[#fb7185]/35 bg-[#fb7185]/10 px-3 py-2 text-[11.5px] leading-snug text-[#fda4af]">{err}</p>
                ) : null}
                {locked ? (
                  <div className="rounded-xl border border-[#fbbf24]/35 bg-[#fbbf24]/10 px-3 py-2.5">
                    <p className="text-[11.5px] leading-snug text-[#fcd34d]">
                      Signed in on the <strong className="uppercase">{locked}</strong> tier. Studio needs Premium or Desktop.
                    </p>
                    <a href="/settings"
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] px-3 py-1.5 text-[11px] font-semibold text-black">
                      <ISpark size={12} /> Upgrade plan
                    </a>
                  </div>
                ) : null}
                <button type="submit" disabled={busy}
                  className="w-full rounded-xl bg-gradient-to-r from-[#f97316] via-[#fb923c] to-[#e879f9] py-2.5 text-[13px] font-semibold text-black transition hover:brightness-110 disabled:opacity-50">
                  {busy ? 'Verifying entitlement…' : 'Enter Studio'}
                </button>
              </form>
              <div className="my-4 flex items-center gap-3">
                <span className="h-px flex-1 bg-white/[.08]" />
                <span className="text-[10px] uppercase tracking-[.18em] text-[#6d5a4e]">or</span>
                <span className="h-px flex-1 bg-white/[.08]" />
              </div>
              <button type="button"
                onClick={() => { sfx.open(); onSession({ email: 'studio@reaganxs.local', tier: 'desktop', demo: true }); }}
                className="w-full rounded-xl border border-[#22d3ee]/35 bg-[#22d3ee]/[.07] py-2.5 text-[12.5px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/15">
                Explore a local demo session
              </button>
              <p className="mt-2.5 text-center text-[10.5px] leading-snug text-[#6d5a4e]">
                Demo has the same kernels and the same pipeline. No account, no upload.
              </p>
            </div>
          </div>
        </div>
      </div>

      <footer className="relative z-10 flex h-7 shrink-0 items-center gap-3 border-t border-white/[.07] bg-[#160f0b]/80 px-4 text-[10px] text-[#6d5a4e]">
        <span className="font-mono">reaganxs.studio</span>
        <span className="h-3 w-px bg-white/10" />
        <span>{standalone ? 'standalone window' : 'windowed preview'}</span>
        <span className="ml-auto font-mono">compress first · restore selectively</span>
      </footer>
    </div>
  );
}

/* ── page ────────────────────────────────────────────────────────────────── */

export default function DesktopStudioPage() {
  const sfxRef = useRef<Sfx>(new Sfx());
  const sfx = sfxRef.current;

  const [booted, setBooted] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [muted, setMuted] = useState(false);
  const [installEvt, setInstallEvt] = useState<{ prompt: () => void } | null>(null);
  const [wide, setWide] = useState(true);
  const [pane, setPane] = useState<'stage' | 'controls' | 'engines'>('stage');
  const [helpOpen, setHelpOpen] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; text: string; tone: string }[]>([]);

  const [params, setParams] = useState<Params>(DEFAULTS);
  const [view, setView] = useState<View>(DEFAULT_VIEW);
  const [source, setSource] = useState<Source | null>(null);
  const [job, setJob] = useState<Job>(IDLE);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [userPresets, setUserPresets] = useState<UserPreset[]>([]);
  const [presetName, setPresetName] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);
  const [caps, setCaps] = useState({ av1: null as string | null, vp9: null as string | null, webcodecs: false });
  const [hw, setHw] = useState({ cores: 4, memory: 8, gpu: 'Detecting…' });
  const [clock, setClock] = useState('');
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [trimIn, setTrimIn] = useState(0);
  const [trimOut, setTrimOut] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const [holding, setHolding] = useState(false);
  const [slotNote, setSlotNote] = useState<EngineId | null>(null);

  const beforeRef = useRef<HTMLCanvasElement | null>(null);
  const afterRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const workRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const poolRef = useRef<DecodePool | null>(null);

  const timerRef = useRef<number | null>(null);
  const resultRef = useRef<string | null>(null);
  const srcRef = useRef<string | null>(null);
  const abortRef = useRef(false);
  const splitDrag = useRef(false);
  const panDrag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const scrubDrag = useRef<'play' | 'in' | 'out' | null>(null);
  const recRef = useRef<MediaRecorder | null>(null);
  const liveRaf = useRef<number | null>(null);
  const audioCtx = useRef<AudioContext | null>(null);
  const audioSrc = useRef<MediaElementAudioSourceNode | null>(null);
  const audioGain = useRef<GainNode | null>(null);

  const paramsRef = useRef(params);
  const sourceRef = useRef<Source | null>(source);
  const trimRef = useRef({ in: 0, out: 0 });
  paramsRef.current = params;
  sourceRef.current = source;
  trimRef.current = { in: trimIn, out: trimOut };

  const chain: ChainParams = useMemo(() => ({
    shader: params.shader, doRestore: params.doRestore, antiring: params.antiring,
    denoise: params.denoise, deband: params.deband, contrast: params.contrast,
    saturation: params.saturation, sharpen: params.sharpen, grain: params.grain,
  }), [params]);

  const { stats, render, noteSeek } = useStudioPipeline(chain, params.fps, !!session);

  const toast = useCallback((text: string, tone = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }, []);

  const patch = useCallback((p: Partial<Params>) => setParams((o) => ({ ...o, ...p })), []);
  const active = engineSpec(params.shader);

  useEffect(() => {
    const st = readJSON(PARAMS_KEY, DEFAULTS);
    setParams({ ...st, shader: isShaderId(st.shader) ? st.shader : DEFAULT_SHADER });
    setView(readJSON(VIEW_KEY, DEFAULT_VIEW));
    try { const r = localStorage.getItem(HISTORY_KEY); if (r) setHistory(JSON.parse(r)); } catch { /* ignore */ }
    try { const r = localStorage.getItem(PRESET_KEY); if (r) setUserPresets(JSON.parse(r)); } catch { /* ignore */ }

    const mq = window.matchMedia('(display-mode: standalone)');
    setStandalone(mq.matches || (navigator as unknown as { standalone?: boolean }).standalone === true);
    const onMq = (e: MediaQueryListEvent) => setStandalone(e.matches);
    mq.addEventListener?.('change', onMq);
    const wq = window.matchMedia('(min-width: 1180px)');
    setWide(wq.matches);
    const onW = (e: MediaQueryListEvent) => setWide(e.matches);
    wq.addEventListener?.('change', onW);
    const onBip = (e: Event) => {
      e.preventDefault();
      setInstallEvt(e as unknown as { prompt: () => void });
    };
    window.addEventListener('beforeinstallprompt', onBip);

    setCaps({ ...recorderCaps(), webcodecs: 'VideoEncoder' in window && 'VideoFrame' in window });

    let gpu = 'Software rasteriser';
    try {
      const c = document.createElement('canvas');
      const g = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
      if (g) {
        const dbg = g.getExtension('WEBGL_debug_renderer_info');
        const r = dbg ? g.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER);
        if (typeof r === 'string' && r.trim()) gpu = r.replace(/ANGLE \(|\)$/g, '').slice(0, 46);
        g.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch { /* fallback */ }
    setHw({
      cores: navigator.hardwareConcurrency || 4,
      memory: (navigator as unknown as { deviceMemory?: number }).deviceMemory || 8,
      gpu,
    });

    const saved = readJSON<Session | null>(SESSION_KEY, null);
    if (saved && saved.email) { setSession(saved); setBooted(true); }
    else {
      const token = localStorage.getItem('token');
      if (!token) setBooted(true);
      else {
        fetch(`${API_BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => r.json())
          .then((d) => {
            const tier = (d?.user?.tier || localStorage.getItem('tier') || 'free') as Tier;
            if (tier === 'premium' || tier === 'desktop') {
              const s: Session = { email: d?.user?.email || 'account', tier, demo: false };
              setSession(s);
              writeJSON(SESSION_KEY, s);
            }
          })
          .catch(() => undefined)
          .finally(() => setBooted(true));
      }
    }

    const tick = () => setClock(new Date().toLocaleTimeString(undefined, {
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }));
    tick();
    const iv = window.setInterval(tick, 1000);
    const v = document.createElement('video');
    v.playsInline = true;
    v.preload = 'auto';
    videoRef.current = v;

    return () => {
      window.clearInterval(iv);
      window.removeEventListener('beforeinstallprompt', onBip);
      mq.removeEventListener?.('change', onMq);
      wq.removeEventListener?.('change', onW);
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (liveRaf.current) cancelAnimationFrame(liveRaf.current);
      if (resultRef.current) URL.revokeObjectURL(resultRef.current);
      if (srcRef.current) URL.revokeObjectURL(srcRef.current);
      try { recRef.current?.stop(); } catch { /* ignore */ }
      audioCtx.current?.close().catch(() => undefined);
      v.pause();
      v.removeAttribute('src');
      v.load();
      sfx.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { sfx.muted = muted; }, [muted, sfx]);
  useEffect(() => { if (session) writeJSON(SESSION_KEY, session); }, [session]);
  useEffect(() => { writeJSON(PARAMS_KEY, params); }, [params]);
  useEffect(() => { writeJSON(VIEW_KEY, view); }, [view]);
  useEffect(() => { writeJSON(HISTORY_KEY, history.slice(0, 10)); }, [history]);
  useEffect(() => { writeJSON(PRESET_KEY, userPresets); }, [userPresets]);

  const ensureAudio = useCallback(() => {
    const v = videoRef.current;
    if (!v) return null;
    try {
      if (!audioCtx.current) {
        const C = window.AudioContext
          || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!C) return null;
        audioCtx.current = new C();
      }
      const ctx = audioCtx.current;
      if (!audioSrc.current) {
        audioSrc.current = ctx.createMediaElementSource(v);
        audioGain.current = ctx.createGain();
        audioSrc.current.connect(audioGain.current);
        audioGain.current.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch { return null; }
  }, []);

  useEffect(() => {
    if (audioGain.current) audioGain.current.gain.value = params.monitor ? 1 : 0;
  }, [params.monitor, source]);

  const teardown = useCallback(() => {
    sourceRef.current?.bitmap?.close();
    poolRef.current?.dispose(videoRef.current);
    poolRef.current = null;
    if (srcRef.current) { URL.revokeObjectURL(srcRef.current); srcRef.current = null; }
    const v = videoRef.current;
    if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    setPlaying(false);
  }, []);

  const loadFile = useCallback(async (f: File) => {
    const n = f.name.toLowerCase();
    const isImage = f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif|bmp|tiff?)$/.test(n);
    const isVideo = !isImage && (f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v|avi|ts)$/.test(n));
    if (!isImage && !isVideo) {
      toast('Unsupported file. Drop a video or an image.', 'warn');
      sfx.fail();
      return;
    }
    if (f.size > ADVISORY_BYTES) toast('Very large file — processing stays local but may take a while.', 'info');

    abortRef.current = true;
    try { recRef.current?.stop(); } catch { /* ignore */ }
    teardown();
    if (resultRef.current) { URL.revokeObjectURL(resultRef.current); resultRef.current = null; }
    setJob(IDLE);

    const url = URL.createObjectURL(f);
    srcRef.current = url;

    if (isImage) {
      try {
        const cap = Math.max(paramsRef.current.maxSide, 2048);
        const probe = await createImageBitmap(f);
        let bmp = probe;
        const s = Math.min(1, cap / Math.max(probe.width, probe.height));
        if (s < 1) {
          const ow = probe.width;
          const oh = probe.height;
          try {
            bmp = await createImageBitmap(f, {
              resizeWidth: even(ow * s), resizeHeight: even(oh * s), resizeQuality: 'high',
            });
            probe.close();
          } catch { bmp = probe; }
        }
        setSource({ kind: 'image', file: f, url, width: bmp.width, height: bmp.height, duration: 0, bitmap: bmp });
        setTime(0); setTrimIn(0); setTrimOut(0);
        setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0, split: 50 }));
        sfx.open();
        toast(`Loaded ${f.name} · ${bmp.width}×${bmp.height} · ${formatBytes(f.size)}`, 'ok');
        if (!wide) setPane('stage');
      } catch {
        toast('Could not decode that image.', 'warn');
        sfx.fail();
      }
      return;
    }

    const v = videoRef.current;
    if (!v) return;
    const ok = await new Promise<boolean>((resolve) => {
      const done = (good: boolean) => {
        v.onloadedmetadata = null;
        v.onerror = null;
        window.clearTimeout(t);
        resolve(good);
      };
      const t = window.setTimeout(() => done(false), 25000);
      v.onloadedmetadata = () => done(true);
      v.onerror = () => done(false);
      v.src = url;
      v.load();
    });
    if (!ok || !v.videoWidth) {
      toast('This browser cannot decode that clip. HEVC is unsupported in Chromium — try H.264 MP4 or WebM.', 'warn');
      sfx.fail();
      URL.revokeObjectURL(url);
      srcRef.current = null;
      return;
    }
    const duration = isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    setSource({ kind: 'video', file: f, url, width: v.videoWidth, height: v.videoHeight, duration, bitmap: null });
    setTime(0); setTrimIn(0); setTrimOut(duration);
    setView((vv) => ({ ...vv, zoom: 1, panX: 0, panY: 0, split: 50 }));
    try { v.currentTime = 0; } catch { /* ignore */ }
    ensureAudio();
    const pool = new DecodePool(url, paramsRef.current.decodeLanes, v);
    poolRef.current = pool;
    void pool.warm();
    sfx.open();
    toast(`Loaded ${f.name} · ${v.videoWidth}×${v.videoHeight} · ${formatTime(duration)}`, 'ok');
    if (!wide) setPane('stage');
  }, [sfx, toast, wide, teardown, ensureAudio]);

  const loadChart = useCallback(async () => {
    const blob = await makeTestChart();
    await loadFile(new File([blob], 'reaganxs-test-chart.png', { type: 'image/png' }));
  }, [loadFile]);

  const previewDims = useCallback((src: Source) => {
    const t = targetDims(src, paramsRef.current);
    const s = Math.min(1, 1240 / Math.max(t.w, t.h));
    return { w: Math.max(2, Math.round(t.w * s)), h: Math.max(2, Math.round(t.h * s)) };
  }, []);

  useEffect(() => {
    if (!source || !session) return;
    let stop = false;
    let lastT = -1;
    let lastSig = '';
    const sig = () => JSON.stringify(chain) + `|${params.scale}|${params.resolution}|${params.maxSide}`;

    const loop = async () => {
      while (!stop) {
        const v = videoRef.current;
        const isVid = source.kind === 'video';
        if (isVid && (!v || v.readyState < 2)) {
          await new Promise((r) => setTimeout(r, 60));
          continue;
        }
        const t = isVid && v ? v.currentTime : 0;
        const s = sig();
        if (Math.abs(t - lastT) < 0.001 && s === lastSig) {
          await new Promise((r) => requestAnimationFrame(() => r(null)));
          continue;
        }
        lastT = t;
        lastSig = s;
        const { w, h } = previewDims(source);
        try {
          const raw: FrameSource = isVid && v ? v : source.bitmap!;
          const out = render(raw, source.width, source.height, w, h, Math.floor(t * 60));
          if (stop) break;
          const b = beforeRef.current;
          const a = afterRef.current;
          if (out && b && a) {
            if (b.width !== w) { b.width = w; b.height = h; }
            if (a.width !== w) { a.width = w; a.height = h; }
            const bc = b.getContext('2d');
            const ac = a.getContext('2d');
            if (bc && ac) {
              bc.imageSmoothingEnabled = true;
              bc.imageSmoothingQuality = 'high';
              bc.clearRect(0, 0, w, h);
              bc.drawImage(raw, 0, 0, w, h);
              ac.clearRect(0, 0, w, h);
              ac.drawImage(out.canvas, 0, 0, w, h);
            }
          }
        } catch {
          await new Promise((r) => setTimeout(r, 120));
        }
        if (isVid && v && !v.paused && !v.ended) {
          setTime(v.currentTime);
          const o = trimRef.current.out;
          if (o > 0 && v.currentTime >= o) { v.pause(); setPlaying(false); }
        }
        await new Promise((r) => requestAnimationFrame(() => r(null)));
      }
    };
    void loop();
    return () => { stop = true; };
  }, [source, session, chain, params.scale, params.resolution, params.maxSide, previewDims, render]);

  const seekTo = useCallback((t: number) => {
    const src = sourceRef.current;
    const v = videoRef.current;
    if (!src || src.kind !== 'video' || !v) return;
    const c = clamp(t, 0, src.duration || 0);
    try { v.currentTime = c; } catch { /* ignore */ }
    setTime(c);
  }, []);

  const togglePlay = useCallback(() => {
    const src = sourceRef.current;
    const v = videoRef.current;
    if (!src || src.kind !== 'video' || !v) return;
    if (v.paused) {
      if (trimRef.current.out > 0 && v.currentTime >= trimRef.current.out - 0.05) {
        try { v.currentTime = trimRef.current.in; } catch { /* ignore */ }
      }
      v.playbackRate = paramsRef.current.speed;
      ensureAudio();
      void v.play().then(() => { setPlaying(true); sfx.tick(); }).catch(() => {
        toast('Playback blocked — click the stage once, then press play.', 'warn');
      });
    } else { v.pause(); setPlaying(false); sfx.tick(); }
  }, [ensureAudio, sfx, toast]);

  const stepFrame = useCallback((dir: 1 | -1) => {
    const src = sourceRef.current;
    const v = videoRef.current;
    if (!src || src.kind !== 'video' || !v) return;
    v.pause();
    setPlaying(false);
    seekTo(v.currentTime + dir / (paramsRef.current.fps || 30));
    sfx.tick();
  }, [seekTo, sfx]);

  useEffect(() => {
    const v = videoRef.current;
    if (v) v.playbackRate = params.speed;
  }, [params.speed]);

  const seekExact = useCallback((v: HTMLVideoElement, t: number) => new Promise<void>((resolve) => {
    let done = false;
    const fin = () => {
      if (done) return;
      done = true;
      v.removeEventListener('seeked', fin);
      resolve();
    };
    v.addEventListener('seeked', fin);
    try { v.currentTime = t; } catch { fin(); return; }
    window.setTimeout(fin, 1500);
  }), []);

  const runOffline = useCallback(async (
    src: Source, v: HTMLVideoElement, p: Params, inPt: number, outPt: number,
    w: number, h: number, bps: number, wc: { codec: string; codecKind: VideoCodec }, started: number
  ) => {
    const span = outPt - inPt;
    const outDur = span / p.speed;
    const total = Math.max(1, Math.round(outDur * p.fps));
    const frameUs = Math.round(1e6 / p.fps);

    const canvas = workRef.current ?? document.createElement('canvas');
    workRef.current = canvas;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;

    const VE = (window as unknown as {
      VideoEncoder: new (init: unknown) => {
        configure: (c: unknown) => void; encode: (f: unknown, o?: unknown) => void;
        flush: () => Promise<void>; close: () => void; readonly encodeQueueSize: number;
        addEventListener: (t: string, cb: () => void, o?: unknown) => void;
      };
    }).VideoEncoder;
    const VF = (window as unknown as {
      VideoFrame: new (s: CanvasImageSource, i: unknown) => { close: () => void };
    }).VideoFrame;

    type Chunk = { data: Uint8Array; us: number; key: boolean; track: number };
    const chunks: Chunk[] = [];
    let priv: Uint8Array | null = null;
    let encErr: string | null = null;

    const enc = new VE({
      output: (
        c: { byteLength: number; timestamp: number; type: string; copyTo: (b: Uint8Array) => void },
        meta?: { decoderConfig?: { description?: unknown } }
      ) => {
        const buf = new Uint8Array(c.byteLength);
        c.copyTo(buf);
        chunks.push({ data: buf, us: c.timestamp, key: c.type === 'key', track: 1 });
        if (!priv) priv = descBytes(meta?.decoderConfig?.description);
      },
      error: (e: unknown) => { encErr = e instanceof Error ? e.message : 'VideoEncoder error'; },
    });
    enc.configure({
      codec: wc.codec, width: w, height: h, bitrate: bps, framerate: p.fps,
      latencyMode: 'quality', hardwareAcceleration: 'no-preference',
    });

    setJob((j) => ({ ...j, total, codec: wc.codecKind, path: 'offline', stage: 'render' }));

    let head: Uint8Array | null = null;
    let audioNote: string | null = null;
    const AE = (window as unknown as {
      AudioEncoder?: new (init: unknown) => {
        configure: (c: unknown) => void; encode: (d: unknown) => void;
        flush: () => Promise<void>; close: () => void;
      };
    }).AudioEncoder;
    const AD = (window as unknown as {
      AudioData?: new (init: unknown) => { close: () => void };
    }).AudioData;

    if (p.audio && AE && AD && src.file.size <= audioBudget()) {
      try {
        setJob((j) => ({ ...j, stage: 'audio', progress: 3 }));
        const raw = await src.file.arrayBuffer();
        const AC = window.AudioContext
          || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const probe = new AC();
        const decoded = await probe.decodeAudioData(raw.slice(0));
        await probe.close();
        const a0 = clamp(inPt, 0, decoded.duration);
        const a1 = clamp(outPt, a0 + 0.05, decoded.duration);
        const len = Math.max(1, Math.ceil(((a1 - a0) / p.speed) * 48000));
        const off = new OfflineAudioContext(2, len, 48000);
        const bs = off.createBufferSource();
        bs.buffer = decoded;
        bs.playbackRate.value = p.speed;
        bs.connect(off.destination);
        bs.start(0, a0, a1 - a0);
        const rendered = await off.startRendering();

        const ae = new AE({
          output: (
            c: { byteLength: number; timestamp: number; copyTo: (b: Uint8Array) => void },
            meta?: { decoderConfig?: { description?: unknown } }
          ) => {
            const buf = new Uint8Array(c.byteLength);
            c.copyTo(buf);
            chunks.push({ data: buf, us: c.timestamp, key: true, track: 2 });
            if (!head) head = descBytes(meta?.decoderConfig?.description);
          },
          error: () => { audioNote = 'Audio encode failed — exported video only.'; },
        });
        ae.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: 96000 });
        const L = rendered.getChannelData(0);
        const R = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : L;
        for (let o = 0; o < rendered.length; o += 960) {
          if (abortRef.current) break;
          const nf = Math.min(960, rendered.length - o);
          const planar = new Float32Array(nf * 2);
          planar.set(L.subarray(o, o + nf), 0);
          planar.set(R.subarray(o, o + nf), nf);
          const ad = new AD({
            format: 'f32-planar', sampleRate: 48000, numberOfFrames: nf,
            numberOfChannels: 2, timestamp: Math.round((o / 48000) * 1e6), data: planar,
          });
          ae.encode(ad);
          ad.close();
        }
        await ae.flush();
        ae.close();
        if (!head) head = opusHead(2, 312, 48000);
      } catch {
        audioNote = 'Source audio could not be decoded offline — exported video only.';
        head = null;
      }
    } else if (p.audio) {
      audioNote = !AE || !AD
        ? 'AudioEncoder unavailable in this browser — exported video only.'
        : 'Source too large for offline audio decode — exported video only.';
    }

    const keyEvery = Math.max(1, Math.round(p.fps * 2));
    const pool = poolRef.current;
    let made = 0;
    let exact = false;

    for (let i = 0; i < total; i++) {
      if (abortRef.current || encErr) break;
      const t = clamp(inPt + (i / p.fps) * p.speed, inPt, Math.max(inPt, outPt - 0.001));
      const lane = pool ? await pool.grab(t) : v;
      if (pool) noteSeek(pool.lastSeekMs); else await seekExact(v, t);
      const nt = clamp(inPt + ((i + 1) / p.fps) * p.speed, inPt, Math.max(inPt, outPt - 0.001));
      pool?.prime(nt);

      const out = render(lane, src.width, src.height, w, h, i);
      if (out) {
        exact = out.exact;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(out.canvas, 0, 0, w, h);
      }
      const frame = new VF(canvas, { timestamp: i * frameUs, duration: frameUs });
      enc.encode(frame, { keyFrame: i % keyEvery === 0 });
      frame.close();
      made++;

      if (enc.encodeQueueSize > 6) {
        await new Promise<void>((r) => {
          let settled = false;
          const done = () => { if (!settled) { settled = true; r(); } };
          try { enc.addEventListener('dequeue', done, { once: true }); } catch { /* ignore */ }
          window.setTimeout(done, 60);
        });
      }
      if (i % 4 === 0 || i === total - 1) {
        setJob((j) => ({
          ...j, frames: made, progress: Math.round(6 + (made / total) * 76),
          renderFps: made / Math.max(0.001, (performance.now() - started) / 1000),
        }));
        await new Promise<void>((r) => window.setTimeout(r, 0));
      }
    }

    if (encErr) { try { enc.close(); } catch { /* ignore */ } throw new Error(encErr); }
    if (abortRef.current) { try { enc.close(); } catch { /* ignore */ } throw new Error('cancelled'); }

    setJob((j) => ({ ...j, stage: 'encode', progress: 86 }));
    await enc.flush();
    enc.close();
    if (!chunks.some((c) => c.track === 1)) return null;

    setJob((j) => ({ ...j, stage: 'mux', progress: 92 }));
    chunks.sort((a, b) => a.us - b.us || a.track - b.track);
    const mux = new WebMMuxer({
      videoCodecId: wc.codecKind === 'av1' ? 'V_AV1' : 'V_VP9',
      videoPrivate: priv, width: w, height: h, fps: p.fps, durationMs: outDur * 1000,
      audio: head ? { head, codecDelayNs: Math.round((312 / 48000) * 1e9) } : null,
    });
    for (const c of chunks) mux.add(c.track, c.data, c.us, c.key);
    const blob = mux.finish();

    setJob((j) => ({ ...j, stage: 'verify', progress: 96 }));
    if (!(await validateWebM(blob, w, outDur))) return null;

    const notes: string[] = [];
    if (p.codec === 'av1' && wc.codecKind === 'vp9') {
      notes.push('AV1 encoder unavailable — used VP9. VP8 and H.264 are never used.');
    }
    if (audioNote) notes.push(audioNote);
    notes.push(`Frame-exact: ${made} frames at ${p.fps} fps, rendered at ${(made / Math.max(0.001, (performance.now() - started) / 1000)).toFixed(1)} fps. Playback timing is independent of render speed.`);
    if (p.optimize && blob.size > src.file.size) {
      notes.push(`Output exceeds source (${formatBytes(blob.size)} vs ${formatBytes(src.file.size)}). Lower the bitrate.`);
    }

    return { blob, frames: made, codec: wc.codecKind, mime: 'video/webm', notice: notes.join(' '), exact };
  }, [render, noteSeek, seekExact]);

  const runLive = useCallback(async (
    src: Source, v: HTMLVideoElement, p: Params, inPt: number, outPt: number,
    w: number, h: number, bps: number
  ) => {
    let picked = probeRecorder(p.codec, p.audio);
    let dropped = false;
    if (!picked && p.audio) { picked = probeRecorder(p.codec, false); dropped = !!picked; }
    if (!picked) throw new Error('No AV1 or VP9 encoder here. Studio never falls back to VP8 or H.264.');

    const span = outPt - inPt;
    const canvas = workRef.current ?? document.createElement('canvas');
    workRef.current = canvas;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas unavailable.');

    let tracks: MediaStreamTrack[] = [];
    let dest: MediaStreamAudioDestinationNode | null = null;
    const actx = ensureAudio();
    if (p.audio && !dropped && actx && audioSrc.current) {
      try {
        dest = actx.createMediaStreamDestination();
        audioSrc.current.connect(dest);
        tracks = dest.stream.getAudioTracks();
      } catch { tracks = []; }
    }
    const stream = canvas.captureStream(p.fps);
    tracks.forEach((t) => stream.addTrack(t));

    const rec = new MediaRecorder(stream, {
      mimeType: picked.mime, videoBitsPerSecond: bps, audioBitsPerSecond: 96000,
    });
    recRef.current = rec;
    const codec = picked.codec;
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
    const finished = new Promise<Blob>((res, rej) => {
      rec.onstop = () => res(new Blob(parts, { type: picked!.mime }));
      rec.onerror = () => rej(new Error('Recorder error'));
    });

    await seekExact(v, inPt);
    let exact = false;
    {
      const out = render(v, src.width, src.height, w, h, 0);
      if (out) {
        exact = out.exact;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(out.canvas, 0, 0, w, h);
      }
    }

    let made = 0;
    let mark = 0;
    let stopped = false;
    rec.start(1000);
    v.playbackRate = p.speed;
    await v.play();
    setPlaying(true);

    const cleanup = () => {
      stopped = true;
      if (dest && audioSrc.current) {
        try { audioSrc.current.disconnect(dest); } catch { /* ignore */ }
      }
      stream.getTracks().forEach((t) => { if (t.kind === 'video') t.stop(); });
    };

    const tick = () => {
      if (abortRef.current || stopped) {
        try { rec.stop(); } catch { /* ignore */ }
        v.pause();
        setPlaying(false);
        return;
      }
      try {
        const out = render(v, src.width, src.height, w, h, made);
        if (out) {
          exact = out.exact;
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(out.canvas, 0, 0, w, h);
          made++;
        }
      } catch { /* keep last */ }
      setTime(v.currentTime);
      const now = performance.now();
      if (now - mark > 200) {
        mark = now;
        const ratio = clamp((v.currentTime - inPt) / span, 0, 1);
        setJob((j) => ({ ...j, frames: made, progress: Math.round(6 + ratio * 88) }));
      }
      if (v.ended || v.currentTime >= outPt - 0.005) {
        v.pause();
        setPlaying(false);
        setJob((j) => ({ ...j, stage: 'encode', progress: 95 }));
        window.setTimeout(() => { try { rec.stop(); } catch { /* ignore */ } }, 220);
        return;
      }
      liveRaf.current = requestAnimationFrame(tick);
    };
    liveRaf.current = requestAnimationFrame(tick);

    try {
      const blob = await finished;
      cleanup();
      if (liveRaf.current) cancelAnimationFrame(liveRaf.current);
      v.pause();
      setPlaying(false);
      if (abortRef.current) throw new Error('cancelled');
      const notes: string[] = [];
      const achieved = made / Math.max(0.001, span / p.speed);
      if (achieved < p.fps * 0.85) {
        notes.push(`Live capture produced ${achieved.toFixed(1)} unique fps against a ${p.fps} fps target, so some frames repeat. Switch to Offline for frame-exact smoothness.`);
      }
      if (dropped || (p.audio && !tracks.length)) notes.push('Exported without audio.');
      if (p.optimize && blob.size > src.file.size) notes.push('Output exceeds source — lower the bitrate.');
      return { blob, frames: made, codec, mime: picked.mime, notice: notes.length ? notes.join(' ') : null, exact };
    } finally {
      cleanup();
      recRef.current = null;
    }
  }, [ensureAudio, render, seekExact]);

  const runVideo = useCallback(async () => {
    const src = sourceRef.current;
    const v = videoRef.current;
    if (!src || src.kind !== 'video' || !v || job.status === 'running') return;
    const p = paramsRef.current;
    const inPt = clamp(trimRef.current.in, 0, src.duration);
    const outPt = clamp(trimRef.current.out || src.duration, inPt + 0.1, src.duration);
    const span = outPt - inPt;
    if (span < 0.1) { toast('Trim range is too short — set at least 0.1s.', 'warn'); sfx.fail(); return; }

    abortRef.current = false;
    v.pause();
    setPlaying(false);
    const started = performance.now();
    const { w, h } = targetDims(src, p);
    const bps = Math.round(p.bitrate * 1000000);

    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setJob((j) => (j.status === 'running' ? { ...j, elapsed: performance.now() - started } : j));
    }, 80);

    setJob({
      ...IDLE, status: 'running', stage: 'probe', progress: 2,
      outW: w, outH: h, kind: 'video',
      shaderUsed: p.doRestore ? engineSpec(p.shader).name : null,
    });
    sfx.select();

    try {
      let result: {
        blob: Blob; frames: number; codec: VideoCodec; mime: string;
        notice: string | null; path: ExportMode; exact: boolean;
      } | null = null;
      let fallback: string | null = null;

      if (p.exportMode === 'offline') {
        const wc = await probeWebCodecs(p.codec, w, h, p.fps, bps);
        if (wc) {
          try {
            const off = await runOffline(src, v, p, inPt, outPt, w, h, bps, wc, started);
            if (off) result = { ...off, path: 'offline' };
            else fallback = 'Offline mux failed its decode check — fell back to live capture.';
          } catch (e) {
            if (e instanceof Error && e.message === 'cancelled') throw e;
            fallback = `Offline encode failed (${e instanceof Error ? e.message : 'unknown'}) — fell back to live capture.`;
          }
        } else fallback = 'WebCodecs unavailable for this codec/resolution — using live capture.';
      }

      if (!result) {
        if (abortRef.current) throw new Error('cancelled');
        setJob((j) => ({ ...j, stage: 'capture', progress: 5, path: 'live', frames: 0 }));
        const live = await runLive(src, v, p, inPt, outPt, w, h, bps);
        result = { ...live, path: 'live' };
        if (fallback) result.notice = `${fallback} ${live.notice ?? ''}`.trim();
      }

      if (abortRef.current) throw new Error('cancelled');
      if (resultRef.current) URL.revokeObjectURL(resultRef.current);
      const url = URL.createObjectURL(result.blob);
      resultRef.current = url;

      const tc = document.createElement('canvas');
      const ts = 120 / Math.max(w, h);
      tc.width = Math.max(1, Math.round(w * ts));
      tc.height = Math.max(1, Math.round(h * ts));
      const wc2 = workRef.current;
      if (wc2) tc.getContext('2d')?.drawImage(wc2, 0, 0, tc.width, tc.height);

      setHistory((hh) => [{
        id: `${Date.now()}`, name: src.file.name,
        thumb: tc.toDataURL('image/jpeg', 0.6), params: { ...p },
        srcBytes: src.file.size, outBytes: result!.blob.size, w, h,
        kind: 'video' as MediaKind,
        shader: p.doRestore ? engineSpec(p.shader).name : null,
        codec: result!.codec,
      }, ...hh].slice(0, 10));

      if (timerRef.current) window.clearInterval(timerRef.current);
      setJob({
        status: 'done', stage: 'encode', progress: 100,
        elapsed: performance.now() - started, error: null, notice: result.notice,
        shaderUsed: p.doRestore ? engineSpec(p.shader).name : null, exact: result.exact,
        codec: result.codec, path: result.path,
        outW: w, outH: h, bytes: result.blob.size, url, kind: 'video',
        frames: result.frames, total: result.frames,
        renderFps: result.frames / Math.max(0.001, (performance.now() - started) / 1000),
      });
      sfx.success();
      toast(`${result.path === 'offline' ? 'Frame-exact' : 'Live'} · ${result.codec.toUpperCase()} · ${result.frames} frames · ${formatBytes(result.blob.size)}`, 'ok');
    } catch (e) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (liveRaf.current) cancelAnimationFrame(liveRaf.current);
      v.pause();
      setPlaying(false);
      const cancelled = e instanceof Error && e.message === 'cancelled';
      setJob((j) => ({
        ...j, status: cancelled ? 'idle' : 'error', stage: '', progress: 0,
        error: cancelled ? null : e instanceof Error ? e.message : 'Export failed',
      }));
      if (cancelled) toast('Export cancelled.', 'info');
      else { sfx.fail(); toast('Export failed — see the run report.', 'warn'); }
    } finally { recRef.current = null; }
  }, [job.status, runOffline, runLive, sfx, toast]);

  const runImage = useCallback(async () => {
    const src = sourceRef.current;
    if (!src || src.kind !== 'image' || !src.bitmap || job.status === 'running') return;
    abortRef.current = false;
    const started = performance.now();
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setJob((j) => (j.status === 'running' ? { ...j, elapsed: performance.now() - started } : j));
    }, 80);
    setJob({ ...IDLE, status: 'running', stage: 'shader', progress: 30, kind: 'image', total: 1 });
    sfx.select();
    try {
      await new Promise((r) => window.setTimeout(r, 0));
      const p = paramsRef.current;
      const shrink = Math.min(1, p.maxSide / Math.max(src.width * p.scale, src.height * p.scale));
      const tw = even(src.width * p.scale * shrink);
      const th = even(src.height * p.scale * shrink);
      const work = workRef.current ?? document.createElement('canvas');
      workRef.current = work;
      work.width = tw;
      work.height = th;
      const cx = work.getContext('2d');
      if (!cx) throw new Error('Canvas unavailable.');
      const out = render(src.bitmap, src.width, src.height, tw, th, 0);
      if (abortRef.current) throw new Error('cancelled');
      if (out) { cx.clearRect(0, 0, tw, th); cx.drawImage(out.canvas, 0, 0, tw, th); }

      setJob((j) => ({ ...j, stage: 'encode', progress: 88, frames: 1 }));
      await new Promise((r) => window.setTimeout(r, 0));
      const mime = p.format === 'png' ? 'image/png' : p.format === 'jpeg' ? 'image/jpeg' : 'image/webp';
      let blob = await canvasToBlob(work, mime, p.quality / 100);
      let usedQ = p.quality;
      if (p.optimize && p.format !== 'png' && blob.size > src.file.size) {
        for (const q of [80, 70, 60, 50, 42]) {
          blob = await canvasToBlob(work, mime, q / 100);
          usedQ = q;
          if (blob.size <= src.file.size) break;
        }
      }
      if (abortRef.current) throw new Error('cancelled');
      if (resultRef.current) URL.revokeObjectURL(resultRef.current);
      const url = URL.createObjectURL(blob);
      resultRef.current = url;

      const tc = document.createElement('canvas');
      const ts = 120 / Math.max(tw, th);
      tc.width = Math.max(1, Math.round(tw * ts));
      tc.height = Math.max(1, Math.round(th * ts));
      tc.getContext('2d')?.drawImage(work, 0, 0, tc.width, tc.height);

      const shaderName = p.doRestore ? engineSpec(p.shader).name : null;
      setHistory((h) => [{
        id: `${Date.now()}`, name: src.file.name,
        thumb: tc.toDataURL('image/jpeg', 0.6), params: { ...p, quality: usedQ },
        srcBytes: src.file.size, outBytes: blob.size, w: tw, h: th,
        kind: 'image' as MediaKind, shader: shaderName, codec: null,
      }, ...h].slice(0, 10));

      if (timerRef.current) window.clearInterval(timerRef.current);
      setJob({
        status: 'done', stage: 'encode', progress: 100,
        elapsed: performance.now() - started, error: null,
        notice: usedQ !== p.quality ? `Size gate stepped quality to ${usedQ}.` : null,
        shaderUsed: shaderName, exact: out ? out.exact : false, codec: null, path: null,
        outW: tw, outH: th, bytes: blob.size, url, kind: 'image',
        frames: 1, total: 1, renderFps: 0,
      });
      sfx.success();
      toast(`Restored ${tw}×${th} · ${formatBytes(blob.size)}`, 'ok');
    } catch (e) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      const cancelled = e instanceof Error && e.message === 'cancelled';
      setJob((j) => ({
        ...j, status: cancelled ? 'idle' : 'error', stage: '', progress: 0,
        error: cancelled ? null : e instanceof Error ? e.message : 'Processing failed',
      }));
      if (cancelled) toast('Run cancelled.', 'info');
      else { sfx.fail(); toast('Processing failed — see the run report.', 'warn'); }
    }
  }, [job.status, render, sfx, toast]);

  const runProcess = useCallback(() => {
    const s = sourceRef.current;
    if (!s) return;
    if (s.kind === 'video') void runVideo(); else void runImage();
  }, [runVideo, runImage]);

  const cancelRun = useCallback(() => {
    abortRef.current = true;
    const v = videoRef.current;
    if (v) { v.pause(); setPlaying(false); }
    try { recRef.current?.stop(); } catch { /* ignore */ }
    if (liveRaf.current) cancelAnimationFrame(liveRaf.current);
  }, []);

  const saveFrame = useCallback(async () => {
    const src = sourceRef.current;
    const v = videoRef.current;
    if (!src || src.kind !== 'video' || !v) return;
    v.pause();
    setPlaying(false);
    const p = paramsRef.current;
    try {
      const cap = Math.min(p.maxSide, 3840);
      const s = Math.min(1, cap / Math.max(src.width * 2, src.height * 2));
      const tw = even(src.width * 2 * s);
      const th = even(src.height * 2 * s);
      const c = workRef.current ?? document.createElement('canvas');
      workRef.current = c;
      c.width = tw;
      c.height = th;
      const cx = c.getContext('2d');
      if (!cx) throw new Error('Canvas unavailable.');
      const out = render(v, src.width, src.height, tw, th, Math.floor(v.currentTime * 60));
      if (out) { cx.clearRect(0, 0, tw, th); cx.drawImage(out.canvas, 0, 0, tw, th); }
      const blob = await canvasToBlob(c, 'image/png', 1);
      if (resultRef.current) URL.revokeObjectURL(resultRef.current);
      const url = URL.createObjectURL(blob);
      resultRef.current = url;
      const name = p.doRestore ? engineSpec(p.shader).name : 'canvas resample';
      setJob((j) => ({
        ...j, status: 'done', stage: 'encode', progress: 100, kind: 'image', url,
        bytes: blob.size, outW: tw, outH: th, codec: null, path: null,
        shaderUsed: p.doRestore ? name : null, exact: out ? out.exact : false,
        notice: `Frame at ${formatTime(v.currentTime)} restored with ${name} at ${tw}×${th}.`,
      }));
      sfx.success();
      toast(`Frame saved · ${tw}×${th}`, 'ok');
    } catch { sfx.fail(); toast('Frame grab failed.', 'warn'); }
  }, [render, sfx, toast]);

  const exportResult = useCallback(() => {
    if (!job.url) { toast('Run the pipeline first to produce an export.', 'warn'); return; }
    const src = sourceRef.current;
    const a = document.createElement('a');
    a.href = job.url;
    const base = (src?.file.name || 'media').replace(/\.[^.]+$/, '');
    a.download = job.kind === 'video'
      ? `${base}_rx_${job.codec ?? 'av1'}_${job.path ?? 'live'}_${job.outW}x${job.outH}.webm`
      : `${base}_rx_${job.outW}x${job.outH}.${params.format === 'jpeg' ? 'jpg' : params.format}`;
    a.click();
    sfx.select();
    toast('Export saved to your downloads.', 'ok');
  }, [job, params.format, sfx, toast]);

  const ffmpegCommand = useMemo(() => {
    const src = sourceRef.current;
    const dn = (params.denoise / 100) * 3;
    const parts: string[] = [];
    if (params.denoise > 0) {
      parts.push(`hqdn3d=${dn.toFixed(2)}:${dn.toFixed(2)}:${(dn * 1.8).toFixed(2)}:${(dn * 1.8).toFixed(2)}`);
    }
    if (params.deband > 0) parts.push(`gradfun=${(0.6 + (params.deband / 100) * 1.6).toFixed(2)}:8`);
    if (params.contrast !== 0 || params.saturation !== 0) {
      parts.push(`eq=contrast=${(1 + params.contrast / 100).toFixed(3)}:saturation=${(1 + params.saturation / 100).toFixed(3)}`);
    }
    const inChain = !(params.doRestore && params.shader === 'fsr');
    if (inChain && params.sharpen > 0) parts.push(`cas=${((params.sharpen / 100) * 0.8).toFixed(2)}`);
    if (params.grain > 0) parts.push(`noise=alls=${Math.round((params.grain / 100) * 14)}:allf=t`);
    const up = params.shader === 'robidoux' ? 'ewa_robidoux'
      : params.shader === 'robidouxsharp' ? 'ewa_robidouxsharp' : 'ewa_lanczossharp';
    if (src?.kind === 'video') {
      const t = targetDims(src, params);
      parts.unshift(params.doRestore
        ? `libplacebo=w=${t.w}:h=${t.h}:upscaler=${up}:antiringing=${(params.antiring / 100).toFixed(2)}`
        : `scale=${t.w}:${t.h}:flags=lanczos+accurate_rnd`);
      parts.push(`fps=${params.fps}`);
    } else if (params.doRestore) {
      parts.unshift(`libplacebo=w=iw*${params.scale}:h=ih*${params.scale}:upscaler=${up}:antiringing=${(params.antiring / 100).toFixed(2)}`);
    } else if (params.scale !== 1) {
      parts.unshift(`scale=iw*${params.scale}:ih*${params.scale}:flags=lanczos+accurate_rnd`);
    }
    const vf = parts.filter(Boolean).join(',') || 'null';
    if (src?.kind !== 'video') return `-vf "${vf}"`;
    const trim = trimOut > trimIn ? `-ss ${trimIn.toFixed(2)} -to ${trimOut.toFixed(2)} ` : '';
    const audio = params.audio ? '-c:a libopus -b:a 96k -ac 2 -ar 48000' : '-an';
    const preset = params.qualityMode === 'speed' ? 10 : params.qualityMode === 'performance' ? 4 : 7;
    const video = params.codec === 'av1'
      ? `-c:v libsvtav1 -preset ${preset} -crf 30 -svtav1-params lp=4:tune=0`
      : `-c:v libvpx-vp9 -crf 30 -b:v 0 -row-mt 1 -deadline good -cpu-used 2`;
    return `ffmpeg ${trim}-i input.mp4 -vf "${vf}" ${video} ${audio} output.webm`;
  }, [params, source, trimIn, trimOut]);

  const copyChain = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(ffmpegCommand);
      sfx.select();
      toast('FFmpeg command copied.', 'ok');
    } catch { toast('Clipboard blocked — select the text manually.', 'warn'); }
  }, [ffmpegCommand, sfx, toast]);

  const randomize = useCallback(() => {
    const r = (a: number, b: number) => Math.round(a + Math.random() * (b - a));
    const pick = SHADERS[Math.floor(Math.random() * SHADERS.length)].id as ShaderId;
    patch({
      shader: pick, antiring: r(45, 95), denoise: r(0, 55), deband: r(4, 44),
      contrast: r(-8, 14), saturation: r(-12, 18), sharpen: r(10, 60),
      grain: Math.random() > 0.7 ? r(6, 24) : 0,
    });
    sfx.tick();
    toast(`Randomised · ${engineSpec(pick).name}`, 'info');
  }, [patch, sfx, toast]);

  const resetParams = useCallback(() => {
    setParams((p) => ({
      ...DEFAULTS, codec: p.codec, format: p.format, decodeLanes: p.decodeLanes,
    }));
    sfx.tick();
    toast('Reset to fast defaults.', 'info');
  }, [sfx, toast]);

  const savePreset = useCallback(() => {
    const name = presetName.trim();
    if (!name) { toast('Give the preset a name first.', 'warn'); sfx.fail(); return; }
    const p = paramsRef.current;
    setUserPresets((u) => [{ id: `${Date.now()}`, name, patch: { ...p } }, ...u].slice(0, 12));
    setPresetName('');
    setSavingPreset(false);
    sfx.success();
    toast(`Preset saved · ${name}`, 'ok');
  }, [presetName, sfx, toast]);

  const signOut = useCallback(() => {
    cancelRun();
    teardown();
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem('token');
    localStorage.removeItem('tier');
    setSession(null);
    setSource(null);
    sfx.select();
  }, [sfx, cancelRun, teardown]);

  const doInstall = useCallback(() => {
    if (installEvt) { installEvt.prompt(); sfx.select(); }
    else toast('Use your browser menu → Install ReaganXS.', 'info');
  }, [installEvt, sfx, toast]);

  const pickEngine = useCallback((id: EngineId) => {
    const spec = engineSpec(id);
    if (!spec.live) {
      setSlotNote(id);
      sfx.fail();
      toast(`${spec.name} is a reserved neural slot — weights not shipped. ${engineSpec(paramsRef.current.shader).name} is running.`, 'warn');
      return;
    }
    setSlotNote(null);
    patch({ shader: id as ShaderId, doRestore: true });
    sfx.select();
  }, [patch, sfx, toast]);

  useEffect(() => {
    if (!session) return;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const isVid = sourceRef.current?.kind === 'video';
      if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); inputRef.current?.click(); }
      else if (mod && e.key === 'Enter') { e.preventDefault(); runProcess(); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); exportResult(); }
      else if (mod && e.key.toLowerCase() === 'r') { e.preventDefault(); resetParams(); }
      else if (e.key === 'Escape') {
        if (helpOpen) setHelpOpen(false);
        else if (job.status === 'running') cancelRun();
      }
      else if (!typing && e.key === ' ') {
        e.preventDefault();
        if (isVid) togglePlay(); else setHolding(true);
      }
      else if (!typing && isVid && e.key === 'ArrowLeft') { e.preventDefault(); stepFrame(-1); }
      else if (!typing && isVid && e.key === 'ArrowRight') { e.preventDefault(); stepFrame(1); }
      else if (!typing && isVid && e.key.toLowerCase() === 'i') {
        setTrimIn(clamp(videoRef.current?.currentTime ?? 0, 0, trimOut - 0.1));
        sfx.tick();
      }
      else if (!typing && isVid && e.key.toLowerCase() === 'o' && !mod) {
        setTrimOut(clamp(videoRef.current?.currentTime ?? 0, trimIn + 0.1, sourceRef.current?.duration ?? 0));
        sfx.tick();
      }
      else if (!typing && !mod && ['1', '2', '3'].includes(e.key)) {
        pickEngine(SHADERS[Number(e.key) - 1].id);
      }
      else if (!typing && !mod && ['q', 'w', 'e'].includes(e.key.toLowerCase())) {
        const m = (['speed', 'balanced', 'performance'] as QualityMode[])[['q', 'w', 'e'].indexOf(e.key.toLowerCase())];
        patch({ qualityMode: m, ...MODE_PATCH[m] });
        sfx.tick();
      }
      else if (!typing && !mod && e.key.toLowerCase() === 'b') {
        patch({ doRestore: !paramsRef.current.doRestore });
        sfx.select();
      }
      else if (!typing && e.key === '?') setHelpOpen((v) => !v);
    };
    const onUp = (e: KeyboardEvent) => { if (e.key === ' ') setHolding(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
    };
  }, [session, runProcess, exportResult, resetParams, cancelRun, job.status, helpOpen, patch, pickEngine, sfx, togglePlay, stepFrame, trimIn, trimOut]);

  const onSplitDown = (e: RPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    splitDrag.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onStageMove = (e: RPointerEvent<HTMLDivElement>) => {
    const r = stageRef.current?.getBoundingClientRect();
    if (!r) return;
    if (splitDrag.current) {
      setView((v) => ({ ...v, split: clamp(((e.clientX - r.left) / r.width) * 100, 2, 98) }));
    } else if (panDrag.current) {
      const d = panDrag.current;
      setView((v) => ({ ...v, panX: d.px + (e.clientX - d.x), panY: d.py + (e.clientY - d.y) }));
    }
  };
  const onStageUp = () => { splitDrag.current = false; panDrag.current = null; };
  const onStageDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (view.zoom <= 1) return;
    panDrag.current = { x: e.clientX, y: e.clientY, px: view.panX, py: view.panY };
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setView((v) => ({ ...v, zoom: clamp(v.zoom * (e.deltaY > 0 ? 0.9 : 1.1), 0.4, 6) }));
  };

  const timeFromX = useCallback((cx: number) => {
    const r = timelineRef.current?.getBoundingClientRect();
    const dur = sourceRef.current?.duration ?? 0;
    if (!r || dur <= 0) return 0;
    return clamp(((cx - r.left) / r.width) * dur, 0, dur);
  }, []);
  const onTlDown = (e: RPointerEvent<HTMLDivElement>) => {
    scrubDrag.current = 'play';
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    seekTo(timeFromX(e.clientX));
  };
  const onTlMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!scrubDrag.current) return;
    const t = timeFromX(e.clientX);
    if (scrubDrag.current === 'play') seekTo(t);
    else if (scrubDrag.current === 'in') setTrimIn(clamp(t, 0, trimOut - 0.1));
    else setTrimOut(clamp(t, trimIn + 0.1, sourceRef.current?.duration ?? 0));
  };
  const onTlUp = () => { scrubDrag.current = null; };

  const duration = source?.duration ?? 0;
  const pctOf = (t: number) => (duration > 0 ? clamp((t / duration) * 100, 0, 100) : 0);
  const outDims = source ? targetDims(source, params) : { w: 0, h: 0 };
  const span = Math.max(0, trimOut - trimIn);
  const bps = params.bitrate * 1000000;
  const estBytes = (bps / 8 + (params.audio ? 12000 : 0)) * (span / params.speed);
  const totalFrames = Math.max(1, Math.round((span / params.speed) * params.fps));
  const delta = job.bytes && source ? ((job.bytes - source.file.size) / source.file.size) * 100 : 0;
  const pixelGain = source && job.outW ? (job.outW * job.outH) / (source.width * source.height) : 0;
  const isVideo = source?.kind === 'video';
  const busy = job.status === 'running';
  const encoderReady = !!(caps.av1 || caps.vp9 || caps.webcodecs);
  const budgetMs = 1000 / params.fps;
  const overBudget = stats.msPerFrame > budgetMs;
  const slotSpec = slotNote ? engineSpec(slotNote) : null;

  if (!booted) {
    return (
      <div className="rx-root grid h-full w-full place-items-center bg-[#120d0a] text-[#c9b3a3]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#f97316] border-t-transparent" />
          <p className="font-mono text-[11px] tracking-widest">INITIALISING STUDIO…</p>
        </div>
        <StyleBlock />
      </div>
    );
  }

  if (!session) {
    return (
      <>
        <StyleBlock />
        <LockScreen
          onSession={(s) => { setSession(s); toast(`Welcome, ${s.email}`, 'ok'); }}
          sfx={sfx} muted={muted} onMute={() => setMuted((m) => !m)}
          installEvt={installEvt} onInstall={doInstall} standalone={standalone} caps={caps}
        />
      </>
    );
  }

  const showLeft = wide || pane === 'engines';
  const showStage = wide || pane === 'stage';
  const showRight = wide || pane === 'controls';

  return (
    <div className="rx-root relative flex h-full w-full flex-col overflow-hidden bg-[#120d0a] text-[#f7ece4]">
      <StyleBlock />
      <div className="pointer-events-none absolute inset-0 opacity-70" style={{
        background: 'radial-gradient(900px 460px at 8% -10%, rgba(249,115,22,.14), transparent 60%), radial-gradient(760px 420px at 96% 4%, rgba(192,132,252,.13), transparent 60%), radial-gradient(680px 480px at 50% 118%, rgba(34,211,238,.08), transparent 62%)',
      }} />

      <header className="relative z-30 flex h-11 shrink-0 items-center gap-2.5 border-b border-white/[.08] bg-[#160f0b]/85 px-3 backdrop-blur-xl">
        <div className="flex gap-1.5">
          <button type="button" onClick={signOut} aria-label="Sign out of Studio"
            className="h-2.5 w-2.5 rounded-full bg-[#fb7185]/85 transition hover:brightness-125" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#a3e635]/70" />
        </div>
        <div className="ml-1.5 flex items-center gap-2">
          <div className="grid h-6 w-6 place-items-center rounded-md bg-gradient-to-br from-[#f97316] to-[#e879f9] text-black">
            <IBolt size={13} />
          </div>
          <span className="text-[12.5px] font-semibold tracking-tight">
            Reagan<span className="text-[#c084fc]">XS</span>
            <span className="ml-1.5 font-normal text-[#8d7566]">Studio</span>
          </span>
        </div>
        <div className="ml-1 hidden items-center gap-1.5 sm:flex">
          <Chip tone={params.doRestore ? (stats.accelerated ? 'lime' : 'amber') : 'neutral'}>
            <ILayers size={10} /> {params.doRestore ? active.name.toUpperCase() : 'BYPASS'}
          </Chip>
          <Chip tone={stats.accelerated ? 'cyan' : 'neutral'}>
            <IChip size={10} /> {stats.passes} PASS
          </Chip>
          <Chip tone={params.exportMode === 'offline' ? 'violet' : 'amber'}>
            <IClock size={10} /> {params.exportMode === 'offline' ? 'EXACT' : 'LIVE'}
          </Chip>
        </div>

        {!wide ? (
          <div className="mx-auto flex rounded-lg border border-white/10 bg-white/[.03] p-0.5">
            {(['engines', 'stage', 'controls'] as const).map((p) => (
              <button key={p} type="button" onClick={() => { setPane(p); sfx.tick(); }}
                className={`rounded-md px-2.5 py-1 text-[10.5px] font-medium capitalize transition ${pane === p ? 'bg-[#f97316]/20 text-[#fdba74]' : 'text-[#8d7566]'}`}>
                {p}
              </button>
            ))}
          </div>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5">
          {installEvt && !standalone ? (
            <button type="button" onClick={doInstall}
              className="hidden items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-2.5 py-1 text-[11px] text-[#d8b4fe] transition hover:bg-[#c084fc]/20 sm:flex">
              <IInstall size={13} /> Install
            </button>
          ) : null}
          <button type="button" onClick={() => setHelpOpen(true)}
            className="rounded-lg border border-white/10 bg-white/[.03] px-2 py-1 font-mono text-[11px] text-[#8d7566] transition hover:text-[#c9b3a3]"
            aria-label="Keyboard shortcuts">?</button>
          <button type="button" onClick={() => { setMuted((m) => !m); if (muted) sfx.select(); }}
            aria-label={muted ? 'Unmute interface sound' : 'Mute interface sound'}
            className={`rounded-lg border p-1.5 transition ${muted ? 'border-white/10 bg-white/[.03] text-[#8d7566] hover:text-[#c9b3a3]' : 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#67e8f9]'}`}>
            {muted ? <IMute size={14} /> : <ISound size={14} />}
          </button>
          <button type="button" onClick={signOut} aria-label="Sign out"
            className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:border-[#fb7185]/40 hover:text-[#fda4af]">
            <IOut size={14} />
          </button>
        </div>
      </header>

      <div className="relative z-10 flex min-h-0 flex-1">
        {showLeft ? (
          <aside className="rx-scroll flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-r border-white/[.06] p-3 lg:w-[276px]">
            <Panel title="Restoration engine" icon={<ILayers size={13} />}
              right={<span className="font-mono text-[10px] text-[#6d5a4e]">1–3</span>}>
              <div className="space-y-1.5">
                {ENGINES.map((m, i) => {
                  const on = m.live && params.shader === m.id && params.doRestore;
                  const soon = !m.live;
                  return (
                    <button key={m.id} type="button" onClick={() => pickEngine(m.id)}
                      className="w-full rounded-xl border p-2.5 text-left transition"
                      style={soon
                        ? { borderColor: 'rgba(255,255,255,.08)', background: 'rgba(255,255,255,.015)', borderStyle: 'dashed' }
                        : on
                          ? { borderColor: `${m.accent}80`, background: `linear-gradient(100deg, ${m.accent}1c, rgba(192,132,252,.06))` }
                          : { borderColor: 'rgba(255,255,255,.07)', background: 'rgba(255,255,255,.02)' }}>
                      <div className="flex items-center gap-2">
                        <span className="grid h-4 w-4 shrink-0 place-items-center rounded font-mono text-[9px]"
                          style={on ? { background: m.accent, color: '#150f0b' }
                            : { background: 'rgba(255,255,255,.07)', color: soon ? '#5c4b41' : '#8d7566' }}>
                          {soon ? '·' : i + 1}
                        </span>
                        <span className={`truncate text-[12px] font-medium ${soon ? 'text-[#8d7566]' : 'text-[#f7ece4]'}`}>{m.name}</span>
                        {soon ? (
                          <span className="ml-auto shrink-0 rounded border border-[#fbbf24]/35 bg-[#fbbf24]/10 px-1.5 py-[1px] font-mono text-[8.5px] tracking-wider text-[#fcd34d]">SOON</span>
                        ) : on ? (
                          <span className="ml-auto shrink-0 font-mono text-[9px]" style={{ color: m.accent }}>ACTIVE</span>
                        ) : null}
                      </div>
                      <p className="mt-1 pl-6 text-[10px] text-[#8d7566]">{m.family}</p>
                      {on || slotNote === m.id ? (
                        <div className="mt-2 space-y-1.5 pl-6">
                          <p className="text-[10px] leading-snug text-[#c9b3a3]">{m.detail}</p>
                          <Meter value={m.speed} accent="#22d3ee" label="speed" muted={soon} />
                          <Meter value={m.quality} accent="#e879f9" label="detail" muted={soon} />
                        </div>
                      ) : (
                        <p className="mt-1 pl-6 text-[10px] leading-snug text-[#6d5a4e]">{m.note}</p>
                      )}
                    </button>
                  );
                })}
                {slotSpec ? (
                  <p className="rounded-lg border border-[#fbbf24]/30 bg-[#fbbf24]/[.08] px-2.5 py-2 text-[10px] leading-snug text-[#fcd34d]">
                    {slotSpec.name} holds a neural slot. No weights ship in this build, so the three GPU kernels carry all restoration today.
                  </p>
                ) : null}
              </div>
            </Panel>

            <Panel title="Pipeline" icon={<IChip size={13} />}>
              <div className="space-y-2.5">
                {[
                  ['WebGL2 kernels', stats.accelerated ? 'compiled' : 'CPU fallback', stats.accelerated],
                  ['Fused passes', stats.passes ? String(stats.passes) : '—', stats.passes > 0 && stats.passes <= 2],
                  ['Decode lanes', isVideo ? String(params.decodeLanes) : '—', isVideo && params.decodeLanes > 1],
                  ['WebCodecs', caps.webcodecs ? 'available' : 'absent', caps.webcodecs],
                  ['AV1 recorder', caps.av1 ?? 'absent', !!caps.av1],
                  ['VP8 / H.264', 'blocked', false],
                ].map(([k, v, good]) => (
                  <div key={String(k)} className="flex items-center justify-between text-[11px]">
                    <span className="text-[#c9b3a3]">{k}</span>
                    <span className="font-mono text-[10px]"
                      style={{ color: good ? '#a3e635' : k === 'VP8 / H.264' ? '#fb7185' : '#fbbf24' }}>
                      {v}
                    </span>
                  </div>
                ))}
                <div className="h-px bg-white/[.07]" />
                <p className="truncate font-mono text-[10.5px] text-[#c9b3a3]" title={hw.gpu}>{hw.gpu}</p>
                <Meter value={(hw.cores / 16) * 100} accent="#f97316" label="cores" />
                <Meter value={(hw.memory / 16) * 100} accent="#c084fc" label="memory" />
                <Meter value={clamp((1 - stats.msPerFrame / budgetMs) * 100, 0, 100)}
                  accent={overBudget ? '#fbbf24' : '#a3e635'} label="headroom" />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <Chip tone={overBudget ? 'amber' : 'lime'}>{stats.msPerFrame.toFixed(1)} ms/f</Chip>
                  {isVideo ? <Chip tone="neutral">seek {stats.seekMs.toFixed(0)} ms</Chip> : null}
                  {stats.shed > 0 ? <Chip tone="amber">shed {stats.shed}</Chip> : null}
                </div>
                <Slider label="Decode lanes" value={params.decodeLanes} min={1} max={4} accent="#22d3ee"
                  disabled={!isVideo}
                  onChange={(v) => patch({ decodeLanes: v })} onCommit={() => sfx.tick()}
                  hint="Video elements seeking in parallel. Applies to the next clip you load." />
                {stats.shed > 0 ? (
                  <p className="rounded-lg border border-[#fbbf24]/30 bg-[#fbbf24]/[.08] px-2 py-1.5 text-[10px] leading-snug text-[#fcd34d]">
                    Governor shed {stats.shed} optional pass{stats.shed > 1 ? 'es' : ''} to hold the {budgetMs.toFixed(0)} ms budget. Resolution untouched.
                  </p>
                ) : null}
              </div>
            </Panel>

            <Panel title="Look presets" icon={<IWave size={13} />}
              right={
                <button type="button" onClick={() => { setSavingPreset((s) => !s); sfx.tick(); }}
                  className="rounded p-1 text-[#8d7566] transition hover:text-[#a3e635]" aria-label="Save current setup">
                  <ISave size={13} />
                </button>
              }>
              <div className="space-y-2.5">
                {savingPreset ? (
                  <div className="flex gap-1.5">
                    <input value={presetName} onChange={(e) => setPresetName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') savePreset(); }}
                      placeholder="Name this setup…" maxLength={28}
                      className="min-w-0 flex-1 rounded-lg border border-white/12 bg-[#120d0a] px-2.5 py-1.5 text-[11px] outline-none focus:border-[#a3e635]/50" />
                    <button type="button" onClick={savePreset}
                      className="shrink-0 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#22d3ee] px-2.5 text-[11px] font-semibold text-black">Save</button>
                  </div>
                ) : null}
                <div className="grid grid-cols-2 gap-1.5">
                  {LOOKS.map((p) => (
                    <button key={p.id} type="button" title={p.hint}
                      onClick={() => { patch(p.patch); sfx.tick(); toast(`Preset · ${p.name}`, 'info'); }}
                      className="rounded-lg border border-white/[.07] bg-white/[.02] px-2 py-2 text-left text-[10.5px] font-medium text-[#c9b3a3] transition hover:border-[#c084fc]/40 hover:bg-[#c084fc]/[.08] hover:text-[#f7ece4]">
                      {p.name}
                    </button>
                  ))}
                </div>
                {userPresets.length ? (
                  <>
                    <div className="h-px bg-white/[.07]" />
                    <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#8d7566]">Yours</p>
                    <div className="space-y-1.5">
                      {userPresets.map((u) => (
                        <div key={u.id} className="group flex items-center gap-1.5">
                          <button type="button"
                            onClick={() => { patch(u.patch); sfx.select(); toast(`Preset · ${u.name}`, 'info'); }}
                            className="min-w-0 flex-1 truncate rounded-lg border border-[#a3e635]/25 bg-[#a3e635]/[.06] px-2 py-1.5 text-left text-[10.5px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/12">
                            {u.name}
                          </button>
                          <button type="button"
                            onClick={() => { setUserPresets((a) => a.filter((x) => x.id !== u.id)); sfx.tick(); }}
                            className="shrink-0 rounded p-1 text-[#6d5a4e] opacity-0 transition hover:text-[#fda4af] group-hover:opacity-100"
                            aria-label={`Delete preset ${u.name}`}>
                            <ITrash size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
            </Panel>

            <Panel title="Library" icon={<IFolder size={13} />}
              right={history.length ? (
                <button type="button" onClick={() => { setHistory([]); sfx.tick(); toast('Library cleared.', 'info'); }}
                  className="rounded p-1 text-[#6d5a4e] transition hover:text-[#fda4af]" aria-label="Clear library">
                  <ITrash size={12} />
                </button>
              ) : null}>
              {history.length === 0 ? (
                <p className="text-[10.5px] leading-snug text-[#6d5a4e]">Completed runs land here with their full settings. Nothing yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {history.map((h) => (
                    <div key={h.id} className="group flex items-center gap-2 rounded-lg border border-white/[.06] bg-white/[.02] p-1.5">
                      <img src={h.thumb} alt="" className="h-9 w-9 shrink-0 rounded object-cover ring-1 ring-white/10" />
                      <button type="button"
                        onClick={() => {
                          setParams({ ...h.params, shader: isShaderId(h.params.shader) ? h.params.shader : DEFAULT_SHADER });
                          sfx.select();
                          toast(`Recalled ${h.name}`, 'info');
                        }}
                        className="min-w-0 flex-1 text-left">
                        <p className="flex items-center gap-1 truncate text-[10.5px] font-medium text-[#c9b3a3]">
                          {h.kind === 'video' ? <IFilm size={10} /> : <IImage size={10} />}
                          <span className="truncate">{h.name}</span>
                        </p>
                        <p className="truncate font-mono text-[9.5px] text-[#6d5a4e]">
                          {h.shader ? `${h.shader} · ` : ''}{h.w}×{h.h} · {formatBytes(h.outBytes)}
                        </p>
                      </button>
                      <button type="button" onClick={() => { setHistory((a) => a.filter((x) => x.id !== h.id)); sfx.tick(); }}
                        className="rounded p-1 text-[#6d5a4e] opacity-0 transition hover:text-[#fda4af] group-hover:opacity-100"
                        aria-label={`Remove ${h.name}`}>
                        <IClose size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </aside>
        ) : null}

        {showStage ? (
          <main className="flex min-w-0 flex-1 flex-col">
            <div className="rx-scroll flex h-11 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/[.06] bg-[#1a120d]/60 px-3">
              <button type="button" onClick={() => inputRef.current?.click()}
                className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-[11px] text-[#c9b3a3] transition hover:border-[#f97316]/40 hover:text-[#fdba74]">
                <IFolder size={13} /> Open
              </button>
              <button type="button" onClick={() => void loadChart()}
                className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-[11px] text-[#c9b3a3] transition hover:border-[#22d3ee]/40 hover:text-[#67e8f9] sm:flex">
                <IGrid size={13} /> Test chart
              </button>
              <span className="mx-1 h-5 w-px shrink-0 bg-white/10" />
              <Toggle label="Split" on={view.split > 2 && view.split < 98} icon={<ISplit size={12} />}
                onClick={() => { setView((v) => ({ ...v, split: v.split > 2 && v.split < 98 ? 100 : 50 })); sfx.tick(); }} />
              <Toggle label="Grid" on={view.grid} icon={<IGrid size={12} />}
                onClick={() => { setView((v) => ({ ...v, grid: !v.grid })); sfx.tick(); }} />
              <Toggle label="Checker" on={view.checker} icon={<ICheck size={12} />}
                onClick={() => { setView((v) => ({ ...v, checker: !v.checker })); sfx.tick(); }} />
              <span className="mx-1 hidden h-5 w-px shrink-0 bg-white/10 sm:block" />
              <div className="hidden shrink-0 items-center gap-1 sm:flex">
                <button type="button" aria-label="Zoom out"
                  onClick={() => setView((v) => ({ ...v, zoom: clamp(v.zoom * 0.85, 0.4, 6) }))}
                  className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:text-[#c9b3a3]">
                  <IZout size={13} />
                </button>
                <span className="w-11 text-center font-mono text-[10.5px] text-[#c9b3a3]">{Math.round(view.zoom * 100)}%</span>
                <button type="button" aria-label="Zoom in"
                  onClick={() => setView((v) => ({ ...v, zoom: clamp(v.zoom * 1.15, 0.4, 6) }))}
                  className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:text-[#c9b3a3]">
                  <IZin size={13} />
                </button>
                <button type="button" aria-label="Fit to view"
                  onClick={() => { setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0 })); sfx.tick(); }}
                  className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:text-[#c9b3a3]">
                  <IFit size={13} />
                </button>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-1.5 pl-2">
                {isVideo ? (
                  <button type="button" onClick={() => void saveFrame()} disabled={busy}
                    className="hidden items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-3 py-1.5 text-[11px] font-medium text-[#d8b4fe] transition hover:bg-[#c084fc]/20 disabled:opacity-35 md:flex">
                    <IImage size={12} /> Save frame
                  </button>
                ) : null}
                {busy ? (
                  <button type="button" onClick={cancelRun}
                    className="flex items-center gap-1.5 rounded-lg border border-[#fb7185]/45 bg-[#fb7185]/12 px-3 py-1.5 text-[11px] font-medium text-[#fda4af] transition hover:bg-[#fb7185]/20">
                    <IClose size={12} /> Cancel
                  </button>
                ) : (
                  <button type="button" onClick={runProcess} disabled={!source || (isVideo && !encoderReady)}
                    className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] px-3.5 py-1.5 text-[11.5px] font-semibold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35">
                    <IPlay size={12} /> {isVideo ? `Export ${params.codec.toUpperCase()}` : 'Restore'}
                  </button>
                )}
                <button type="button" onClick={exportResult} disabled={!job.url}
                  className="flex items-center gap-1.5 rounded-lg border border-[#a3e635]/40 bg-[#a3e635]/10 px-3 py-1.5 text-[11px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/20 disabled:cursor-not-allowed disabled:opacity-30">
                  <IDown size={12} /> Save
                </button>
              </div>
            </div>

            <div ref={stageRef}
              onPointerMove={onStageMove} onPointerUp={onStageUp} onPointerLeave={onStageUp}
              onPointerDown={onStageDown} onWheel={onWheel}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void loadFile(f);
              }}
              className={`rx-stage relative min-h-0 flex-1 overflow-hidden ${view.checker ? 'rx-checker' : ''} ${dragOver ? 'ring-2 ring-inset ring-[#f97316]' : ''} ${view.zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}>
              {!source ? (
                <div className="absolute inset-0 grid place-items-center p-6">
                  <div className="relative w-full max-w-lg text-center">
                    <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-64 w-64 -translate-x-1/2 -translate-y-1/2">
                      {[0, 1, 2].map((i) => (
                        <span key={i} className="rx-ring absolute inset-0 rounded-full border border-[#f97316]/25"
                          style={{ animationDelay: `${i * 1.1}s` }} />
                      ))}
                    </div>
                    <div className="mx-auto mb-5 flex items-center justify-center gap-3">
                      <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#f97316]/20 to-[#c084fc]/20 text-[#fdba74]">
                        <IFilm size={26} />
                      </div>
                      <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#22d3ee]/15 to-[#a3e635]/15 text-[#67e8f9]">
                        <IImage size={26} />
                      </div>
                    </div>
                    <h2 className="text-[19px] font-semibold tracking-tight">Drop a clip or a frame</h2>
                    <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-[#8d7566]">
                      Defaults are tuned for speed: FSR in two fused GPU passes, no denoise, no grain,
                      three decode lanes seeking ahead. Raise anything you like — the pipeline sheds
                      optional passes before it ever touches resolution.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <button type="button" onClick={() => inputRef.current?.click()}
                        className="rounded-xl bg-gradient-to-r from-[#f97316] to-[#e879f9] px-4 py-2.5 text-[12.5px] font-semibold text-black transition hover:brightness-110">
                        Choose media
                      </button>
                      <button type="button" onClick={() => void loadChart()}
                        className="rounded-xl border border-[#22d3ee]/40 bg-[#22d3ee]/[.08] px-4 py-2.5 text-[12.5px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/16">
                        Load test chart
                      </button>
                    </div>
                    <p className="mt-4 font-mono text-[10px] tracking-wider text-[#6d5a4e]">
                      ⌘O OPEN · ⌘↵ EXPORT · SPACE PLAY · 1 2 3 KERNEL
                    </p>
                  </div>
                </div>
              ) : (
                <div className="absolute inset-0 grid place-items-center p-4">
                  <div className="relative max-h-full max-w-full" style={{
                    transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`,
                    transition: panDrag.current ? 'none' : 'transform .18s cubic-bezier(.2,.8,.3,1)',
                    aspectRatio: `${source.width} / ${source.height}`,
                    width: `min(100%, calc((100vh - ${isVideo ? 330 : 260}px) * ${source.width / source.height}))`,
                  }}>
                    <canvas ref={beforeRef} className="absolute inset-0 h-full w-full rounded-lg"
                      style={{ imageRendering: view.zoom > 2 ? 'pixelated' : 'auto' }} />
                    <div className="absolute inset-0 overflow-hidden rounded-lg"
                      style={{ clipPath: `inset(0 ${100 - (holding ? 0 : view.split)}% 0 0)` }}>
                      <canvas ref={afterRef} className="absolute inset-0 h-full w-full"
                        style={{ imageRendering: view.zoom > 2 ? 'pixelated' : 'auto' }} />
                    </div>
                    {view.grid ? <div className="rx-grid pointer-events-none absolute inset-0 rounded-lg" /> : null}
                    <div className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-white/15" />
                    {!holding && view.split > 2 && view.split < 98 ? (
                      <div onPointerDown={onSplitDown}
                        className="absolute inset-y-0 z-20 -ml-3 w-6 cursor-ew-resize touch-none"
                        style={{ left: `${view.split}%` }} role="separator" aria-label="Before / after divider">
                        <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gradient-to-b from-[#f97316] via-[#e879f9] to-[#22d3ee]" />
                        <div className="absolute left-1/2 top-1/2 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-[#1a120d]/90 text-[#fdba74] shadow-lg backdrop-blur">
                          <ISplit size={13} />
                        </div>
                      </div>
                    ) : null}
                    <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[9.5px] tracking-wider text-[#c9b3a3] backdrop-blur">
                      SOURCE {source.width}×{source.height}
                    </span>
                    <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[9.5px] tracking-wider text-[#bef264] backdrop-blur">
                      {outDims.w}×{outDims.h} · {params.doRestore ? active.name.toUpperCase() : 'BYPASS'}
                    </span>
                    {busy ? (
                      <>
                        <div className="rx-scan pointer-events-none absolute inset-0 rounded-lg" />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-lg bg-black/72 px-3 py-2 backdrop-blur">
                          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
                            <span className="uppercase tracking-widest text-[#fdba74]">
                              {job.total ? `${job.stage} ${job.frames}/${job.total}` : job.stage}
                            </span>
                            <span className="text-[#c9b3a3]">
                              {Math.round(job.progress)}% · {formatClock(job.elapsed)}
                              {job.codec ? ` · ${job.codec.toUpperCase()}` : ''}
                            </span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] transition-[width] duration-300"
                              style={{ width: `${job.progress}%` }} />
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>
              )}
              {source ? (
                <button type="button"
                  onPointerDown={() => setHolding(true)}
                  onPointerUp={() => setHolding(false)}
                  onPointerLeave={() => setHolding(false)}
                  className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-[#1a120d]/85 px-3.5 py-1.5 text-[10.5px] font-medium text-[#c9b3a3] backdrop-blur transition hover:border-[#f97316]/40 hover:text-[#fdba74]">
                  {holding ? 'Showing source' : isVideo ? 'Hold to compare' : 'Hold to compare · Space'}
                </button>
              ) : null}
            </div>

            {isVideo ? (
              <div className="shrink-0 border-t border-white/[.06] bg-[#1a120d]/70 px-3 py-2.5">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => stepFrame(-1)} aria-label="Previous frame"
                    className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#c9b3a3] transition hover:border-[#22d3ee]/40 hover:text-[#67e8f9]">
                    <IBack size={13} />
                  </button>
                  <button type="button" onClick={togglePlay} disabled={busy} aria-label={playing ? 'Pause' : 'Play'}
                    className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] text-black transition hover:brightness-110 disabled:opacity-40">
                    {playing ? <IPause size={14} /> : <IPlay size={14} />}
                  </button>
                  <button type="button" onClick={() => stepFrame(1)} aria-label="Next frame"
                    className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#c9b3a3] transition hover:border-[#22d3ee]/40 hover:text-[#67e8f9]">
                    <IFwd size={13} />
                  </button>
                  <span className="ml-2 font-mono text-[11px] tabular-nums text-[#f7ece4]">{formatTime(time)}</span>
                  <span className="font-mono text-[10px] text-[#6d5a4e]">/ {formatTime(duration)}</span>
                  <div className="ml-auto flex items-center gap-1.5">
                    <button type="button" onClick={() => { setTrimIn(clamp(time, 0, trimOut - 0.1)); sfx.tick(); }}
                      className="flex items-center gap-1 rounded-lg border border-[#a3e635]/35 bg-[#a3e635]/[.08] px-2 py-1 text-[10px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/16">
                      <IIn size={11} /> In
                    </button>
                    <button type="button" onClick={() => { setTrimOut(clamp(time, trimIn + 0.1, duration)); sfx.tick(); }}
                      className="flex items-center gap-1 rounded-lg border border-[#fb7185]/35 bg-[#fb7185]/[.08] px-2 py-1 text-[10px] font-medium text-[#fda4af] transition hover:bg-[#fb7185]/16">
                      <IOutPt size={11} /> Out
                    </button>
                    <button type="button" onClick={() => { setTrimIn(0); setTrimOut(duration); sfx.tick(); }}
                      className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[.03] px-2 py-1 text-[10px] text-[#8d7566] transition hover:text-[#c9b3a3]">
                      <ICut size={11} /> Full
                    </button>
                    <span className="ml-1 rounded-md border border-[#c084fc]/30 bg-[#c084fc]/[.08] px-2 py-1 font-mono text-[10px] text-[#d8b4fe]">
                      {totalFrames} frames
                    </span>
                  </div>
                </div>
                <div ref={timelineRef}
                  onPointerDown={onTlDown} onPointerMove={onTlMove} onPointerUp={onTlUp} onPointerLeave={onTlUp}
                  className="rx-timeline relative h-11 cursor-pointer touch-none select-none overflow-hidden rounded-lg border border-white/[.08] bg-[#0f0b09]">
                  <div className="pointer-events-none absolute inset-0 flex">
                    {Array.from({ length: 40 }).map((_, i) => (
                      <span key={i} className="h-full flex-1 border-r border-white/[.04]" />
                    ))}
                  </div>
                  <div className="pointer-events-none absolute inset-y-0 bg-[#f97316]/[.10]"
                    style={{ left: `${pctOf(trimIn)}%`, width: `${pctOf(trimOut) - pctOf(trimIn)}%` }} />
                  <div className="pointer-events-none absolute inset-y-0 left-0 bg-black/55" style={{ width: `${pctOf(trimIn)}%` }} />
                  <div className="pointer-events-none absolute inset-y-0 right-0 bg-black/55" style={{ width: `${100 - pctOf(trimOut)}%` }} />
                  <div onPointerDown={(e) => {
                    e.stopPropagation();
                    scrubDrag.current = 'in';
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  }} className="absolute inset-y-0 z-20 -ml-1.5 w-3 cursor-ew-resize" style={{ left: `${pctOf(trimIn)}%` }}>
                    <div className="mx-auto h-full w-[3px] rounded bg-[#a3e635]" />
                  </div>
                  <div onPointerDown={(e) => {
                    e.stopPropagation();
                    scrubDrag.current = 'out';
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  }} className="absolute inset-y-0 z-20 -ml-1.5 w-3 cursor-ew-resize" style={{ left: `${pctOf(trimOut)}%` }}>
                    <div className="mx-auto h-full w-[3px] rounded bg-[#fb7185]" />
                  </div>
                  <div className="pointer-events-none absolute inset-y-0 z-10 -ml-px w-[2px] bg-gradient-to-b from-[#22d3ee] to-[#c084fc]"
                    style={{ left: `${pctOf(time)}%` }}>
                    <span className="absolute -top-0.5 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 bg-[#22d3ee]" />
                  </div>
                  {busy ? (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/10">
                      <div className="h-full bg-gradient-to-r from-[#f97316] to-[#e879f9]" style={{ width: `${job.progress}%` }} />
                    </div>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="flex h-[52px] shrink-0 items-center gap-2 border-t border-white/[.06] bg-[#1a120d]/60 px-3 font-mono text-[10px] text-[#6d5a4e]">
                <span className="uppercase tracking-widest text-[#8d7566]">still pipeline</span>
                <span className="h-3 w-px bg-white/10" />
                <span>{stats.passes || 1} fused pass{stats.passes === 1 ? '' : 'es'}</span>
                <span className="h-3 w-px bg-white/10" />
                <span>{stats.accelerated ? 'GPU' : 'CPU'}</span>
                <span className="ml-auto">
                  {job.status === 'done'
                    ? `${job.outW}×${job.outH} · ${formatBytes(job.bytes)} · ${formatClock(job.elapsed)}`
                    : 'idle'}
                </span>
              </div>
            )}
          </main>
        ) : null}

        {showRight ? (
          <aside className="rx-scroll flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-l border-white/[.06] p-3 lg:w-[330px]">
            <Panel title="Kernel" icon={<ILayers size={13} />}
              right={<Chip tone={params.doRestore ? (stats.accelerated ? 'lime' : 'amber') : 'neutral'}>{params.doRestore ? 'ACTIVE' : 'BYPASS'}</Chip>}>
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" onClick={() => { patch({ doRestore: false }); sfx.select(); }}
                    className="rounded-lg border py-2 text-[11px] font-medium transition"
                    style={!params.doRestore
                      ? { borderColor: 'rgba(163,230,53,.5)', background: 'rgba(163,230,53,.15)', color: '#bef264' }
                      : { borderColor: 'rgba(255,255,255,.1)', color: '#c9b3a3' }}>
                    Compress only
                  </button>
                  <button type="button" onClick={() => { patch({ doRestore: true }); sfx.select(); }}
                    className="rounded-lg border py-2 text-[11px] font-medium transition"
                    style={params.doRestore
                      ? { borderColor: 'rgba(192,132,252,.5)', background: 'rgba(192,132,252,.15)', color: '#d8b4fe' }
                      : { borderColor: 'rgba(255,255,255,.1)', color: '#c9b3a3' }}>
                    Restore
                  </button>
                </div>
                <Segmented label="Kernel · 1 2 3" value={params.shader} accent={active.accent}
                  disabled={!params.doRestore}
                  options={SHADERS.map((s) => ({
                    v: s.id as ShaderId,
                    l: s.id === 'fsr' ? 'FSR' : s.id === 'robidouxsharp' ? 'R.Sharp' : 'Robidoux',
                  }))}
                  onChange={(v) => pickEngine(v)} />
                <p className="text-[10px] leading-snug text-[#6d5a4e]">{active.detail}</p>
                <Slider label="Antiringing" value={params.antiring} min={0} max={100} unit="%" accent="#22d3ee"
                  disabled={!params.doRestore}
                  onChange={(v) => patch({ antiring: v })} onCommit={() => sfx.tick()}
                  hint="Clamps kernel output toward local neighbourhood bounds. Higher removes more ringing." />
                {!isVideo ? (
                  <Segmented label="Upscale factor" value={params.scale}
                    options={[{ v: 1 as const, l: '1×' }, { v: 2 as const, l: '2×' }, { v: 4 as const, l: '4×' }]}
                    onChange={(v) => { patch({ scale: v }); sfx.tick(); }} />
                ) : null}
                <Slider label="Safety cap" value={params.maxSide} min={720} max={isVideo ? 4096 : 8192}
                  step={64} unit="px" accent="#8d7566"
                  onChange={(v) => patch({ maxSide: v })} onCommit={() => sfx.tick()}
                  hint="Hard ceiling on the longest output side. The governor never lowers this." />
              </div>
            </Panel>

            <Panel title="Quality mode" icon={<IBolt size={13} />}>
              <div className="space-y-2">
                <Segmented value={params.qualityMode} accent="#22d3ee"
                  options={[
                    { v: 'speed' as QualityMode, l: 'Speed' },
                    { v: 'balanced' as QualityMode, l: 'Balanced' },
                    { v: 'performance' as QualityMode, l: 'Performance' },
                  ]}
                  onChange={(v) => { patch({ qualityMode: v, ...MODE_PATCH[v] }); sfx.tick(); }} />
                <p className="text-[10px] leading-snug text-[#6d5a4e]">
                  Balanced is the fast default: FSR, no denoise, no grain, offline. Speed switches to live
                  capture at 24 fps. Performance raises resolution and turns the full chain on.
                </p>
              </div>
            </Panel>

            {isVideo ? (
              <Panel title="Video output" icon={<IFilm size={13} />}
                right={<Chip tone={params.exportMode === 'offline' ? 'lime' : 'amber'}>{params.exportMode === 'offline' ? 'EXACT' : 'LIVE'}</Chip>}>
                <div className="space-y-3">
                  <Segmented label="Export path" value={params.exportMode} accent="#a3e635"
                    options={[{ v: 'offline' as ExportMode, l: 'Offline · exact' }, { v: 'live' as ExportMode, l: 'Live · fast' }]}
                    onChange={(v) => { patch({ exportMode: v }); sfx.select(); }} />
                  <Segmented label="Codec preference" value={params.codec} accent="#a3e635"
                    options={[{ v: 'av1' as VideoCodec, l: 'AV1 first' }, { v: 'vp9' as VideoCodec, l: 'VP9 first' }]}
                    onChange={(v) => { patch({ codec: v }); sfx.tick(); }} />
                  <Segmented label="Resolution" value={params.resolution} accent="#22d3ee"
                    options={[
                      { v: 480 as Resolution, l: '480' }, { v: 720 as Resolution, l: '720' },
                      { v: 1080 as Resolution, l: '1080' }, { v: 1440 as Resolution, l: '1440' },
                      { v: 2160 as Resolution, l: '2160' }, { v: 'source' as Resolution, l: 'SRC' },
                    ]}
                    onChange={(v) => { patch({ resolution: v }); sfx.tick(); }} />
                  <Segmented label="Frame rate" value={params.fps} accent="#c084fc"
                    options={[
                      { v: 12 as const, l: '12' }, { v: 24 as const, l: '24' }, { v: 30 as const, l: '30' },
                      { v: 48 as const, l: '48' }, { v: 60 as const, l: '60' },
                    ]}
                    onChange={(v) => { patch({ fps: v }); sfx.tick(); }} />
                  <Segmented label="Speed" value={params.speed} accent="#e879f9"
                    options={[
                      { v: 0.5 as const, l: '.5×' }, { v: 1 as const, l: '1×' },
                      { v: 1.5 as const, l: '1.5×' }, { v: 2 as const, l: '2×' },
                    ]}
                    onChange={(v) => { patch({ speed: v }); sfx.tick(); }} />
                  <Slider label="Bitrate" value={params.bitrate} min={0.5} max={60} step={0.5} unit=" Mb"
                    accent="#f97316" onChange={(v) => patch({ bitrate: v })} onCommit={() => sfx.tick()}
                    hint={`≈ ${formatBytes(estBytes)} for ${totalFrames} frames`} />
                  <div className="flex flex-wrap gap-1.5">
                    <Toggle label="Audio (Opus)" on={params.audio} icon={<ISound size={12} />}
                      onClick={() => { patch({ audio: !params.audio }); sfx.tick(); }} />
                    <Toggle label="Monitor" on={params.monitor} icon={<IWave size={12} />}
                      onClick={() => { ensureAudio(); patch({ monitor: !params.monitor }); sfx.tick(); }} />
                    <Toggle label="Size warning" on={params.optimize} icon={<IBolt size={12} />}
                      onClick={() => { patch({ optimize: !params.optimize }); sfx.tick(); }} />
                  </div>
                  <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                    {[
                      ['Output', `${outDims.w}×${outDims.h} @ ${params.fps}`],
                      ['Frames', `${totalFrames} · ${(span / params.speed).toFixed(2)}s`],
                      ['Kernel', params.doRestore ? active.name : 'bypass'],
                      ['Container', `WebM · ${params.codec.toUpperCase()}→${params.codec === 'av1' ? 'VP9' : 'AV1'}${params.audio ? ' + Opus' : ''}`],
                      ['Est. size', formatBytes(estBytes)],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between text-[10.5px]">
                        <span className="text-[#8d7566]">{k}</span>
                        <span className="font-mono text-[#c9b3a3]">{v}</span>
                      </div>
                    ))}
                  </div>
                  {!encoderReady ? (
                    <p className="rounded-lg border border-[#fb7185]/35 bg-[#fb7185]/10 px-2.5 py-2 text-[10.5px] leading-snug text-[#fda4af]">
                      No AV1 or VP9 encoder here. Studio refuses VP8 and H.264 rather than falling back to them.
                    </p>
                  ) : null}
                </div>
              </Panel>
            ) : null}

            <Panel title="Restoration chain" icon={<IWave size={13} />}
              right={
                <div className="flex gap-1">
                  <button type="button" onClick={randomize} aria-label="Randomise parameters"
                    className="rounded p-1 text-[#8d7566] transition hover:text-[#c084fc]">
                    <IDice size={13} />
                  </button>
                  <button type="button" onClick={resetParams} aria-label="Reset parameters"
                    className="rounded p-1 text-[#8d7566] transition hover:text-[#f97316]">
                    <IReset size={13} />
                  </button>
                </div>
              }>
              <div className="space-y-3.5">
                <Slider label="Denoise" value={params.denoise} min={0} max={100} accent="#22d3ee"
                  onChange={(v) => patch({ denoise: v })} onCommit={() => sfx.tick()}
                  hint="Adds a whole source-resolution pass. 0 keeps the default two-pass path." />
                <Slider label="Deband" value={params.deband} min={0} max={100} accent="#c084fc"
                  onChange={(v) => patch({ deband: v })} onCommit={() => sfx.tick()}
                  hint="Gradient dither · fused into the resample pass, free" />
                <Slider label="Contrast" value={params.contrast} min={-50} max={50} accent="#f97316"
                  onChange={(v) => patch({ contrast: v })} onCommit={() => sfx.tick()} />
                <Slider label="Saturation" value={params.saturation} min={-50} max={50} accent="#e879f9"
                  onChange={(v) => patch({ saturation: v })} onCommit={() => sfx.tick()} />
                <Slider label="Sharpen" value={params.sharpen} min={0} max={100} accent="#a3e635"
                  onChange={(v) => patch({ sharpen: v })} onCommit={() => sfx.tick()}
                  hint={params.doRestore && params.shader === 'fsr'
                    ? 'Drives RCAS in the second pass. 0 collapses FSR to a single draw call.'
                    : 'Drives the halo-clamped unsharp pass. 0 collapses to a single draw call.'} />
                <Slider label="Grain" value={params.grain} min={0} max={100} accent="#fbbf24"
                  onChange={(v) => patch({ grain: v })} onCommit={() => sfx.tick()}
                  hint="Fused into the sharpen pass. Forces that pass on when above 0." />
              </div>
            </Panel>

            {!isVideo ? (
              <Panel title="Image export" icon={<IDown size={13} />}>
                <div className="space-y-3">
                  <Segmented value={params.format} accent="#a3e635"
                    options={[
                      { v: 'png' as const, l: 'PNG' }, { v: 'jpeg' as const, l: 'JPEG' },
                      { v: 'webp' as const, l: 'WEBP' },
                    ]}
                    onChange={(v) => { patch({ format: v }); sfx.tick(); }} />
                  <Slider label="Quality" value={params.quality} min={40} max={100} accent="#a3e635"
                    onChange={(v) => patch({ quality: v })} onCommit={() => sfx.tick()} />
                  <Toggle label="Size-gate to source" on={params.optimize} icon={<IBolt size={12} />}
                    onClick={() => { patch({ optimize: !params.optimize }); sfx.tick(); }} />
                </div>
              </Panel>
            ) : null}

            <Panel title="FFmpeg mirror" icon={<IKey size={13} />}>
              <div className="space-y-2">
                <pre className="rx-scroll max-h-28 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-white/[.07] bg-[#0f0b09] p-2.5 font-mono text-[10px] leading-relaxed text-[#bef264]">
                  {ffmpegCommand}
                </pre>
                <button type="button" onClick={() => void copyChain()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#a3e635]/35 bg-[#a3e635]/[.08] py-2 text-[11px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/16">
                  <IKey size={12} /> Copy command
                </button>
                <p className="text-[10px] leading-snug text-[#6d5a4e]">
                  Reference for your own server or Tauri run. Studio never sends this anywhere —
                  the web compression service is untouched.
                </p>
              </div>
            </Panel>

            <Panel title="Run report" icon={<ISpark size={13} />}>
              {job.status === 'error' ? (
                <p className="rounded-lg border border-[#fb7185]/35 bg-[#fb7185]/10 px-2.5 py-2 text-[11px] leading-snug text-[#fda4af]">
                  {job.error}
                </p>
              ) : job.status === 'done' ? (
                <div className="space-y-3">
                  {job.notice ? (
                    <p className="rounded-lg border border-[#fbbf24]/30 bg-[#fbbf24]/[.08] px-2.5 py-2 text-[10.5px] leading-snug text-[#fcd34d]">
                      {job.notice}
                    </p>
                  ) : null}
                  {job.shaderUsed ? (
                    <div className="flex items-center gap-2 rounded-lg border border-[#c084fc]/35 bg-[#c084fc]/[.08] px-2.5 py-2">
                      <ILayers size={13} />
                      <span className="text-[10.5px] font-medium text-[#d8b4fe]">
                        {job.shaderUsed} · {job.exact ? 'fused GPU passes' : 'CPU fallback'}
                      </span>
                    </div>
                  ) : null}
                  {job.kind === 'video' && job.path === 'offline' ? (
                    <div className="flex items-center gap-2 rounded-lg border border-[#a3e635]/35 bg-[#a3e635]/[.08] px-2.5 py-2">
                      <IClock size={13} />
                      <span className="text-[10.5px] font-medium text-[#bef264]">Frame-exact · decode-verified</span>
                    </div>
                  ) : null}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                      <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">
                        {job.kind === 'video' ? 'Frames' : 'Pixels'}
                      </p>
                      <p className="font-mono text-[16px] font-semibold text-[#c084fc]">
                        {job.kind === 'video' ? job.frames : `${pixelGain.toFixed(1)}×`}
                      </p>
                    </div>
                    <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                      <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">Runtime</p>
                      <p className="font-mono text-[16px] font-semibold text-[#22d3ee]">
                        {(job.elapsed / 1000).toFixed(2)}s
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1.5 rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[#8d7566]">Source</span>
                      <span className="font-mono text-[#c9b3a3]">{formatBytes(source?.file.size || 0)}</span>
                    </div>
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[#8d7566]">Export</span>
                      <span className="font-mono text-[#c9b3a3]">{formatBytes(job.bytes)}</span>
                    </div>
                    <div className="h-px bg-white/[.07]" />
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[#8d7566]">Delta</span>
                      <span className="font-mono font-semibold" style={{ color: delta <= 0 ? '#a3e635' : '#fbbf24' }}>
                        {delta > 0 ? '+' : ''}{delta.toFixed(1)}%
                      </span>
                    </div>
                    {job.kind === 'video' ? (
                      <>
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-[#8d7566]">Codec</span>
                          <span className="font-mono text-[#d8b4fe]">{job.codec?.toUpperCase()}</span>
                        </div>
                        <div className="flex justify-between text-[10.5px]">
                          <span className="text-[#8d7566]">Render rate</span>
                          <span className="font-mono text-[#c9b3a3]">{job.renderFps.toFixed(1)} fps</span>
                        </div>
                      </>
                    ) : null}
                  </div>
                  <button type="button" onClick={exportResult}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#22d3ee] py-2.5 text-[12px] font-semibold text-black transition hover:brightness-110">
                    <IDown size={13} /> Download {job.kind === 'video' ? 'WebM' : 'image'}
                  </button>
                </div>
              ) : busy ? (
                <div className="space-y-2">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-[#fdba74]">
                    {job.total ? `${job.stage} · ${job.frames}/${job.total}` : `${job.stage}…`}
                  </p>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/[.07]">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#f97316] to-[#e879f9] transition-[width] duration-300"
                      style={{ width: `${job.progress}%` }} />
                  </div>
                  <p className="font-mono text-[10px] text-[#6d5a4e]">
                    {formatClock(job.elapsed)} · {job.renderFps.toFixed(1)} render fps · esc to cancel
                  </p>
                  <p className="text-[10px] leading-snug text-[#8d7566]">
                    Lane k+1 is seeking while this frame renders. Slower than playback is expected and harmless.
                  </p>
                </div>
              ) : (
                <p className="text-[10.5px] leading-snug text-[#6d5a4e]">
                  {isVideo
                    ? 'Set the trim, pick a kernel, then Export. Offline renders and stamps every frame; the result is decode-checked before Save lights up.'
                    : 'Load a frame and press Restore. The report shows which kernel ran, pixel gain, runtime and size delta.'}
                </p>
              )}
            </Panel>
          </aside>
        ) : null}
      </div>

      <footer className="relative z-20 flex h-7 shrink-0 items-center gap-2.5 border-t border-white/[.08] bg-[#160f0b]/85 px-3 font-mono text-[10px] text-[#6d5a4e]">
        <span className={`flex items-center gap-1.5 ${busy ? 'text-[#fdba74]' : 'text-[#a3e635]'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${busy ? 'animate-pulse bg-[#f97316]' : 'bg-[#a3e635]'}`} />
          {busy ? (job.path === 'offline' ? 'rendering' : 'capturing') : 'ready'}
        </span>
        <span className="h-3 w-px bg-white/10" />
        <span className="truncate">
          {source ? `${source.file.name} · ${formatBytes(source.file.size)}` : 'no media loaded'}
        </span>
        {source ? (
          <>
            <span className="hidden h-3 w-px bg-white/10 sm:block" />
            <span className="hidden sm:inline">{source.width}×{source.height} → {outDims.w}×{outDims.h}</span>
          </>
        ) : null}
        <span className="ml-auto hidden items-center gap-2.5 md:flex">
          <span>{params.doRestore ? active.name : 'bypass'}</span>
          <span className="h-3 w-px bg-white/10" />
          <span>{stats.passes} pass</span>
          <span className="h-3 w-px bg-white/10" />
          <span>{isVideo ? `${params.codec.toUpperCase()} ${params.fps}fps` : `${params.scale}×`}</span>
          <span className="h-3 w-px bg-white/10" />
          <span>{isVideo ? `${params.bitrate.toFixed(1)} Mb/s` : `${params.format.toUpperCase()} q${params.quality}`}</span>
        </span>
        <span className="h-3 w-px bg-white/10" />
        <span className="text-[#c9b3a3]">{clock}</span>
      </footer>

      <div className="pointer-events-none absolute bottom-11 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-1.5">
        {toasts.map((t) => (
          <div key={t.id}
            className={`rx-toast pointer-events-auto rounded-xl border px-3.5 py-2 text-[11.5px] backdrop-blur-xl ${
              t.tone === 'ok' ? 'border-[#a3e635]/40 bg-[#1c2416]/90 text-[#bef264]'
                : t.tone === 'warn' ? 'border-[#fbbf24]/40 bg-[#241d10]/90 text-[#fcd34d]'
                  : 'border-[#22d3ee]/35 bg-[#101f22]/90 text-[#67e8f9]'}`}>
            {t.text}
          </div>
        ))}
      </div>

      {helpOpen ? (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black/65 p-6 backdrop-blur-sm"
          onClick={() => setHelpOpen(false)}>
          <div className="rx-scroll max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-white/12 bg-[#1a120d] p-5"
            onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center gap-2">
              <IKey size={16} />
              <h2 className="text-[15px] font-semibold">Studio shortcuts</h2>
              <button type="button" onClick={() => setHelpOpen(false)}
                className="ml-auto rounded p-1 text-[#8d7566] hover:text-[#f7ece4]" aria-label="Close">
                <IClose size={14} />
              </button>
            </div>
            <div className="space-y-1.5">
              {[
                ['⌘ / Ctrl + O', 'Open media'],
                ['⌘ / Ctrl + Enter', 'Restore still · export video'],
                ['⌘ / Ctrl + S', 'Save the current result'],
                ['⌘ / Ctrl + R', 'Reset to fast defaults'],
                ['1 / 2 / 3', 'RobidouxSharp · Robidoux · FSR'],
                ['Q / W / E', 'Speed · Balanced · Performance'],
                ['B', 'Toggle restoration bypass'],
                ['Space', 'Play / pause video · hold to compare stills'],
                ['← / →', 'Step one frame'],
                ['I / O', 'Set trim in / out at the playhead'],
                ['⌘ / Ctrl + wheel', 'Zoom the stage'],
                ['Esc', 'Cancel a run · close this panel'],
              ].map(([k, d]) => (
                <div key={k} className="flex items-center justify-between gap-4 rounded-lg bg-white/[.02] px-3 py-2">
                  <kbd className="shrink-0 rounded border border-white/12 bg-white/[.05] px-2 py-0.5 font-mono text-[10.5px] text-[#fdba74]">{k}</kbd>
                  <span className="text-right text-[11.5px] text-[#c9b3a3]">{d}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2">
              <div className="rounded-lg border border-[#22d3ee]/25 bg-[#22d3ee]/[.06] p-3">
                <p className="text-[11px] leading-snug text-[#67e8f9]">
                  <strong>Why it is fast:</strong> the whole chain runs as fragment shaders — no
                  pixel readback, no JS loops. Three video lanes seek in parallel, so lane k+1&apos;s
                  seek latency is paid while lane k renders.
                </p>
              </div>
              <div className="rounded-lg border border-[#a3e635]/25 bg-[#a3e635]/[.06] p-3">
                <p className="text-[11px] leading-snug text-[#bef264]">
                  <strong>Why offline is smooth:</strong> each frame is handed to VideoEncoder with
                  timestamp <code className="font-mono">i / fps</code>, so render speed cannot affect
                  playback timing.
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <input ref={inputRef} type="file" className="hidden"
        accept="video/*,image/*,.mp4,.webm,.mov,.mkv,.m4v,.avi,.png,.jpg,.jpeg,.webp,.avif,.gif,.bmp,.tif,.tiff"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadFile(f);
          e.target.value = '';
        }} />
    </div>
  );
}

function StyleBlock() {
  const css = `
.rx-root, .rx-root * { box-sizing: border-box; }
.rx-root { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; overscroll-behavior: none; }
.rx-root :focus-visible { outline: 2px solid #f97316; outline-offset: 2px; border-radius: 6px; }
.rx-scroll { scrollbar-width: thin; scrollbar-color: #8a4f28 #150f0b; }
.rx-scroll::-webkit-scrollbar { width: 10px; height: 10px; }
.rx-scroll::-webkit-scrollbar-track { background: #150f0b; border-radius: 9px; }
.rx-scroll::-webkit-scrollbar-thumb { background: linear-gradient(180deg,#8a4f28,#6b3f6d); border-radius: 9px; border: 2px solid #150f0b; }
.rx-scroll::-webkit-scrollbar-thumb:hover { background: linear-gradient(180deg,#f97316,#c084fc); }
.rx-scroll::-webkit-scrollbar-corner { background: #150f0b; }
.rx-range { -webkit-appearance: none; appearance: none; width: 100%; height: 18px; background: transparent; cursor: pointer; display: block; }
.rx-range:disabled { cursor: not-allowed; }
.rx-range::-webkit-slider-runnable-track { height: 4px; border-radius: 999px; background: linear-gradient(90deg, var(--accent) 0%, var(--accent) var(--pct), rgba(255,255,255,.09) var(--pct), rgba(255,255,255,.09) 100%); }
.rx-range::-moz-range-track { height: 4px; border-radius: 999px; background: linear-gradient(90deg, var(--accent) 0%, var(--accent) var(--pct), rgba(255,255,255,.09) var(--pct), rgba(255,255,255,.09) 100%); }
.rx-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 13px; height: 13px; margin-top: -4.5px; border-radius: 50%; background: #f7ece4; border: 2px solid var(--accent); box-shadow: 0 0 0 3px rgba(0,0,0,.35), 0 0 10px var(--accent); transition: transform .12s ease; }
.rx-range::-moz-range-thumb { width: 13px; height: 13px; border-radius: 50%; background: #f7ece4; border: 2px solid var(--accent); box-shadow: 0 0 0 3px rgba(0,0,0,.35), 0 0 10px var(--accent); }
.rx-range:hover::-webkit-slider-thumb { transform: scale(1.18); }
.rx-range:active::-webkit-slider-thumb { transform: scale(1.05); }
.rx-checker { background-color: #100c09; background-image: linear-gradient(45deg, rgba(255,255,255,.028) 25%, transparent 25%), linear-gradient(-45deg, rgba(255,255,255,.028) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(255,255,255,.028) 75%), linear-gradient(-45deg, transparent 75%, rgba(255,255,255,.028) 75%); background-size: 22px 22px; background-position: 0 0, 0 11px, 11px -11px, -11px 0; }
.rx-stage { background-color: #100c09; }
.rx-timeline { box-shadow: inset 0 1px 0 rgba(255,225,200,.05); }
.rx-grid { background-image: linear-gradient(rgba(249,115,22,.22) 1px, transparent 1px), linear-gradient(90deg, rgba(249,115,22,.22) 1px, transparent 1px), linear-gradient(rgba(192,132,252,.14) 1px, transparent 1px), linear-gradient(90deg, rgba(192,132,252,.14) 1px, transparent 1px); background-size: 25% 25%, 25% 25%, 5% 5%, 5% 5%; }
.rx-scan::after { content: ''; position: absolute; inset: 0; height: 34%; background: linear-gradient(180deg, transparent 0%, rgba(249,115,22,.30) 48%, rgba(232,121,249,.22) 52%, transparent 100%); animation: rx-sweep 1.5s cubic-bezier(.45,0,.55,1) infinite; }
@keyframes rx-sweep { 0% { transform: translateY(-40%); opacity: 0; } 18% { opacity: 1; } 82% { opacity: 1; } 100% { transform: translateY(300%); opacity: 0; } }
.rx-ring { animation: rx-pulse 3.3s ease-out infinite; }
@keyframes rx-pulse { 0% { transform: scale(.55); opacity: 0; } 22% { opacity: .85; } 100% { transform: scale(1.5); opacity: 0; } }
.rx-toast { animation: rx-rise .26s cubic-bezier(.2,.9,.3,1); }
@keyframes rx-rise { from { transform: translateY(9px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
.rx-grain { opacity: .045; mix-blend-mode: overlay; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
@media (prefers-reduced-motion: reduce) { .rx-ring, .rx-scan::after, .rx-toast { animation: none !important; } .rx-root * { transition-duration: .01ms !important; } }
`;
  return <style>{css}</style>;
}