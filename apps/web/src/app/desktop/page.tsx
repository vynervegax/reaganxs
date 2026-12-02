//desktop PWA

'use client';

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as RPointerEvent,
} from 'react';
import { useRouter } from 'next/navigation';

/* ══════════════════════════════════════════════════════════════════════════
   ReaganXS Studio — standalone PWA one-pager
   A windowed, chrome-less desktop shell: title bar · rails · stage · status bar
   ══════════════════════════════════════════════════════════════════════════ */

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  'http://localhost:4000'
)
  .trim()
  .replace(/\/$/, '');

const SESSION_KEY = 'rx_studio_session';
const PARAMS_KEY = 'rx_studio_params';
const HISTORY_KEY = 'rx_studio_history';
const VIEW_KEY = 'rx_studio_view';

type ModelId = 'real-web-photo-rgt-s' | 'bhi' | 'dat2' | 'atd-webphoto';
type Engine = 'neural' | 'dsp';
type Tier = 'demo' | 'free' | 'premium' | 'desktop';

type Params = {
  model: ModelId;
  engine: Engine;
  scale: 1 | 2 | 4;
  denoise: number;
  deband: number;
  contrast: number;
  saturation: number;
  sharpen: number;
  grain: number;
  format: 'png' | 'jpeg' | 'webp';
  quality: number;
  optimize: boolean;
};

type View = {
  split: number;
  zoom: number;
  grid: boolean;
  checker: boolean;
  panX: number;
  panY: number;
};

type Session = {
  email: string;
  tier: Tier;
  demo: boolean;
  token?: string;
};

type Job = {
  status: 'idle' | 'running' | 'done' | 'error';
  stage: string;
  progress: number;
  elapsed: number;
  error: string | null;
  notice: string | null;
  engineUsed: Engine | null;
  outW: number;
  outH: number;
  outBytes: number;
  url: string | null;
};

type HistoryItem = {
  id: string;
  name: string;
  at: number;
  thumb: string;
  params: Params;
  srcBytes: number;
  outBytes: number;
  w: number;
  h: number;
  engine: Engine;
};

const DEFAULT_PARAMS: Params = {
  model: 'bhi',
  engine: 'neural',
  scale: 2,
  denoise: 22,
  deband: 18,
  contrast: 4,
  saturation: 5,
  sharpen: 34,
  grain: 0,
  format: 'webp',
  quality: 88,
  optimize: true,
};

const DEFAULT_VIEW: View = {
  split: 50,
  zoom: 1,
  grid: false,
  checker: true,
  panX: 0,
  panY: 0,
};

const MODELS: {
  id: ModelId;
  name: string;
  family: string;
  note: string;
  speed: number;
  quality: number;
  key: 'rgt' | 'atd' | 'bhi';
}[] = [
  {
    id: 'bhi',
    name: 'BHI RealPLKSR',
    family: 'CNN · 4×',
    note: 'Fastest real weights. Clean edges, low VRAM.',
    speed: 92,
    quality: 78,
    key: 'bhi',
  },
  {
    id: 'real-web-photo-rgt-s',
    name: 'Real Web Photo RGT-S',
    family: 'Transformer · 4×',
    note: 'Balanced detail recovery for photographic web media.',
    speed: 54,
    quality: 88,
    key: 'rgt',
  },
  {
    id: 'atd-webphoto',
    name: 'Real Web Photo ATD',
    family: 'Transformer · 4×',
    note: 'Heavier attention stack. Strong texture synthesis.',
    speed: 34,
    quality: 93,
    key: 'atd',
  },
  {
    id: 'dat2',
    name: 'DAT2 x4',
    family: 'Dual-attention · 4×',
    note: 'Maximum fidelity. Longest runtime, highest memory.',
    speed: 20,
    quality: 97,
    key: 'atd',
  },
];

const PRESETS: { id: string; name: string; hint: string; patch: Partial<Params> }[] = [
  {
    id: 'photo',
    name: 'Photo detail',
    hint: 'Gentle denoise, crisp micro-contrast',
    patch: { denoise: 18, deband: 12, contrast: 5, saturation: 6, sharpen: 38, grain: 0 },
  },
  {
    id: 'anime',
    name: 'Line art',
    hint: 'Flat regions, hard edges, no grain',
    patch: { denoise: 40, deband: 34, contrast: 8, saturation: 12, sharpen: 52, grain: 0 },
  },
  {
    id: 'screen',
    name: 'Screen / text',
    hint: 'Preserve glyph edges, kill banding',
    patch: { denoise: 8, deband: 46, contrast: 3, saturation: 0, sharpen: 62, grain: 0 },
  },
  {
    id: 'rescue',
    name: 'Noisy rescue',
    hint: 'Heavy cleanup before detail lift',
    patch: { denoise: 62, deband: 30, contrast: 6, saturation: 4, sharpen: 26, grain: 4 },
  },
  {
    id: 'film',
    name: 'Film grain',
    hint: 'Soft grade with synthetic grain',
    patch: { denoise: 30, deband: 22, contrast: 9, saturation: -6, sharpen: 22, grain: 26 },
  },
  {
    id: 'neutral',
    name: 'Neutral pass',
    hint: 'Upscale only, no shaping',
    patch: { denoise: 0, deband: 0, contrast: 0, saturation: 0, sharpen: 0, grain: 0 },
  },
];

const STAGES = [
  'decode',
  'upscale',
  'neural',
  'denoise',
  'deband',
  'grade',
  'sharpen',
  'grain',
  'encode',
] as const;

/* ── helpers ─────────────────────────────────────────────────────────────── */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function formatBytes(n: number): string {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(2)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

function formatClock(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function readJSON<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? ({ ...fallback, ...JSON.parse(raw) } as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* quota — non-fatal */
  }
}

/* ── sound ───────────────────────────────────────────────────────────────── */

class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const Ctor =
          window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return null;
        this.ctx = new Ctor();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch {
      return null;
    }
  }

  tone(freq: number, dur = 0.07, type: OscillatorType = 'sine', gain = 0.028) {
    if (this.muted) return;
    const c = this.ensure();
    if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(t);
    o.stop(t + dur + 0.03);
  }

  tick() {
    this.tone(1180, 0.035, 'square', 0.012);
  }
  select() {
    this.tone(660, 0.07, 'triangle', 0.024);
  }
  open() {
    this.tone(392, 0.09, 'sine', 0.026);
    setTimeout(() => this.tone(587, 0.1, 'sine', 0.022), 60);
  }
  success() {
    [523, 659, 784, 1046].forEach((f, i) =>
      setTimeout(() => this.tone(f, 0.26, 'triangle', 0.022), i * 78)
    );
  }
  fail() {
    this.tone(196, 0.22, 'sawtooth', 0.02);
    setTimeout(() => this.tone(147, 0.3, 'sine', 0.02), 90);
  }
  close() {
    this.ctx?.close().catch(() => undefined);
    this.ctx = null;
  }
}

/* ── image pipeline ──────────────────────────────────────────────────────── */

function boxBlur(data: Uint8ClampedArray, w: number, h: number, r: number) {
  const tmp = new Uint8ClampedArray(data.length);
  const out = new Uint8ClampedArray(data.length);
  const win = r * 2 + 1;

  for (let y = 0; y < h; y++) {
    const row = y * w * 4;
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += data[row + clamp(i, 0, w - 1) * 4 + c];
      for (let x = 0; x < w; x++) {
        tmp[row + x * 4 + c] = sum / win;
        const xa = clamp(x - r, 0, w - 1);
        const xb = clamp(x + r + 1, 0, w - 1);
        sum += data[row + xb * 4 + c] - data[row + xa * 4 + c];
      }
    }
    for (let x = 0; x < w; x++) tmp[row + x * 4 + 3] = data[row + x * 4 + 3];
  }

  for (let x = 0; x < w; x++) {
    for (let c = 0; c < 3; c++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += tmp[(clamp(i, 0, h - 1) * w + x) * 4 + c];
      for (let y = 0; y < h; y++) {
        out[(y * w + x) * 4 + c] = sum / win;
        const ya = clamp(y - r, 0, h - 1);
        const yb = clamp(y + r + 1, 0, h - 1);
        sum += tmp[(yb * w + x) * 4 + c] - tmp[(ya * w + x) * 4 + c];
      }
    }
    for (let y = 0; y < h; y++) out[(y * w + x) * 4 + 3] = tmp[(y * w + x) * 4 + 3];
  }
  return out;
}

function hashNoise(i: number) {
  let x = (i ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (((x ^ (x >>> 16)) >>> 0) / 4294967295) - 0.5;
}

function applyChain(img: ImageData, p: Params) {
  const { width: w, height: h } = img;
  const d = img.data;
  const dn = p.denoise / 100;
  const db = p.deband / 100;
  const sh = p.sharpen / 100;
  const gr = p.grain / 100;
  const ct = 1 + p.contrast / 100;
  const sat = 1 + p.saturation / 100;

  if (dn > 0) {
    const blur = boxBlur(d, w, h, 1);
    for (let i = 0; i < d.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const s = d[i + c];
        const b = blur[i + c];
        const a = dn * Math.max(0, 1 - Math.abs(s - b) / 26);
        d[i + c] = s + (b - s) * a;
      }
    }
  }

  if (db > 0) {
    const amp = db * 2.6;
    for (let i = 0, px = 0; i < d.length; i += 4, px++) {
      const n = hashNoise(px) * amp;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
  }

  if (p.contrast !== 0 || p.saturation !== 0) {
    for (let i = 0; i < d.length; i += 4) {
      let r = (d[i] - 128) * ct + 128;
      let g = (d[i + 1] - 128) * ct + 128;
      let b = (d[i + 2] - 128) * ct + 128;
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      d[i] = l + (r - l) * sat;
      d[i + 1] = l + (g - l) * sat;
      d[i + 2] = l + (b - l) * sat;
    }
  }

  if (sh > 0) {
    const blur = boxBlur(d, w, h, 1);
    const amt = sh * 1.75;
    const lim = 36;
    for (let i = 0; i < d.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const s = d[i + c];
        const delta = clamp((s - blur[i + c]) * amt, -lim, lim);
        d[i + c] = s + delta;
      }
    }
  }

  if (gr > 0) {
    const amp = gr * 18;
    for (let i = 0, px = 0; i < d.length; i += 4, px++) {
      const n = hashNoise(px * 3 + 7717) * amp;
      d[i] += n;
      d[i + 1] += n;
      d[i + 2] += n;
    }
  }
  return img;
}

function drawUpscaled(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource,
  sw: number,
  sh: number,
  tw: number,
  th: number
) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  let cw = sw;
  let ch = sh;
  let cur: CanvasImageSource = src;

  while (cw * 2 < tw && ch * 2 < th) {
    const step = document.createElement('canvas');
    step.width = Math.round(cw * 2);
    step.height = Math.round(ch * 2);
    const sc = step.getContext('2d');
    if (!sc) break;
    sc.imageSmoothingEnabled = true;
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(cur, 0, 0, step.width, step.height);
    cur = step;
    cw = step.width;
    ch = step.height;
  }
  ctx.clearRect(0, 0, tw, th);
  ctx.drawImage(cur, 0, 0, tw, th);
}

function canvasToBlob(c: HTMLCanvasElement, type: string, q: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    c.toBlob((b) => (b ? resolve(b) : reject(new Error('Encode failed')), type, q))
  );
}

async function makeTestChart(): Promise<Blob> {
  const S = 620;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const x = c.getContext('2d')!;

  const bg = x.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, '#1b1410');
  bg.addColorStop(1, '#0e0b09');
  x.fillStyle = bg;
  x.fillRect(0, 0, S, S);

  const ramp = x.createLinearGradient(24, 0, S - 24, 0);
  ramp.addColorStop(0, '#120d0a');
  ramp.addColorStop(0.5, '#6b5a4d');
  ramp.addColorStop(1, '#f7ece4');
  x.fillStyle = ramp;
  x.fillRect(24, 24, S - 48, 62);

  const hue = x.createLinearGradient(24, 0, S - 24, 0);
  ['#f97316', '#fbbf24', '#a3e635', '#22d3ee', '#c084fc', '#e879f9', '#fb7185'].forEach(
    (h, i, a) => hue.addColorStop(i / (a.length - 1), h)
  );
  x.fillStyle = hue;
  x.fillRect(24, 96, S - 48, 34);

  x.save();
  x.translate(24, 152);
  for (let g = 0; g < 6; g++) {
    const bw = (S - 48) / 6;
    for (let i = 0; i < 22; i++) {
      const lw = 1 + g * 0.55;
      x.fillStyle = i % 2 ? '#f7ece4' : '#17110d';
      x.fillRect(g * bw + i * lw * 2, 0, lw, 86);
    }
  }
  x.restore();

  x.strokeStyle = '#c084fc';
  x.lineWidth = 1.4;
  for (let r = 12; r < 96; r += 9) {
    x.beginPath();
    x.arc(120, 350, r, 0, Math.PI * 2);
    x.stroke();
  }
  x.strokeStyle = '#22d3ee';
  for (let a = 0; a < 36; a++) {
    x.beginPath();
    x.moveTo(320, 350);
    x.lineTo(320 + Math.cos((a / 36) * Math.PI * 2) * 92, 350 + Math.sin((a / 36) * Math.PI * 2) * 92);
    x.stroke();
  }

  const patches = ['#fb7185', '#f97316', '#fbbf24', '#a3e635', '#22d3ee', '#c084fc'];
  patches.forEach((p, i) => {
    x.fillStyle = p;
    x.fillRect(438 + (i % 3) * 54, 268 + Math.floor(i / 3) * 54, 46, 46);
  });

  x.fillStyle = '#f7ece4';
  x.font = '600 26px ui-sans-serif, system-ui, sans-serif';
  x.fillText('ReaganXS', 24, 486);
  x.font = '400 15px ui-monospace, monospace';
  x.fillStyle = '#c9b3a3';
  x.fillText('RESOLUTION · GRADIENT · CHROMA', 24, 512);
  x.font = '400 12px ui-monospace, monospace';
  x.fillStyle = '#8d7566';
  x.fillText('the quick brown fox jumps over 0123456789', 24, 536);

  const nz = x.getImageData(0, 0, S, S);
  for (let i = 0, px = 0; i < nz.data.length; i += 4, px++) {
    const n = hashNoise(px * 5 + 31) * 26;
    nz.data[i] += n;
    nz.data[i + 1] += n;
    nz.data[i + 2] += n;
  }
  x.putImageData(nz, 0, 0);

  x.strokeStyle = 'rgba(249,115,22,.55)';
  x.lineWidth = 2;
  x.strokeRect(1, 1, S - 2, S - 2);

  return canvasToBlob(c, 'image/png', 1);
}

/* ── icons ───────────────────────────────────────────────────────────────── */

type IconProps = { size?: number; className?: string };
const svg = (path: React.ReactNode, vb = '0 0 24 24') =>
  function Icon({ size = 16, className = '' }: IconProps) {
    return (
      <svg
        width={size}
        height={size}
        viewBox={vb}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        {path}
      </svg>
    );
  };

const IcoBolt = svg(<path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" />);
const IcoFolder = svg(<><path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" /></>);
const IcoDownload = svg(<><path d="M12 3v12" /><path d="m7 11 5 5 5-5" /><path d="M4 20h16" /></>);
const IcoPlay = svg(<path d="M7 4.5 19 12 7 19.5Z" />);
const IcoReset = svg(<><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" /><path d="M3 4v5h5" /></>);
const IcoDice = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></>);
const IcoSound = svg(<><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" /><path d="M16 9a4.5 4.5 0 0 1 0 6" /><path d="M18.8 6.4a8 8 0 0 1 0 11.2" /></>);
const IcoMute = svg(<><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" /><path d="m16.5 9.5 5 5" /><path d="m21.5 9.5-5 5" /></>);
const IcoGrid = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" /></>);
const IcoChecker = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M3.5 12h8.5v8.5M12 3.5V12h8.5" /></>);
const IcoSplit = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M12 3.5v17" /><path d="m8.6 10-2 2 2 2M15.4 10l2 2-2 2" /></>);
const IcoZoomIn = svg(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="M20 20l-4.6-4.6M10.5 7.8v5.4M7.8 10.5h5.4" /></>);
const IcoZoomOut = svg(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="M20 20l-4.6-4.6M7.8 10.5h5.4" /></>);
const IcoFit = svg(<><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></>);
const IcoLock = svg(<><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9" /><circle cx="12" cy="15.4" r="1.2" fill="currentColor" /></>);
const IcoChip = svg(<><rect x="6.5" y="6.5" width="11" height="11" rx="2" /><path d="M10 3v3.5M14 3v3.5M10 17.5V21M14 17.5V21M3 10h3.5M3 14h3.5M17.5 10H21M17.5 14H21" /></>);
const IcoTrash = svg(<><path d="M4.5 6.5h15M9.5 6.5V4.8a1.3 1.3 0 0 1 1.3-1.3h2.4a1.3 1.3 0 0 1 1.3 1.3v1.7" /><path d="M6.5 6.5 7.4 20a1.4 1.4 0 0 0 1.4 1.3h6.4a1.4 1.4 0 0 0 1.4-1.3l.9-13.5" /></>);
const IcoCopy = svg(<><rect x="8.5" y="8.5" width="12" height="12" rx="2.2" /><path d="M15.5 5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2" /></>);
const IcoKey = svg(<><circle cx="8" cy="12" r="4" /><path d="M12 12h9M17.5 12v3.2M20 12v2.2" /></>);
const IcoOut = svg(<><path d="M14 4.5h4.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H14" /><path d="M10 8.5 6 12l4 3.5M6 12h9" /></>);
const IcoSpark = svg(<><path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9Z" /><path d="M18.5 3.5v3M20 5h-3" /></>);
const IcoWave = svg(<path d="M2 12h3l2.2-6 3 13 3-9.5 2.3 5.5H22" />);
const IcoClose = svg(<><path d="m6 6 12 12M18 6 6 18" /></>);
const IcoInstall = svg(<><rect x="4" y="3.5" width="16" height="17" rx="2.5" /><path d="M12 7.5v7M9 11.5l3 3 3-3" /></>);

/* ── ambient field ───────────────────────────────────────────────────────── */

function AmbientField({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let t = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const dots = Array.from({ length: 54 }, () => ({
      x: Math.random(),
      y: Math.random(),
      s: 0.25 + Math.random() * 0.9,
      r: 0.6 + Math.random() * 1.9,
      h: Math.random(),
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
      t += active ? 0.0055 : 0.0016;
      ctx.clearRect(0, 0, w, h);

      for (let l = 0; l < 4; l++) {
        ctx.beginPath();
        const amp = 22 + l * 15;
        const yb = h * (0.3 + l * 0.15);
        for (let x = 0; x <= w; x += 6) {
          const y =
            yb +
            Math.sin(x * 0.0055 + t * (1 + l * 0.35) + l) * amp +
            Math.sin(x * 0.013 - t * 0.7) * (amp * 0.32);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${hues[l % hues.length]},${active ? 0.2 : 0.11})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      for (const d of dots) {
        d.x += d.s * 0.00042;
        if (d.x > 1.05) d.x = -0.05;
        const px = d.x * w;
        const py = (d.y + Math.sin(t * 0.6 + d.h * 9) * 0.014) * h;
        const col = hues[Math.floor(d.h * hues.length) % hues.length];
        ctx.beginPath();
        ctx.arc(px, py, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${col},${active ? 0.5 : 0.28})`;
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
  }, [active]);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

/* ── small UI atoms ──────────────────────────────────────────────────────── */

function Chip({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'orange' | 'violet' | 'cyan' | 'lime' | 'red';
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: 'border-white/12 bg-white/[.04] text-[#c9b3a3]',
    orange: 'border-[#f97316]/40 bg-[#f97316]/12 text-[#fdba74]',
    violet: 'border-[#c084fc]/40 bg-[#c084fc]/12 text-[#d8b4fe]',
    cyan: 'border-[#22d3ee]/40 bg-[#22d3ee]/12 text-[#67e8f9]',
    lime: 'border-[#a3e635]/40 bg-[#a3e635]/12 text-[#bef264]',
    red: 'border-[#fb7185]/40 bg-[#fb7185]/12 text-[#fda4af]',
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[3px] text-[10px] font-medium tracking-wide ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

function Panel({
  title,
  icon,
  right,
  children,
  className = '',
}: {
  title: string;
  icon?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-white/[.07] bg-[#1c140f]/80 shadow-[0_1px_0_rgba(255,225,200,.05)_inset] ${className}`}
    >
      <header className="flex items-center gap-2 border-b border-white/[.06] px-3.5 py-2.5">
        <span className="text-[#f97316]">{icon}</span>
        <h2 className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#c9b3a3]">
          {title}
        </h2>
        <div className="ml-auto flex items-center gap-1.5">{right}</div>
      </header>
      <div className="p-3.5">{children}</div>
    </section>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  accent = '#f97316',
  onChange,
  onCommit,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  accent?: string;
  onChange: (v: number) => void;
  onCommit?: () => void;
  hint?: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block select-none">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-[#c9b3a3]">{label}</span>
        <span
          className="font-mono text-[11px] tabular-nums"
          style={{ color: accent }}
        >
          {value > 0 && min < 0 ? '+' : ''}
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        className="rx-range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit}
        onKeyUp={onCommit}
        style={
          {
            '--pct': `${pct}%`,
            '--accent': accent,
          } as CSSProperties
        }
      />
      {hint ? <p className="mt-1 text-[10px] leading-snug text-[#8d7566]">{hint}</p> : null}
    </label>
  );
}

function Toggle({
  label,
  on,
  onClick,
  icon,
}: {
  label: string;
  on: boolean;
  onClick: () => void;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] transition ${
        on
          ? 'border-[#f97316]/45 bg-[#f97316]/12 text-[#fdba74]'
          : 'border-white/10 bg-white/[.03] text-[#8d7566] hover:border-white/20 hover:text-[#c9b3a3]'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function Meter({ value, accent, label }: { value: number; accent: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 shrink-0 text-[10px] uppercase tracking-wider text-[#8d7566]">
        {label}
      </span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[.06]">
        <div
          className="h-full rounded-full transition-[width] duration-500"
          style={{ width: `${clamp(value, 0, 100)}%`, background: accent }}
        />
      </div>
      <span className="w-7 shrink-0 text-right font-mono text-[10px] text-[#c9b3a3]">
        {Math.round(value)}
      </span>
    </div>
  );
}

/* ── lock screen ─────────────────────────────────────────────────────────── */

function LockScreen({
  onSession,
  sfx,
  muted,
  onMute,
  standalone,
  installReady,
  onInstall,
}: {
  onSession: (s: Session) => void;
  sfx: Sfx;
  muted: boolean;
  onMute: () => void;
  standalone: boolean;
  installReady: boolean;
  onInstall: () => void;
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
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || `Sign-in failed (${res.status})`);
      const token: string | undefined = data?.token || data?.accessToken;
      if (!token) throw new Error('No session token returned by the API.');

      const me = await fetch(`${API_BASE}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const md = await me.json().catch(() => ({}));
      const tier: Tier = (md?.user?.tier || data?.user?.tier || 'free') as Tier;

      localStorage.setItem('token', token);
      localStorage.setItem('tier', tier);

      if (tier !== 'premium' && tier !== 'desktop') {
        setLocked(tier);
        sfx.fail();
        return;
      }
      sfx.success();
      onSession({ email: md?.user?.email || email.trim(), tier, demo: false, token });
    } catch (e) {
      setErr(
        e instanceof Error
          ? e.message
          : 'Could not reach the ReaganXS API. Check your connection.'
      );
      sfx.fail();
    } finally {
      setBusy(false);
    }
  };

  const startDemo = () => {
    sfx.open();
    onSession({ email: 'studio@reaganxs.local', tier: 'desktop', demo: true });
  };

  return (
    <div className="rx-root relative flex h-full w-full flex-col overflow-hidden bg-[#120d0a] text-[#f7ece4]">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(1100px 620px at 12% -8%, rgba(249,115,22,.22), transparent 62%), radial-gradient(900px 560px at 88% 12%, rgba(192,132,252,.20), transparent 60%), radial-gradient(760px 620px at 62% 108%, rgba(34,211,238,.14), transparent 62%), linear-gradient(168deg,#160f0b 0%,#120d0a 48%,#0d0908 100%)',
        }}
      />
      <div className="pointer-events-none absolute inset-0 opacity-[.55]">
        <AmbientField active />
      </div>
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
        <Chip tone="orange">STANDALONE</Chip>
        <div className="ml-auto flex items-center gap-2">
          {installReady && !standalone ? (
            <button
              type="button"
              onClick={onInstall}
              className="flex items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-2.5 py-1 text-[11px] text-[#d8b4fe] transition hover:bg-[#c084fc]/20"
            >
              <IcoInstall size={13} /> Install
            </button>
          ) : null}
          <button
            type="button"
            onClick={onMute}
            aria-label={muted ? 'Unmute interface sound' : 'Mute interface sound'}
            className={`rounded-lg border p-1.5 transition ${
              muted
                ? 'border-white/10 bg-white/[.03] text-[#8d7566]'
                : 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#67e8f9]'
            }`}
          >
            {muted ? <IcoMute size={14} /> : <IcoSound size={14} />}
          </button>
        </div>
      </header>

      <div className="rx-scroll relative z-10 flex-1 overflow-y-auto">
        <div className="mx-auto grid min-h-full w-full max-w-6xl items-center gap-10 px-6 py-10 lg:grid-cols-[1.05fr_.95fr]">
          <div className="space-y-7">
            <div className="space-y-4">
              <Chip tone="violet">
                <IcoLock size={11} /> PREMIUM GATE
              </Chip>
              <h1 className="text-[40px] font-semibold leading-[1.05] tracking-tight sm:text-[52px]">
                The studio that
                <br />
                <span className="bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] bg-clip-text text-transparent">
                  runs on your machine.
                </span>
              </h1>
              <p className="max-w-lg text-[15px] leading-relaxed text-[#c9b3a3]">
                A windowed, single-surface workspace — no tabs, no page jumps. Load a frame,
                steer the restoration chain live, and export the exact FFmpeg filter graph
                your backend runs. Neural weights execute locally through ONNX; nothing is
                uploaded.
              </p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {[
                { i: <IcoChip size={15} />, t: 'On-device inference', d: 'WebGPU / WASM execution providers' },
                { i: <IcoWave size={15} />, t: 'Live filter chain', d: 'Denoise · deband · grade · sharpen' },
                { i: <IcoCopy size={15} />, t: 'FFmpeg export', d: 'Copy the graph straight to your worker' },
                { i: <IcoKey size={15} />, t: 'Entitlement aware', d: 'Premium and Desktop tiers only' },
              ].map((f) => (
                <div
                  key={f.t}
                  className="rounded-xl border border-white/[.07] bg-white/[.025] p-3.5 backdrop-blur-sm transition hover:border-[#f97316]/30 hover:bg-white/[.05]"
                >
                  <div className="mb-1.5 flex items-center gap-2 text-[#f97316]">
                    {f.i}
                    <span className="text-[12.5px] font-semibold text-[#f7ece4]">{f.t}</span>
                  </div>
                  <p className="text-[11.5px] leading-snug text-[#8d7566]">{f.d}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#8d7566]">
              <Chip tone="lime">AV1 · VP9 · OPUS</Chip>
              <Chip tone="cyan">NO UPLOAD</Chip>
              <Chip tone="neutral">ROYALTY-FREE PIPELINE</Chip>
            </div>
          </div>

          <div className="relative">
            <div
              className="absolute -inset-3 rounded-[26px] opacity-60 blur-2xl"
              style={{
                background:
                  'conic-gradient(from 210deg, rgba(249,115,22,.35), rgba(232,121,249,.3), rgba(34,211,238,.28), rgba(163,230,53,.22), rgba(249,115,22,.35))',
              }}
            />
            <div className="relative rounded-[22px] border border-white/[.1] bg-[#1a120d]/90 p-6 backdrop-blur-2xl">
              <div className="mb-5 flex items-center gap-2.5">
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#f97316] to-[#e879f9] text-black">
                  <IcoBolt size={18} />
                </div>
                <div>
                  <h2 className="text-[15px] font-semibold leading-tight">Sign in to Studio</h2>
                  <p className="text-[11px] text-[#8d7566]">Premium or Desktop entitlement required</p>
                </div>
              </div>

              <form onSubmit={signIn} className="space-y-3">
                <div>
                  <label htmlFor="rx-email" className="mb-1.5 block text-[11px] font-medium text-[#c9b3a3]">
                    Account email
                  </label>
                  <input
                    id="rx-email"
                    type="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@studio.com"
                    className="w-full rounded-xl border border-white/10 bg-[#120d0a] px-3.5 py-2.5 text-[13px] text-[#f7ece4] outline-none transition placeholder:text-[#6d5a4e] focus:border-[#f97316]/60 focus:ring-2 focus:ring-[#f97316]/20"
                  />
                </div>
                <div>
                  <label htmlFor="rx-pass" className="mb-1.5 block text-[11px] font-medium text-[#c9b3a3]">
                    Password
                  </label>
                  <input
                    id="rx-pass"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/10 bg-[#120d0a] px-3.5 py-2.5 text-[13px] text-[#f7ece4] outline-none transition placeholder:text-[#6d5a4e] focus:border-[#c084fc]/60 focus:ring-2 focus:ring-[#c084fc]/20"
                  />
                </div>

                {err ? (
                  <p className="rounded-xl border border-[#fb7185]/35 bg-[#fb7185]/10 px-3 py-2 text-[11.5px] leading-snug text-[#fda4af]">
                    {err}
                  </p>
                ) : null}

                {locked ? (
                  <div className="rounded-xl border border-[#fbbf24]/35 bg-[#fbbf24]/10 px-3 py-2.5">
                    <p className="text-[11.5px] leading-snug text-[#fcd34d]">
                      Signed in on the <strong className="uppercase">{locked}</strong> tier. Studio
                      needs Premium or Desktop.
                    </p>
                    <a
                      href="/settings"
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] px-3 py-1.5 text-[11px] font-semibold text-black"
                    >
                      <IcoSpark size={12} /> Upgrade plan
                    </a>
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-gradient-to-r from-[#f97316] via-[#fb923c] to-[#e879f9] py-2.5 text-[13px] font-semibold text-black transition hover:brightness-110 disabled:opacity-50"
                >
                  {busy ? 'Verifying entitlement…' : 'Enter Studio'}
                </button>
              </form>

              <div className="my-4 flex items-center gap-3">
                <span className="h-px flex-1 bg-white/[.08]" />
                <span className="text-[10px] uppercase tracking-[.18em] text-[#6d5a4e]">or</span>
                <span className="h-px flex-1 bg-white/[.08]" />
              </div>

              <button
                type="button"
                onClick={startDemo}
                className="w-full rounded-xl border border-[#22d3ee]/35 bg-[#22d3ee]/[.07] py-2.5 text-[12.5px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/15"
              >
                Explore a local demo session
              </button>
              <p className="mt-2.5 text-center text-[10.5px] leading-snug text-[#6d5a4e]">
                Demo runs entirely on this device with sample media. No account, no upload.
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

/* ── main page ───────────────────────────────────────────────────────────── */

export default function DesktopStudioPage() {
  const router = useRouter();
  const sfxRef = useRef<Sfx>(new Sfx());
  const sfx = sfxRef.current;

  const [booted, setBooted] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [muted, setMuted] = useState(false);
  const [installEvt, setInstallEvt] = useState<{ prompt: () => void } | null>(null);
  const [wide, setWide] = useState(true);
  const [pane, setPane] = useState<'stage' | 'controls' | 'library'>('stage');
  const [helpOpen, setHelpOpen] = useState(false);
  const [toasts, setToasts] = useState<{ id: number; text: string; tone: 'ok' | 'warn' | 'info' }[]>([]);

  const [params, setParams] = useState<Params>(DEFAULT_PARAMS);
  const [view, setView] = useState<View>(DEFAULT_VIEW);
  const [history, setHistory] = useState<HistoryItem[]>([]);

  const [file, setFile] = useState<File | null>(null);
  const [srcBitmap, setSrcBitmap] = useState<ImageBitmap | null>(null);
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [neuralBitmap, setNeuralBitmap] = useState<ImageBitmap | null>(null);
  const [neuralFor, setNeuralFor] = useState<string | null>(null);

  const [job, setJob] = useState<Job>({
    status: 'idle',
    stage: '',
    progress: 0,
    elapsed: 0,
    error: null,
    notice: null,
    engineUsed: null,
    outW: 0,
    outH: 0,
    outBytes: 0,
    url: null,
  });

  const [hw, setHw] = useState({
    cores: 4,
    memory: 8,
    gpu: 'Detecting…',
    webgpu: false,
    ep: 'wasm',
  });
  const [clock, setClock] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [holding, setHolding] = useState(false);

  const beforeRef = useRef<HTMLCanvasElement | null>(null);
  const afterRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const jobTimer = useRef<number | null>(null);
  const renderToken = useRef(0);
  const resultUrlRef = useRef<string | null>(null);
  const srcUrlRef = useRef<string | null>(null);
  const abortRef = useRef(false);
  const splitDrag = useRef(false);
  const panDrag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  const toast = useCallback((text: string, tone: 'ok' | 'warn' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  /* boot */
  useEffect(() => {
    setParams(readJSON(PARAMS_KEY, DEFAULT_PARAMS));
    setView(readJSON(VIEW_KEY, DEFAULT_VIEW));
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      if (raw) setHistory(JSON.parse(raw));
    } catch {
      /* ignore */
    }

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

    const cores = navigator.hardwareConcurrency || 4;
    const memory = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 8;
    const webgpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
    let gpu = 'Software rasteriser';
    try {
      const c = document.createElement('canvas');
      const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
      if (gl) {
        const dbg = gl.getExtension('WEBGL_debug_renderer_info');
        const r = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        if (typeof r === 'string' && r.trim()) gpu = r.replace(/ANGLE \(|\)$/g, '').slice(0, 46);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      /* keep fallback */
    }
    setHw({ cores, memory, gpu, webgpu, ep: webgpu ? 'webgpu' : 'wasm' });

    const saved = readJSON<Session | null>(SESSION_KEY, null);
    if (saved && saved.email) {
      setSession(saved);
      setBooted(true);
    } else {
      const token = localStorage.getItem('token');
      if (!token) {
        setBooted(true);
      } else {
        fetch(`${API_BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => r.json())
          .then((d) => {
            const tier = (d?.user?.tier || localStorage.getItem('tier') || 'free') as Tier;
            if (tier === 'premium' || tier === 'desktop') {
              const s: Session = { email: d?.user?.email || 'account', tier, demo: false, token };
              setSession(s);
              writeJSON(SESSION_KEY, s);
            }
          })
          .catch(() => undefined)
          .finally(() => setBooted(true));
      }
    }

    const tick = () =>
      setClock(
        new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      );
    tick();
    const iv = window.setInterval(tick, 1000);

    return () => {
      window.clearInterval(iv);
      window.removeEventListener('beforeinstallprompt', onBip);
      mq.removeEventListener?.('change', onMq);
      wq.removeEventListener?.('change', onW);
      if (jobTimer.current) window.clearInterval(jobTimer.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      if (srcUrlRef.current) URL.revokeObjectURL(srcUrlRef.current);
      sfx.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sfx.muted = muted;
  }, [muted, sfx]);

  useEffect(() => {
    if (session) writeJSON(SESSION_KEY, session);
  }, [session]);
  useEffect(() => {
    writeJSON(PARAMS_KEY, params);
  }, [params]);
  useEffect(() => {
    writeJSON(VIEW_KEY, view);
  }, [view]);
  useEffect(() => {
    writeJSON(HISTORY_KEY, history.slice(0, 8));
  }, [history]);

  const patch = useCallback(
    (p: Partial<Params>) => {
      setParams((old) => ({ ...old, ...p }));
    },
    []
  );

  const activeModel = useMemo(
    () => MODELS.find((m) => m.id === params.model) || MODELS[0],
    [params.model]
  );

  /* load a file */
  const loadFile = useCallback(
    async (f: File) => {
      if (!f.type.startsWith('image/')) {
        toast('Studio restores stills. Use the web Process page for video.', 'warn');
        sfx.fail();
        return;
      }
      if (f.size > 24 * 1024 * 1024) {
        toast('Image exceeds the 24 MB on-device budget.', 'warn');
        sfx.fail();
        return;
      }
      try {
        const bmp = await createImageBitmap(f);
        if (srcUrlRef.current) URL.revokeObjectURL(srcUrlRef.current);
        const url = URL.createObjectURL(f);
        srcUrlRef.current = url;
        setSrcUrl(url);
        setSrcBitmap((old) => {
          old?.close();
          return bmp;
        });
        setNeuralBitmap((old) => {
          old?.close();
          return null;
        });
        setNeuralFor(null);
        setFile(f);
        if (resultUrlRef.current) {
          URL.revokeObjectURL(resultUrlRef.current);
          resultUrlRef.current = null;
        }
        setJob({
          status: 'idle',
          stage: '',
          progress: 0,
          elapsed: 0,
          error: null,
          notice: null,
          engineUsed: null,
          outW: 0,
          outH: 0,
          outBytes: 0,
          url: null,
        });
        setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0, split: 50 }));
        sfx.open();
        toast(`Loaded ${f.name} · ${bmp.width}×${bmp.height}`, 'ok');
        if (!wide) setPane('stage');
      } catch {
        toast('Could not decode that image.', 'warn');
        sfx.fail();
      }
    },
    [sfx, toast, wide]
  );

  const loadChart = useCallback(async () => {
    const blob = await makeTestChart();
    await loadFile(new File([blob], 'reaganxs-test-chart.png', { type: 'image/png' }));
  }, [loadFile]);

  /* live preview */
  useEffect(() => {
    if (!srcBitmap) return;
    const token = ++renderToken.current;
    const handle = window.setTimeout(() => {
      if (token !== renderToken.current) return;
      const before = beforeRef.current;
      const after = afterRef.current;
      if (!before || !after) return;

      const base = neuralBitmap || srcBitmap;
      const factor = neuralBitmap ? 1 : params.scale;
      const tw = srcBitmap.width * factor;
      const th = srcBitmap.height * factor;
      const cap = 1240;
      const s = Math.min(1, cap / Math.max(tw, th));
      const pw = Math.max(2, Math.round(tw * s));
      const ph = Math.max(2, Math.round(th * s));

      before.width = pw;
      before.height = ph;
      after.width = pw;
      after.height = ph;

      const bc = before.getContext('2d', { willReadFrequently: false });
      const ac = after.getContext('2d', { willReadFrequently: true });
      if (!bc || !ac) return;

      drawUpscaled(bc, srcBitmap, srcBitmap.width, srcBitmap.height, pw, ph);
      drawUpscaled(ac, base, base.width, base.height, pw, ph);

      const data = ac.getImageData(0, 0, pw, ph);
      applyChain(data, params);
      ac.putImageData(data, 0, 0);
    }, 90);
    return () => window.clearTimeout(handle);
  }, [srcBitmap, neuralBitmap, params]);

  /* full pipeline */
  const runProcess = useCallback(async () => {
    if (!srcBitmap || !file || job.status === 'running') return;
    abortRef.current = false;
    const started = performance.now();
    if (jobTimer.current) window.clearInterval(jobTimer.current);
    jobTimer.current = window.setInterval(() => {
      setJob((j) => (j.status === 'running' ? { ...j, elapsed: performance.now() - started } : j));
    }, 80);

    const setStage = (stage: string, progress: number) =>
      setJob((j) => ({ ...j, stage, progress }));

    setJob({
      status: 'running',
      stage: 'decode',
      progress: 4,
      elapsed: 0,
      error: null,
      notice: null,
      engineUsed: null,
      outW: 0,
      outH: 0,
      outBytes: 0,
      url: null,
    });
    sfx.select();

    const yieldFrame = () => new Promise<void>((r) => window.setTimeout(r, 0));

    try {
      await yieldFrame();
      let base: ImageBitmap = srcBitmap;
      let engineUsed: Engine = 'dsp';
      let notice: string | null = null;

      const wantNeural = params.engine === 'neural';
      const cacheKey = `${params.model}:${file.name}:${file.size}`;

      if (wantNeural && neuralBitmap && neuralFor === cacheKey) {
        base = neuralBitmap;
        engineUsed = 'neural';
        setStage('neural', 34);
      } else if (wantNeural) {
        setStage('neural', 12);
        await yieldFrame();
        try {
          const mod = await import('@/lib/restore');
          const blob: Blob = await mod.restoreImage(file, activeModel.key);
          const bmp = await createImageBitmap(blob);
          if (abortRef.current) {
            bmp.close();
            throw new Error('cancelled');
          }
          setNeuralBitmap((old) => {
            old?.close();
            return bmp;
          });
          setNeuralFor(cacheKey);
          base = bmp;
          engineUsed = 'neural';
          setStage('neural', 34);
        } catch (e) {
          if (abortRef.current) throw e;
          notice =
            'Neural weights unavailable on this device — completed with the local DSP chain instead.';
          engineUsed = 'dsp';
          base = srcBitmap;
        }
      }

      if (abortRef.current) throw new Error('cancelled');

      setStage('upscale', 44);
      await yieldFrame();

      const factor = engineUsed === 'neural' ? 1 : params.scale;
      const maxSide = 4096;
      let tw = base.width * factor;
      let th = base.height * factor;
      const shrink = Math.min(1, maxSide / Math.max(tw, th));
      tw = Math.max(2, Math.round(tw * shrink));
      th = Math.max(2, Math.round(th * shrink));

      const work = document.createElement('canvas');
      work.width = tw;
      work.height = th;
      const wctx = work.getContext('2d', { willReadFrequently: true });
      if (!wctx) throw new Error('Canvas context unavailable.');
      drawUpscaled(wctx, base, base.width, base.height, tw, th);

      const img = wctx.getImageData(0, 0, tw, th);

      const passes: [string, number, () => void][] = [
        ['denoise', 56, () => applyChain(img, { ...params, deband: 0, contrast: 0, saturation: 0, sharpen: 0, grain: 0 })],
        ['deband', 66, () => applyChain(img, { ...params, denoise: 0, contrast: 0, saturation: 0, sharpen: 0, grain: 0 })],
        ['grade', 76, () => applyChain(img, { ...params, denoise: 0, deband: 0, sharpen: 0, grain: 0 })],
        ['sharpen', 86, () => applyChain(img, { ...params, denoise: 0, deband: 0, contrast: 0, saturation: 0, grain: 0 })],
        ['grain', 92, () => applyChain(img, { ...params, denoise: 0, deband: 0, contrast: 0, saturation: 0, sharpen: 0 })],
      ];

      for (const [name, prog, fn] of passes) {
        if (abortRef.current) throw new Error('cancelled');
        setStage(name, prog);
        await yieldFrame();
        fn();
      }

      wctx.putImageData(img, 0, 0);

      setStage('encode', 96);
      await yieldFrame();

      const mime =
        params.format === 'png' ? 'image/png' : params.format === 'jpeg' ? 'image/jpeg' : 'image/webp';
      let blob = await canvasToBlob(work, mime, params.quality / 100);
      let usedQuality = params.quality;

      if (params.optimize && params.format !== 'png') {
        const target = file.size;
        if (blob.size > target) {
          for (const q of [80, 70, 60, 50, 42]) {
            const candidate = await canvasToBlob(work, mime, q / 100);
            usedQuality = q;
            blob = candidate;
            if (candidate.size <= target) break;
          }
        }
      }

      if (abortRef.current) throw new Error('cancelled');

      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;

      const thumbC = document.createElement('canvas');
      const ts = 120 / Math.max(work.width, work.height);
      thumbC.width = Math.max(1, Math.round(work.width * ts));
      thumbC.height = Math.max(1, Math.round(work.height * ts));
      thumbC.getContext('2d')?.drawImage(work, 0, 0, thumbC.width, thumbC.height);
      const thumb = thumbC.toDataURL('image/jpeg', 0.6);

      const entry: HistoryItem = {
        id: `${Date.now()}`,
        name: file.name,
        at: Date.now(),
        thumb,
        params: { ...params, quality: usedQuality },
        srcBytes: file.size,
        outBytes: blob.size,
        w: work.width,
        h: work.height,
        engine: engineUsed,
      };
      setHistory((h) => [entry, ...h].slice(0, 8));

      if (jobTimer.current) window.clearInterval(jobTimer.current);
      setJob({
        status: 'done',
        stage: 'encode',
        progress: 100,
        elapsed: performance.now() - started,
        error: null,
        notice,
        engineUsed,
        outW: work.width,
        outH: work.height,
        outBytes: blob.size,
        url,
      });
      sfx.success();
      toast(
        `Restored ${work.width}×${work.height} · ${formatBytes(blob.size)}${
          usedQuality !== params.quality ? ` @ q${usedQuality}` : ''
        }`,
        'ok'
      );
    } catch (e) {
      if (jobTimer.current) window.clearInterval(jobTimer.current);
      const cancelled = e instanceof Error && e.message === 'cancelled';
      setJob((j) => ({
        ...j,
        status: cancelled ? 'idle' : 'error',
        stage: '',
        progress: 0,
        error: cancelled ? null : e instanceof Error ? e.message : 'Processing failed',
      }));
      if (cancelled) toast('Run cancelled.', 'info');
      else {
        sfx.fail();
        toast('Processing failed — see the run panel.', 'warn');
      }
    }
  }, [srcBitmap, file, job.status, params, activeModel, neuralBitmap, neuralFor, sfx, toast]);

  const cancelRun = useCallback(() => {
    abortRef.current = true;
  }, []);

  const exportResult = useCallback(() => {
    if (!job.url) {
      toast('Run the pipeline first to produce an export.', 'warn');
      return;
    }
    const a = document.createElement('a');
    a.href = job.url;
    const base = (file?.name || 'frame').replace(/\.[^.]+$/, '');
    a.download = `${base}_rx_${job.outW}x${job.outH}.${params.format === 'jpeg' ? 'jpg' : params.format}`;
    a.click();
    sfx.select();
    toast('Export saved to your downloads.', 'ok');
  }, [job.url, job.outW, job.outH, file, params.format, sfx, toast]);

  const ffmpegChain = useMemo(() => {
    const dn = (params.denoise / 100) * 3;
    const parts: string[] = [];
    if (params.denoise > 0)
      parts.push(`hqdn3d=${dn.toFixed(2)}:${dn.toFixed(2)}:${(dn * 1.8).toFixed(2)}:${(dn * 1.8).toFixed(2)}`);
    if (params.deband > 0) parts.push(`gradfun=${(0.6 + (params.deband / 100) * 1.6).toFixed(2)}:8`);
    if (params.contrast !== 0 || params.saturation !== 0)
      parts.push(
        `eq=contrast=${(1 + params.contrast / 100).toFixed(3)}:saturation=${(1 + params.saturation / 100).toFixed(3)}`
      );
    if (params.sharpen > 0) parts.push(`cas=${((params.sharpen / 100) * 0.8).toFixed(2)}`);
    if (params.grain > 0) parts.push(`noise=alls=${Math.round((params.grain / 100) * 14)}:allf=t`);
    const scale =
      params.scale === 1 ? '' : `scale=iw*${params.scale}:ih*${params.scale}:flags=lanczos+accurate_rnd`;
    const chain = [scale, ...parts].filter(Boolean).join(',');
    return chain || 'null';
  }, [params]);

  const copyChain = useCallback(async () => {
    const cmd = `-vf "${ffmpegChain}"`;
    try {
      await navigator.clipboard.writeText(cmd);
      sfx.select();
      toast('FFmpeg filter graph copied.', 'ok');
    } catch {
      toast('Clipboard blocked — select the graph text manually.', 'warn');
    }
  }, [ffmpegChain, sfx, toast]);

  const randomize = useCallback(() => {
    const r = (a: number, b: number) => Math.round(a + Math.random() * (b - a));
    patch({
      denoise: r(6, 62),
      deband: r(4, 48),
      contrast: r(-8, 14),
      saturation: r(-12, 18),
      sharpen: r(14, 66),
      grain: Math.random() > 0.65 ? r(6, 28) : 0,
    });
    sfx.tick();
    toast('Parameters randomised.', 'info');
  }, [patch, sfx, toast]);

  const resetParams = useCallback(() => {
    setParams((p) => ({ ...DEFAULT_PARAMS, model: p.model, engine: p.engine, format: p.format }));
    sfx.tick();
    toast('Chain reset to defaults.', 'info');
  }, [sfx, toast]);

  const signOut = useCallback(() => {
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem('token');
    localStorage.removeItem('tier');
    setSession(null);
    setSrcBitmap((b) => {
      b?.close();
      return null;
    });
    setNeuralBitmap((b) => {
      b?.close();
      return null;
    });
    setFile(null);
    sfx.select();
  }, [sfx]);

  const doInstall = useCallback(() => {
    if (installEvt) {
      installEvt.prompt();
      sfx.select();
    } else {
      toast('Use your browser menu → Install ReaganXS.', 'info');
    }
  }, [installEvt, sfx, toast]);

  /* shortcuts */
  useEffect(() => {
    if (!session) return;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        inputRef.current?.click();
      } else if (mod && e.key === 'Enter') {
        e.preventDefault();
        void runProcess();
      } else if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        exportResult();
      } else if (mod && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        resetParams();
      } else if (e.key === 'Escape') {
        if (helpOpen) setHelpOpen(false);
        else if (job.status === 'running') cancelRun();
      } else if (!typing && e.key === ' ') {
        e.preventDefault();
        setHolding(true);
      } else if (!typing && !mod && ['1', '2', '3', '4'].includes(e.key)) {
        const m = MODELS[Number(e.key) - 1];
        if (m) {
          patch({ model: m.id });
          sfx.select();
        }
      } else if (!typing && e.key === '?') {
        setHelpOpen((v) => !v);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === ' ') setHolding(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onUp);
    };
  }, [session, runProcess, exportResult, resetParams, cancelRun, job.status, helpOpen, patch, sfx]);

  /* stage interaction */
  const onSplitDown = (e: RPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    splitDrag.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onStageMove = (e: RPointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    if (splitDrag.current) {
      const pct = ((e.clientX - rect.left) / rect.width) * 100;
      setView((v) => ({ ...v, split: clamp(pct, 2, 98) }));
    } else if (panDrag.current) {
      const d = panDrag.current;
      setView((v) => ({ ...v, panX: d.px + (e.clientX - d.x), panY: d.py + (e.clientY - d.y) }));
    }
  };
  const onStageUp = () => {
    splitDrag.current = false;
    panDrag.current = null;
  };
  const onStageDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (view.zoom <= 1) return;
    panDrag.current = { x: e.clientX, y: e.clientY, px: view.panX, py: view.panY };
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setView((v) => ({ ...v, zoom: clamp(v.zoom * (e.deltaY > 0 ? 0.9 : 1.1), 0.4, 6) }));
  };

  const delta = job.outBytes && file ? ((job.outBytes - file.size) / file.size) * 100 : 0;
  const pixelGain = srcBitmap && job.outW ? (job.outW * job.outH) / (srcBitmap.width * srcBitmap.height) : 0;

  /* ── render ─────────────────────────────────────────────────────────── */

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
          onSession={(s) => {
            setSession(s);
            toast(`Welcome, ${s.email}`, 'ok');
          }}
          sfx={sfx}
          muted={muted}
          onMute={() => setMuted((m) => !m)}
          standalone={standalone}
          installReady={!!installEvt}
          onInstall={doInstall}
        />
      </>
    );
  }

  const showLeft = wide || pane === 'library';
  const showStage = wide || pane === 'stage';
  const showRight = wide || pane === 'controls';

  return (
    <div className="rx-root relative flex h-full w-full flex-col overflow-hidden bg-[#120d0a] text-[#f7ece4]">
      <StyleBlock />

      <div
        className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            'radial-gradient(900px 460px at 8% -10%, rgba(249,115,22,.14), transparent 60%), radial-gradient(760px 420px at 96% 4%, rgba(192,132,252,.13), transparent 60%), radial-gradient(680px 480px at 50% 118%, rgba(34,211,238,.08), transparent 62%)',
        }}
      />

      {/* ── title bar ── */}
      <header className="relative z-30 flex h-11 shrink-0 items-center gap-2.5 border-b border-white/[.08] bg-[#160f0b]/85 px-3 backdrop-blur-xl">
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={signOut}
            aria-label="Sign out of Studio"
            className="h-2.5 w-2.5 rounded-full bg-[#fb7185]/85 transition hover:brightness-125"
          />
          <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#a3e635]/70" />
        </div>

        <div className="ml-1.5 flex items-center gap-2">
          <div className="grid h-6 w-6 place-items-center rounded-md bg-gradient-to-br from-[#f97316] to-[#e879f9] text-black">
            <IcoBolt size={13} />
          </div>
          <span className="text-[12.5px] font-semibold tracking-tight">
            Reagan<span className="text-[#c084fc]">XS</span>
            <span className="ml-1.5 font-normal text-[#8d7566]">Studio</span>
          </span>
        </div>

        <div className="ml-1 hidden items-center gap-1.5 sm:flex">
          <Chip tone={session.demo ? 'cyan' : session.tier === 'desktop' ? 'violet' : 'orange'}>
            {session.demo ? 'DEMO SESSION' : session.tier.toUpperCase()}
          </Chip>
          <Chip tone={standalone ? 'lime' : 'neutral'}>
            {standalone ? 'STANDALONE' : 'WINDOWED'}
          </Chip>
          <Chip tone={hw.webgpu ? 'lime' : 'neutral'}>{hw.ep.toUpperCase()}</Chip>
        </div>

        {!wide ? (
          <div className="mx-auto flex rounded-lg border border-white/10 bg-white/[.03] p-0.5">
            {(['library', 'stage', 'controls'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  setPane(p);
                  sfx.tick();
                }}
                className={`rounded-md px-2.5 py-1 text-[10.5px] font-medium capitalize transition ${
                  pane === p ? 'bg-[#f97316]/20 text-[#fdba74]' : 'text-[#8d7566]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5">
          {installEvt && !standalone ? (
            <button
              type="button"
              onClick={doInstall}
              className="hidden items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-2.5 py-1 text-[11px] text-[#d8b4fe] transition hover:bg-[#c084fc]/20 sm:flex"
            >
              <IcoInstall size={13} /> Install
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            className="rounded-lg border border-white/10 bg-white/[.03] px-2 py-1 font-mono text-[11px] text-[#8d7566] transition hover:text-[#c9b3a3]"
            aria-label="Keyboard shortcuts"
          >
            ?
          </button>
          <button
            type="button"
            onClick={() => {
              setMuted((m) => !m);
              if (muted) sfx.select();
            }}
            aria-label={muted ? 'Unmute interface sound' : 'Mute interface sound'}
            className={`rounded-lg border p-1.5 transition ${
              muted
                ? 'border-white/10 bg-white/[.03] text-[#8d7566] hover:text-[#c9b3a3]'
                : 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#67e8f9]'
            }`}
          >
            {muted ? <IcoMute size={14} /> : <IcoSound size={14} />}
          </button>
          <button
            type="button"
            onClick={signOut}
            className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:border-[#fb7185]/40 hover:text-[#fda4af]"
            aria-label="Sign out"
          >
            <IcoOut size={14} />
          </button>
        </div>
      </header>

      {/* ── body ── */}
      <div className="relative z-10 flex min-h-0 flex-1">
        {/* left rail */}
        {showLeft ? (
          <aside className="rx-scroll flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-r border-white/[.06] p-3 lg:w-[268px]">
            <Panel title="Session" icon={<IcoKey size={13} />}>
              <div className="space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#f97316]/25 to-[#c084fc]/25 text-[11px] font-bold text-[#fdba74]">
                    {session.email.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-medium">{session.email}</p>
                    <p className="text-[10px] text-[#8d7566]">
                      {session.demo ? 'Local demo · nothing uploaded' : 'Entitlement verified'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="rounded-lg border border-white/[.07] bg-white/[.02] px-2 py-1.5">
                    <p className="text-[#8d7566]">Transport</p>
                    <p className="font-mono text-[#a3e635]">on-device</p>
                  </div>
                  <div className="rounded-lg border border-white/[.07] bg-white/[.02] px-2 py-1.5">
                    <p className="text-[#8d7566]">Uploads</p>
                    <p className="font-mono text-[#67e8f9]">0 bytes</p>
                  </div>
                </div>
              </div>
            </Panel>

            <Panel title="Hardware" icon={<IcoChip size={13} />}>
              <div className="space-y-2.5">
                <p className="truncate font-mono text-[10.5px] text-[#c9b3a3]" title={hw.gpu}>
                  {hw.gpu}
                </p>
                <Meter value={(hw.cores / 16) * 100} accent="#f97316" label="cores" />
                <Meter value={(hw.memory / 16) * 100} accent="#c084fc" label="memory" />
                <Meter value={hw.webgpu ? 100 : 42} accent={hw.webgpu ? '#a3e635' : '#fbbf24'} label="accel" />
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <Chip tone="neutral">{hw.cores} threads</Chip>
                  <Chip tone="neutral">{hw.memory} GB</Chip>
                  <Chip tone={hw.webgpu ? 'lime' : 'orange'}>{hw.ep}</Chip>
                </div>
              </div>
            </Panel>

            <Panel
              title="Model"
              icon={<IcoSpark size={13} />}
              right={<span className="font-mono text-[10px] text-[#6d5a4e]">1–4</span>}
            >
              <div className="space-y-1.5">
                {MODELS.map((m, i) => {
                  const on = params.model === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        patch({ model: m.id });
                        sfx.select();
                      }}
                      className={`w-full rounded-xl border p-2.5 text-left transition ${
                        on
                          ? 'border-[#f97316]/50 bg-gradient-to-r from-[#f97316]/12 to-[#c084fc]/[.07]'
                          : 'border-white/[.07] bg-white/[.02] hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`grid h-4 w-4 shrink-0 place-items-center rounded font-mono text-[9px] ${
                            on ? 'bg-[#f97316] text-black' : 'bg-white/[.07] text-[#8d7566]'
                          }`}
                        >
                          {i + 1}
                        </span>
                        <span className="truncate text-[12px] font-medium">{m.name}</span>
                      </div>
                      <p className="mt-1 pl-6 text-[10px] text-[#8d7566]">{m.family}</p>
                      {on ? (
                        <div className="mt-2 space-y-1.5 pl-6">
                          <p className="text-[10px] leading-snug text-[#c9b3a3]">{m.note}</p>
                          <Meter value={m.speed} accent="#22d3ee" label="speed" />
                          <Meter value={m.quality} accent="#e879f9" label="detail" />
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </Panel>

            <Panel title="Presets" icon={<IcoWave size={13} />}>
              <div className="grid grid-cols-2 gap-1.5">
                {PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    title={p.hint}
                    onClick={() => {
                      patch(p.patch);
                      sfx.tick();
                      toast(`Preset · ${p.name}`, 'info');
                    }}
                    className="rounded-lg border border-white/[.07] bg-white/[.02] px-2 py-2 text-left text-[10.5px] font-medium text-[#c9b3a3] transition hover:border-[#c084fc]/40 hover:bg-[#c084fc]/[.08] hover:text-[#f7ece4]"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
            </Panel>

            <Panel
              title="Library"
              icon={<IcoFolder size={13} />}
              right={
                history.length ? (
                  <button
                    type="button"
                    onClick={() => {
                      setHistory([]);
                      sfx.tick();
                      toast('Library cleared.', 'info');
                    }}
                    className="rounded p-1 text-[#6d5a4e] transition hover:text-[#fda4af]"
                    aria-label="Clear library"
                  >
                    <IcoTrash size={12} />
                  </button>
                ) : null
              }
            >
              {history.length === 0 ? (
                <p className="text-[10.5px] leading-snug text-[#6d5a4e]">
                  Completed runs land here with their full parameter set. Nothing yet.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {history.map((h) => (
                    <div
                      key={h.id}
                      className="group flex items-center gap-2 rounded-lg border border-white/[.06] bg-white/[.02] p-1.5"
                    >
                      <img
                        src={h.thumb}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded object-cover ring-1 ring-white/10"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setParams(h.params);
                          sfx.select();
                          toast(`Recalled settings from ${h.name}`, 'info');
                        }}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="truncate text-[10.5px] font-medium text-[#c9b3a3]">{h.name}</p>
                        <p className="font-mono text-[9.5px] text-[#6d5a4e]">
                          {h.w}×{h.h} · {formatBytes(h.outBytes)}
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHistory((all) => all.filter((x) => x.id !== h.id));
                          sfx.tick();
                        }}
                        className="rounded p-1 text-[#6d5a4e] opacity-0 transition hover:text-[#fda4af] group-hover:opacity-100"
                        aria-label={`Remove ${h.name}`}
                      >
                        <IcoClose size={11} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </aside>
        ) : null}

        {/* stage */}
        {showStage ? (
          <main className="flex min-w-0 flex-1 flex-col">
            {/* toolbar */}
            <div className="flex h-11 shrink-0 items-center gap-1.5 border-b border-white/[.06] bg-[#1a120d]/60 px-3">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-[11px] text-[#c9b3a3] transition hover:border-[#f97316]/40 hover:text-[#fdba74]"
              >
                <IcoFolder size={13} /> Open
              </button>
              <button
                type="button"
                onClick={() => void loadChart()}
                className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-[11px] text-[#c9b3a3] transition hover:border-[#22d3ee]/40 hover:text-[#67e8f9] sm:flex"
              >
                <IcoGrid size={13} /> Test chart
              </button>

              <span className="mx-1 h-5 w-px bg-white/10" />

              <Toggle label="Split" on={view.split > 2 && view.split < 98} icon={<IcoSplit size={12} />} onClick={() => { setView((v) => ({ ...v, split: v.split > 2 && v.split < 98 ? 100 : 50 })); sfx.tick(); }} />
              <Toggle label="Grid" on={view.grid} icon={<IcoGrid size={12} />} onClick={() => { setView((v) => ({ ...v, grid: !v.grid })); sfx.tick(); }} />
              <Toggle label="Checker" on={view.checker} icon={<IcoChecker size={12} />} onClick={() => { setView((v) => ({ ...v, checker: !v.checker })); sfx.tick(); }} />

              <span className="mx-1 hidden h-5 w-px bg-white/10 sm:block" />

              <div className="hidden items-center gap-1 sm:flex">
                <button type="button" aria-label="Zoom out" onClick={() => setView((v) => ({ ...v, zoom: clamp(v.zoom * 0.85, 0.4, 6) }))} className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:text-[#c9b3a3]">
                  <IcoZoomOut size={13} />
                </button>
                <span className="w-11 text-center font-mono text-[10.5px] text-[#c9b3a3]">
                  {Math.round(view.zoom * 100)}%
                </span>
                <button type="button" aria-label="Zoom in" onClick={() => setView((v) => ({ ...v, zoom: clamp(v.zoom * 1.15, 0.4, 6) }))} className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:text-[#c9b3a3]">
                  <IcoZoomIn size={13} />
                </button>
                <button type="button" aria-label="Fit to view" onClick={() => { setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0 })); sfx.tick(); }} className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:text-[#c9b3a3]">
                  <IcoFit size={13} />
                </button>
              </div>

              <div className="ml-auto flex items-center gap-1.5">
                {job.status === 'running' ? (
                  <button
                    type="button"
                    onClick={cancelRun}
                    className="flex items-center gap-1.5 rounded-lg border border-[#fb7185]/45 bg-[#fb7185]/12 px-3 py-1.5 text-[11px] font-medium text-[#fda4af] transition hover:bg-[#fb7185]/20"
                  >
                    <IcoClose size={12} /> Cancel
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void runProcess()}
                    disabled={!srcBitmap}
                    className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] px-3.5 py-1.5 text-[11.5px] font-semibold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35"
                  >
                    <IcoPlay size={12} /> Restore
                  </button>
                )}
                <button
                  type="button"
                  onClick={exportResult}
                  disabled={!job.url}
                  className="flex items-center gap-1.5 rounded-lg border border-[#a3e635]/40 bg-[#a3e635]/10 px-3 py-1.5 text-[11px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/20 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <IcoDownload size={12} /> Export
                </button>
              </div>
            </div>

            {/* canvas stage */}
            <div
              ref={stageRef}
              onPointerMove={onStageMove}
              onPointerUp={onStageUp}
              onPointerLeave={onStageUp}
              onPointerDown={onStageDown}
              onWheel={onWheel}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const f = e.dataTransfer.files?.[0];
                if (f) void loadFile(f);
              }}
              className={`rx-stage relative min-h-0 flex-1 overflow-hidden ${
                view.checker ? 'rx-checker' : ''
              } ${dragOver ? 'ring-2 ring-inset ring-[#f97316]' : ''} ${
                view.zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''
              }`}
            >
              {!srcBitmap ? (
                <div className="absolute inset-0 grid place-items-center p-6">
                  <div className="relative w-full max-w-md text-center">
                    <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-64 w-64 -translate-x-1/2 -translate-y-1/2">
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="rx-ring absolute inset-0 rounded-full border border-[#f97316]/25"
                          style={{ animationDelay: `${i * 1.1}s` }}
                        />
                      ))}
                    </div>
                    <div className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#f97316]/20 to-[#c084fc]/20 text-[#fdba74]">
                      <IcoFolder size={26} />
                    </div>
                    <h2 className="text-[19px] font-semibold tracking-tight">Drop a frame to begin</h2>
                    <p className="mx-auto mt-2 max-w-sm text-[12.5px] leading-relaxed text-[#8d7566]">
                      PNG, JPEG, WebP or AVIF up to 24 MB. Everything decodes, restores and encodes
                      on this device — no bytes leave the machine.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => inputRef.current?.click()}
                        className="rounded-xl bg-gradient-to-r from-[#f97316] to-[#e879f9] px-4 py-2.5 text-[12.5px] font-semibold text-black transition hover:brightness-110"
                      >
                        Choose image
                      </button>
                      <button
                        type="button"
                        onClick={() => void loadChart()}
                        className="rounded-xl border border-[#22d3ee]/40 bg-[#22d3ee]/[.08] px-4 py-2.5 text-[12.5px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/16"
                      >
                        Load test chart
                      </button>
                    </div>
                    <p className="mt-4 font-mono text-[10px] tracking-wider text-[#6d5a4e]">
                      ⌘O OPEN · ⌘↵ RESTORE · ⌘S EXPORT
                    </p>
                  </div>
                </div>
              ) : (
                <div className="absolute inset-0 grid place-items-center p-4">
                  <div
                    className="relative max-h-full max-w-full"
                    style={{
                      transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`,
                      transition: panDrag.current ? 'none' : 'transform .18s cubic-bezier(.2,.8,.3,1)',
                      aspectRatio: `${srcBitmap.width} / ${srcBitmap.height}`,
                      width: 'min(100%, calc((100vh - 260px) * ' + srcBitmap.width / srcBitmap.height + '))',
                    }}
                  >
                    <canvas
                      ref={beforeRef}
                      className="absolute inset-0 h-full w-full rounded-lg"
                      style={{ imageRendering: view.zoom > 2 ? 'pixelated' : 'auto' }}
                    />
                    <div
                      className="absolute inset-0 overflow-hidden rounded-lg"
                      style={{
                        clipPath: `inset(0 ${100 - (holding ? 0 : view.split)}% 0 0)`,
                      }}
                    >
                      <canvas
                        ref={afterRef}
                        className="absolute inset-0 h-full w-full"
                        style={{ imageRendering: view.zoom > 2 ? 'pixelated' : 'auto' }}
                      />
                    </div>

                    {view.grid ? <div className="rx-grid pointer-events-none absolute inset-0 rounded-lg" /> : null}

                    <div className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-white/15" />

                    {!holding && view.split > 2 && view.split < 98 ? (
                      <div
                        onPointerDown={onSplitDown}
                        className="absolute inset-y-0 z-20 -ml-3 w-6 cursor-ew-resize touch-none"
                        style={{ left: `${view.split}%` }}
                        role="separator"
                        aria-label="Before / after divider"
                      >
                        <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gradient-to-b from-[#f97316] via-[#e879f9] to-[#22d3ee]" />
                        <div className="absolute left-1/2 top-1/2 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-[#1a120d]/90 text-[#fdba74] shadow-lg backdrop-blur">
                          <IcoSplit size={13} />
                        </div>
                      </div>
                    ) : null}

                    <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[9.5px] tracking-wider text-[#c9b3a3] backdrop-blur">
                      SOURCE {srcBitmap.width}×{srcBitmap.height}
                    </span>
                    <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[9.5px] tracking-wider text-[#bef264] backdrop-blur">
                      {params.engine === 'neural' ? activeModel.name.toUpperCase() : 'LOCAL DSP'} ·{' '}
                      {params.scale}×
                    </span>

                    {job.status === 'running' ? (
                      <>
                        <div className="rx-scan pointer-events-none absolute inset-0 rounded-lg" />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-lg bg-black/70 px-3 py-2 backdrop-blur">
                          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
                            <span className="uppercase tracking-widest text-[#fdba74]">
                              {job.stage}
                            </span>
                            <span className="text-[#c9b3a3]">
                              {Math.round(job.progress)}% · {formatClock(job.elapsed)}
                            </span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] transition-[width] duration-300"
                              style={{ width: `${job.progress}%` }}
                            />
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>
              )}

              {srcBitmap ? (
                <button
                  type="button"
                  onPointerDown={() => setHolding(true)}
                  onPointerUp={() => setHolding(false)}
                  onPointerLeave={() => setHolding(false)}
                  className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-[#1a120d]/85 px-3.5 py-1.5 text-[10.5px] font-medium text-[#c9b3a3] backdrop-blur transition hover:border-[#f97316]/40 hover:text-[#fdba74]"
                >
                  {holding ? 'Showing source' : 'Hold to compare · Space'}
                </button>
              ) : null}
            </div>

            {/* pipeline strip */}
            <div className="rx-scroll flex h-[52px] shrink-0 items-center gap-1.5 overflow-x-auto border-t border-white/[.06] bg-[#1a120d]/60 px-3">
              {STAGES.map((s) => {
                const active = job.status === 'running' && job.stage === s;
                const done = job.status === 'done' || (job.status === 'running' && STAGES.indexOf(job.stage as typeof STAGES[number]) > STAGES.indexOf(s));
                const skipped = s === 'neural' && (params.engine === 'dsp' || job.engineUsed === 'dsp');
                return (
                  <div
                    key={s}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition ${
                      active
                        ? 'border-[#f97316]/60 bg-[#f97316]/15 text-[#fdba74]'
                        : done && !skipped
                          ? 'border-[#a3e635]/30 bg-[#a3e635]/[.07] text-[#bef264]'
                          : skipped
                            ? 'border-white/[.05] bg-white/[.01] text-[#5c4b41] line-through'
                            : 'border-white/[.07] bg-white/[.02] text-[#6d5a4e]'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        active ? 'animate-pulse bg-[#f97316]' : done && !skipped ? 'bg-[#a3e635]' : 'bg-white/15'
                      }`}
                    />
                    {s}
                  </div>
                );
              })}
              <div className="ml-auto flex shrink-0 items-center gap-2 pl-3 font-mono text-[10px] text-[#6d5a4e]">
                {job.status === 'done' ? (
                  <>
                    <span className="text-[#bef264]">{job.outW}×{job.outH}</span>
                    <span>·</span>
                    <span>{formatBytes(job.outBytes)}</span>
                    <span>·</span>
                    <span>{formatClock(job.elapsed)}</span>
                  </>
                ) : (
                  <span>idle</span>
                )}
              </div>
            </div>
          </main>
        ) : null}

        {/* right rail */}
        {showRight ? (
          <aside className="rx-scroll flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-l border-white/[.06] p-3 lg:w-[320px]">
            <Panel
              title="Engine"
              icon={<IcoBolt size={13} />}
              right={
                <div className="flex gap-1">
                  <button type="button" onClick={randomize} aria-label="Randomise parameters" className="rounded p-1 text-[#8d7566] transition hover:text-[#c084fc]">
                    <IcoDice size={13} />
                  </button>
                  <button type="button" onClick={resetParams} aria-label="Reset parameters" className="rounded p-1 text-[#8d7566] transition hover:text-[#f97316]">
                    <IcoReset size={13} />
                  </button>
                </div>
              }
            >
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-1.5">
                  {(['neural', 'dsp'] as Engine[]).map((e) => (
                    <button
                      key={e}
                      type="button"
                      onClick={() => {
                        patch({ engine: e });
                        sfx.select();
                      }}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition ${
                        params.engine === e
                          ? 'border-[#c084fc]/50 bg-[#c084fc]/12 text-[#d8b4fe]'
                          : 'border-white/[.07] bg-white/[.02] text-[#8d7566] hover:border-white/20'
                      }`}
                    >
                      {e === 'neural' ? 'Neural ONNX' : 'Local DSP'}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] leading-snug text-[#6d5a4e]">
                  {params.engine === 'neural'
                    ? `Runs ${activeModel.name} through ONNX Runtime Web, then shapes the result with the chain below. Falls back to DSP if weights are unavailable.`
                    : 'Pure canvas convolution chain — deterministic, instant, no model download.'}
                </p>

                <div>
                  <p className="mb-1.5 text-[11px] font-medium text-[#c9b3a3]">Upscale factor</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([1, 2, 4] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          patch({ scale: s });
                          sfx.tick();
                        }}
                        className={`rounded-lg border py-1.5 font-mono text-[11px] transition ${
                          params.scale === s
                            ? 'border-[#f97316]/50 bg-[#f97316]/12 text-[#fdba74]'
                            : 'border-white/[.07] bg-white/[.02] text-[#8d7566] hover:border-white/20'
                        }`}
                      >
                        {s}×
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </Panel>

            <Panel title="Restoration chain" icon={<IcoWave size={13} />}>
              <div className="space-y-3.5">
                <Slider label="Denoise" value={params.denoise} min={0} max={100} accent="#22d3ee" onChange={(v) => patch({ denoise: v })} onCommit={() => sfx.tick()} hint="Edge-preserving cleanup · hqdn3d" />
                <Slider label="Deband" value={params.deband} min={0} max={100} accent="#c084fc" onChange={(v) => patch({ deband: v })} onCommit={() => sfx.tick()} hint="Gradient dither · gradfun" />
                <Slider label="Contrast" value={params.contrast} min={-50} max={50} accent="#f97316" onChange={(v) => patch({ contrast: v })} onCommit={() => sfx.tick()} />
                <Slider label="Saturation" value={params.saturation} min={-50} max={50} accent="#e879f9" onChange={(v) => patch({ saturation: v })} onCommit={() => sfx.tick()} />
                <Slider label="Sharpen" value={params.sharpen} min={0} max={100} accent="#a3e635" onChange={(v) => patch({ sharpen: v })} onCommit={() => sfx.tick()} hint="Halo-clamped adaptive · cas" />
                <Slider label="Grain" value={params.grain} min={0} max={100} accent="#fbbf24" onChange={(v) => patch({ grain: v })} onCommit={() => sfx.tick()} />
              </div>
            </Panel>

            <Panel title="Export" icon={<IcoDownload size={13} />}>
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-1.5">
                  {(['png', 'jpeg', 'webp'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        patch({ format: f });
                        sfx.tick();
                      }}
                      className={`rounded-lg border py-1.5 font-mono text-[10.5px] uppercase transition ${
                        params.format === f
                          ? 'border-[#a3e635]/45 bg-[#a3e635]/12 text-[#bef264]'
                          : 'border-white/[.07] bg-white/[.02] text-[#8d7566] hover:border-white/20'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
                <Slider
                  label="Quality"
                  value={params.quality}
                  min={40}
                  max={100}
                  accent="#a3e635"
                  onChange={(v) => patch({ quality: v })}
                  onCommit={() => sfx.tick()}
                />
                <Toggle
                  label="Size-gate to source"
                  on={params.optimize}
                  onClick={() => {
                    patch({ optimize: !params.optimize });
                    sfx.tick();
                  }}
                  icon={<IcoBolt size={12} />}
                />
                <p className="text-[10px] leading-snug text-[#6d5a4e]">
                  Steps quality down until the export fits under the source size — the same
                  compress-first rule the backend worker enforces.
                </p>
              </div>
            </Panel>

            <Panel title="FFmpeg graph" icon={<IcoCopy size={13} />}>
              <div className="space-y-2">
                <pre className="rx-scroll max-h-24 overflow-auto rounded-lg border border-white/[.07] bg-[#0f0b09] p-2.5 font-mono text-[10px] leading-relaxed text-[#bef264]">
{`-vf "${ffmpegChain}"`}
                </pre>
                <button
                  type="button"
                  onClick={() => void copyChain()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#a3e635]/35 bg-[#a3e635]/[.08] py-2 text-[11px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/16"
                >
                  <IcoCopy size={12} /> Copy filter graph
                </button>
              </div>
            </Panel>

            <Panel title="Run report" icon={<IcoSpark size={13} />}>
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
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                      <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">Pixels</p>
                      <p className="font-mono text-[16px] font-semibold text-[#c084fc]">
                        {pixelGain.toFixed(1)}×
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
                      <span className="font-mono text-[#c9b3a3]">{formatBytes(file?.size || 0)}</span>
                    </div>
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[#8d7566]">Export</span>
                      <span className="font-mono text-[#c9b3a3]">{formatBytes(job.outBytes)}</span>
                    </div>
                    <div className="h-px bg-white/[.07]" />
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[#8d7566]">Delta</span>
                      <span
                        className="font-mono font-semibold"
                        style={{ color: delta <= 0 ? '#a3e635' : '#fbbf24' }}
                      >
                        {delta > 0 ? '+' : ''}
                        {delta.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[#8d7566]">Engine</span>
                      <span className="font-mono text-[#d8b4fe]">
                        {job.engineUsed === 'neural' ? activeModel.name : 'local dsp'}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={exportResult}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#22d3ee] py-2.5 text-[12px] font-semibold text-black transition hover:brightness-110"
                  >
                    <IcoDownload size={13} /> Download result
                  </button>
                </div>
              ) : job.status === 'running' ? (
                <div className="space-y-2">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-[#fdba74]">
                    {job.stage}…
                  </p>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/[.07]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#f97316] to-[#e879f9] transition-[width] duration-300"
                      style={{ width: `${job.progress}%` }}
                    />
                  </div>
                  <p className="font-mono text-[10px] text-[#6d5a4e]">
                    {formatClock(job.elapsed)} elapsed · esc to cancel
                  </p>
                </div>
              ) : (
                <p className="text-[10.5px] leading-snug text-[#6d5a4e]">
                  Load a frame and press Restore. The report shows pixel gain, runtime, size delta
                  and which engine actually executed.
                </p>
              )}
            </Panel>
          </aside>
        ) : null}
      </div>

      {/* status bar */}
      <footer className="relative z-20 flex h-7 shrink-0 items-center gap-2.5 border-t border-white/[.08] bg-[#160f0b]/85 px-3 font-mono text-[10px] text-[#6d5a4e]">
        <span className="flex items-center gap-1.5 text-[#a3e635]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#a3e635]" />
          ready
        </span>
        <span className="h-3 w-px bg-white/10" />
        <span className="truncate">{file ? file.name : 'no frame loaded'}</span>
        {srcBitmap ? (
          <>
            <span className="hidden h-3 w-px bg-white/10 sm:block" />
            <span className="hidden sm:inline">
              {srcBitmap.width}×{srcBitmap.height} → {srcBitmap.width * params.scale}×
              {srcBitmap.height * params.scale}
            </span>
          </>
        ) : null}
        <span className="ml-auto hidden items-center gap-2.5 md:flex">
          <span>{activeModel.name}</span>
          <span className="h-3 w-px bg-white/10" />
          <span>{hw.ep}</span>
          <span className="h-3 w-px bg-white/10" />
          <span>{params.format.toUpperCase()} q{params.quality}</span>
        </span>
        <span className="h-3 w-px bg-white/10" />
        <span className="text-[#c9b3a3]">{clock}</span>
      </footer>

      {/* toasts */}
      <div className="pointer-events-none absolute bottom-11 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-1.5">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`rx-toast pointer-events-auto rounded-xl border px-3.5 py-2 text-[11.5px] backdrop-blur-xl ${
              t.tone === 'ok'
                ? 'border-[#a3e635]/40 bg-[#1c2416]/90 text-[#bef264]'
                : t.tone === 'warn'
                  ? 'border-[#fbbf24]/40 bg-[#241d10]/90 text-[#fcd34d]'
                  : 'border-[#22d3ee]/35 bg-[#101f22]/90 text-[#67e8f9]'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* help */}
      {helpOpen ? (
        <div
          className="absolute inset-0 z-50 grid place-items-center bg-black/65 p-6 backdrop-blur-sm"
          onClick={() => setHelpOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-white/12 bg-[#1a120d] p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center gap-2">
              <IcoKey size={16} />
              <h2 className="text-[15px] font-semibold">Studio shortcuts</h2>
              <button
                type="button"
                onClick={() => setHelpOpen(false)}
                className="ml-auto rounded p-1 text-[#8d7566] hover:text-[#f7ece4]"
                aria-label="Close"
              >
                <IcoClose size={14} />
              </button>
            </div>
            <div className="space-y-1.5">
              {[
                ['⌘ / Ctrl + O', 'Open an image'],
                ['⌘ / Ctrl + Enter', 'Run the restoration pipeline'],
                ['⌘ / Ctrl + S', 'Export the current result'],
                ['⌘ / Ctrl + R', 'Reset the filter chain'],
                ['Space (hold)', 'Reveal the untouched source'],
                ['1 – 4', 'Switch restoration model'],
                ['⌘ / Ctrl + wheel', 'Zoom the stage'],
                ['Esc', 'Cancel a run · close this panel'],
              ].map(([k, d]) => (
                <div key={k} className="flex items-center justify-between gap-4 rounded-lg bg-white/[.02] px-3 py-2">
                  <kbd className="rounded border border-white/12 bg-white/[.05] px-2 py-0.5 font-mono text-[10.5px] text-[#fdba74]">
                    {k}
                  </kbd>
                  <span className="text-right text-[11.5px] text-[#c9b3a3]">{d}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/avif,image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void loadFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}

/* ── scoped styles ───────────────────────────────────────────────────────── */

function StyleBlock() {
  return (
    <style>{`
      .rx-root, .rx-root * { box-sizing: border-box; }
      .rx-root {
        font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
        -webkit-font-smoothing: antialiased;
        overscroll-behavior: none;
      }
      .rx-root :focus-visible {
        outline: 2px solid #f97316;
        outline-offset: 2px;
        border-radius: 6px;
      }
      .rx-scroll { scrollbar-width: thin; scrollbar-color: #6b4a33 #1a120d; }
      .rx-scroll::-webkit-scrollbar { width: 9px; height: 9px; }
      .rx-scroll::-webkit-scrollbar-track { background: #150f0b; border-radius: 8px; }
      .rx-scroll::-webkit-scrollbar-thumb {
        background: linear-gradient(180deg,#8a4f28,#6b3f6d);
        border-radius: 8px;
        border: 2px solid #150f0b;
      }
      .rx-scroll::-webkit-scrollbar-thumb:hover {
        background: linear-gradient(180deg,#f97316,#c084fc);
      }
      .rx-scroll::-webkit-scrollbar-corner { background: #150f0b; }

      .rx-range {
        -webkit-appearance: none; appearance: none;
        width: 100%; height: 18px; background: transparent; cursor: pointer; display: block;
      }
      .rx-range::-webkit-slider-runnable-track {
        height: 4px; border-radius: 999px;
        background: linear-gradient(90deg, var(--accent) 0%, var(--accent) var(--pct), rgba(255,255,255,.09) var(--pct), rgba(255,255,255,.09) 100%);
      }
      .rx-range::-moz-range-track {
        height: 4px; border-radius: 999px;
        background: linear-gradient(90deg, var(--accent) 0%, var(--accent) var(--pct), rgba(255,255,255,.09) var(--pct), rgba(255,255,255,.09) 100%);
      }
      .rx-range::-webkit-slider-thumb {
        -webkit-appearance: none; appearance: none;
        width: 13px; height: 13px; margin-top: -4.5px; border-radius: 50%;
        background: #f7ece4; border: 2px solid var(--accent);
        box-shadow: 0 0 0 3px rgba(0,0,0,.35), 0 0 10px var(--accent);
        transition: transform .12s ease;
      }
      .rx-range::-moz-range-thumb {
        width: 13px; height: 13px; border-radius: 50%;
        background: #f7ece4; border: 2px solid var(--accent);
        box-shadow: 0 0 0 3px rgba(0,0,0,.35), 0 0 10px var(--accent);
      }
      .rx-range:hover::-webkit-slider-thumb { transform: scale(1.18); }
      .rx-range:active::-webkit-slider-thumb { transform: scale(1.05); }

      .rx-checker {
        background-color: #100c09;
        background-image:
          linear-gradient(45deg, rgba(255,255,255,.028) 25%, transparent 25%),
          linear-gradient(-45deg, rgba(255,255,255,.028) 25%, transparent 25%),
          linear-gradient(45deg, transparent 75%, rgba(255,255,255,.028) 75%),
          linear-gradient(-45deg, transparent 75%, rgba(255,255,255,.028) 75%);
        background-size: 22px 22px;
        background-position: 0 0, 0 11px, 11px -11px, -11px 0;
      }
      .rx-stage { background-color: #100c09; }
      .rx-grid {
        background-image:
          linear-gradient(rgba(249,115,22,.22) 1px, transparent 1px),
          linear-gradient(90deg, rgba(249,115,22,.22) 1px, transparent 1px),
          linear-gradient(rgba(192,132,252,.14) 1px, transparent 1px),
          linear-gradient(90deg, rgba(192,132,252,.14) 1px, transparent 1px);
        background-size: 25% 25%, 25% 25%, 5% 5%, 5% 5%;
      }
      .rx-scan::after {
        content: ''; position: absolute; inset: 0;
        background: linear-gradient(180deg, transparent 0%, rgba(249,115,22,.30) 48%, rgba(232,121,249,.22) 52%, transparent 100%);
        height: 34%;
        animation: rx-sweep 1.5s cubic-bezier(.45,0,.55,1) infinite;
      }
      @keyframes rx-sweep {
        0% { transform: translateY(-40%); opacity: 0; }
        18% { opacity: 1; }
        82% { opacity: 1; }
        100% { transform: translateY(300%); opacity: 0; }
      }
      .rx-ring { animation: rx-pulse 3.3s ease-out infinite; }
      @keyframes rx-pulse {
        0% { transform: scale(.55); opacity: 0; }
        22% { opacity: .85; }
        100% { transform: scale(1.5); opacity: 0; }
      }
      .rx-toast { animation: rx-rise .26s cubic-bezier(.2,.9,.3,1); }
      @keyframes rx-rise {
        from { transform: translateY(9px); opacity: 0; }
        to { transform: translateY(0); opacity: 1; }
      }
      .rx-grain {
        opacity: .045; mix-blend-mode: overlay;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
      }
      @media (prefers-reduced-motion: reduce) {
        .rx-ring, .rx-scan::after, .rx-toast { animation: none !important; }
        .rx-root * { transition-duration: .01ms !important; }
      }
    `}</style>
  );
}