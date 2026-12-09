//desktop PWA — ReaganXS Studio · unlimited premium build
'use client';

import {
  useCallback, useEffect, useMemo, useRef, useState,
  type CSSProperties, type PointerEvent as RPointerEvent,
} from 'react';
import { MODELS, DEFAULT_MODEL, isModelId, type ModelId } from '@/lib/models';

/* ══════════════════════════════════════════════════════════════════════════
   NO INPUT CEILINGS. Video and audio stream from disk through a media
   element. Oversized stills decode downsampled. Muxed clusters flush to
   Blob parts. Audio picks exact decode or a real-time worklet tap by memory
   budget — never by rejection.

   TWO WORKFLOWS
   ─ Split: compress first with the pixel chain bypassed and a live hardware
     capture, then optionally restore the compressed artefact. The chain is
     what costs milliseconds; removing it makes stage one both fast and smooth.
   ─ Direct: compress and restore in a single frame-exact pass.

   Restore reuses the Opus packets produced by stage one when they exist, so
   audio is never re-encoded twice. AV1 first, VP9 fallback, never VP8/H.264.
   ══════════════════════════════════════════════════════════════════════════ */

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  'http://localhost:4000'
).trim().replace(/\/+$/, '');

const SESSION_KEY = 'rx_studio_session';
const PARAMS_KEY = 'rx_studio_params_v6';
const HISTORY_KEY = 'rx_studio_history_v6';
const VIEW_KEY = 'rx_studio_view';
const PRESET_KEY = 'rx_studio_user_presets';

/** Strategy selector only. Above this, audio streams instead of decoding whole. */
function exactAudioBudget(): number {
  const gb = (navigator as unknown as { deviceMemory?: number }).deviceMemory || 4;
  return Math.max(96, Math.min(1024, gb * 72)) * 1024 * 1024;
}

type Engine = 'neural' | 'dsp';
type Tier = 'demo' | 'free' | 'premium' | 'desktop';
type MediaKind = 'image' | 'video' | 'audio';
type VideoCodec = 'av1' | 'vp9';
type Resolution = 'source' | 480 | 720 | 1080 | 1440 | 2160;
type RateMode = 'bitrate' | 'target';
type ExportMode = 'offline' | 'live';
type Workflow = 'split' | 'direct';
type PresetId = 'speed' | 'balanced' | 'quality';
type PresetState = PresetId | 'custom';
type LatencyMode = 'quality' | 'realtime';
type HwAccel = 'no-preference' | 'prefer-hardware' | 'prefer-software';
type BitrateMode = 'constant' | 'variable';
type AudioStrategy = 'exact' | 'stream' | 'reused';
type StageKind = 'compress' | 'restore' | 'direct' | 'audio' | 'still';

type Params = {
  preset: PresetState;
  workflow: Workflow;
  model: ModelId; engine: Engine; scale: 1 | 2 | 4;
  denoise: number; deband: number; contrast: number; saturation: number;
  sharpen: number; grain: number;
  format: 'png' | 'jpeg' | 'webp'; quality: number; optimize: boolean;
  codec: VideoCodec; fps: 12 | 24 | 30 | 48 | 60;
  rateMode: RateMode; bitrate: number; targetMB: number;
  resolution: Resolution; maxSide: number;
  speed: 0.25 | 0.5 | 1 | 1.5 | 2 | 4;
  latencyMode: LatencyMode; hwAccel: HwAccel; bitrateMode: BitrateMode;
  keySeconds: number;
  audio: boolean; monitor: boolean;
  audioBitrate: number; channels: 1 | 2; gainDb: number;
  fadeIn: number; fadeOut: number;
  exportMode: ExportMode;
};

type View = { split: number; zoom: number; grid: boolean; checker: boolean; panX: number; panY: number };
type Session = { email: string; tier: Tier; demo: boolean; token?: string };

type Source = {
  kind: MediaKind; file: File; url: string;
  width: number; height: number; origW: number; origH: number;
  duration: number; bitmap: ImageBitmap | null; hasAudioTrack: boolean;
};

type AudioPayload = {
  chunks: { data: Uint8Array; us: number }[];
  head: Uint8Array; delayNs: number; channels: number; seconds: number;
};

type Artifact = {
  stage: StageKind;
  blob: Blob; url: string; name: string; mime: string;
  kind: MediaKind; codec: VideoCodec | null;
  w: number; h: number; bytes: number; frames: number; duration: number;
  path: ExportMode | null; audioStrategy: AudioStrategy | null;
  audio?: AudioPayload | null;
  at: number; elapsed: number;
};

type Job = {
  status: 'idle' | 'running' | 'done' | 'error';
  phase: string;
  stage: string;
  progress: number;
  elapsed: number;
  error: string | null;
  notice: string | null;
  engineUsed: Engine | null;
  codecUsed: VideoCodec | null;
  pathUsed: ExportMode | null;
  stageKind: string | null;     // add
  outW: number;
  outH: number;
  outBytes: number;
  url: string | null;
  kind: MediaKind | null;
  mime: string | null;
  frames: number;
  totalFrames: number;
  uniqueFps: number;
  renderFps: number;             // add
  frameMs: number;               // add
  chainOn: boolean;              // add
};

type HistoryItem = {
  id: string; name: string; at: number; thumb: string; params: Params;
  srcBytes: number; outBytes: number; w: number; h: number;
  kind: MediaKind; codec: VideoCodec | null; stage: StageKind; duration: number;
};

type UserPreset = { id: string; name: string; patch: Partial<Params> };

const DEFAULT_PARAMS: Params = {
  preset: 'balanced', workflow: 'split',
  model: DEFAULT_MODEL, engine: 'dsp', scale: 2,
  denoise: 22, deband: 18, contrast: 4, saturation: 5, sharpen: 28, grain: 0,
  format: 'webp', quality: 88, optimize: true,
  codec: 'av1', fps: 30, rateMode: 'bitrate', bitrate: 10, targetMB: 25,
  resolution: 1080, maxSide: 2560, speed: 1,
  latencyMode: 'quality', hwAccel: 'no-preference', bitrateMode: 'variable',
  keySeconds: 2,
  audio: true, monitor: false,
  audioBitrate: 96, channels: 2, gainDb: 0, fadeIn: 0, fadeOut: 0,
  exportMode: 'offline',
};

const DEFAULT_VIEW: View = { split: 50, zoom: 1, grid: false, checker: true, panX: 0, panY: 0 };

const NEUTRAL = { denoise: 0, deband: 0, contrast: 0, saturation: 0, sharpen: 0, grain: 0 };

const COMPRESSION_PRESETS: {
  id: PresetId; name: string; tag: string; blurb: string; patch: Partial<Params>;
}[] = [
  {
    id: 'speed', name: 'Speed priority', tag: 'fastest wall clock',
    blurb: 'Live hardware capture, constant bitrate, light restore chain. Split mode compresses with the chain fully bypassed.',
    patch: {
      workflow: 'split', exportMode: 'live', codec: 'av1',
      latencyMode: 'realtime', hwAccel: 'prefer-hardware', bitrateMode: 'constant',
      resolution: 720, maxSide: 1920, fps: 30, rateMode: 'bitrate', bitrate: 6, keySeconds: 5,
      denoise: 12, deband: 10, contrast: 2, saturation: 3, sharpen: 0, grain: 0,
    },
  },
  {
    id: 'balanced', name: 'Balanced', tag: 'speed × output quality',
    blurb: 'Compress live, restore frame-exact offline. The default: a fast first pass you can inspect before paying for detail.',
    patch: {
      workflow: 'split', exportMode: 'offline', codec: 'av1',
      latencyMode: 'quality', hwAccel: 'no-preference', bitrateMode: 'variable',
      resolution: 1080, maxSide: 2560, fps: 30, rateMode: 'bitrate', bitrate: 10, keySeconds: 2,
      denoise: 22, deband: 18, contrast: 4, saturation: 5, sharpen: 28, grain: 0,
    },
  },
  {
    id: 'quality', name: 'Performance', tag: 'quality priority',
    blurb: 'One direct pass at source resolution with a software quality encoder and the full chain. Slowest, cleanest.',
    patch: {
      workflow: 'direct', exportMode: 'offline', codec: 'av1',
      latencyMode: 'quality', hwAccel: 'prefer-software', bitrateMode: 'variable',
      resolution: 'source', maxSide: 3840, fps: 30, rateMode: 'bitrate', bitrate: 24, keySeconds: 2,
      denoise: 30, deband: 26, contrast: 3, saturation: 4, sharpen: 40, grain: 0,
    },
  },
];

const PRESET_GOVERNED: (keyof Params)[] = [
  'workflow', 'exportMode', 'codec', 'latencyMode', 'hwAccel', 'bitrateMode',
  'resolution', 'maxSide', 'fps', 'rateMode', 'bitrate', 'keySeconds',
  'denoise', 'deband', 'contrast', 'saturation', 'sharpen', 'grain',
];

const LOOK_PRESETS: { id: string; name: string; hint: string; patch: Partial<Params> }[] = [
  { id: 'photo', name: 'Photo detail', hint: 'Gentle denoise, crisp micro-contrast', patch: { denoise: 18, deband: 12, contrast: 5, saturation: 6, sharpen: 38, grain: 0 } },
  { id: 'anime', name: 'Line art', hint: 'Flat regions, hard edges', patch: { denoise: 40, deband: 34, contrast: 8, saturation: 12, sharpen: 52, grain: 0 } },
  { id: 'screen', name: 'Screen / text', hint: 'Preserve glyphs, kill banding', patch: { denoise: 8, deband: 46, contrast: 3, saturation: 0, sharpen: 62, grain: 0 } },
  { id: 'rescue', name: 'Noisy rescue', hint: 'Heavy cleanup first', patch: { denoise: 62, deband: 30, contrast: 6, saturation: 4, sharpen: 26, grain: 4 } },
  { id: 'film', name: 'Film grain', hint: 'Soft grade, synthetic grain', patch: { denoise: 30, deband: 22, contrast: 9, saturation: -6, sharpen: 22, grain: 26 } },
  { id: 'flat', name: 'Neutral', hint: 'No shaping at all', patch: { ...NEUTRAL } },
];

const STAGES = ['decode', 'upscale', 'neural', 'denoise', 'deband', 'grade', 'sharpen', 'grain', 'encode'] as const;

const ACCEPT = [
  'video/*', 'audio/*', 'image/*',
  '.mp4', '.webm', '.mov', '.mkv', '.m4v', '.avi', '.ts',
  '.mp3', '.wav', '.flac', '.m4a', '.aac', '.ogg', '.opus', '.weba',
  '.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.bmp', '.tif', '.tiff',
].join(',');

const AV1_MR = ['av01.0.09M.08', 'av01.0.08M.08', 'av01.0.05M.08', 'av01.0.04M.08', 'av01'];
const AV1_WC = ['av01.0.09M.08', 'av01.0.08M.08', 'av01.0.05M.08', 'av01.0.04M.08'];
const VP9_WC = ['vp09.00.51.08', 'vp09.00.41.08', 'vp09.00.40.08', 'vp09.00.31.08'];

/* ── helpers ─────────────────────────────────────────────────────────────── */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const dbToGain = (db: number) => Math.pow(10, db / 20);

function formatBytes(n: number) {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(2)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}
function formatClock(ms: number) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}
function formatTime(sec: number) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60), cs = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
function readJSON<T>(key: string, fb: T): T {
  if (typeof window === 'undefined') return fb;
  try { const r = localStorage.getItem(key); return r ? ({ ...fb, ...JSON.parse(r) } as T) : fb; }
  catch { return fb; }
}
function writeJSON(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* quota */ }
}
function chainActive(p: Params) {
  return p.denoise > 0 || p.deband > 0 || p.contrast !== 0 || p.saturation !== 0 || p.sharpen > 0 || p.grain > 0;
}
function targetDims(src: Source, p: Params) {
  if (src.kind === 'image') {
    const s = Math.min(1, p.maxSide / Math.max(src.width * p.scale, src.height * p.scale));
    return { w: even(src.width * p.scale * s), h: even(src.height * p.scale * s) };
  }
  if (src.kind === 'audio') return { w: 0, h: 0 };
  const byRes = p.resolution === 'source' ? Math.max(src.width, src.height) : p.resolution;
  const cap = Math.min(byRes, p.maxSide);
  const s = Math.min(1, cap / Math.max(src.width, src.height));
  return { w: even(src.width * s), h: even(src.height * s) };
}
function sameDims(src: Source) {
  return { w: even(src.width), h: even(src.height) };
}
function effectiveBitrate(p: Params, span: number) {
  const dur = Math.max(0.1, span / p.speed);
  if (p.rateMode === 'target') {
    const v = (p.targetMB * 1024 * 1024 * 8) / dur - (p.audio ? p.audioBitrate * 1000 : 0);
    return Math.round(clamp(v, 200_000, 120_000_000));
  }
  return Math.round(p.bitrate * 1_000_000);
}
function webScenarioFor(mb: number, demo: boolean) {
  if (demo) return { id: 10, codec: 'vp9', crf: 40, preset: 8 };
  if (mb < 50) return { id: 6, codec: 'av1', crf: 32, preset: 4 };
  if (mb <= 200) return { id: 7, codec: 'av1', crf: 34, preset: 5 };
  return { id: 8, codec: 'av1', crf: 36, preset: 6 };
}

function probeRecorder(pref: VideoCodec, audio: boolean) {
  if (typeof MediaRecorder === 'undefined') return null;
  const order: VideoCodec[] = pref === 'av1' ? ['av1', 'vp9'] : ['vp9', 'av1'];
  for (const c of order) {
    for (const id of c === 'av1' ? AV1_MR : ['vp9']) {
      const m = `video/webm;codecs=${id}${audio ? ',opus' : ''}`;
      if (MediaRecorder.isTypeSupported(m)) return { mime: m, codec: c };
    }
  }
  return null;
}
function recorderCaps() {
  if (typeof MediaRecorder === 'undefined') return { av1: null as string | null, vp9: null as string | null };
  let av1: string | null = null;
  for (const id of AV1_MR) {
    if (MediaRecorder.isTypeSupported(`video/webm;codecs=${id},opus`)) { av1 = id; break; }
  }
  return { av1, vp9: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'vp9' : null };
}

type WcProbe = { codec: string; codecKind: VideoCodec };
const wcCache = new Map<string, WcProbe | null>();
async function probeWebCodecs(p: Params, w: number, h: number, bitrate: number): Promise<WcProbe | null> {
  if (typeof window === 'undefined' || !('VideoEncoder' in window)) return null;
  const key = `${p.codec}|${w}x${h}|${p.fps}|${bitrate}|${p.latencyMode}|${p.hwAccel}|${p.bitrateMode}`;
  if (wcCache.has(key)) return wcCache.get(key) ?? null;
  const VE = (window as unknown as {
    VideoEncoder: { isConfigSupported: (c: unknown) => Promise<{ supported?: boolean }> };
  }).VideoEncoder;
  const order: VideoCodec[] = p.codec === 'av1' ? ['av1', 'vp9'] : ['vp9', 'av1'];
  let found: WcProbe | null = null;
  for (const kind of order) {
    for (const codec of kind === 'av1' ? AV1_WC : VP9_WC) {
      try {
        const r = await VE.isConfigSupported({
          codec, width: w, height: h, bitrate, framerate: p.fps,
          latencyMode: p.latencyMode, hardwareAcceleration: p.hwAccel, bitrateMode: p.bitrateMode,
        });
        if (r?.supported) { found = { codec, codecKind: kind }; break; }
      } catch { /* next */ }
    }
    if (found) break;
  }
  wcCache.set(key, found);
  return found;
}

/* ── sound ───────────────────────────────────────────────────────────────── */

class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;
  private ensure() {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!C) return null;
        this.ctx = new C();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch { return null; }
  }
  tone(f: number, d = 0.07, t: OscillatorType = 'sine', g = 0.024) {
    if (this.muted) return;
    const c = this.ensure(); if (!c) return;
    const now = c.currentTime, o = c.createOscillator(), gain = c.createGain();
    o.type = t; o.frequency.setValueAtTime(f, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(g, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + d);
    o.connect(gain); gain.connect(c.destination);
    o.start(now); o.stop(now + d + 0.03);
  }
  tick() { this.tone(1180, 0.03, 'square', 0.01); }
  select() { this.tone(660, 0.07, 'triangle', 0.02); }
  open() { this.tone(392, 0.08, 'sine', 0.022); setTimeout(() => this.tone(587, 0.09, 'sine', 0.018), 55); }
  stage() { [440, 587].forEach((f, i) => setTimeout(() => this.tone(f, 0.16, 'triangle', 0.019), i * 90)); }
  success() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.22, 'triangle', 0.019), i * 72)); }
  fail() { this.tone(196, 0.2, 'sawtooth', 0.017); setTimeout(() => this.tone(147, 0.26, 'sine', 0.017), 85); }
  close() { this.ctx?.close().catch(() => undefined); this.ctx = null; }
}

/* ── buffer-reused pixel chain ───────────────────────────────────────────── */

type Scratch = { tmp: Uint8ClampedArray; out: Uint8ClampedArray; n: number };
function ensureScratch(s: Scratch | null, n: number): Scratch {
  if (s && s.n === n) return s;
  return { tmp: new Uint8ClampedArray(n), out: new Uint8ClampedArray(n), n };
}
function blurInto(src: Uint8ClampedArray, s: Scratch, w: number, h: number) {
  const { tmp, out } = s;
  const stride = w * 4, lastX = (w - 1) * 4;
  for (let y = 0; y < h; y++) {
    const row = y * stride;
    for (let c = 0; c < 3; c++) {
      let sum = src[row + c] * 2 + src[row + (w > 1 ? 4 : 0) + c];
      for (let x = 0; x < w; x++) {
        tmp[row + x * 4 + c] = sum / 3;
        const xa = x > 0 ? (x - 1) * 4 : 0;
        const xb = x + 2 < w ? (x + 2) * 4 : lastX;
        sum += src[row + xb + c] - src[row + xa + c];
      }
    }
  }
  const lastY = (h - 1) * stride;
  for (let x = 0; x < w; x++) {
    const col = x * 4;
    for (let c = 0; c < 3; c++) {
      let sum = tmp[col + c] * 2 + tmp[(h > 1 ? stride : 0) + col + c];
      for (let y = 0; y < h; y++) {
        out[y * stride + col + c] = sum / 3;
        const ya = y > 0 ? (y - 1) * stride : 0;
        const yb = y + 2 < h ? (y + 2) * stride : lastY;
        sum += tmp[yb + col + c] - tmp[ya + col + c];
      }
    }
  }
}
function hashNoise(i: number) {
  let x = (i ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (((x ^ (x >>> 16)) >>> 0) / 4294967295) - 0.5;
}
function applyChain(img: ImageData, p: Params, s: Scratch, seed = 0) {
  const w = img.width, h = img.height, d = img.data, n = d.length;
  const dn = p.denoise / 100, db = p.deband / 100, sh = p.sharpen / 100, gr = p.grain / 100;
  const ct = 1 + p.contrast / 100, sat = 1 + p.saturation / 100;
  const grade = p.contrast !== 0 || p.saturation !== 0;

  if (dn > 0) {
    blurInto(d, s, w, h);
    const b = s.out;
    for (let i = 0; i < n; i += 4) {
      for (let c = 0; c < 3; c++) {
        const v = d[i + c], bv = b[i + c];
        d[i + c] = v + (bv - v) * (dn * Math.max(0, 1 - Math.abs(v - bv) / 26));
      }
    }
  }
  if (db > 0 || grade) {
    const amp = db * 2.6;
    for (let i = 0, px = 0; i < n; i += 4, px++) {
      let r = d[i], g = d[i + 1], bl = d[i + 2];
      if (db > 0) { const nd = hashNoise(px + seed) * amp; r += nd; g += nd; bl += nd; }
      if (grade) {
        r = (r - 128) * ct + 128; g = (g - 128) * ct + 128; bl = (bl - 128) * ct + 128;
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
        r = l + (r - l) * sat; g = l + (g - l) * sat; bl = l + (bl - l) * sat;
      }
      d[i] = r; d[i + 1] = g; d[i + 2] = bl;
    }
  }
  if (sh > 0) {
    blurInto(d, s, w, h);
    const b = s.out, amt = sh * 1.75;
    for (let i = 0; i < n; i += 4) {
      for (let c = 0; c < 3; c++) {
        const v = d[i + c];
        const delta = (v - b[i + c]) * amt;
        d[i + c] = v + (delta > 36 ? 36 : delta < -36 ? -36 : delta);
      }
    }
  }
  if (gr > 0) {
    const amp = gr * 18;
    for (let i = 0, px = 0; i < n; i += 4, px++) {
      const ng = hashNoise(px * 3 + 7717 + seed) * amp;
      d[i] += ng; d[i + 1] += ng; d[i + 2] += ng;
    }
  }
  return img;
}
/** The whole speed story: no chain means no GPU→CPU readback at all. */
function paintFrame(
  ctx: CanvasRenderingContext2D, el: CanvasImageSource,
  w: number, h: number, p: Params, s: Scratch, seed: number
) {
  ctx.drawImage(el, 0, 0, w, h);
  if (!chainActive(p)) return;
  const img = ctx.getImageData(0, 0, w, h);
  applyChain(img, p, s, seed);
  ctx.putImageData(img, 0, 0);
}
function drawScaled(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, tw: number, th: number) {
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  let cw = sw, ch = sh, cur: CanvasImageSource = src;
  while (cw * 2 < tw && ch * 2 < th) {
    const st = document.createElement('canvas');
    st.width = Math.round(cw * 2); st.height = Math.round(ch * 2);
    const sc = st.getContext('2d'); if (!sc) break;
    sc.imageSmoothingEnabled = true; sc.imageSmoothingQuality = 'high';
    sc.drawImage(cur, 0, 0, st.width, st.height);
    cur = st; cw = st.width; ch = st.height;
  }
  ctx.clearRect(0, 0, tw, th);
  ctx.drawImage(cur, 0, 0, tw, th);
}
function canvasToBlob(c: HTMLCanvasElement, type: string, q: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Encode failed'))), type, q));
}

/* ── EBML writer: clusters flush straight to Blob parts ──────────────────── */

class Bytes {
  buf: Uint8Array<ArrayBuffer>; len = 0;
  constructor(cap = 4096) { this.buf = new Uint8Array(cap); }
  private need(n: number) {
    if (this.len + n <= this.buf.length) return;
    let cap = this.buf.length * 2;
    while (cap < this.len + n) cap *= 2;
    const nb = new Uint8Array(cap); nb.set(this.buf.subarray(0, this.len)); this.buf = nb;
  }
  u8(v: number) { this.need(1); this.buf[this.len++] = v & 0xff; }
  raw(a: Uint8Array) { this.need(a.length); this.buf.set(a, this.len); this.len += a.length; }
  str(s: string) { for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i)); }
  id(a: number[]) { for (const v of a) this.u8(v); }
  uintBE(v: number, n: number) { for (let i = n - 1; i >= 0; i--) this.u8(Math.floor(v / 2 ** (8 * i))); }
  int16(v: number) { const x = v < 0 ? v + 65536 : v; this.u8((x >> 8) & 0xff); this.u8(x & 0xff); }
  f64(v: number) { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); this.raw(b); }
  vint(v: number) {
    let len = 1;
    while (len < 8 && v >= 2 ** (7 * len) - 1) len++;
    for (let i = len - 1; i >= 0; i--) this.u8(Math.floor(v / 2 ** (8 * i)));
    this.buf[this.len - len] |= 1 << (8 - len);
  }
  el(id: number[], p: Bytes) { this.id(id); this.vint(p.len); this.raw(p.view()); }
  elU(id: number[], v: number) {
    let n = 1; while (n < 8 && v >= 2 ** (8 * n)) n++;
    const p = new Bytes(n); p.uintBE(v, n); this.el(id, p);
  }
  elF(id: number[], v: number) { const p = new Bytes(8); p.f64(v); this.el(id, p); }
  elS(id: number[], s: string) { const p = new Bytes(s.length || 1); p.str(s); this.el(id, p); }
  elB(id: number[], b: Uint8Array) { const p = new Bytes(b.length || 1); p.raw(b); this.el(id, p); }
  view(): Uint8Array<ArrayBuffer> { return this.buf.subarray(0, this.len); }
  take(): Uint8Array<ArrayBuffer> { const c = new Uint8Array(this.len); c.set(this.view()); return c; }
}
function opusHead(channels: number, preSkip: number, rate: number) {
  const b = new Uint8Array(19);
  const dv = new DataView(b.buffer);
  const tag = 'OpusHead';
  for (let i = 0; i < 8; i++) b[i] = tag.charCodeAt(i);
  b[8] = 1; b[9] = channels;
  dv.setUint16(10, preSkip, true);
  dv.setUint32(12, rate, true);
  dv.setInt16(16, 0, true);
  b[18] = 0;
  return b;
}
function preSkipFromHead(h: Uint8Array | null) {
  if (!h || h.length < 12) return 312;
  return h[10] | (h[11] << 8);
}
type AudioChunk = { data: Uint8Array; us: number };
type MuxCfg = {
  video?: { codecId: 'V_AV1' | 'V_VP9'; priv?: Uint8Array | null; w: number; h: number; fps: number };
  audio?: { head: Uint8Array; delayNs: number; channels: number } | null;
  durationMs: number;
};
class WebMWriter {
  private parts: BlobPart[] = [];
  private cluster: Bytes | null = null;
  private clusterMs = 0;
  private audio: AudioChunk[];
  private ai = 0;
  private hasVideo: boolean;
  constructor(cfg: MuxCfg, audio: AudioChunk[] = []) {
    this.audio = audio;
    this.hasVideo = !!cfg.video;
    const head = new Bytes(512);
    const ebml = new Bytes(64);
    ebml.elU([0x42, 0x86], 1); ebml.elU([0x42, 0xf7], 1);
    ebml.elU([0x42, 0xf2], 4); ebml.elU([0x42, 0xf3], 8);
    ebml.elS([0x42, 0x82], 'webm');
    ebml.elU([0x42, 0x87], 2); ebml.elU([0x42, 0x85], 2);
    head.el([0x1a, 0x45, 0xdf, 0xa3], ebml);
    head.id([0x18, 0x53, 0x80, 0x67]);
    head.raw(new Uint8Array([0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]));
    const info = new Bytes(96);
    info.elU([0x2a, 0xd7, 0xb1], 1_000_000);
    info.elF([0x44, 0x89], Math.max(1, cfg.durationMs));
    info.elS([0x4d, 0x80], 'ReaganXS Studio');
    info.elS([0x57, 0x41], 'ReaganXS Studio');
    head.el([0x15, 0x49, 0xa9, 0x66], info);
    const tracks = new Bytes(384);
    if (cfg.video) {
      const v = new Bytes(144);
      v.elU([0xd7], 1); v.elU([0x73, 0xc5], 1); v.elU([0x83], 1);
      v.elS([0x86], cfg.video.codecId);
      v.elU([0x23, 0xe3, 0x83], Math.round(1e9 / cfg.video.fps));
      if (cfg.video.priv?.length) v.elB([0x63, 0xa2], cfg.video.priv);
      const vid = new Bytes(24);
      vid.elU([0xb0], cfg.video.w); vid.elU([0xba], cfg.video.h);
      v.el([0xe0], vid);
      tracks.el([0xae], v);
    }
    if (cfg.audio) {
      const no = cfg.video ? 2 : 1;
      const a = new Bytes(176);
      a.elU([0xd7], no); a.elU([0x73, 0xc5], no); a.elU([0x83], 2);
      a.elS([0x86], 'A_OPUS');
      a.elB([0x63, 0xa2], cfg.audio.head);
      a.elU([0x56, 0xaa], cfg.audio.delayNs);
      a.elU([0x56, 0xbb], 80_000_000);
      const aud = new Bytes(24);
      aud.elF([0xb5], 48000); aud.elU([0x9f], cfg.audio.channels);
      a.el([0xe1], aud);
      tracks.el([0xae], a);
    }
    head.el([0x16, 0x54, 0xae, 0x6b], tracks);
    this.parts.push(head.take());
  }
  private audioTrack() { return this.hasVideo ? 2 : 1; }
  private flush() { if (this.cluster) { this.parts.push(this.cluster.take()); this.cluster = null; } }
  private open(ms: number) {
    this.flush();
    this.cluster = new Bytes(1 << 18);
    this.clusterMs = Math.max(0, Math.round(ms));
    const c = new Bytes(16); c.elU([0xe7], this.clusterMs);
    this.cluster.raw(c.take());
  }
  private write(track: number, data: Uint8Array, us: number, key: boolean) {
    const ms = Math.round(us / 1000);
    if (!this.cluster || (track === 1 && this.hasVideo && key) || ms - this.clusterMs > 1000) this.open(ms);
    let rel = ms - this.clusterMs;
    if (rel < -32000 || rel > 32000) { this.open(ms); rel = 0; }
    const b = new Bytes(data.length + 8);
    b.vint(track); b.int16(rel); b.u8(key ? 0x80 : 0x00); b.raw(data);
    const wrapped = new Bytes(b.len + 8);
    wrapped.el([0xa3], b);
    this.cluster!.raw(wrapped.take());
  }
  pushVideo(us: number, data: Uint8Array, key: boolean) {
    const at = this.audioTrack();
    while (this.ai < this.audio.length && this.audio[this.ai].us <= us) {
      const a = this.audio[this.ai++];
      this.write(at, a.data, a.us, true);
    }
    this.write(1, data, us, key);
  }
  pushAudio(us: number, data: Uint8Array) { this.write(1, data, us, true); }
  finish(): Blob {
    const at = this.audioTrack();
    while (this.ai < this.audio.length) {
      const a = this.audio[this.ai++];
      this.write(at, a.data, a.us, true);
    }
    this.flush();
    return new Blob(this.parts, { type: 'video/webm' });
  }
}
function descBytes(d: unknown): Uint8Array | null {
  if (!d) return null;
  if (d instanceof ArrayBuffer) return new Uint8Array(d);
  if (ArrayBuffer.isView(d)) return new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
  return null;
}
async function validateWebM(blob: Blob, expectW: number, expectDur: number, audioOnly: boolean) {
  if (blob.size < 512) return false;
  const url = URL.createObjectURL(blob);
  const el = document.createElement(audioOnly ? 'audio' : 'video');
  el.preload = 'metadata';
  (el as HTMLVideoElement).muted = true;
  const ok = await new Promise<boolean>((res) => {
    const t = window.setTimeout(() => res(false), 12000);
    el.onloadedmetadata = () => {
      window.clearTimeout(t);
      const d = el.duration;
      const durOk = !isFinite(d) || (d > expectDur * 0.55 && d < expectDur * 1.7);
      const dimOk = audioOnly || (el as HTMLVideoElement).videoWidth === expectW;
      res(dimOk && durOk);
    };
    el.onerror = () => { window.clearTimeout(t); res(false); };
    el.src = url;
  });
  el.removeAttribute('src'); el.load();
  URL.revokeObjectURL(url);
  return ok;
}

const TAP_WORKLET = `
class RXTap extends AudioWorkletProcessor {
  constructor() {
    super(); this.n = 0; this.buf = new Float32Array(1920); this.live = true;
    this.port.onmessage = (e) => { this.live = e.data !== 'stop'; };
  }
  process(inputs) {
    if (!this.live) return false;
    const inp = inputs[0];
    if (!inp || !inp.length) return true;
    const L = inp[0], R = inp.length > 1 ? inp[1] : inp[0];
    let i = 0;
    while (i < L.length) {
      const take = Math.min(960 - this.n, L.length - i);
      this.buf.set(L.subarray(i, i + take), this.n);
      this.buf.set(R.subarray(i, i + take), 960 + this.n);
      this.n += take; i += take;
      if (this.n === 960) { const out = this.buf.slice(0); this.port.postMessage(out, [out.buffer]); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('rx-tap', RXTap);
`;

/* ── test chart ──────────────────────────────────────────────────────────── */

async function makeTestChart(): Promise<Blob> {
  const S = 620;
  const c = document.createElement('canvas'); c.width = S; c.height = S;
  const x = c.getContext('2d')!;
  const bg = x.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, '#1b1410'); bg.addColorStop(1, '#0e0b09');
  x.fillStyle = bg; x.fillRect(0, 0, S, S);
  const ramp = x.createLinearGradient(24, 0, S - 24, 0);
  ramp.addColorStop(0, '#120d0a'); ramp.addColorStop(0.5, '#6b5a4d'); ramp.addColorStop(1, '#f7ece4');
  x.fillStyle = ramp; x.fillRect(24, 24, S - 48, 62);
  const hue = x.createLinearGradient(24, 0, S - 24, 0);
  ['#f97316', '#fbbf24', '#a3e635', '#22d3ee', '#c084fc', '#e879f9', '#fb7185']
    .forEach((h, i, a) => hue.addColorStop(i / (a.length - 1), h));
  x.fillStyle = hue; x.fillRect(24, 96, S - 48, 34);
  x.save(); x.translate(24, 152);
  for (let g = 0; g < 6; g++) {
    const bw = (S - 48) / 6;
    for (let i = 0; i < 22; i++) {
      const lw = 1 + g * 0.55;
      x.fillStyle = i % 2 ? '#f7ece4' : '#17110d';
      x.fillRect(g * bw + i * lw * 2, 0, lw, 86);
    }
  }
  x.restore();
  x.strokeStyle = '#c084fc'; x.lineWidth = 1.4;
  for (let r = 12; r < 96; r += 9) { x.beginPath(); x.arc(120, 350, r, 0, Math.PI * 2); x.stroke(); }
  x.strokeStyle = '#22d3ee';
  for (let a = 0; a < 36; a++) {
    x.beginPath(); x.moveTo(320, 350);
    x.lineTo(320 + Math.cos((a / 36) * Math.PI * 2) * 92, 350 + Math.sin((a / 36) * Math.PI * 2) * 92);
    x.stroke();
  }
  ['#fb7185', '#f97316', '#fbbf24', '#a3e635', '#22d3ee', '#c084fc'].forEach((p, i) => {
    x.fillStyle = p; x.fillRect(438 + (i % 3) * 54, 268 + Math.floor(i / 3) * 54, 46, 46);
  });
  x.fillStyle = '#f7ece4'; x.font = '600 26px ui-sans-serif, system-ui, sans-serif';
  x.fillText('ReaganXS', 24, 486);
  x.font = '400 15px ui-monospace, monospace'; x.fillStyle = '#c9b3a3';
  x.fillText('RESOLUTION · GRADIENT · CHROMA', 24, 512);
  x.font = '400 12px ui-monospace, monospace'; x.fillStyle = '#8d7566';
  x.fillText('the quick brown fox jumps over 0123456789', 24, 536);
  const nz = x.getImageData(0, 0, S, S);
  for (let i = 0, px = 0; i < nz.data.length; i += 4, px++) {
    const n = hashNoise(px * 5 + 31) * 26;
    nz.data[i] += n; nz.data[i + 1] += n; nz.data[i + 2] += n;
  }
  x.putImageData(nz, 0, 0);
  x.strokeStyle = 'rgba(249,115,22,.55)'; x.lineWidth = 2; x.strokeRect(1, 1, S - 2, S - 2);
  return canvasToBlob(c, 'image/png', 1);
}

/* ── icons ───────────────────────────────────────────────────────────────── */

type IconProps = { size?: number; className?: string };
const svg = (path: React.ReactNode) =>
  function Icon({ size = 16, className = '' }: IconProps) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{path}</svg>
    );
  };

const IcoBolt = svg(<path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" />);
const IcoFolder = svg(<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />);
const IcoDownload = svg(<><path d="M12 3v12" /><path d="m7 11 5 5 5-5" /><path d="M4 20h16" /></>);
const IcoPlay = svg(<path d="M7 4.5 19 12 7 19.5Z" />);
const IcoPause = svg(<path d="M8.5 4.5v15M15.5 4.5v15" />);
const IcoReset = svg(<><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" /><path d="M3 4v5h5" /></>);
const IcoDice = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></>);
const IcoSound = svg(<><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" /><path d="M16 9a4.5 4.5 0 0 1 0 6" /><path d="M18.8 6.4a8 8 0 0 1 0 11.2" /></>);
const IcoMute = svg(<><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" /><path d="m16.5 9.5 5 5M21.5 9.5l-5 5" /></>);
const IcoGrid = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" /></>);
const IcoChecker = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M3.5 12h8.5v8.5M12 3.5V12h8.5" /></>);
const IcoSplit = svg(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M12 3.5v17" /><path d="m8.6 10-2 2 2 2M15.4 10l2 2-2 2" /></>);
const IcoZoomIn = svg(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="M20 20l-4.6-4.6M10.5 7.8v5.4M7.8 10.5h5.4" /></>);
const IcoZoomOut = svg(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="M20 20l-4.6-4.6M7.8 10.5h5.4" /></>);
const IcoFit = svg(<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />);
const IcoLock = svg(<><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9" /><circle cx="12" cy="15.4" r="1.2" fill="currentColor" /></>);
const IcoChip = svg(<><rect x="6.5" y="6.5" width="11" height="11" rx="2" /><path d="M10 3v3.5M14 3v3.5M10 17.5V21M14 17.5V21M3 10h3.5M3 14h3.5M17.5 10H21M17.5 14H21" /></>);
const IcoTrash = svg(<><path d="M4.5 6.5h15M9.5 6.5V4.8a1.3 1.3 0 0 1 1.3-1.3h2.4a1.3 1.3 0 0 1 1.3 1.3v1.7" /><path d="M6.5 6.5 7.4 20a1.4 1.4 0 0 0 1.4 1.3h6.4a1.4 1.4 0 0 0 1.4-1.3l.9-13.5" /></>);
const IcoCopy = svg(<><rect x="8.5" y="8.5" width="12" height="12" rx="2.2" /><path d="M15.5 5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2" /></>);
const IcoKey = svg(<><circle cx="8" cy="12" r="4" /><path d="M12 12h9M17.5 12v3.2M20 12v2.2" /></>);
const IcoOut = svg(<><path d="M14 4.5h4.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H14" /><path d="M10 8.5 6 12l4 3.5M6 12h9" /></>);
const IcoSpark = svg(<><path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9Z" /><path d="M18.5 3.5v3M20 5h-3" /></>);
const IcoWave = svg(<path d="M2 12h3l2.2-6 3 13 3-9.5 2.3 5.5H22" />);
const IcoClose = svg(<path d="m6 6 12 12M18 6 6 18" />);
const IcoInstall = svg(<><rect x="4" y="3.5" width="16" height="17" rx="2.5" /><path d="M12 7.5v7M9 11.5l3 3 3-3" /></>);
const IcoFilm = svg(<><rect x="2.5" y="4.5" width="19" height="15" rx="2" /><path d="M7 4.5v15M17 4.5v15M2.5 12h19M2.5 8.2h4.5M2.5 15.8h4.5M17 8.2h4.5M17 15.8h4.5" /></>);
const IcoImage = svg(<><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="9.5" r="1.6" /><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5" /></>);
const IcoStepBack = svg(<><path d="M18 5.5v13L8.5 12Z" /><path d="M6 5.5v13" /></>);
const IcoStepFwd = svg(<><path d="M6 5.5v13L15.5 12Z" /><path d="M18 5.5v13" /></>);
const IcoIn = svg(<><path d="M4 4v16" /><path d="M9 12h11M15 8l4 4-4 4" /></>);
const IcoOutPoint = svg(<><path d="M20 4v16" /><path d="M4 12h11M11 8l4 4-4 4" /></>);
const IcoScissors = svg(<><circle cx="6" cy="6" r="2.5" /><circle cx="6" cy="18" r="2.5" /><path d="M8.2 7.6 20 18M8.2 16.4 20 6" /></>);
const IcoGauge = svg(<><path d="M4 18a8 8 0 1 1 16 0" /><path d="M12 18 16 11" /><circle cx="12" cy="18" r="1.4" fill="currentColor" /></>);
const IcoSave = svg(<><path d="M5 4.5h11L19.5 8v11a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 19V6A1.5 1.5 0 0 1 6 4.5Z" /><path d="M8 4.5v5h7v-5M8 20.5v-6h8v6" /></>);
const IcoUnlock = svg(<><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.6a4 4 0 0 1 7.6-1.7" /><circle cx="12" cy="15.4" r="1.2" fill="currentColor" /></>);
const IcoClock = svg(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
const IcoInfinity = svg(<path d="M6.5 8.5a3.5 3.5 0 1 0 0 7c2.5 0 3.5-3.5 5.5-3.5s3 3.5 5.5 3.5a3.5 3.5 0 1 0 0-7c-2.5 0-3.5 3.5-5.5 3.5S9 8.5 6.5 8.5Z" />);
const IcoMusic = svg(<><path d="M9 18V5.5l11-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="15.5" r="2.5" /></>);
const IcoLayers = svg(<><path d="m12 3 8.5 4.5L12 12 3.5 7.5Z" /><path d="m3.5 12 8.5 4.5L20.5 12" /><path d="m3.5 16.5 8.5 4.5 8.5-4.5" /></>);
const IcoTarget = svg(<><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4" /><circle cx="12" cy="12" r="1" fill="currentColor" /></>);
const IcoArrow = svg(<path d="M4 12h15M14 7l5 5-5 5" />);
const IcoCheck = svg(<path d="M20 6 9 17l-5-5" />);
const IcoCompress = svg(<><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /><path d="M9 12h6" /></>);

/* ── ambient ─────────────────────────────────────────────────────────────── */

function AmbientField({ active }: { active: boolean }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    let raf = 0, t = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const dots = Array.from({ length: 48 }, () => ({
      x: Math.random(), y: Math.random(), s: 0.25 + Math.random() * 0.9,
      r: 0.6 + Math.random() * 1.9, h: Math.random(),
    }));
    const resize = () => {
      const w = c.clientWidth || 1, h = c.clientHeight || 1;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(c);
    const hues = ['249,115,22', '192,132,252', '34,211,238', '232,121,249', '163,230,53'];
    const draw = () => {
      const w = c.clientWidth || 1, h = c.clientHeight || 1;
      t += active ? 0.005 : 0.0014;
      ctx.clearRect(0, 0, w, h);
      for (let l = 0; l < 4; l++) {
        ctx.beginPath();
        const amp = 22 + l * 15, yb = h * (0.3 + l * 0.15);
        for (let x = 0; x <= w; x += 8) {
          const y = yb + Math.sin(x * 0.0055 + t * (1 + l * 0.35) + l) * amp
            + Math.sin(x * 0.013 - t * 0.7) * (amp * 0.32);
          if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${hues[l % hues.length]},${active ? 0.2 : 0.11})`;
        ctx.lineWidth = 1.1; ctx.stroke();
      }
      for (const d of dots) {
        d.x += d.s * 0.0004; if (d.x > 1.05) d.x = -0.05;
        const px = d.x * w, py = (d.y + Math.sin(t * 0.6 + d.h * 9) * 0.014) * h;
        const col = hues[Math.floor(d.h * hues.length) % hues.length];
        ctx.beginPath(); ctx.arc(px, py, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${col},${active ? 0.5 : 0.28})`; ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const onVis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(draw); };
    document.addEventListener('visibilitychange', onVis);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', onVis); };
  }, [active]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

/* ── atoms ───────────────────────────────────────────────────────────────── */

function Chip({ children, tone = 'neutral', className = '' }: {
  children: React.ReactNode;
  tone?: 'neutral' | 'orange' | 'violet' | 'cyan' | 'lime' | 'red' | 'amber';
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: 'border-white/12 bg-white/[.04] text-[#c9b3a3]',
    orange: 'border-[#f97316]/40 bg-[#f97316]/12 text-[#fdba74]',
    violet: 'border-[#c084fc]/40 bg-[#c084fc]/12 text-[#d8b4fe]',
    cyan: 'border-[#22d3ee]/40 bg-[#22d3ee]/12 text-[#67e8f9]',
    lime: 'border-[#a3e635]/40 bg-[#a3e635]/12 text-[#bef264]',
    red: 'border-[#fb7185]/40 bg-[#fb7185]/12 text-[#fda4af]',
    amber: 'border-[#fbbf24]/40 bg-[#fbbf24]/12 text-[#fcd34d]',
  };
  return <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[3px] text-[10px] font-medium tracking-wide ${tones[tone]} ${className}`}>{children}</span>;
}

function Panel({ title, icon, right, children }: {
  title: string; icon?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-white/[.07] bg-[#1c140f]/80 shadow-[0_1px_0_rgba(255,225,200,.05)_inset]">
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
              style={on ? { borderColor: `${accent}80`, background: `${accent}1f`, color: accent }
                : { borderColor: 'rgba(255,255,255,.07)', background: 'rgba(255,255,255,.02)', color: '#8d7566' }}>
              {o.l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Meter({ value, accent, label }: { value: number; accent: string; label: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-14 shrink-0 text-[10px] uppercase tracking-wider text-[#8d7566]">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[.06]">
        <div className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${clamp(value, 0, 100)}%`, background: accent }} />
      </div>
      <span className="w-7 shrink-0 text-right font-mono text-[10px] text-[#c9b3a3]">{Math.round(value)}</span>
    </div>
  );
}

/* ── lock screen ─────────────────────────────────────────────────────────── */

function LockScreen({ onSession, sfx, muted, onMute, standalone, installReady, onInstall, caps }: {
  onSession: (s: Session) => void; sfx: Sfx; muted: boolean; onMute: () => void;
  standalone: boolean; installReady: boolean; onInstall: () => void;
  caps: { av1: string | null; vp9: string | null; webcodecs: boolean };
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [locked, setLocked] = useState<Tier | null>(null);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setLocked(null);
    if (!email.trim() || !password) { setErr('Enter your account email and password.'); sfx.fail(); return; }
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
      localStorage.setItem('token', token); localStorage.setItem('tier', tier);
      if (tier !== 'premium' && tier !== 'desktop') { setLocked(tier); sfx.fail(); return; }
      sfx.success();
      onSession({ email: md?.user?.email || email.trim(), tier, demo: false, token });
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not reach the ReaganXS API. Check your connection.');
      sfx.fail();
    } finally { setBusy(false); }
  };

  return (
    <div className="rx-root relative flex h-full w-full flex-col overflow-hidden bg-[#120d0a] text-[#f7ece4]">
      <div className="pointer-events-none absolute inset-0" style={{
        background: 'radial-gradient(1100px 620px at 12% -8%, rgba(249,115,22,.22), transparent 62%), radial-gradient(900px 560px at 88% 12%, rgba(192,132,252,.20), transparent 60%), radial-gradient(760px 620px at 62% 108%, rgba(34,211,238,.14), transparent 62%), linear-gradient(168deg,#160f0b 0%,#120d0a 48%,#0d0908 100%)',
      }} />
      <div className="pointer-events-none absolute inset-0 opacity-[.55]"><AmbientField active /></div>
      <div className="rx-grain pointer-events-none absolute inset-0" />

      <header className="relative z-10 flex h-11 shrink-0 items-center gap-3 border-b border-white/[.07] bg-[#160f0b]/70 px-4 backdrop-blur-xl">
        <div className="flex gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#fb7185]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#a3e635]/80" />
        </div>
        <span className="ml-1 text-[12px] font-semibold tracking-tight">Reagan<span className="text-[#c084fc]">XS</span> Studio</span>
        <Chip tone="lime"><IcoInfinity size={11} /> UNLIMITED</Chip>
        <div className="ml-auto flex items-center gap-2">
          {installReady && !standalone ? (
            <button type="button" onClick={onInstall}
              className="flex items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-2.5 py-1 text-[11px] text-[#d8b4fe] transition hover:bg-[#c084fc]/20">
              <IcoInstall size={13} /> Install
            </button>
          ) : null}
          <button type="button" onClick={onMute} aria-label={muted ? 'Unmute interface sound' : 'Mute interface sound'}
            className={`rounded-lg border p-1.5 transition ${muted ? 'border-white/10 bg-white/[.03] text-[#8d7566]' : 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#67e8f9]'}`}>
            {muted ? <IcoMute size={14} /> : <IcoSound size={14} />}
          </button>
        </div>
      </header>

      <div className="rx-scroll relative z-10 flex-1 overflow-y-auto">
        <div className="mx-auto grid min-h-full w-full max-w-6xl items-center gap-10 px-6 py-10 lg:grid-cols-[1.05fr_.95fr]">
          <div className="space-y-7">
            <div className="space-y-4">
              <Chip tone="violet"><IcoLock size={11} /> PREMIUM GATE</Chip>
              <h1 className="text-[40px] font-semibold leading-[1.05] tracking-tight sm:text-[52px]">
                Compress first.
                <br />
                <span className="bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] bg-clip-text text-transparent">Restore only if you want it.</span>
              </h1>
              <p className="max-w-lg text-[15px] leading-relaxed text-[#c9b3a3]">
                Stage one strips the pixel chain and captures live, so compression runs at playback
                speed instead of crawling through blurs. Inspect the result, then restore it — or do
                both in one direct pass. <strong className="text-[#f7ece4]">No file-size ceiling</strong> on
                video, audio or stills. AV1 first, VP9 fallback, Opus audio.
              </p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {[
                { i: <IcoCompress size={15} />, t: 'Split workflow', d: 'Fast compress · optional restore after' },
                { i: <IcoLayers size={15} />, t: 'Direct workflow', d: 'Compress and restore in one pass' },
                { i: <IcoInfinity size={15} />, t: 'No input limit', d: 'Streams from disk · bounded memory' },
                { i: <IcoChip size={15} />, t: caps.webcodecs ? 'WebCodecs ready' : 'Recorder fallback', d: caps.av1 ? `AV1 · ${caps.av1}` : caps.vp9 ? 'VP9 ready' : 'No encoder here' },
              ].map((f) => (
                <div key={f.t} className="rounded-xl border border-white/[.07] bg-white/[.025] p-3.5 backdrop-blur-sm transition hover:border-[#f97316]/30 hover:bg-white/[.05]">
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
                <div className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#f97316] to-[#e879f9] text-black"><IcoBolt size={18} /></div>
                <div>
                  <h2 className="text-[15px] font-semibold leading-tight">Sign in to Studio</h2>
                  <p className="text-[11px] text-[#8d7566]">Premium or Desktop entitlement required</p>
                </div>
              </div>
              <form onSubmit={signIn} className="space-y-3">
                <div>
                  <label htmlFor="rx-email" className="mb-1.5 block text-[11px] font-medium text-[#c9b3a3]">Account email</label>
                  <input id="rx-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@studio.com"
                    className="w-full rounded-xl border border-white/10 bg-[#120d0a] px-3.5 py-2.5 text-[13px] text-[#f7ece4] outline-none transition placeholder:text-[#6d5a4e] focus:border-[#f97316]/60 focus:ring-2 focus:ring-[#f97316]/20" />
                </div>
                <div>
                  <label htmlFor="rx-pass" className="mb-1.5 block text-[11px] font-medium text-[#c9b3a3]">Password</label>
                  <input id="rx-pass" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full rounded-xl border border-white/10 bg-[#120d0a] px-3.5 py-2.5 text-[13px] text-[#f7ece4] outline-none transition placeholder:text-[#6d5a4e] focus:border-[#c084fc]/60 focus:ring-2 focus:ring-[#c084fc]/20" />
                </div>
                {err ? <p className="rounded-xl border border-[#fb7185]/35 bg-[#fb7185]/10 px-3 py-2 text-[11.5px] leading-snug text-[#fda4af]">{err}</p> : null}
                {locked ? (
                  <div className="rounded-xl border border-[#fbbf24]/35 bg-[#fbbf24]/10 px-3 py-2.5">
                    <p className="text-[11.5px] leading-snug text-[#fcd34d]">
                      Signed in on the <strong className="uppercase">{locked}</strong> tier. Studio needs Premium or Desktop.
                    </p>
                    <a href="/settings" className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] px-3 py-1.5 text-[11px] font-semibold text-black">
                      <IcoSpark size={12} /> Upgrade plan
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
              <button type="button" onClick={() => { sfx.open(); onSession({ email: 'studio@reaganxs.local', tier: 'desktop', demo: true }); }}
                className="w-full rounded-xl border border-[#22d3ee]/35 bg-[#22d3ee]/[.07] py-2.5 text-[12.5px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/15">
                Explore a local demo session
              </button>
              <p className="mt-2.5 text-center text-[10.5px] leading-snug text-[#6d5a4e]">
                Demo has the same unlimited pipeline. No account, no upload.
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

/* ── main ────────────────────────────────────────────────────────────────── */

export default function DesktopStudioPage() {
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
  const [userPresets, setUserPresets] = useState<UserPreset[]>([]);
  const [presetName, setPresetName] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);

  const [source, setSource] = useState<Source | null>(null);
  const [compressed, setCompressed] = useState<Artifact | null>(null);
  const [restored, setRestored] = useState<Artifact | null>(null);
  const [neuralBitmap, setNeuralBitmap] = useState<ImageBitmap | null>(null);
  const [neuralFor, setNeuralFor] = useState<string | null>(null);

  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [trimIn, setTrimIn] = useState(0);
  const [trimOut, setTrimOut] = useState(0);
  const [renderFps, setRenderFps] = useState(0);
  const [frameMs, setFrameMs] = useState(0);
  const [levels, setLevels] = useState({ peak: -60, rms: -60 });

  const [caps, setCaps] = useState({ av1: null as string | null, vp9: null as string | null, webcodecs: false, worklet: false });

  const [job, setJob] = useState<Job>({
  status: 'idle',
  phase: '',
  stage: '',
  progress: 0,
  elapsed: 0,
  error: null,
  notice: null,
  engineUsed: null,
  codecUsed: null,
  pathUsed: null,                // add this line
  outW: 0,
  outH: 0,
  outBytes: 0,
  url: null,
  kind: null,
  mime: null,
  frames: 0,
  totalFrames: 0,
  uniqueFps: 0,
});

  const [hw, setHw] = useState({ cores: 4, memory: 8, gpu: 'Detecting…', webgpu: false, ep: 'wasm' });
  const [clock, setClock] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [holding, setHolding] = useState(false);

  const beforeRef = useRef<HTMLCanvasElement | null>(null);
  const afterRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRef = useRef<HTMLVideoElement | null>(null);
  const restoreElRef = useRef<HTMLVideoElement | null>(null);

  const jobTimer = useRef<number | null>(null);
  const renderToken = useRef(0);
  const srcUrlRef = useRef<string | null>(null);
  const abortRef = useRef(false);
  const splitDrag = useRef(false);
  const panDrag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const scrubDrag = useRef<'play' | 'in' | 'out' | null>(null);
  const scratchRef = useRef<Scratch | null>(null);
  const busyRef = useRef(false);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const graphsRef = useRef(new Map<HTMLMediaElement, {
    src: MediaElementAudioSourceNode; monitor: GainNode; cap: GainNode;
    analyser: AnalyserNode; silent: GainNode; tap?: AudioWorkletNode;
  }>());
  const workletUrlRef = useRef<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const liveRafRef = useRef<number | null>(null);
  const restoreModRef = useRef<{ restoreImage: (f: File, m: ModelId) => Promise<Blob> } | null>(null);

  const paramsRef = useRef(params);
  const sourceRef = useRef<Source | null>(source);
  const trimRef = useRef({ in: 0, out: 0 });
  const lastDrawRef = useRef({ t: -1, sig: '' });
  const compressedRef = useRef<Artifact | null>(null);

  useEffect(() => { paramsRef.current = params; }, [params]);
  useEffect(() => { sourceRef.current = source; }, [source]);
  useEffect(() => { trimRef.current = { in: trimIn, out: trimOut }; }, [trimIn, trimOut]);
  useEffect(() => { compressedRef.current = compressed; }, [compressed]);
  useEffect(() => { busyRef.current = job.status === 'running'; }, [job.status]);

  const toast = useCallback((text: string, tone: 'ok' | 'warn' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const patch = useCallback((p: Partial<Params>) => {
    setParams((o) => {
      const next = { ...o, ...p };
      if (p.preset === undefined && PRESET_GOVERNED.some((k) => k in p)) next.preset = 'custom';
      return next;
    });
  }, []);
  const patchLook = useCallback((p: Partial<Params>) => setParams((o) => ({ ...o, ...p })), []);
  const applyPreset = useCallback((id: PresetId) => {
    const def = COMPRESSION_PRESETS.find((d) => d.id === id);
    if (!def) return;
    setParams((o) => ({ ...o, ...def.patch, preset: id }));
    sfx.select(); toast(`Preset · ${def.name}`, 'ok');
  }, [sfx, toast]);

  const activeModel = useMemo(() => MODELS.find((m) => m.id === params.model) || MODELS[0], [params.model]);

  /* boot */
  useEffect(() => {
    const st = readJSON(PARAMS_KEY, DEFAULT_PARAMS);
    setParams({
      ...st,
      model: isModelId(st.model) ? st.model : DEFAULT_MODEL,
      codec: st.codec === 'vp9' ? 'vp9' : 'av1',
      exportMode: st.exportMode === 'live' ? 'live' : 'offline',
      workflow: st.workflow === 'direct' ? 'direct' : 'split',
      preset: (['speed', 'balanced', 'quality', 'custom'] as PresetState[]).includes(st.preset) ? st.preset : 'balanced',
    });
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

    const onBip = (e: Event) => { e.preventDefault(); setInstallEvt(e as unknown as { prompt: () => void }); };
    window.addEventListener('beforeinstallprompt', onBip);

    const rc = recorderCaps();
    setCaps({ ...rc, webcodecs: 'VideoEncoder' in window && 'VideoFrame' in window, worklet: 'audioWorklet' in (window.AudioContext?.prototype ?? {}) });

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
    } catch { /* fallback */ }
    const webgpu = 'gpu' in navigator;
    setHw({
      cores: navigator.hardwareConcurrency || 4,
      memory: (navigator as unknown as { deviceMemory?: number }).deviceMemory || 8,
      gpu, webgpu, ep: webgpu ? 'webgpu' : 'wasm',
    });

    const saved = readJSON<Session | null>(SESSION_KEY, null);
    if (saved?.email) { setSession(saved); setBooted(true); }
    else {
      const token = localStorage.getItem('token');
      if (!token) setBooted(true);
      else {
        fetch(`${API_BASE}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
          .then((r) => r.json())
          .then((d) => {
            const tier = (d?.user?.tier || localStorage.getItem('tier') || 'free') as Tier;
            if (tier === 'premium' || tier === 'desktop') {
              const s: Session = { email: d?.user?.email || 'account', tier, demo: false, token };
              setSession(s); writeJSON(SESSION_KEY, s);
            }
          })
          .catch(() => undefined)
          .finally(() => setBooted(true));
      }
    }

    const tick = () => setClock(new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    tick();
    const iv = window.setInterval(tick, 1000);

    const mk = () => {
      const v = document.createElement('video');
      v.playsInline = true; v.preload = 'auto';
      return v;
    };
    mediaRef.current = mk();
    restoreElRef.current = mk();

    return () => {
      window.clearInterval(iv);
      window.removeEventListener('beforeinstallprompt', onBip);
      mq.removeEventListener?.('change', onMq);
      wq.removeEventListener?.('change', onW);
      if (jobTimer.current) window.clearInterval(jobTimer.current);
      if (liveRafRef.current) cancelAnimationFrame(liveRafRef.current);
      if (srcUrlRef.current) URL.revokeObjectURL(srcUrlRef.current);
      if (workletUrlRef.current) URL.revokeObjectURL(workletUrlRef.current);
      try { recorderRef.current?.stop(); } catch { /* ignore */ }
      audioCtxRef.current?.close().catch(() => undefined);
      [mediaRef.current, restoreElRef.current].forEach((v) => {
        if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
      });
      sfx.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { sfx.muted = muted; }, [muted, sfx]);
  useEffect(() => { if (session) writeJSON(SESSION_KEY, session); }, [session]);
  useEffect(() => { writeJSON(PARAMS_KEY, params); }, [params]);
  useEffect(() => { writeJSON(VIEW_KEY, view); }, [view]);
  useEffect(() => { writeJSON(HISTORY_KEY, history.slice(0, 12)); }, [history]);
  useEffect(() => { writeJSON(PRESET_KEY, userPresets); }, [userPresets]);

  /* audio graph per element, one shared 48 kHz context */
  const ensureGraph = useCallback((el: HTMLMediaElement | null) => {
    if (!el) return null;
    try {
      if (!audioCtxRef.current) {
        const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!C) return null;
        try { audioCtxRef.current = new C({ sampleRate: 48000, latencyHint: 'playback' }); }
        catch { audioCtxRef.current = new C(); }
      }
      const ctx = audioCtxRef.current;
      let g = graphsRef.current.get(el);
      if (!g) {
        const src = ctx.createMediaElementSource(el);
        const silent = ctx.createGain(); silent.gain.value = 0; silent.connect(ctx.destination);
        const monitor = ctx.createGain(); monitor.gain.value = paramsRef.current.monitor ? 1 : 0;
        src.connect(monitor); monitor.connect(ctx.destination);
        const cap = ctx.createGain(); cap.gain.value = 1; src.connect(cap);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.72;
        src.connect(analyser); analyser.connect(silent);
        g = { src, monitor, cap, analyser, silent };
        graphsRef.current.set(el, g);
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return { ctx, g };
    } catch { return null; }
  }, []);

  useEffect(() => {
    graphsRef.current.forEach((g) => { g.monitor.gain.value = params.monitor ? 1 : 0; });
  }, [params.monitor, source]);

  const ensureTap = useCallback(async (el: HTMLMediaElement) => {
    const bundle = ensureGraph(el);
    if (!bundle) return null;
    const { ctx, g } = bundle;
    if (!('audioWorklet' in ctx)) return null;
    try {
      if (!workletUrlRef.current) {
        workletUrlRef.current = URL.createObjectURL(new Blob([TAP_WORKLET], { type: 'text/javascript' }));
      }
      if (!g.tap) {
        await ctx.audioWorklet.addModule(workletUrlRef.current);
        const tap = new AudioWorkletNode(ctx, 'rx-tap', {
          numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
          channelCount: 2, channelCountMode: 'explicit',
        });
        g.cap.connect(tap); tap.connect(g.silent);
        g.tap = tap;
      }
      return g.tap;
    } catch { return null; }
  }, [ensureGraph]);

  /* load — no size gate anywhere */
  const clearArtifacts = useCallback(() => {
    setCompressed((a) => { if (a) URL.revokeObjectURL(a.url); return null; });
    setRestored((a) => { if (a) URL.revokeObjectURL(a.url); return null; });
  }, []);

  const teardownSource = useCallback(() => {
    sourceRef.current?.bitmap?.close();
    if (srcUrlRef.current) { URL.revokeObjectURL(srcUrlRef.current); srcUrlRef.current = null; }
    const el = mediaRef.current;
    if (el) { el.pause(); el.removeAttribute('src'); el.load(); }
    setPlaying(false);
  }, []);

  const probeImage = useCallback(async (file: File, cap: number) => {
    const url = URL.createObjectURL(file);
    let ow = 0, oh = 0;
    try {
      const img = new Image();
      img.decoding = 'async';
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error('decode'));
        img.src = url;
      });
      ow = img.naturalWidth; oh = img.naturalHeight;
      img.src = '';
    } finally { URL.revokeObjectURL(url); }
    if (!ow || !oh) throw new Error('Could not read image dimensions.');
    const s = Math.min(1, cap / Math.max(ow, oh));
    let bmp: ImageBitmap;
    if (s < 1) {
      try {
        bmp = await createImageBitmap(file, {
          resizeWidth: even(ow * s), resizeHeight: even(oh * s), resizeQuality: 'high',
        });
      } catch { bmp = await createImageBitmap(file); }
    } else bmp = await createImageBitmap(file);
    return { bmp, ow, oh };
  }, []);

  const loadFile = useCallback(async (f: File) => {
    const n = f.name.toLowerCase();
    const isImage = f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif|bmp|tiff?)$/.test(n);
    const isAudio = !isImage && (f.type.startsWith('audio/') || /\.(mp3|wav|flac|m4a|aac|ogg|opus|weba)$/.test(n));
    const isVideo = !isImage && !isAudio;
    if (!isImage && !isAudio && !isVideo) {
      toast('Unsupported file. Drop a video, an audio track or an image.', 'warn'); sfx.fail(); return;
    }

    abortRef.current = true;
    try { recorderRef.current?.stop(); } catch { /* ignore */ }
    teardownSource();
    clearArtifacts();
    setNeuralBitmap((o) => { o?.close(); return null; });
    setNeuralFor(null);
    scratchRef.current = null;
    setJob({ status: 'idle', stageKind: null, phase: '', stage: '', progress: 0, elapsed: 0, error: null, notice: null, frames: 0, totalFrames: 0, renderFps: 0, frameMs: 0, chainOn: true });
    setLevels({ peak: -60, rms: -60 });

    if (isImage) {
      try {
        const { bmp, ow, oh } = await probeImage(f, Math.max(paramsRef.current.maxSide, 2048));
        const url = URL.createObjectURL(f);
        srcUrlRef.current = url;
        setSource({ kind: 'image', file: f, url, width: bmp.width, height: bmp.height, origW: ow, origH: oh, duration: 0, bitmap: bmp, hasAudioTrack: false });
        setTime(0); setTrimIn(0); setTrimOut(0);
        setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0, split: 50 }));
        sfx.open();
        const down = ow !== bmp.width || oh !== bmp.height;
        toast(`${f.name} · ${ow}×${oh}${down ? ` → working ${bmp.width}×${bmp.height}` : ''} · ${formatBytes(f.size)}`, 'ok');
        if (!wide) setPane('stage');
      } catch { toast('Could not decode that image. The format may be unsupported here.', 'warn'); sfx.fail(); }
      return;
    }

    const el = mediaRef.current; if (!el) return;
    const url = URL.createObjectURL(f);
    srcUrlRef.current = url;
    const ok = await new Promise<boolean>((resolve) => {
      const done = (good: boolean) => {
        el.onloadedmetadata = null; el.onerror = null;
        window.clearTimeout(timer); resolve(good);
      };
      const timer = window.setTimeout(() => done(false), 30000);
      el.onloadedmetadata = () => done(true);
      el.onerror = () => done(false);
      el.src = url; el.load();
    });
    if (!ok) {
      toast(isAudio
        ? 'This browser cannot decode that audio file. Try WAV, MP3, M4A, OGG or FLAC.'
        : 'This browser cannot decode that clip. HEVC is unsupported in Chromium — try H.264 MP4 or WebM.', 'warn');
      sfx.fail(); URL.revokeObjectURL(url); srcUrlRef.current = null; return;
    }
    const duration = isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
    const vw = el.videoWidth || 0, vh = el.videoHeight || 0;
    const kind: MediaKind = isAudio || (!vw && !vh) ? 'audio' : 'video';
    let hasAudio = true;
    const maybe = el as unknown as { audioTracks?: { length: number }; mozHasAudio?: boolean };
    if (maybe.audioTracks) hasAudio = maybe.audioTracks.length > 0;
    else if (typeof maybe.mozHasAudio === 'boolean') hasAudio = maybe.mozHasAudio;

    setSource({
      kind, file: f, url, width: vw || 1280, height: vh || 720, origW: vw, origH: vh,
      duration, bitmap: null, hasAudioTrack: kind === 'audio' ? true : hasAudio,
    });
    setTime(0); setTrimIn(0); setTrimOut(duration);
    setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0, split: 50 }));
    if (kind === 'video') patchLook({ engine: 'dsp' });
    lastDrawRef.current = { t: -1, sig: '' };
    try { el.currentTime = 0; } catch { /* ignore */ }
    ensureGraph(el);
    sfx.open();
    toast(`${f.name} · ${kind === 'audio' ? 'audio' : `${vw}×${vh}`} · ${formatTime(duration)} · ${formatBytes(f.size)}`, 'ok');
    if (!wide) setPane('stage');
  }, [sfx, toast, wide, teardownSource, clearArtifacts, probeImage, patchLook, ensureGraph]);

  const loadChart = useCallback(async () => {
    const blob = await makeTestChart();
    await loadFile(new File([blob], 'reaganxs-test-chart.png', { type: 'image/png' }));
  }, [loadFile]);

  /* preview — yields the CPU entirely while an export is running */
  const previewDims = useCallback((src: Source) => {
    const t = targetDims(src, paramsRef.current);
    const s = Math.min(1, 1240 / Math.max(t.w, t.h));
    return { w: Math.max(2, Math.round(t.w * s)), h: Math.max(2, Math.round(t.h * s)) };
  }, []);

  useEffect(() => {
    if (!source) return;
    let raf = 0, frames = 0, mark = performance.now(), acc = 0;
    const sig = () => {
      const p = paramsRef.current;
      return `${p.denoise}|${p.deband}|${p.contrast}|${p.saturation}|${p.sharpen}|${p.grain}|${p.scale}|${p.resolution}|${p.maxSide}`;
    };
    const still = () => {
      const b = beforeRef.current, a = afterRef.current;
      if (!b || !a || !source.bitmap) return;
      const base = neuralBitmap || source.bitmap;
      const { w, h } = previewDims(source);
      b.width = w; b.height = h; a.width = w; a.height = h;
      const bc = b.getContext('2d'), ac = a.getContext('2d', { willReadFrequently: true });
      if (!bc || !ac) return;
      drawScaled(bc, source.bitmap, source.width, source.height, w, h);
      drawScaled(ac, base, base.width, base.height, w, h);
      scratchRef.current = ensureScratch(scratchRef.current, w * h * 4);
      const d = ac.getImageData(0, 0, w, h);
      applyChain(d, paramsRef.current, scratchRef.current);
      ac.putImageData(d, 0, 0);
    };
    const vid = () => {
      const el = mediaRef.current, b = beforeRef.current, a = afterRef.current;
      if (!el || !b || !a || el.readyState < 2) return;
      const t = el.currentTime, s = sig();
      if (Math.abs(t - lastDrawRef.current.t) < 0.001 && s === lastDrawRef.current.sig) return;
      lastDrawRef.current = { t, sig: s };
      const { w, h } = previewDims(source);
      if (b.width !== w) { b.width = w; b.height = h; }
      if (a.width !== w) { a.width = w; a.height = h; }
      const bc = b.getContext('2d'), ac = a.getContext('2d', { willReadFrequently: true });
      if (!bc || !ac) return;
      const t0 = performance.now();
      paintFrame(bc, el, w, h, { ...paramsRef.current, ...NEUTRAL }, scratchRef.current!, 0);
      paintFrame(ac, el, w, h, paramsRef.current, ensureScratch(scratchRef.current, w * h * 4), Math.floor(t * 60));
      scratchRef.current = ensureScratch(scratchRef.current, w * h * 4);
      acc += performance.now() - t0;
      frames++;
    };
    const wave = () => {
      const a = afterRef.current;
      const bundle = ensureGraph(mediaRef.current);
      if (!a) return;
      const host = a.parentElement;
      const w = Math.max(320, Math.round(host?.clientWidth || 900));
      const h = Math.max(200, Math.round(host?.clientHeight || 320));
      if (a.width !== w) a.width = w;
      if (a.height !== h) a.height = h;
      const ctx = a.getContext('2d'); if (!ctx) return;
      ctx.fillStyle = '#0f0b09'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,225,200,.05)'; ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) {
        const y = (h / 8) * i;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      }
      const an = bundle?.g.analyser; if (!an) return;
      const td = new Uint8Array(an.fftSize); an.getByteTimeDomainData(td);
      const fd = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(fd);
      let peak = 0, sum = 0;
      for (let i = 0; i < td.length; i++) {
        const v = (td[i] - 128) / 128;
        peak = Math.max(peak, Math.abs(v)); sum += v * v;
      }
      const rms = Math.sqrt(sum / td.length);
      const toDb = (x: number) => (x <= 0.00002 ? -60 : 20 * Math.log10(x));
      setLevels({ peak: Math.round(toDb(peak) * 10) / 10, rms: Math.round(toDb(rms) * 10) / 10 });
      const midY = h * 0.36;
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#f97316'); grad.addColorStop(0.45, '#e879f9');
      grad.addColorStop(0.75, '#c084fc'); grad.addColorStop(1, '#22d3ee');
      ctx.strokeStyle = grad; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < td.length; i++) {
        const x = (i / (td.length - 1)) * w;
        const y = midY + ((td[i] - 128) / 128) * (h * 0.3);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
      const bars = 56, bw = w / bars, baseY = h - 12;
      const hues = ['#f97316', '#fb923c', '#fbbf24', '#a3e635', '#22d3ee', '#c084fc', '#e879f9', '#fb7185'];
      for (let i = 0; i < bars; i++) {
        const idx = Math.floor(Math.pow(i / bars, 1.7) * (fd.length * 0.7));
        const v = fd[idx] / 255;
        const bh = Math.max(2, v * h * 0.44);
        ctx.fillStyle = hues[i % hues.length];
        ctx.globalAlpha = 0.32 + v * 0.68;
        ctx.fillRect(i * bw + 1.5, baseY - bh, bw - 3, bh);
      }
      ctx.globalAlpha = 1;
    };

    if (source.kind === 'image') {
      const token = ++renderToken.current;
      const h = window.setTimeout(() => { if (token === renderToken.current && !busyRef.current) still(); }, 80);
      return () => window.clearTimeout(h);
    }
    if (source.kind === 'audio') {
      const loopA = () => {
        if (!busyRef.current) wave();
        const el = mediaRef.current;
        if (el && !el.paused && !el.ended) {
          setTime(el.currentTime);
          const out = trimRef.current.out;
          if (out > 0 && el.currentTime >= out) { el.pause(); setPlaying(false); }
        }
        raf = requestAnimationFrame(loopA);
      };
      raf = requestAnimationFrame(loopA);
      return () => cancelAnimationFrame(raf);
    }
    const loop = () => {
      if (!busyRef.current) vid();
      const el = mediaRef.current;
      if (el && !el.paused && !el.ended) {
        setTime(el.currentTime);
        const out = trimRef.current.out;
        if (out > 0 && el.currentTime >= out) { el.pause(); setPlaying(false); }
      }
      const now = performance.now();
      if (now - mark >= 1000) {
        setRenderFps(frames); setFrameMs(frames ? acc / frames : 0);
        frames = 0; acc = 0; mark = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [source, neuralBitmap, params, previewDims, ensureGraph]);

  /* transport */
  const seekTo = useCallback((t: number) => {
    const src = sourceRef.current, el = mediaRef.current;
    if (!src || src.kind === 'image' || !el) return;
    const c = clamp(t, 0, src.duration || 0);
    try { el.currentTime = c; } catch { /* ignore */ }
    setTime(c); lastDrawRef.current.t = -1;
  }, []);

  const togglePlay = useCallback(() => {
    const src = sourceRef.current, el = mediaRef.current;
    if (!src || src.kind === 'image' || !el) return;
    if (el.paused) {
      if (trimRef.current.out > 0 && el.currentTime >= trimRef.current.out - 0.05) {
        try { el.currentTime = trimRef.current.in; } catch { /* ignore */ }
      }
      el.playbackRate = paramsRef.current.speed;
      ensureGraph(el);
      void el.play().then(() => { setPlaying(true); sfx.tick(); }).catch(() => {
        toast('Playback blocked — click the stage once, then press play.', 'warn');
      });
    } else { el.pause(); setPlaying(false); sfx.tick(); }
  }, [ensureGraph, sfx, toast]);

  const stepFrame = useCallback((dir: 1 | -1) => {
    const src = sourceRef.current, el = mediaRef.current;
    if (!src || src.kind === 'image' || !el) return;
    el.pause(); setPlaying(false);
    seekTo(el.currentTime + dir / (paramsRef.current.fps || 30));
    sfx.tick();
  }, [seekTo, sfx]);

  useEffect(() => { const el = mediaRef.current; if (el) el.playbackRate = params.speed; }, [params.speed]);

  const seekExact = useCallback((el: HTMLVideoElement, t: number, tol: number) => {
    if (Math.abs(el.currentTime - t) < tol) return Promise.resolve();
    return new Promise<void>((resolve) => {
      let done = false;
      const finish = () => { if (done) return; done = true; el.removeEventListener('seeked', finish); resolve(); };
      el.addEventListener('seeked', finish);
      try { el.currentTime = t; } catch { finish(); return; }
      window.setTimeout(finish, 1100);
    });
  }, []);

  /* ── audio: exact when safe, worklet stream otherwise, reuse when possible ── */
  const encodePcm = useCallback(async (
    drain: (emit: (planar: Float32Array, frames: number, us: number) => void) => Promise<void>,
    channels: number, bitrate: number
  ) => {
    const AE = (window as unknown as {
      AudioEncoder?: new (init: unknown) => {
        configure: (c: unknown) => void; encode: (d: unknown) => void;
        flush: () => Promise<void>; close: () => void;
      };
    }).AudioEncoder;
    const AD = (window as unknown as { AudioData?: new (init: unknown) => { close: () => void } }).AudioData;
    if (!AE || !AD) return null;
    const chunks: AudioChunk[] = [];
    let head: Uint8Array | null = null;
    let err: string | null = null;
    const enc = new AE({
      output: (c: { byteLength: number; timestamp: number; copyTo: (b: Uint8Array) => void }, meta?: { decoderConfig?: { description?: unknown } }) => {
        const buf = new Uint8Array(c.byteLength);
        c.copyTo(buf);
        chunks.push({ data: buf, us: c.timestamp });
        if (!head) head = descBytes(meta?.decoderConfig?.description);
      },
      error: () => { err = 'Opus encoder error'; },
    });
    enc.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: channels, bitrate });
    await drain((planar, frames, us) => {
      if (err) return;
      const ad = new AD({
        format: 'f32-planar', sampleRate: 48000, numberOfFrames: frames,
        numberOfChannels: channels, timestamp: us, data: planar,
      });
      enc.encode(ad); ad.close();
    });
    await enc.flush(); enc.close();
    if (err) throw new Error(err);
    return { chunks, head: (head ?? opusHead(channels, 312, 48000)) as Uint8Array };
  }, []);

  const captureAudio = useCallback(async (
    src: Source, el: HTMLVideoElement, p: Params, inPt: number, outPt: number,
    onProgress: (frac: number, label: string) => void
  ): Promise<(AudioPayload & { strategy: AudioStrategy; note: string | null }) | null> => {
    const span = outPt - inPt;
    const outDur = span / p.speed;
    const ch = p.channels;
    const bitrate = p.audioBitrate * 1000;
    const gain = dbToGain(p.gainDb);

    if (src.file.size <= exactAudioBudget()) {
      try {
        onProgress(0.02, 'audio · decode');
        const raw = await src.file.arrayBuffer();
        const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const probe = new C();
        const decoded = await probe.decodeAudioData(raw.slice(0));
        await probe.close();
        const startS = clamp(inPt, 0, decoded.duration);
        const endS = clamp(outPt, startS + 0.05, decoded.duration);
        const len = Math.max(1, Math.ceil(((endS - startS) / p.speed) * 48000));
        const off = new OfflineAudioContext(ch, len, 48000);
        const bs = off.createBufferSource();
        bs.buffer = decoded; bs.playbackRate.value = p.speed;
        const g = off.createGain(); g.gain.value = gain;
        const fi = Math.min(p.fadeIn, outDur / 2), fo = Math.min(p.fadeOut, outDur / 2);
        if (fi > 0) { g.gain.setValueAtTime(0.0001, 0); g.gain.linearRampToValueAtTime(gain, fi); }
        if (fo > 0) {
          g.gain.setValueAtTime(gain, Math.max(fi, outDur - fo));
          g.gain.linearRampToValueAtTime(0.0001, outDur);
        }
        bs.connect(g); g.connect(off.destination);
        bs.start(0, startS, endS - startS);
        onProgress(0.12, 'audio · render');
        const rendered = await off.startRendering();
        const L = rendered.getChannelData(0);
        const R = ch === 2 ? (rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : L) : null;
        let seconds = 0;
        const enc = await encodePcm(async (emit) => {
          const block = 960;
          for (let o = 0; o < rendered.length; o += block) {
            if (abortRef.current) break;
            const frames = Math.min(block, rendered.length - o);
            const planar = new Float32Array(frames * ch);
            planar.set(L.subarray(o, o + frames), 0);
            if (R) planar.set(R.subarray(o, o + frames), frames);
            emit(planar, frames, Math.round((o / 48000) * 1e6));
            seconds = (o + frames) / 48000;
            if ((o / block) % 240 === 0) {
              onProgress(0.12 + (o / rendered.length) * 0.2, 'audio · encode');
              await new Promise<void>((r) => window.setTimeout(r, 0));
            }
          }
        }, ch, bitrate);
        if (!enc) throw new Error('AudioEncoder unavailable');
        return {
          chunks: enc.chunks, head: enc.head,
          delayNs: Math.round((preSkipFromHead(enc.head) / 48000) * 1e9),
          channels: ch, seconds, strategy: 'exact', note: null,
        };
      } catch { /* fall through to streaming — never a rejection */ }
    }

    const tap = await ensureTap(el);
    const bundle = ensureGraph(el);
    if (!tap || !bundle || bundle.ctx.sampleRate !== 48000) {
      return {
        chunks: [], head: opusHead(ch, 312, 48000),
        delayNs: Math.round((312 / 48000) * 1e9), channels: ch, seconds: 0,
        strategy: 'stream', note: 'Audio capture unavailable in this browser — exported without audio.',
      };
    }
    let samples = 0;
    const pending: Float32Array[] = [];
    let wake: (() => void) | null = null;
    tap.port.onmessage = (ev: MessageEvent) => {
      pending.push(ev.data as Float32Array);
      if (wake) { wake(); wake = null; }
    };
    tap.port.postMessage('start');
    const cap = bundle.g.cap;
    const now = bundle.ctx.currentTime;
    cap.gain.cancelScheduledValues(now);
    cap.gain.setValueAtTime(p.fadeIn > 0 ? 0.0001 : gain, now);
    if (p.fadeIn > 0) cap.gain.linearRampToValueAtTime(gain, now + Math.min(p.fadeIn, outDur / 2));
    if (p.fadeOut > 0) {
      const fo = Math.min(p.fadeOut, outDur / 2);
      cap.gain.setValueAtTime(gain, now + Math.max(0, outDur - fo));
      cap.gain.linearRampToValueAtTime(0.0001, now + outDur);
    }
    await seekExact(el, inPt, 0.001);
    el.playbackRate = p.speed;
    try { await el.play(); } catch {
      return {
        chunks: [], head: opusHead(ch, 312, 48000),
        delayNs: Math.round((312 / 48000) * 1e9), channels: ch, seconds: 0,
        strategy: 'stream', note: 'Playback blocked — audio was not captured.',
      };
    }
    setPlaying(true);
    try {
      const enc = await encodePcm(async (emit) => {
        while (true) {
          if (abortRef.current) break;
          while (pending.length) {
            const blk = pending.shift()!;
            const frames = 960;
            const planar = new Float32Array(frames * ch);
            if (ch === 2) { planar.set(blk.subarray(0, frames), 0); planar.set(blk.subarray(960, 960 + frames), frames); }
            else for (let i = 0; i < frames; i++) planar[i] = (blk[i] + blk[960 + i]) * 0.5;
            emit(planar, frames, Math.round((samples / 48000) * 1e6));
            samples += frames;
          }
          const done = el.ended || el.currentTime >= outPt - 0.004;
          if (done && pending.length === 0) break;
          onProgress(clamp((el.currentTime - inPt) / span, 0, 1), 'audio · stream');
          await new Promise<void>((r) => {
            wake = r;
            window.setTimeout(() => { if (wake) { wake(); wake = null; } }, 40);
          });
        }
        el.pause(); setPlaying(false);
      }, ch, bitrate);
      tap.port.postMessage('stop');
      if (!enc) throw new Error('AudioEncoder unavailable');
      const seconds = samples / 48000;
      const drift = Math.abs(seconds - outDur) / Math.max(0.1, outDur);
      return {
        chunks: enc.chunks, head: enc.head,
        delayNs: Math.round((preSkipFromHead(enc.head) / 48000) * 1e9),
        channels: ch, seconds, strategy: 'stream',
        note: drift > 0.12
          ? `Audio streamed in real time and captured ${seconds.toFixed(1)}s against an expected ${outDur.toFixed(1)}s — the disk may have stalled.`
          : `Audio streamed from disk in real time (${formatBytes(src.file.size)} source, no full-file read).`,
      };
    } catch (e) {
      el.pause(); setPlaying(false);
      tap.port.postMessage('stop');
      return {
        chunks: [], head: opusHead(ch, 312, 48000),
        delayNs: Math.round((312 / 48000) * 1e9), channels: ch, seconds: 0,
        strategy: 'stream',
        note: `Audio capture failed (${e instanceof Error ? e.message : 'unknown'}) — exported without audio.`,
      };
    }
  }, [encodePcm, ensureTap, ensureGraph, seekExact]);

  /* ── OFFLINE video: frame-exact, streaming mux, optional audio reuse ── */
  const runOffline = useCallback(async (
    src: Source, el: HTMLVideoElement, p: Params,
    inPt: number, outPt: number, w: number, h: number, bps: number,
    wc: WcProbe, started: number, reuseAudio: AudioPayload | null,
    onProgress: (frac: number, stage: string, frames: number, total: number, ms: number) => void
  ) => {
    const span = outPt - inPt;
    const outDur = span / p.speed;
    const total = Math.max(1, Math.round(outDur * p.fps));
    const frameUs = Math.round(1e6 / p.fps);
    const on = chainActive(p);

    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: on, alpha: false });
    if (!ctx) return null;
    const scratch = ensureScratch(scratchRef.current, w * h * 4);
    scratchRef.current = scratch;

    let audio: (AudioPayload & { strategy: AudioStrategy; note: string | null }) | null = null;
    if (reuseAudio && reuseAudio.chunks.length) {
      audio = { ...reuseAudio, strategy: 'reused', note: 'Opus packets reused from the compress stage — no second audio generation.' };
    } else if (p.audio && src.hasAudioTrack) {
      audio = await captureAudio(src, el, p, inPt, outPt, (f, label) => onProgress(f * 0.25, label, 0, total, 0));
    }
    if (abortRef.current) throw new Error('cancelled');

    const VE = (window as unknown as {
      VideoEncoder: new (init: unknown) => {
        configure: (c: unknown) => void; encode: (f: unknown, o?: unknown) => void;
        flush: () => Promise<void>; close: () => void; readonly encodeQueueSize: number;
        addEventListener: (t: string, cb: () => void, o?: unknown) => void;
      };
    }).VideoEncoder;
    const VF = (window as unknown as { VideoFrame: new (s: CanvasImageSource, i: unknown) => { close: () => void } }).VideoFrame;

    const audioChunks = audio?.chunks ?? [];
    let writer: WebMWriter | null = null;
    let first = null as { data: Uint8Array; us: number; key: boolean } | null;
    let priv: Uint8Array | null = null;
    let encError: string | null = null;

    const makeWriter = () => new WebMWriter({
      video: { codecId: wc.codecKind === 'av1' ? 'V_AV1' : 'V_VP9', priv, w, h, fps: p.fps },
      audio: audio && audioChunks.length
        ? { head: audio.head, delayNs: audio.delayNs, channels: audio.channels } : null,
      durationMs: outDur * 1000,
    }, audioChunks);

    const encoder = new VE({
      output: (c: { byteLength: number; timestamp: number; type: string; copyTo: (b: Uint8Array) => void }, meta?: { decoderConfig?: { description?: unknown } }) => {
        const buf = new Uint8Array(c.byteLength);
        c.copyTo(buf);
        if (!priv) priv = descBytes(meta?.decoderConfig?.description);
        const chunk = { data: buf, us: c.timestamp, key: c.type === 'key' };
        if (!writer) {
          if (!first) { first = chunk; return; }
          writer = makeWriter();
          writer.pushVideo(first.us, first.data, first.key);
          first = null;
        }
        writer.pushVideo(chunk.us, chunk.data, chunk.key);
      },
      error: (e: unknown) => { encError = e instanceof Error ? e.message : 'VideoEncoder error'; },
    });
    encoder.configure({
      codec: wc.codec, width: w, height: h, bitrate: bps, framerate: p.fps,
      latencyMode: p.latencyMode, hardwareAcceleration: p.hwAccel, bitrateMode: p.bitrateMode,
    });

    const keyEvery = Math.max(1, Math.round(p.fps * p.keySeconds));
    const tol = 0.45 / p.fps;
    let made = 0, acc = 0;
    const base = 0.26;
    for (let i = 0; i < total; i++) {
      if (abortRef.current || encError) break;
      const t0 = performance.now();
      const srcT = clamp(inPt + (i / p.fps) * p.speed, inPt, Math.max(inPt, outPt - 0.001));
      await seekExact(el, srcT, tol);
      paintFrame(ctx, el, w, h, p, scratch, i);
      const frame = new VF(canvas, { timestamp: i * frameUs, duration: frameUs });
      encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
      frame.close();
      made++; acc += performance.now() - t0;
      if (encoder.encodeQueueSize > 6) {
        await new Promise<void>((r) => {
          let settled = false;
          const done = () => { if (!settled) { settled = true; r(); } };
          try { encoder.addEventListener('dequeue', done, { once: true }); } catch { /* ignore */ }
          window.setTimeout(done, 50);
        });
      }
      if (i % 3 === 0 || i === total - 1) {
        onProgress(base + (made / total) * 0.64, on ? 'restore' : 'compress', made, total, acc / made);
        await new Promise<void>((r) => window.setTimeout(r, 0));
      }
    }
    if (encError) { try { encoder.close(); } catch { /* ignore */ } throw new Error(encError); }
    if (abortRef.current) { try { encoder.close(); } catch { /* ignore */ } throw new Error('cancelled'); }

    onProgress(0.92, 'encode', made, total, acc / Math.max(1, made));
    await encoder.flush(); encoder.close();
    if (!made) return null;
    if (!writer) { writer = makeWriter(); if (first) writer.pushVideo(first.us, first.data, first.key); }

    onProgress(0.96, 'verify', made, total, acc / made);
    const blob = writer.finish();
    const good = await validateWebM(blob, w, outDur, false);
    if (!good) return null;

    const notes: string[] = [];
    if (p.codec === 'av1' && wc.codecKind === 'vp9') notes.push('AV1 encoder unavailable — used VP9. VP8 and H.264 are never used.');
    if (audio?.note) notes.push(audio.note);
    if (p.audio && !src.hasAudioTrack && !reuseAudio) notes.push('Source has no audio track — exported video only.');
    notes.push(`Frame-exact: ${made} frames stamped at ${p.fps} fps. Render ran at ${(made / Math.max(0.001, (performance.now() - started) / 1000)).toFixed(1)} fps; playback timing is independent of render speed.`);
    if (!on) notes.push('Pixel chain bypassed for this pass — no readback, no blurs.');
    return {
      blob, frames: made, codec: wc.codecKind, notice: notes.join(' '),
      audioStrategy: audio?.strategy ?? null,
      audio: audio && audio.chunks.length
        ? { chunks: audio.chunks, head: audio.head, delayNs: audio.delayNs, channels: audio.channels, seconds: audio.seconds }
        : null,
    };
  }, [captureAudio, seekExact]);

  /* ── LIVE video: realtime capture, chain optional ── */
  const runLive = useCallback(async (
    src: Source, el: HTMLVideoElement, p: Params,
    inPt: number, outPt: number, w: number, h: number, bps: number,
    onProgress: (frac: number, stage: string, frames: number, total: number, ms: number) => void
  ) => {
    let picked = probeRecorder(p.codec, p.audio && src.hasAudioTrack);
    let audioDropped = false;
    if (!picked && p.audio) { picked = probeRecorder(p.codec, false); audioDropped = !!picked; }
    if (!picked) throw new Error('No AV1 or VP9 encoder in this browser. Studio never falls back to VP8 or H.264.');

    const span = outPt - inPt;
    const on = chainActive(p);
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: on, alpha: false });
    if (!ctx) throw new Error('Canvas unavailable.');
    const scratch = ensureScratch(scratchRef.current, w * h * 4);
    scratchRef.current = scratch;

    let audioTracks: MediaStreamTrack[] = [];
    let dest: MediaStreamAudioDestinationNode | null = null;
    const bundle = ensureGraph(el);
    if (p.audio && !audioDropped && bundle) {
      try {
        dest = bundle.ctx.createMediaStreamDestination();
        bundle.g.cap.connect(dest);
        audioTracks = dest.stream.getAudioTracks();
      } catch { audioTracks = []; }
    }
    const stream = canvas.captureStream(p.fps);
    audioTracks.forEach((t) => stream.addTrack(t));

    const rec = new MediaRecorder(stream, {
      mimeType: picked.mime, videoBitsPerSecond: bps, audioBitsPerSecond: p.audioBitrate * 1000,
    });
    recorderRef.current = rec;
    const codecUsed = picked.codec;
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
    const finished = new Promise<Blob>((res, rej) => {
      rec.onstop = () => res(new Blob(parts, { type: picked!.mime }));
      rec.onerror = () => rej(new Error('Recorder error'));
    });

    await seekExact(el, inPt, 0.001);
    paintFrame(ctx, el, w, h, p, scratch, 0);

    let made = 0, mark = 0, acc = 0;
    rec.start(1000);
    el.playbackRate = p.speed;
    await el.play();
    setPlaying(true);

    const cleanup = () => {
      if (dest && bundle) { try { bundle.g.cap.disconnect(dest); } catch { /* ignore */ } }
      stream.getTracks().forEach((t) => { if (t.kind === 'video') t.stop(); });
    };
    const tick = () => {
      if (abortRef.current) { try { rec.stop(); } catch { /* ignore */ } el.pause(); setPlaying(false); return; }
      const t0 = performance.now();
      try { paintFrame(ctx, el, w, h, paramsRef.current, scratch, made); made++; } catch { /* keep last */ }
      acc += performance.now() - t0;
      setTime(el.currentTime);
      const now = performance.now();
      if (now - mark > 200) {
        mark = now;
        const ratio = clamp((el.currentTime - inPt) / span, 0, 1);
        onProgress(ratio, on ? 'restore' : 'compress', made, 0, acc / Math.max(1, made));
      }
      if (el.ended || el.currentTime >= outPt - 0.005) {
        el.pause(); setPlaying(false);
        onProgress(0.95, 'encode', made, 0, acc / Math.max(1, made));
        window.setTimeout(() => { try { rec.stop(); } catch { /* ignore */ } }, 170);
        return;
      }
      liveRafRef.current = requestAnimationFrame(tick);
    };
    liveRafRef.current = requestAnimationFrame(tick);

    try {
      const blob = await finished;
      cleanup();
      if (liveRafRef.current) cancelAnimationFrame(liveRafRef.current);
      el.pause(); setPlaying(false);
      if (abortRef.current) throw new Error('cancelled');
      const notes: string[] = [];
      const achieved = made / Math.max(0.001, span / p.speed);
      if (achieved < p.fps * 0.85) {
        notes.push(`Live capture produced ${achieved.toFixed(1)} unique fps against a ${p.fps} fps target, so some frames repeat. Use the offline path for frame-exact smoothness.`);
      }
      if (audioDropped || (p.audio && src.hasAudioTrack && !audioTracks.length)) notes.push('Exported without audio.');
      if (!on) notes.push('Pixel chain bypassed — compression ran at capture speed.');
      return { blob, frames: made, codec: codecUsed, mime: picked.mime, notice: notes.length ? notes.join(' ') : null, audioStrategy: null as AudioStrategy | null, audio: null as AudioPayload | null };
    } finally {
      cleanup();
      recorderRef.current = null;
    }
  }, [ensureGraph, seekExact]);

  /* ── one encode pass with fallback ── */
  const encodePass = useCallback(async (
    src: Source, el: HTMLVideoElement, p: Params,
    inPt: number, outPt: number, w: number, h: number,
    preferPath: ExportMode, reuseAudio: AudioPayload | null, started: number,
    onProgress: (frac: number, stage: string, frames: number, total: number, ms: number) => void
  ) => {
    const bps = effectiveBitrate(p, outPt - inPt);
    let fallbackNote: string | null = null;
    if (preferPath === 'offline') {
      const wc = await probeWebCodecs(p, w, h, bps);
      if (wc) {
        try {
          const off = await runOffline(src, el, p, inPt, outPt, w, h, bps, wc, started, reuseAudio, onProgress);
          if (off) return { ...off, mime: 'video/webm', path: 'offline' as ExportMode };
          fallbackNote = 'Offline mux failed its decode check — fell back to live capture.';
        } catch (e) {
          if (e instanceof Error && e.message === 'cancelled') throw e;
          fallbackNote = `Offline encode failed (${e instanceof Error ? e.message : 'unknown'}) — fell back to live capture.`;
        }
      } else fallbackNote = 'WebCodecs unavailable for this configuration — using live capture.';
    }
    if (abortRef.current) throw new Error('cancelled');
    const live = await runLive(src, el, p, inPt, outPt, w, h, bps, onProgress);
    return {
      ...live, path: 'live' as ExportMode,
      notice: fallbackNote ? `${fallbackNote} ${live.notice ?? ''}`.trim() : live.notice,
    };
  }, [runOffline, runLive]);

  const startJob = useCallback((kind: StageKind, chainOn: boolean, total: number) => {
    const started = performance.now();
    if (jobTimer.current) window.clearInterval(jobTimer.current);
    jobTimer.current = window.setInterval(() => {
      setJob((j) => (j.status === 'running' ? { ...j, elapsed: performance.now() - started } : j));
    }, 80);
    setJob({
      status: 'running', stageKind: kind, phase: kind, stage: 'probe', progress: 2,
      elapsed: 0, error: null, notice: null, frames: 0, totalFrames: total,
      renderFps: 0, frameMs: 0, chainOn,
    });
    return started;
  }, []);

const INITIAL_JOB: Job = {
  status: 'idle',
  phase: '',
  stage: '',
  progress: 0,
  elapsed: 0,
  error: null,
  notice: null,
  engineUsed: null,
  codecUsed: null,
  pathUsed: null,
  stageKind: null,
  outW: 0,
  outH: 0,
  outBytes: 0,
  url: null,
  kind: null,
  mime: null,
  frames: 0,
  totalFrames: 0,
  uniqueFps: 0,
  renderFps: 0,
  frameMs: 0,
  chainOn: true,
};

  const finishJob = useCallback((notice: string | null, frames: number, total: number, started: number) => {
    if (jobTimer.current) window.clearInterval(jobTimer.current);
    setJob((j) => ({
      ...j, status: 'done', stage: 'done', progress: 100,
      elapsed: performance.now() - started, notice, frames, totalFrames: total || frames,
      renderFps: frames / Math.max(0.001, (performance.now() - started) / 1000),
    }));
  }, []);

  const failJob = useCallback((e: unknown) => {
    if (jobTimer.current) window.clearInterval(jobTimer.current);
    if (liveRafRef.current) cancelAnimationFrame(liveRafRef.current);
    const el = mediaRef.current; if (el) { el.pause(); }
    const rEl = restoreElRef.current; if (rEl) { rEl.pause(); }
    setPlaying(false);
    const cancelled = e instanceof Error && e.message === 'cancelled';
    setJob((j) => ({
      ...j, status: cancelled ? 'idle' : 'error', stage: '', progress: 0,
      error: cancelled ? null : e instanceof Error ? e.message : 'Export failed',
    }));
    if (cancelled) toast('Run cancelled.', 'info');
    else { sfx.fail(); toast('Export failed — see the run panel.', 'warn'); }
  }, [sfx, toast]);

  const pushHistory = useCallback((a: Artifact, srcBytes: number, thumb: string, p: Params) => {
    setHistory((h) => [{
      id: `${Date.now()}`, name: a.name, at: Date.now(), thumb, params: { ...p },
      srcBytes, outBytes: a.bytes, w: a.w, h: a.h, kind: a.kind,
      codec: a.codec, stage: a.stage, duration: a.duration,
    }, ...h].slice(0, 12));
  }, []);

  const thumbOf = useCallback((canvas: HTMLCanvasElement | null, w: number, h: number, audio: boolean) => {
    const tc = document.createElement('canvas');
    tc.width = 120; tc.height = 120;
    const x = tc.getContext('2d');
    if (x) {
      if (audio || !canvas || !w || !h) {
        const g = x.createLinearGradient(0, 0, 120, 120);
        g.addColorStop(0, '#f97316'); g.addColorStop(0.5, '#e879f9'); g.addColorStop(1, '#22d3ee');
        x.fillStyle = '#150f0b'; x.fillRect(0, 0, 120, 120);
        x.strokeStyle = g; x.lineWidth = 3;
        x.beginPath();
        for (let i = 0; i < 120; i++) {
          const y = 60 + Math.sin(i * 0.28) * 26 * Math.sin(i * 0.05);
          if (i === 0) x.moveTo(i, y); else x.lineTo(i, y);
        }
        x.stroke();
      } else {
        const s = 120 / Math.max(w, h);
        x.drawImage(canvas, 0, 0, Math.round(w * s), Math.round(h * s));
      }
    }
    return tc.toDataURL('image/jpeg', 0.6);
  }, []);

  /* ── STAGE 1 · compress (chain bypassed, live-first) ── */
  const runCompress = useCallback(async () => {
    const src = sourceRef.current, el = mediaRef.current;
    if (!src || src.kind !== 'video' || !el || job.status === 'running') return;
    const p = paramsRef.current;
    const inPt = clamp(trimRef.current.in, 0, src.duration);
    const outPt = clamp(trimRef.current.out || src.duration, inPt + 0.1, src.duration);
    if (outPt - inPt < 0.1) { toast('Trim range is too short — set at least 0.1s.', 'warn'); sfx.fail(); return; }

    abortRef.current = false;
    el.pause(); setPlaying(false);
    setRestored((a) => { if (a) URL.revokeObjectURL(a.url); return null; });
    const { w, h } = targetDims(src, p);
    const total = Math.max(1, Math.round(((outPt - inPt) / p.speed) * p.fps));
    const started = startJob('compress', false, total);
    sfx.select();

    const fast: Params = {
      ...p, ...NEUTRAL,
      latencyMode: 'realtime', hwAccel: 'prefer-hardware', bitrateMode: 'constant',
    };
    const prefer: ExportMode = probeRecorder(p.codec, p.audio && src.hasAudioTrack) ? 'live' : 'offline';

    try {
      const r = await encodePass(src, el, fast, inPt, outPt, w, h, prefer, null, started,
        (frac, stage, frames, tot, ms) => setJob((j) => ({
          ...j, stage, progress: Math.round(2 + frac * 96), frames,
          totalFrames: tot || total, frameMs: ms,
          renderFps: frames / Math.max(0.001, (performance.now() - started) / 1000),
        })));
      if (abortRef.current) throw new Error('cancelled');
      const url = URL.createObjectURL(r.blob);
      const art: Artifact = {
        stage: 'compress', blob: r.blob, url,
        name: `${src.file.name.replace(/\.[^.]+$/, '')}_compressed.webm`,
        mime: r.mime, kind: 'video', codec: r.codec, w, h, bytes: r.blob.size,
        frames: r.frames, duration: (outPt - inPt) / p.speed, path: r.path,
        audioStrategy: r.audioStrategy, audio: r.audio, at: Date.now(),
        elapsed: performance.now() - started,
      };
      setCompressed((old) => { if (old) URL.revokeObjectURL(old.url); return art; });
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d')?.drawImage(el, 0, 0, w, h);
      pushHistory(art, src.file.size, thumbOf(canvas, w, h, false), p);
      finishJob(r.notice, r.frames, total, started);
      sfx.stage();
      const saved = src.file.size > 0 ? (1 - r.blob.size / src.file.size) * 100 : 0;
      toast(`Compressed · ${formatBytes(r.blob.size)} · ${saved >= 0 ? '−' : '+'}${Math.abs(saved).toFixed(1)}% · restore is optional`, 'ok');
    } catch (e) { failJob(e); }
    finally { recorderRef.current = null; }
  }, [job.status, encodePass, startJob, finishJob, failJob, pushHistory, thumbOf, sfx, toast]);

  /* ── STAGE 2 · restore the compressed artefact ── */
  const runRestore = useCallback(async () => {
    const base = compressedRef.current;
    const el = restoreElRef.current;
    const orig = sourceRef.current;
    if (!base || !el || !orig || job.status === 'running') return;
    const p = paramsRef.current;

    abortRef.current = false;
    el.pause();
    const ok = await new Promise<boolean>((resolve) => {
      const done = (good: boolean) => {
        el.onloadedmetadata = null; el.onerror = null;
        window.clearTimeout(timer); resolve(good);
      };
      const timer = window.setTimeout(() => done(false), 20000);
      el.onloadedmetadata = () => done(true);
      el.onerror = () => done(false);
      el.src = base.url; el.load();
    });
    if (!ok) { toast('Could not reopen the compressed artefact for restoration.', 'warn'); sfx.fail(); return; }

    const dur = isFinite(el.duration) && el.duration > 0 ? el.duration : base.duration;
    const w = even(el.videoWidth || base.w), h = even(el.videoHeight || base.h);
    const total = Math.max(1, Math.round((dur / p.speed) * p.fps));
    const started = startJob('restore', chainActive(p), total);
    sfx.select();

    const srcForPass: Source = {
      kind: 'video',
      file: new File([base.blob], base.name, { type: 'video/webm' }),
      url: base.url, width: w, height: h, origW: w, origH: h,
      duration: dur, bitmap: null, hasAudioTrack: !!base.audio?.chunks.length || orig.hasAudioTrack,
    };
    const rp: Params = { ...p, resolution: 'source', maxSide: Math.max(w, h), fadeIn: 0, fadeOut: 0, gainDb: 0 };

    try {
      const r = await encodePass(srcForPass, el, rp, 0, dur, w, h, p.exportMode, base.audio ?? null, started,
        (frac, stage, frames, tot, ms) => setJob((j) => ({
          ...j, stage, progress: Math.round(2 + frac * 96), frames,
          totalFrames: tot || total, frameMs: ms,
          renderFps: frames / Math.max(0.001, (performance.now() - started) / 1000),
        })));
      if (abortRef.current) throw new Error('cancelled');
      const url = URL.createObjectURL(r.blob);
      const art: Artifact = {
        stage: 'restore', blob: r.blob, url,
        name: `${orig.file.name.replace(/\.[^.]+$/, '')}_restored.webm`,
        mime: r.mime, kind: 'video', codec: r.codec, w, h, bytes: r.blob.size,
        frames: r.frames, duration: dur / p.speed, path: r.path,
        audioStrategy: r.audioStrategy, audio: r.audio, at: Date.now(),
        elapsed: performance.now() - started,
      };
      setRestored((old) => { if (old) URL.revokeObjectURL(old.url); return art; });
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d')?.drawImage(el, 0, 0, w, h);
      pushHistory(art, orig.file.size, thumbOf(canvas, w, h, false), p);
      finishJob(r.notice, r.frames, total, started);
      sfx.success();
      toast(`Restored · ${formatBytes(r.blob.size)} · ${r.frames} frames`, 'ok');
    } catch (e) { failJob(e); }
    finally { recorderRef.current = null; el.pause(); el.removeAttribute('src'); el.load(); }
  }, [job.status, encodePass, startJob, finishJob, failJob, pushHistory, thumbOf, sfx, toast]);

  /* ── DIRECT · compress + restore in one pass ── */
  const runDirect = useCallback(async () => {
    const src = sourceRef.current, el = mediaRef.current;
    if (!src || src.kind !== 'video' || !el || job.status === 'running') return;
    const p = paramsRef.current;
    const inPt = clamp(trimRef.current.in, 0, src.duration);
    const outPt = clamp(trimRef.current.out || src.duration, inPt + 0.1, src.duration);
    if (outPt - inPt < 0.1) { toast('Trim range is too short — set at least 0.1s.', 'warn'); sfx.fail(); return; }

    abortRef.current = false;
    el.pause(); setPlaying(false);
    clearArtifacts();
    const { w, h } = targetDims(src, p);
    const total = Math.max(1, Math.round(((outPt - inPt) / p.speed) * p.fps));
    const started = startJob('direct', chainActive(p), total);
    sfx.select();

    try {
      const r = await encodePass(src, el, p, inPt, outPt, w, h, p.exportMode, null, started,
        (frac, stage, frames, tot, ms) => setJob((j) => ({
          ...j, stage, progress: Math.round(2 + frac * 96), frames,
          totalFrames: tot || total, frameMs: ms,
          renderFps: frames / Math.max(0.001, (performance.now() - started) / 1000),
        })));
      if (abortRef.current) throw new Error('cancelled');
      const url = URL.createObjectURL(r.blob);
      const art: Artifact = {
        stage: 'direct', blob: r.blob, url,
        name: `${src.file.name.replace(/\.[^.]+$/, '')}_direct.webm`,
        mime: r.mime, kind: 'video', codec: r.codec, w, h, bytes: r.blob.size,
        frames: r.frames, duration: (outPt - inPt) / p.speed, path: r.path,
        audioStrategy: r.audioStrategy, audio: r.audio, at: Date.now(),
        elapsed: performance.now() - started,
      };
      setRestored(art);
      const canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      canvas.getContext('2d')?.drawImage(el, 0, 0, w, h);
      pushHistory(art, src.file.size, thumbOf(canvas, w, h, false), p);
      finishJob(r.notice, r.frames, total, started);
      sfx.success();
      toast(`Direct pass · ${formatBytes(r.blob.size)} · ${r.frames} frames`, 'ok');
    } catch (e) { failJob(e); }
    finally { recorderRef.current = null; }
  }, [job.status, encodePass, clearArtifacts, startJob, finishJob, failJob, pushHistory, thumbOf, sfx, toast]);

  /* ── audio-only export ── */
  const runAudioOnly = useCallback(async () => {
    const src = sourceRef.current, el = mediaRef.current;
    if (!src || src.kind !== 'audio' || !el || job.status === 'running') return;
    const p = paramsRef.current;
    const inPt = clamp(trimRef.current.in, 0, src.duration);
    const outPt = clamp(trimRef.current.out || src.duration, inPt + 0.1, src.duration);
    abortRef.current = false;
    el.pause(); setPlaying(false);
    clearArtifacts();
    const started = startJob('audio', false, 0);
    sfx.select();
    try {
      const a = await captureAudio(src, el, p, inPt, outPt, (frac, label) =>
        setJob((j) => ({ ...j, stage: label, progress: Math.round(2 + frac * 88) })));
      if (abortRef.current) throw new Error('cancelled');
      if (!a || !a.chunks.length) throw new Error(a?.note || 'No audio was captured.');
      setJob((j) => ({ ...j, stage: 'mux', progress: 93 }));
      const writer = new WebMWriter({
        audio: { head: a.head, delayNs: a.delayNs, channels: a.channels },
        durationMs: a.seconds * 1000,
      });
      for (const c of a.chunks) writer.pushAudio(c.us, c.data);
      const blob = writer.finish();
      setJob((j) => ({ ...j, stage: 'verify', progress: 97 }));
      const good = await validateWebM(blob, 0, a.seconds, true);
      if (!good) throw new Error('Muxed audio failed its decode check.');
      const url = URL.createObjectURL(blob);
      const art: Artifact = {
        stage: 'audio', blob, url,
        name: `${src.file.name.replace(/\.[^.]+$/, '')}_opus.webm`,
        mime: 'audio/webm', kind: 'audio', codec: null, w: 0, h: 0,
        bytes: blob.size, frames: 0, duration: a.seconds, path: null,
        audioStrategy: a.strategy,
        audio: { chunks: a.chunks, head: a.head, delayNs: a.delayNs, channels: a.channels, seconds: a.seconds },
        at: Date.now(), elapsed: performance.now() - started,
      };
      setRestored(art);
      pushHistory(art, src.file.size, thumbOf(null, 0, 0, true), p);
      const notes = [a.note, `${a.seconds.toFixed(2)}s of Opus at ${p.audioBitrate} kb/s, ${a.channels === 1 ? 'mono' : 'stereo'}.`].filter(Boolean).join(' ');
      finishJob(notes, 0, 0, started);
      sfx.success();
      toast(`Opus · ${a.seconds.toFixed(1)}s · ${formatBytes(blob.size)}`, 'ok');
    } catch (e) { failJob(e); }
  }, [job.status, captureAudio, clearArtifacts, startJob, finishJob, failJob, pushHistory, thumbOf, sfx, toast]);

  /* ── still pipeline ── */
  const runImage = useCallback(async () => {
    const src = sourceRef.current;
    if (!src || src.kind !== 'image' || !src.bitmap || job.status === 'running') return;
    abortRef.current = false;
    clearArtifacts();
    const started = startJob('still', chainActive(paramsRef.current), 1);
    sfx.select();
    const stage = (s: string, pr: number) => setJob((j) => ({ ...j, stage: s, progress: pr }));
    const yieldF = () => new Promise<void>((r) => window.setTimeout(r, 0));
    try {
      await yieldF();
      let base: ImageBitmap = src.bitmap;
      let engineUsed: Engine = 'dsp';
      let notice: string | null = null;
      const p = paramsRef.current;
      const key = `${p.model}:${src.file.name}:${src.file.size}`;
      if (p.engine === 'neural' && neuralBitmap && neuralFor === key) {
        base = neuralBitmap; engineUsed = 'neural'; stage('neural', 34);
      } else if (p.engine === 'neural') {
        stage('neural', 12); await yieldF();
        try {
          const mod = restoreModRef.current ?? (await import('@/lib/restore'));
          restoreModRef.current = mod as typeof restoreModRef.current;
          const blob = await mod.restoreImage(src.file, activeModel.id);
          const bmp = await createImageBitmap(blob);
          if (abortRef.current) { bmp.close(); throw new Error('cancelled'); }
          setNeuralBitmap((o) => { o?.close(); return bmp; });
          setNeuralFor(key); base = bmp; engineUsed = 'neural'; stage('neural', 34);
        } catch (e) {
          if (abortRef.current) throw e;
          notice = 'Neural weights unavailable — completed with the local DSP chain.';
          engineUsed = 'dsp'; base = src.bitmap;
        }
      }
      if (abortRef.current) throw new Error('cancelled');
      stage('upscale', 44); await yieldF();
      const factor = engineUsed === 'neural' ? 1 : p.scale;
      const shrink = Math.min(1, p.maxSide / Math.max(base.width * factor, base.height * factor));
      const tw = even(base.width * factor * shrink), th = even(base.height * factor * shrink);
      const work = document.createElement('canvas');
      work.width = tw; work.height = th;
      const wctx = work.getContext('2d', { willReadFrequently: true });
      if (!wctx) throw new Error('Canvas context unavailable.');
      drawScaled(wctx, base, base.width, base.height, tw, th);
      if (chainActive(p)) {
        const img = wctx.getImageData(0, 0, tw, th);
        scratchRef.current = ensureScratch(scratchRef.current, tw * th * 4);
        stage('grade', 74); await yieldF();
        applyChain(img, p, scratchRef.current);
        wctx.putImageData(img, 0, 0);
      }
      stage('encode', 94); await yieldF();
      const mime = p.format === 'png' ? 'image/png' : p.format === 'jpeg' ? 'image/jpeg' : 'image/webp';
      let blob = await canvasToBlob(work, mime, p.quality / 100);
      let usedQ = p.quality;
      if (p.optimize && p.format !== 'png' && blob.size > src.file.size) {
        for (const q of [80, 70, 60, 50, 42]) {
          blob = await canvasToBlob(work, mime, q / 100); usedQ = q;
          if (blob.size <= src.file.size) break;
        }
      }
      if (abortRef.current) throw new Error('cancelled');
      const url = URL.createObjectURL(blob);
      const art: Artifact = {
        stage: 'still', blob, url,
        name: `${src.file.name.replace(/\.[^.]+$/, '')}_restored.${p.format === 'jpeg' ? 'jpg' : p.format}`,
        mime, kind: 'image', codec: null, w: tw, h: th, bytes: blob.size,
        frames: 1, duration: 0, path: null, audioStrategy: null, audio: null,
        at: Date.now(), elapsed: performance.now() - started,
      };
      setRestored(art);
      pushHistory(art, src.file.size, thumbOf(work, tw, th, false), { ...p, quality: usedQ });
      const downNote = src.origW !== src.width ? ` Source ${src.origW}×${src.origH} decoded to ${src.width}×${src.height} to stay inside memory.` : '';
      finishJob(((notice ?? '') + downNote).trim() || null, 1, 1, started);
      sfx.success(); toast(`Restored ${tw}×${th} · ${formatBytes(blob.size)}`, 'ok');
    } catch (e) { failJob(e); }
  }, [job.status, activeModel, neuralBitmap, neuralFor, clearArtifacts, startJob, finishJob, failJob, pushHistory, thumbOf, sfx, toast]);

  const runProcess = useCallback(() => {
    const s = sourceRef.current; if (!s) return;
    if (s.kind === 'image') { void runImage(); return; }
    if (s.kind === 'audio') { void runAudioOnly(); return; }
    if (paramsRef.current.workflow === 'direct') { void runDirect(); return; }
    if (compressedRef.current) { void runRestore(); return; }
    void runCompress();
  }, [runImage, runAudioOnly, runDirect, runCompress, runRestore]);

  const cancelRun = useCallback(() => {
    abortRef.current = true;
    [mediaRef.current, restoreElRef.current].forEach((el) => { if (el) el.pause(); });
    setPlaying(false);
    try { recorderRef.current?.stop(); } catch { /* ignore */ }
    if (liveRafRef.current) cancelAnimationFrame(liveRafRef.current);
  }, []);

  const saveArtifact = useCallback((a: Artifact | null) => {
    if (!a) { toast('Nothing to save yet.', 'warn'); return; }
    const link = document.createElement('a');
    link.href = a.url; link.download = a.name; link.click();
    sfx.select(); toast(`Saved ${a.name}`, 'ok');
  }, [sfx, toast]);

  const useAsSource = useCallback(async (a: Artifact | null) => {
    if (!a || a.kind === 'image') return;
    await loadFile(new File([a.blob], a.name, { type: a.mime }));
    toast('Artefact loaded as the new source — you can chain another pass.', 'info');
  }, [loadFile, toast]);

  const restorePoster = useCallback(async () => {
    const src = sourceRef.current, el = mediaRef.current;
    if (!src || src.kind !== 'video' || !el) return;
    el.pause(); setPlaying(false);
    try {
      const c = document.createElement('canvas');
      const s = Math.min(1, 640 / Math.max(src.width, src.height));
      c.width = even(src.width * s); c.height = even(src.height * s);
      c.getContext('2d')!.drawImage(el, 0, 0, c.width, c.height);
      const blob = await canvasToBlob(c, 'image/png', 1);
      const mod = restoreModRef.current ?? (await import('@/lib/restore'));
      restoreModRef.current = mod as typeof restoreModRef.current;
      const out = await mod.restoreImage(new File([blob], 'poster.png', { type: 'image/png' }), activeModel.id);
      const bmp = await createImageBitmap(out);
      const url = URL.createObjectURL(out);
      const art: Artifact = {
        stage: 'still', blob: out, url, name: `${src.file.name.replace(/\.[^.]+$/, '')}_poster.png`,
        mime: 'image/png', kind: 'image', codec: null, w: bmp.width, h: bmp.height,
        bytes: out.size, frames: 1, duration: 0, path: null, audioStrategy: null, audio: null,
        at: Date.now(), elapsed: 0,
      };
      setRestored((old) => { if (old) URL.revokeObjectURL(old.url); return art; });
      bmp.close();
      sfx.success(); toast(`Poster restored · ${activeModel.name}`, 'ok');
    } catch { sfx.fail(); toast('Neural poster failed — weights unavailable.', 'warn'); }
  }, [activeModel, sfx, toast]);

  /* ffmpeg mirror */
  const ffmpegChain = useMemo(() => {
    const src = sourceRef.current;
    const dn = (params.denoise / 100) * 3;
    const parts: string[] = [];
    if (params.denoise > 0) parts.push(`hqdn3d=${dn.toFixed(2)}:${dn.toFixed(2)}:${(dn * 1.8).toFixed(2)}:${(dn * 1.8).toFixed(2)}`);
    if (params.deband > 0) parts.push(`gradfun=${(0.6 + (params.deband / 100) * 1.6).toFixed(2)}:8`);
    if (params.contrast !== 0 || params.saturation !== 0) parts.push(`eq=contrast=${(1 + params.contrast / 100).toFixed(3)}:saturation=${(1 + params.saturation / 100).toFixed(3)}`);
    if (params.sharpen > 0) parts.push(`cas=${((params.sharpen / 100) * 0.8).toFixed(2)}`);
    if (params.grain > 0) parts.push(`noise=alls=${Math.round((params.grain / 100) * 14)}:allf=t`);
    if (src?.kind === 'video') {
      const t = targetDims(src, params);
      parts.unshift(`scale=${t.w}:${t.h}:flags=lanczos+accurate_rnd`);
      parts.push(`fps=${params.fps}`);
    } else if (src?.kind === 'image' && params.scale !== 1) {
      parts.unshift(`scale=iw*${params.scale}:ih*${params.scale}:flags=lanczos+accurate_rnd`);
    }
    return parts.filter(Boolean).join(',') || 'null';
  }, [params, source]);

  const ffmpegCommand = useMemo(() => {
    const src = sourceRef.current;
    if (src?.kind === 'audio') {
      const trim = trimOut > trimIn ? `-ss ${trimIn.toFixed(2)} -to ${trimOut.toFixed(2)} ` : '';
      const f: string[] = [];
      if (params.gainDb !== 0) f.push(`volume=${params.gainDb}dB`);
      if (params.fadeIn > 0) f.push(`afade=t=in:st=0:d=${params.fadeIn}`);
      if (params.fadeOut > 0) f.push(`afade=t=out:st=${Math.max(0, (trimOut - trimIn) / params.speed - params.fadeOut).toFixed(2)}:d=${params.fadeOut}`);
      if (params.speed !== 1) f.push(`atempo=${params.speed}`);
      const af = f.length ? `-af "${f.join(',')}" ` : '';
      return `ffmpeg ${trim}-i input${src.file.name.match(/\.\w+$/)?.[0] ?? '.audio'} ${af}-c:a libopus -b:a ${params.audioBitrate}k -ac ${params.channels} -ar 48000 output.webm`;
    }
    if (src?.kind !== 'video') return `-vf "${ffmpegChain}"`;
    const trim = trimOut > trimIn ? `-ss ${trimIn.toFixed(2)} -to ${trimOut.toFixed(2)} ` : '';
    const audio = params.audio ? `-c:a libopus -b:a ${params.audioBitrate}k -ac ${params.channels} -ar 48000` : '-an';
    const bps = effectiveBitrate(params, Math.max(0.1, trimOut - trimIn));
    const t = targetDims(src, params);
    const svt = params.preset === 'speed' ? 10 : params.preset === 'quality' ? 4 : 6;
    if (params.workflow === 'split') {
      return [
        `# stage 1 — compress, chain bypassed`,
        `ffmpeg ${trim}-i input.mp4 -vf "scale=${t.w}:${t.h}:flags=lanczos+accurate_rnd,fps=${params.fps}" -c:v libsvtav1 -preset 10 -crf 32 -svtav1-params lp=4:tune=0 -b:v ${Math.round(bps / 1000)}k ${audio} compressed.webm`,
        `# stage 2 — optional restore`,
        `ffmpeg -i compressed.webm -vf "${ffmpegChain}" -c:v libsvtav1 -preset ${svt} -crf 28 -svtav1-params lp=4:tune=0 -c:a copy restored.webm`,
      ].join('\n');
    }
    const video = params.codec === 'av1'
      ? `-c:v libsvtav1 -preset ${svt} -crf 30 -svtav1-params lp=4:tune=0 -b:v ${Math.round(bps / 1000)}k`
      : `-c:v libvpx-vp9 -crf 30 -b:v ${Math.round(bps / 1000)}k -row-mt 1 -deadline good -cpu-used 2`;
    return `ffmpeg ${trim}-i input.mp4 -vf "${ffmpegChain}" ${video} ${audio} output.webm`;
  }, [ffmpegChain, source, trimIn, trimOut, params]);

  const copyChain = useCallback(async () => {
    try { await navigator.clipboard.writeText(ffmpegCommand); sfx.select(); toast('FFmpeg command copied.', 'ok'); }
    catch { toast('Clipboard blocked — select the text manually.', 'warn'); }
  }, [ffmpegCommand, sfx, toast]);

  const randomize = useCallback(() => {
    const r = (a: number, b: number) => Math.round(a + Math.random() * (b - a));
    patch({ denoise: r(6, 62), deband: r(4, 48), contrast: r(-8, 14), saturation: r(-12, 18), sharpen: r(14, 66), grain: Math.random() > 0.65 ? r(6, 28) : 0 });
    sfx.tick(); toast('Chain randomised — preset marked custom.', 'info');
  }, [patch, sfx, toast]);

  const resetParams = useCallback(() => {
    setParams((p) => ({ ...DEFAULT_PARAMS, model: p.model, format: p.format, channels: p.channels, audioBitrate: p.audioBitrate, workflow: p.workflow, preset: p.preset }));
    sfx.tick(); toast('Chain reset to defaults.', 'info');
  }, [sfx, toast]);

  const savePreset = useCallback(() => {
    const name = presetName.trim();
    if (!name) { toast('Give the preset a name first.', 'warn'); sfx.fail(); return; }
    const p = paramsRef.current;
    setUserPresets((u) => [{
      id: `${Date.now()}`, name,
      patch: {
        workflow: p.workflow, exportMode: p.exportMode,
        denoise: p.denoise, deband: p.deband, contrast: p.contrast, saturation: p.saturation,
        sharpen: p.sharpen, grain: p.grain, scale: p.scale, resolution: p.resolution,
        maxSide: p.maxSide, bitrate: p.bitrate, rateMode: p.rateMode, targetMB: p.targetMB,
        fps: p.fps, codec: p.codec, speed: p.speed, keySeconds: p.keySeconds,
        latencyMode: p.latencyMode, hwAccel: p.hwAccel, bitrateMode: p.bitrateMode,
        audioBitrate: p.audioBitrate, channels: p.channels, gainDb: p.gainDb,
        fadeIn: p.fadeIn, fadeOut: p.fadeOut,
      },
    }, ...u].slice(0, 16));
    setPresetName(''); setSavingPreset(false);
    sfx.success(); toast(`Preset saved · ${name}`, 'ok');
  }, [presetName, sfx, toast]);

  const signOut = useCallback(() => {
    cancelRun(); teardownSource(); clearArtifacts();
    localStorage.removeItem(SESSION_KEY); localStorage.removeItem('token'); localStorage.removeItem('tier');
    setSession(null); setSource(null);
    setNeuralBitmap((b) => { b?.close(); return null; });
    sfx.select();
  }, [sfx, cancelRun, teardownSource, clearArtifacts]);

  const doInstall = useCallback(() => {
    if (installEvt) { installEvt.prompt(); sfx.select(); }
    else toast('Use your browser menu → Install ReaganXS.', 'info');
  }, [installEvt, sfx, toast]);

  /* shortcuts */
  useEffect(() => {
    if (!session) return;
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const k = sourceRef.current?.kind;
      const timed = k === 'video' || k === 'audio';
      if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); inputRef.current?.click(); }
      else if (mod && e.key === 'Enter') { e.preventDefault(); runProcess(); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveArtifact(restored ?? compressed); }
      else if (mod && e.key.toLowerCase() === 'r') { e.preventDefault(); resetParams(); }
      else if (e.key === 'Escape') { if (helpOpen) setHelpOpen(false); else if (job.status === 'running') cancelRun(); }
      else if (!typing && e.key === ' ') { e.preventDefault(); if (timed) togglePlay(); else setHolding(true); }
      else if (!typing && timed && e.key === 'ArrowLeft') { e.preventDefault(); stepFrame(-1); }
      else if (!typing && timed && e.key === 'ArrowRight') { e.preventDefault(); stepFrame(1); }
      else if (!typing && timed && e.key.toLowerCase() === 'i') { setTrimIn(clamp(mediaRef.current?.currentTime ?? 0, 0, trimOut - 0.1)); sfx.tick(); }
      else if (!typing && timed && e.key.toLowerCase() === 'o' && !mod) { setTrimOut(clamp(mediaRef.current?.currentTime ?? 0, trimIn + 0.1, sourceRef.current?.duration ?? 0)); sfx.tick(); }
      else if (!typing && !mod && ['1', '2', '3'].includes(e.key)) { const m = MODELS[Number(e.key) - 1]; if (m) { patchLook({ model: m.id }); sfx.select(); } }
      else if (!typing && !mod && ['q', 'w', 'e'].includes(e.key.toLowerCase())) {
        applyPreset(COMPRESSION_PRESETS[['q', 'w', 'e'].indexOf(e.key.toLowerCase())].id);
      }
      else if (!typing && e.key === '?') setHelpOpen((v) => !v);
    };
    const onUp = (e: KeyboardEvent) => { if (e.key === ' ') setHolding(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); };
  }, [session, runProcess, saveArtifact, restored, compressed, resetParams, cancelRun, job.status, helpOpen, patchLook, applyPreset, sfx, togglePlay, stepFrame, trimIn, trimOut]);

  /* stage */
  const onSplitDown = (e: RPointerEvent<HTMLDivElement>) => {
    e.stopPropagation(); splitDrag.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onStageMove = (e: RPointerEvent<HTMLDivElement>) => {
    const r = stageRef.current?.getBoundingClientRect(); if (!r) return;
    if (splitDrag.current) setView((v) => ({ ...v, split: clamp(((e.clientX - r.left) / r.width) * 100, 2, 98) }));
    else if (panDrag.current) {
      const d = panDrag.current;
      setView((v) => ({ ...v, panX: d.px + (e.clientX - d.x), panY: d.py + (e.clientY - d.y) }));
    }
  };
  const onStageUp = () => { splitDrag.current = false; panDrag.current = null; };
  const onStageDown = (e: RPointerEvent<HTMLDivElement>) => {
    if (view.zoom <= 1 || source?.kind === 'audio') return;
    panDrag.current = { x: e.clientX, y: e.clientY, px: view.panX, py: view.panY };
  };
  const onWheel = (e: React.WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    setView((v) => ({ ...v, zoom: clamp(v.zoom * (e.deltaY > 0 ? 0.9 : 1.1), 0.4, 6) }));
  };

  /* timeline */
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
  const bps = effectiveBitrate(params, Math.max(0.1, span));
  const estBytes = (bps / 8 + (params.audio ? params.audioBitrate * 125 : 0)) * (span / params.speed);
  const estAudioBytes = params.audioBitrate * 125 * (span / params.speed);
  const totalFrames = Math.max(1, Math.round((span / params.speed) * params.fps));
  const isVideo = source?.kind === 'video';
  const isAudio = source?.kind === 'audio';
  const isImage = source?.kind === 'image';
  const timed = isVideo || isAudio;
  const busy = job.status === 'running';
  const webSc = source ? webScenarioFor(source.file.size / 1048576, false) : null;
  const encoderReady = !!(caps.av1 || caps.vp9 || caps.webcodecs);
  const budgetMs = 1000 / params.fps;
  const overBudget = isVideo && params.exportMode === 'live' && chainActive(params) && frameMs > budgetMs;
  const activePresetDef = COMPRESSION_PRESETS.find((d) => d.id === params.preset);
  const best = restored ?? compressed;
  const savedPct = source && best ? (1 - best.bytes / source.file.size) * 100 : 0;
  const restoreReady = params.workflow === 'split' && !!compressed && !busy;
  const primaryLabel = isImage ? 'Restore'
    : isAudio ? 'Export Opus'
    : params.workflow === 'direct' ? 'Compress + Restore'
      : compressed ? 'Restore compressed' : 'Compress';

  const deltaOf = (a: Artifact | null, from: number) => (a && from > 0 ? (1 - a.bytes / from) * 100 : 0);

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
          standalone={standalone} installReady={!!installEvt} onInstall={doInstall} caps={caps}
        />
      </>
    );
  }

  const showLeft = wide || pane === 'library';
  const showStage = wide || pane === 'stage';
  const showRight = wide || pane === 'controls';

  const Node = ({ label, state, bytes, sub, accent }: {
    label: string; state: 'idle' | 'active' | 'done' | 'skip';
    bytes?: number; sub?: string; accent: string;
  }) => (
    <div className="min-w-0 flex-1 rounded-xl border p-2.5 transition"
      style={state === 'done'
        ? { borderColor: `${accent}66`, background: `${accent}14` }
        : state === 'active'
          ? { borderColor: `${accent}99`, background: `${accent}1f` }
          : { borderColor: 'rgba(255,255,255,.07)', background: 'rgba(255,255,255,.02)' }}>
      <div className="flex items-center gap-1.5">
        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${state === 'active' ? 'animate-pulse' : ''}`}
          style={{ background: state === 'idle' || state === 'skip' ? 'rgba(255,255,255,.18)' : accent }} />
        <span className="truncate text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: state === 'idle' || state === 'skip' ? '#8d7566' : accent }}>{label}</span>
        {state === 'done' ? <span className="ml-auto shrink-0" style={{ color: accent }}><IcoCheck size={11} /></span> : null}
      </div>
      <p className="mt-1 font-mono text-[11px] text-[#f7ece4]">
        {bytes !== undefined ? formatBytes(bytes) : state === 'active' ? 'working…' : '—'}
      </p>
      {sub ? <p className="font-mono text-[9px] text-[#6d5a4e]">{sub}</p> : null}
    </div>
  );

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
          <div className="grid h-6 w-6 place-items-center rounded-md bg-gradient-to-br from-[#f97316] to-[#e879f9] text-black"><IcoBolt size={13} /></div>
          <span className="text-[12.5px] font-semibold tracking-tight">
            Reagan<span className="text-[#c084fc]">XS</span>
            <span className="ml-1.5 font-normal text-[#8d7566]">Studio</span>
          </span>
        </div>
        <div className="ml-1 hidden items-center gap-1.5 sm:flex">
          <Chip tone={params.workflow === 'split' ? 'cyan' : 'violet'}>
            <IcoLayers size={10} /> {params.workflow === 'split' ? 'SPLIT' : 'DIRECT'}
          </Chip>
          <Chip tone={params.preset === 'custom' ? 'amber' : 'lime'}>
            {params.preset === 'custom' ? 'CUSTOM' : (activePresetDef?.name ?? 'BALANCED').toUpperCase()}
          </Chip>
          <Chip tone="neutral"><IcoInfinity size={10} /> NO CAP</Chip>
        </div>

        {!wide ? (
          <div className="mx-auto flex rounded-lg border border-white/10 bg-white/[.03] p-0.5">
            {(['library', 'stage', 'controls'] as const).map((p) => (
              <button key={p} type="button" onClick={() => { setPane(p); sfx.tick(); }}
                className={`rounded-md px-2.5 py-1 text-[10.5px] font-medium capitalize transition ${pane === p ? 'bg-[#f97316]/20 text-[#fdba74]' : 'text-[#8d7566]'}`}>{p}</button>
            ))}
          </div>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5">
          {installEvt && !standalone ? (
            <button type="button" onClick={doInstall}
              className="hidden items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-2.5 py-1 text-[11px] text-[#d8b4fe] transition hover:bg-[#c084fc]/20 sm:flex">
              <IcoInstall size={13} /> Install
            </button>
          ) : null}
          <button type="button" onClick={() => setHelpOpen(true)}
            className="rounded-lg border border-white/10 bg-white/[.03] px-2 py-1 font-mono text-[11px] text-[#8d7566] transition hover:text-[#c9b3a3]"
            aria-label="Keyboard shortcuts">?</button>
          <button type="button" onClick={() => { setMuted((m) => !m); if (muted) sfx.select(); }}
            aria-label={muted ? 'Unmute interface sound' : 'Mute interface sound'}
            className={`rounded-lg border p-1.5 transition ${muted ? 'border-white/10 bg-white/[.03] text-[#8d7566] hover:text-[#c9b3a3]' : 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#67e8f9]'}`}>
            {muted ? <IcoMute size={14} /> : <IcoSound size={14} />}
          </button>
          <button type="button" onClick={signOut}
            className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:border-[#fb7185]/40 hover:text-[#fda4af]"
            aria-label="Sign out"><IcoOut size={14} /></button>
        </div>
      </header>

      <div className="relative z-10 flex min-h-0 flex-1">
        {showLeft ? (
          <aside className="rx-scroll flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-r border-white/[.06] p-3 lg:w-[276px]">
            <Panel title="Compression preset" icon={<IcoLayers size={13} />}
              right={<span className="font-mono text-[10px] text-[#6d5a4e]">Q W E</span>}>
              <div className="space-y-2">
                {COMPRESSION_PRESETS.map((d, i) => {
                  const on = params.preset === d.id;
                  const accent = i === 0 ? '#22d3ee' : i === 1 ? '#a3e635' : '#e879f9';
                  return (
                    <button key={d.id} type="button" onClick={() => applyPreset(d.id)}
                      className="w-full rounded-xl border p-2.5 text-left transition"
                      style={on
                        ? { borderColor: `${accent}80`, background: `linear-gradient(100deg, ${accent}1c, rgba(192,132,252,.06))` }
                        : { borderColor: 'rgba(255,255,255,.07)', background: 'rgba(255,255,255,.02)' }}>
                      <div className="flex items-center gap-2">
                        <span className="grid h-4 w-4 shrink-0 place-items-center rounded font-mono text-[9px]"
                          style={on ? { background: accent, color: '#150f0b' } : { background: 'rgba(255,255,255,.07)', color: '#8d7566' }}>
                          {['Q', 'W', 'E'][i]}
                        </span>
                        <span className="truncate text-[12px] font-semibold">{d.name}</span>
                        <span className="ml-auto shrink-0 font-mono text-[9px]" style={{ color: accent }}>
                          {d.patch.workflow === 'split' ? 'SPLIT' : 'DIRECT'}
                        </span>
                      </div>
                      <p className="mt-1 pl-6 text-[9.5px] uppercase tracking-wider" style={{ color: accent }}>{d.tag}</p>
                      {on ? (
                        <div className="mt-1.5 space-y-1.5 pl-6">
                          <p className="text-[10px] leading-snug text-[#c9b3a3]">{d.blurb}</p>
                          <div className="flex flex-wrap gap-1">
                            <Chip tone="neutral">{String(d.patch.resolution)}p</Chip>
                            <Chip tone="neutral">{d.patch.bitrate} Mb</Chip>
                            <Chip tone="neutral">{d.patch.latencyMode}</Chip>
                          </div>
                        </div>
                      ) : null}
                    </button>
                  );
                })}
                {params.preset === 'custom' ? (
                  <div className="rounded-lg border border-[#fbbf24]/30 bg-[#fbbf24]/[.07] p-2.5">
                    <p className="text-[10px] leading-snug text-[#fcd34d]">Sliders have moved away from a preset. Re-apply a card to snap back.</p>
                    <div className="mt-2 flex gap-1.5">
                      {COMPRESSION_PRESETS.map((d) => (
                        <button key={d.id} type="button" onClick={() => applyPreset(d.id)}
                          className="flex-1 rounded-md border border-white/12 bg-white/[.04] py-1 text-[10px] text-[#c9b3a3] transition hover:text-[#f7ece4]">
                          {d.name.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            </Panel>

            <Panel title="Capability" icon={<IcoChip size={13} />}>
              <div className="space-y-2.5">
                {[
                  ['WebCodecs', caps.webcodecs ? 'available' : 'absent', caps.webcodecs],
                  ['AV1 recorder', caps.av1 ?? 'absent', !!caps.av1],
                  ['VP9 recorder', caps.vp9 ? 'ready' : 'absent', !!caps.vp9],
                  ['AudioWorklet', caps.worklet ? 'ready' : 'absent', caps.worklet],
                  ['VP8 / H.264', 'blocked', false],
                ].map(([k, v, good]) => (
                  <div key={String(k)} className="flex items-center justify-between text-[11px]">
                    <span className="text-[#c9b3a3]">{k}</span>
                    <span className="font-mono text-[10px]" style={{ color: good ? '#a3e635' : k === 'VP8 / H.264' ? '#fb7185' : '#fbbf24' }}>{v}</span>
                  </div>
                ))}
                <div className="h-px bg-white/[.07]" />
                <p className="truncate font-mono text-[10.5px] text-[#c9b3a3]" title={hw.gpu}>{hw.gpu}</p>
                <Meter value={(hw.cores / 16) * 100} accent="#f97316" label="cores" />
                <Meter value={(hw.memory / 16) * 100} accent="#c084fc" label="memory" />
                {isVideo ? <Meter value={(renderFps / Math.max(1, params.fps)) * 100} accent={overBudget ? '#fbbf24' : '#a3e635'} label="preview" /> : null}
                {isAudio ? (
                  <>
                    <Meter value={clamp((levels.peak + 60) / 60 * 100, 0, 100)} accent="#22d3ee" label="peak" />
                    <Meter value={clamp((levels.rms + 60) / 60 * 100, 0, 100)} accent="#a3e635" label="rms" />
                  </>
                ) : null}
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <Chip tone="neutral">{hw.cores} threads</Chip>
                  <Chip tone="neutral">{hw.memory} GB</Chip>
                  {isVideo ? <Chip tone={overBudget ? 'amber' : 'lime'}>{frameMs.toFixed(1)} ms/f</Chip> : null}
                  {isAudio ? <Chip tone="cyan">{levels.peak.toFixed(1)} dBFS</Chip> : null}
                </div>
                <p className="text-[10px] leading-snug text-[#6d5a4e]">
                  No input ceiling. Audio decodes exactly below ~{Math.round(exactAudioBudget() / 1048576)} MB and streams through a worklet above it — neither path refuses a file.
                </p>
              </div>
            </Panel>

            {webSc ? (
              <Panel title="Web vs Studio" icon={<IcoGauge size={13} />}>
                <div className="space-y-2">
                  <p className="text-[10px] leading-snug text-[#6d5a4e]">The cloud scenarios, for reference only. Studio never applies them.</p>
                  <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                    <p className="mb-1 font-mono text-[9.5px] uppercase tracking-wider text-[#8d7566]">Web scenario {webSc.id}</p>
                    <p className="font-mono text-[10.5px] text-[#c9b3a3]">{webSc.codec.toUpperCase()} · crf {webSc.crf} · preset {webSc.preset}</p>
                  </div>
                  <div className="rounded-lg border border-[#a3e635]/30 bg-[#a3e635]/[.07] p-2.5">
                    <p className="mb-1 font-mono text-[9.5px] uppercase tracking-wider text-[#bef264]">Studio · unlimited</p>
                    <p className="font-mono text-[10.5px] text-[#f7ece4]">
                      {isAudio ? `OPUS ${params.audioBitrate}k` : `${params.codec.toUpperCase()} · ${outDims.w}×${outDims.h} · ${(bps / 1e6).toFixed(1)} Mb/s`}
                    </p>
                  </div>
                </div>
              </Panel>
            ) : null}

            <Panel title="Model" icon={<IcoSpark size={13} />} right={<span className="font-mono text-[10px] text-[#6d5a4e]">1–3</span>}>
              <div className="space-y-1.5">
                {MODELS.map((m, i) => {
                  const on = params.model === m.id;
                  return (
                    <button key={m.id} type="button" onClick={() => { patchLook({ model: m.id }); sfx.select(); }}
                      className={`w-full rounded-xl border p-2.5 text-left transition ${on ? 'border-[#f97316]/50 bg-gradient-to-r from-[#f97316]/12 to-[#c084fc]/[.07]' : 'border-white/[.07] bg-white/[.02] hover:border-white/20'}`}>
                      <div className="flex items-center gap-2">
                        <span className={`grid h-4 w-4 shrink-0 place-items-center rounded font-mono text-[9px] ${on ? 'bg-[#f97316] text-black' : 'bg-white/[.07] text-[#8d7566]'}`}>{i + 1}</span>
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
                {timed ? (
                  <p className="pt-1 text-[10px] leading-snug text-[#6d5a4e]">
                    Models apply to stills and <strong className="text-[#c9b3a3]">Restore poster</strong>. Video passes use the DSP chain.
                  </p>
                ) : null}
              </div>
            </Panel>

            <Panel title="Look presets" icon={<IcoWave size={13} />}
              right={<button type="button" onClick={() => { setSavingPreset((s) => !s); sfx.tick(); }}
                className="rounded p-1 text-[#8d7566] transition hover:text-[#a3e635]" aria-label="Save current settings"><IcoSave size={13} /></button>}>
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
                  {LOOK_PRESETS.map((p) => (
                    <button key={p.id} type="button" title={p.hint}
                      onClick={() => { patch(p.patch); sfx.tick(); toast(`Look · ${p.name}`, 'info'); }}
                      className="rounded-lg border border-white/[.07] bg-white/[.02] px-2 py-2 text-left text-[10.5px] font-medium text-[#c9b3a3] transition hover:border-[#c084fc]/40 hover:bg-[#c084fc]/[.08] hover:text-[#f7ece4]">{p.name}</button>
                  ))}
                </div>
                {userPresets.length ? (
                  <>
                    <div className="h-px bg-white/[.07]" />
                    <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#8d7566]">Yours</p>
                    <div className="space-y-1.5">
                      {userPresets.map((u) => (
                        <div key={u.id} className="group flex items-center gap-1.5">
                          <button type="button" onClick={() => { patch(u.patch); sfx.select(); toast(`Setup · ${u.name}`, 'info'); }}
                            className="min-w-0 flex-1 truncate rounded-lg border border-[#a3e635]/25 bg-[#a3e635]/[.06] px-2 py-1.5 text-left text-[10.5px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/12">{u.name}</button>
                          <button type="button" onClick={() => { setUserPresets((a) => a.filter((x) => x.id !== u.id)); sfx.tick(); }}
                            className="shrink-0 rounded p-1 text-[#6d5a4e] opacity-0 transition hover:text-[#fda4af] group-hover:opacity-100"
                            aria-label={`Delete ${u.name}`}><IcoTrash size={11} /></button>
                        </div>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
            </Panel>

            <Panel title="Library" icon={<IcoFolder size={13} />}
              right={history.length ? (
                <button type="button" onClick={() => { setHistory([]); sfx.tick(); toast('Library cleared.', 'info'); }}
                  className="rounded p-1 text-[#6d5a4e] transition hover:text-[#fda4af]" aria-label="Clear library"><IcoTrash size={12} /></button>
              ) : null}>
              {history.length === 0 ? (
                <p className="text-[10.5px] leading-snug text-[#6d5a4e]">Completed runs land here with their full settings. Nothing yet.</p>
              ) : (
                <div className="space-y-1.5">
                  {history.map((h) => (
                    <div key={h.id} className="group flex items-center gap-2 rounded-lg border border-white/[.06] bg-white/[.02] p-1.5">
                      <img src={h.thumb} alt="" className="h-9 w-9 shrink-0 rounded object-cover ring-1 ring-white/10" />
                      <button type="button"
                        onClick={() => { setParams({ ...h.params, model: isModelId(h.params.model) ? h.params.model : DEFAULT_MODEL }); sfx.select(); toast(`Recalled ${h.name}`, 'info'); }}
                        className="min-w-0 flex-1 text-left">
                        <p className="flex items-center gap-1 truncate text-[10.5px] font-medium text-[#c9b3a3]">
                          {h.kind === 'video' ? <IcoFilm size={10} /> : h.kind === 'audio' ? <IcoMusic size={10} /> : <IcoImage size={10} />}
                          <span className="truncate">{h.name}</span>
                        </p>
                        <p className="font-mono text-[9.5px] text-[#6d5a4e]">
                          {h.stage.toUpperCase()} · {formatBytes(h.outBytes)}
                        </p>
                      </button>
                      <button type="button" onClick={() => { setHistory((a) => a.filter((x) => x.id !== h.id)); sfx.tick(); }}
                        className="rounded p-1 text-[#6d5a4e] opacity-0 transition hover:text-[#fda4af] group-hover:opacity-100"
                        aria-label={`Remove ${h.name}`}><IcoClose size={11} /></button>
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
                <IcoFolder size={13} /> Open
              </button>
              <button type="button" onClick={() => void loadChart()}
                className="hidden shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-[11px] text-[#c9b3a3] transition hover:border-[#22d3ee]/40 hover:text-[#67e8f9] sm:flex">
                <IcoGrid size={13} /> Test chart
              </button>
              {!isAudio ? (
                <>
                  <span className="mx-1 h-5 w-px shrink-0 bg-white/10" />
                  <Toggle label="Split" on={view.split > 2 && view.split < 98} icon={<IcoSplit size={12} />}
                    onClick={() => { setView((v) => ({ ...v, split: v.split > 2 && v.split < 98 ? 100 : 50 })); sfx.tick(); }} />
                  <Toggle label="Grid" on={view.grid} icon={<IcoGrid size={12} />}
                    onClick={() => { setView((v) => ({ ...v, grid: !v.grid })); sfx.tick(); }} />
                  <Toggle label="Checker" on={view.checker} icon={<IcoChecker size={12} />}
                    onClick={() => { setView((v) => ({ ...v, checker: !v.checker })); sfx.tick(); }} />
                  <span className="mx-1 hidden h-5 w-px shrink-0 bg-white/10 sm:block" />
                  <div className="hidden shrink-0 items-center gap-1 sm:flex">
                    <button type="button" aria-label="Zoom out" onClick={() => setView((v) => ({ ...v, zoom: clamp(v.zoom * 0.85, 0.4, 6) }))}
                      className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:text-[#c9b3a3]"><IcoZoomOut size={13} /></button>
                    <span className="w-11 text-center font-mono text-[10.5px] text-[#c9b3a3]">{Math.round(view.zoom * 100)}%</span>
                    <button type="button" aria-label="Zoom in" onClick={() => setView((v) => ({ ...v, zoom: clamp(v.zoom * 1.15, 0.4, 6) }))}
                      className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:text-[#c9b3a3]"><IcoZoomIn size={13} /></button>
                    <button type="button" aria-label="Fit to view" onClick={() => { setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0 })); sfx.tick(); }}
                      className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:text-[#c9b3a3]"><IcoFit size={13} /></button>
                  </div>
                </>
              ) : (
                <>
                  <span className="mx-1 h-5 w-px shrink-0 bg-white/10" />
                  <Toggle label="Monitor" on={params.monitor} icon={<IcoSound size={12} />}
                    onClick={() => { ensureGraph(mediaRef.current); patchLook({ monitor: !params.monitor }); sfx.tick(); }} />
                </>
              )}
              <div className="ml-auto flex shrink-0 items-center gap-1.5 pl-2">
                {isVideo ? (
                  <button type="button" onClick={() => void restorePoster()} disabled={busy}
                    className="hidden items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-3 py-1.5 text-[11px] font-medium text-[#d8b4fe] transition hover:bg-[#c084fc]/20 disabled:opacity-35 md:flex">
                    <IcoSpark size={12} /> Restore poster
                  </button>
                ) : null}
                {busy ? (
                  <button type="button" onClick={cancelRun}
                    className="flex items-center gap-1.5 rounded-lg border border-[#fb7185]/45 bg-[#fb7185]/12 px-3 py-1.5 text-[11px] font-medium text-[#fda4af] transition hover:bg-[#fb7185]/20">
                    <IcoClose size={12} /> Cancel
                  </button>
                ) : (
                  <button type="button" onClick={runProcess} disabled={!source || (isVideo && !encoderReady)}
                    className={`flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-[11.5px] font-semibold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35 ${
                      restoreReady ? 'bg-gradient-to-r from-[#a3e635] to-[#22d3ee]' : 'bg-gradient-to-r from-[#f97316] to-[#e879f9]'}`}>
                    {restoreReady ? <IcoSpark size={12} /> : <IcoPlay size={12} />} {primaryLabel}
                  </button>
                )}
                <button type="button" onClick={() => saveArtifact(best)} disabled={!best}
                  className="flex items-center gap-1.5 rounded-lg border border-[#a3e635]/40 bg-[#a3e635]/10 px-3 py-1.5 text-[11px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/20 disabled:cursor-not-allowed disabled:opacity-30">
                  <IcoDownload size={12} /> Save
                </button>
              </div>
            </div>

            {restoreReady ? (
              <div className="rx-reveal flex shrink-0 flex-wrap items-center gap-2.5 border-b border-[#a3e635]/25 bg-gradient-to-r from-[#a3e635]/[.10] via-[#22d3ee]/[.07] to-transparent px-3 py-2.5">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#a3e635] to-[#22d3ee] text-black"><IcoCheck size={14} /></span>
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold text-[#f7ece4]">
                    Compressed to {formatBytes(compressed!.bytes)}
                    {source ? <span className="ml-1.5 font-mono text-[11px] text-[#bef264]">−{deltaOf(compressed, source.file.size).toFixed(1)}%</span> : null}
                  </p>
                  <p className="text-[10.5px] text-[#8d7566]">
                    Stage one is done. Restore it for more detail, or keep it exactly as it is.
                  </p>
                </div>
                <div className="ml-auto flex shrink-0 flex-wrap gap-1.5">
                  <button type="button" onClick={() => void runRestore()}
                    className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#22d3ee] px-3 py-1.5 text-[11px] font-semibold text-black transition hover:brightness-110">
                    <IcoSpark size={12} /> Restore now
                  </button>
                  <button type="button" onClick={() => saveArtifact(compressed)}
                    className="flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[.05] px-3 py-1.5 text-[11px] font-medium text-[#c9b3a3] transition hover:text-[#f7ece4]">
                    <IcoDownload size={12} /> Keep compressed
                  </button>
                  <button type="button" onClick={() => { setCompressed((a) => { if (a) URL.revokeObjectURL(a.url); return null; }); sfx.tick(); }}
                    className="rounded-lg border border-white/10 bg-white/[.03] px-2.5 py-1.5 text-[11px] text-[#8d7566] transition hover:text-[#fda4af]">
                    Discard
                  </button>
                </div>
              </div>
            ) : null}

            <div ref={stageRef}
              onPointerMove={onStageMove} onPointerUp={onStageUp} onPointerLeave={onStageUp}
              onPointerDown={onStageDown} onWheel={onWheel}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) void loadFile(f); }}
              className={`rx-stage relative min-h-0 flex-1 overflow-hidden ${view.checker && !isAudio ? 'rx-checker' : ''} ${dragOver ? 'ring-2 ring-inset ring-[#f97316]' : ''} ${view.zoom > 1 && !isAudio ? 'cursor-grab active:cursor-grabbing' : ''}`}>

              {!source ? (
                <div className="absolute inset-0 grid place-items-center p-6">
                  <div className="relative w-full max-w-xl text-center">
                    <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-64 w-64 -translate-x-1/2 -translate-y-1/2">
                      {[0, 1, 2].map((i) => <span key={i} className="rx-ring absolute inset-0 rounded-full border border-[#f97316]/25" style={{ animationDelay: `${i * 1.1}s` }} />)}
                    </div>
                    <div className="mx-auto mb-5 flex items-center justify-center gap-3">
                      <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#f97316]/20 to-[#c084fc]/20 text-[#fdba74]"><IcoFilm size={26} /></div>
                      <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#22d3ee]/18 to-[#a3e635]/15 text-[#67e8f9]"><IcoMusic size={26} /></div>
                      <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#e879f9]/18 to-[#c084fc]/15 text-[#f0abfc]"><IcoImage size={26} /></div>
                    </div>
                    <h2 className="text-[20px] font-semibold tracking-tight">Drop a clip, a track or a frame</h2>
                    <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-[#8d7566]">
                      <strong className="text-[#c9b3a3]">No size limit.</strong> Split mode compresses first with the
                      pixel chain bypassed, then asks whether you want restoration. Direct mode does both
                      in one pass. AV1 first, VP9 fallback, Opus audio.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <button type="button" onClick={() => inputRef.current?.click()}
                        className="rounded-xl bg-gradient-to-r from-[#f97316] to-[#e879f9] px-4 py-2.5 text-[12.5px] font-semibold text-black transition hover:brightness-110">Choose media</button>
                      <button type="button" onClick={() => void loadChart()}
                        className="rounded-xl border border-[#22d3ee]/40 bg-[#22d3ee]/[.08] px-4 py-2.5 text-[12.5px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/16">Load test chart</button>
                    </div>
                    <p className="mt-4 font-mono text-[10px] tracking-wider text-[#6d5a4e]">⌘O OPEN · ⌘↵ RUN · SPACE PLAY · Q W E PRESET</p>
                  </div>
                </div>
              ) : isAudio ? (
                <div className="absolute inset-0 p-4">
                  <div className="relative h-full w-full overflow-hidden rounded-lg ring-1 ring-inset ring-white/12">
                    <canvas ref={afterRef} className="absolute inset-0 h-full w-full" />
                    <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
                      <Chip tone="cyan"><IcoMusic size={10} /> {source.file.name.length > 26 ? `${source.file.name.slice(0, 24)}…` : source.file.name}</Chip>
                      <Chip tone="neutral">{formatBytes(source.file.size)}</Chip>
                      <Chip tone="neutral">{formatTime(source.duration)}</Chip>
                    </div>
                    <div className="pointer-events-none absolute right-3 top-3 flex gap-1.5">
                      <Chip tone={levels.peak > -1 ? 'red' : levels.peak > -6 ? 'amber' : 'lime'}>PEAK {levels.peak.toFixed(1)} dB</Chip>
                      <Chip tone="neutral">RMS {levels.rms.toFixed(1)} dB</Chip>
                    </div>
                    <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap gap-1.5">
                      <Chip tone="violet">OPUS {params.audioBitrate}k · {params.channels === 1 ? 'MONO' : 'STEREO'}</Chip>
                      {params.gainDb !== 0 ? <Chip tone="orange">{params.gainDb > 0 ? '+' : ''}{params.gainDb} dB</Chip> : null}
                      {params.fadeIn > 0 ? <Chip tone="neutral">IN {params.fadeIn}s</Chip> : null}
                      {params.fadeOut > 0 ? <Chip tone="neutral">OUT {params.fadeOut}s</Chip> : null}
                    </div>
                    {!playing && !busy ? (
                      <button type="button" onClick={togglePlay}
                        className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full border border-white/15 bg-[#1a120d]/85 px-3.5 py-1.5 text-[10.5px] font-medium text-[#c9b3a3] backdrop-blur transition hover:border-[#22d3ee]/45 hover:text-[#67e8f9]">
                        <IcoPlay size={11} /> Press play to see the waveform
                      </button>
                    ) : null}
                    {busy ? (
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/72 px-3 py-2 backdrop-blur">
                        <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
                          <span className="uppercase tracking-widest text-[#67e8f9]">{job.stage}</span>
                          <span className="text-[#c9b3a3]">{Math.round(job.progress)}% · {formatClock(job.elapsed)}</span>
                        </div>
                        <div className="h-1 overflow-hidden rounded-full bg-white/10">
                          <div className="h-full rounded-full bg-gradient-to-r from-[#22d3ee] via-[#a3e635] to-[#f97316] transition-[width] duration-300" style={{ width: `${job.progress}%` }} />
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="absolute inset-0 grid place-items-center p-4">
                  <div className="relative max-h-full max-w-full" style={{
                    transform: `translate(${view.panX}px, ${view.panY}px) scale(${view.zoom})`,
                    transition: panDrag.current ? 'none' : 'transform .18s cubic-bezier(.2,.8,.3,1)',
                    aspectRatio: `${source.width} / ${source.height}`,
                    width: `min(100%, calc((100vh - ${timed ? 340 : 260}px) * ${source.width / source.height}))`,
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
                        <div className="absolute left-1/2 top-1/2 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-[#1a120d]/90 text-[#fdba74] shadow-lg backdrop-blur"><IcoSplit size={13} /></div>
                      </div>
                    ) : null}
                    <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[9.5px] tracking-wider text-[#c9b3a3] backdrop-blur">
                      SOURCE {isImage ? `${source.origW}×${source.origH}` : `${source.width}×${source.height}`}
                    </span>
                    <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[9.5px] tracking-wider text-[#bef264] backdrop-blur">
                      {isVideo ? `${outDims.w}×${outDims.h} · ${params.codec.toUpperCase()} ${params.fps}fps`
                        : `${params.engine === 'neural' ? activeModel.name.toUpperCase() : 'LOCAL DSP'} · ${params.scale}×`}
                    </span>
                    {busy ? (
                      <>
                        <div className="rx-scan pointer-events-none absolute inset-0 rounded-lg" />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-lg bg-black/72 px-3 py-2 backdrop-blur">
                          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
                            <span className="uppercase tracking-widest text-[#fdba74]">
                              {job.stageKind} · {job.stage}{job.totalFrames ? ` ${job.frames}/${job.totalFrames}` : ''}
                            </span>
                            <span className="text-[#c9b3a3]">
                              {Math.round(job.progress)}% · {formatClock(job.elapsed)}
                              {job.frameMs > 0 ? ` · ${job.frameMs.toFixed(1)}ms/f` : ''}
                            </span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] transition-[width] duration-300" style={{ width: `${job.progress}%` }} />
                          </div>
                          {!job.chainOn ? (
                            <p className="mt-1 font-mono text-[9px] uppercase tracking-wider text-[#bef264]">chain bypassed · no readback</p>
                          ) : null}
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>
              )}

              {source && !isAudio ? (
                <button type="button"
                  onPointerDown={() => setHolding(true)} onPointerUp={() => setHolding(false)} onPointerLeave={() => setHolding(false)}
                  className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-[#1a120d]/85 px-3.5 py-1.5 text-[10.5px] font-medium text-[#c9b3a3] backdrop-blur transition hover:border-[#f97316]/40 hover:text-[#fdba74]">
                  {holding ? 'Showing source' : isVideo ? 'Hold to compare' : 'Hold to compare · Space'}
                </button>
              ) : null}
            </div>

            {timed ? (
              <div className="shrink-0 border-t border-white/[.06] bg-[#1a120d]/70 px-3 py-2.5">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => stepFrame(-1)} aria-label="Previous step"
                    className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#c9b3a3] transition hover:border-[#22d3ee]/40 hover:text-[#67e8f9]"><IcoStepBack size={13} /></button>
                  <button type="button" onClick={togglePlay} disabled={busy} aria-label={playing ? 'Pause' : 'Play'}
                    className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] text-black transition hover:brightness-110 disabled:opacity-40">
                    {playing ? <IcoPause size={14} /> : <IcoPlay size={14} />}
                  </button>
                  <button type="button" onClick={() => stepFrame(1)} aria-label="Next step"
                    className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#c9b3a3] transition hover:border-[#22d3ee]/40 hover:text-[#67e8f9]"><IcoStepFwd size={13} /></button>
                  <span className="ml-2 font-mono text-[11px] tabular-nums text-[#f7ece4]">{formatTime(time)}</span>
                  <span className="font-mono text-[10px] text-[#6d5a4e]">/ {formatTime(duration)}</span>
                  <div className="ml-auto flex items-center gap-1.5">
                    <button type="button" onClick={() => { setTrimIn(clamp(time, 0, trimOut - 0.1)); sfx.tick(); }}
                      className="flex items-center gap-1 rounded-lg border border-[#a3e635]/35 bg-[#a3e635]/[.08] px-2 py-1 text-[10px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/16"><IcoIn size={11} /> In</button>
                    <button type="button" onClick={() => { setTrimOut(clamp(time, trimIn + 0.1, duration)); sfx.tick(); }}
                      className="flex items-center gap-1 rounded-lg border border-[#fb7185]/35 bg-[#fb7185]/[.08] px-2 py-1 text-[10px] font-medium text-[#fda4af] transition hover:bg-[#fb7185]/16"><IcoOutPoint size={11} /> Out</button>
                    <button type="button" onClick={() => { setTrimIn(0); setTrimOut(duration); sfx.tick(); }}
                      className="flex items-center gap-1 rounded-lg border border-white/10 bg-white/[.03] px-2 py-1 text-[10px] text-[#8d7566] transition hover:text-[#c9b3a3]"><IcoScissors size={11} /> Full</button>
                    <span className="ml-1 rounded-md border border-[#c084fc]/30 bg-[#c084fc]/[.08] px-2 py-1 font-mono text-[10px] text-[#d8b4fe]">
                      {isAudio ? `${(span / params.speed).toFixed(2)}s` : `${totalFrames} frames`}
                    </span>
                  </div>
                </div>
                <div ref={timelineRef}
                  onPointerDown={onTlDown} onPointerMove={onTlMove} onPointerUp={onTlUp} onPointerLeave={onTlUp}
                  className="rx-timeline relative h-11 cursor-pointer touch-none select-none overflow-hidden rounded-lg border border-white/[.08] bg-[#0f0b09]">
                  <div className="pointer-events-none absolute inset-0 flex">
                    {Array.from({ length: 48 }).map((_, i) => <span key={i} className="h-full flex-1 border-r border-white/[.04]" />)}
                  </div>
                  {isAudio ? (
                    <div className="pointer-events-none absolute inset-x-0 inset-y-2 flex items-end gap-px opacity-40">
                      {Array.from({ length: 120 }).map((_, i) => {
                        const h = 6 + Math.abs(Math.sin(i * 0.37) * Math.cos(i * 0.11)) * 22;
                        return <span key={i} className="flex-1 rounded-sm bg-gradient-to-t from-[#f97316] to-[#22d3ee]" style={{ height: `${h}px` }} />;
                      })}
                    </div>
                  ) : null}
                  <div className="pointer-events-none absolute inset-y-0 bg-[#f97316]/[.10]"
                    style={{ left: `${pctOf(trimIn)}%`, width: `${pctOf(trimOut) - pctOf(trimIn)}%` }} />
                  <div className="pointer-events-none absolute inset-y-0 left-0 bg-black/55" style={{ width: `${pctOf(trimIn)}%` }} />
                  <div className="pointer-events-none absolute inset-y-0 right-0 bg-black/55" style={{ width: `${100 - pctOf(trimOut)}%` }} />
                  <div onPointerDown={(e) => { e.stopPropagation(); scrubDrag.current = 'in'; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
                    className="absolute inset-y-0 z-20 -ml-1.5 w-3 cursor-ew-resize" style={{ left: `${pctOf(trimIn)}%` }}>
                    <div className="mx-auto h-full w-[3px] rounded bg-[#a3e635]" />
                  </div>
                  <div onPointerDown={(e) => { e.stopPropagation(); scrubDrag.current = 'out'; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
                    className="absolute inset-y-0 z-20 -ml-1.5 w-3 cursor-ew-resize" style={{ left: `${pctOf(trimOut)}%` }}>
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
              <div className="rx-scroll flex h-[52px] shrink-0 items-center gap-1.5 overflow-x-auto border-t border-white/[.06] bg-[#1a120d]/60 px-3">
                {STAGES.map((s) => {
                  const active = busy && job.stage === s;
                  const done = job.status === 'done' || (busy && STAGES.indexOf(job.stage as typeof STAGES[number]) > STAGES.indexOf(s));
                  const skipped = s === 'neural' && params.engine === 'dsp';
                  return (
                    <div key={s} className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider transition ${
                      active ? 'border-[#f97316]/60 bg-[#f97316]/15 text-[#fdba74]'
                        : done && !skipped ? 'border-[#a3e635]/30 bg-[#a3e635]/[.07] text-[#bef264]'
                          : skipped ? 'border-white/[.05] bg-white/[.01] text-[#5c4b41] line-through'
                            : 'border-white/[.07] bg-white/[.02] text-[#6d5a4e]'}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${active ? 'animate-pulse bg-[#f97316]' : done && !skipped ? 'bg-[#a3e635]' : 'bg-white/15'}`} />{s}
                    </div>
                  );
                })}
                <div className="ml-auto flex shrink-0 items-center gap-2 pl-3 font-mono text-[10px] text-[#6d5a4e]">
                  {restored ? (<><span className="text-[#bef264]">{restored.w}×{restored.h}</span><span>·</span><span>{formatBytes(restored.bytes)}</span></>) : <span>idle</span>}
                </div>
              </div>
            )}
          </main>
        ) : null}

        {showRight ? (
          <aside className="rx-scroll flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-l border-white/[.06] p-3 lg:w-[330px]">
            <Panel title="Workflow" icon={<IcoLayers size={13} />}
              right={<Chip tone={params.workflow === 'split' ? 'cyan' : 'violet'}>{params.workflow === 'split' ? 'TWO STAGE' : 'ONE PASS'}</Chip>}>
              <div className="space-y-3">
                <Segmented value={params.workflow} accent="#22d3ee"
                  options={[{ v: 'split' as Workflow, l: 'Split · compress first' }, { v: 'direct' as Workflow, l: 'Direct · one pass' }]}
                  onChange={(v) => { patch({ workflow: v }); sfx.select(); }} />
                <p className="text-[10px] leading-snug text-[#6d5a4e]">
                  {params.workflow === 'split'
                    ? 'Stage one bypasses the pixel chain and captures live, so it runs at playback speed. Restore is a separate, optional pass over the smaller artefact.'
                    : 'One frame-exact pass applies the chain while encoding. Fewer steps, but you pay the full filter cost up front.'}
                </p>

                <div className="flex items-stretch gap-1.5">
                  <Node label="Source" state={source ? 'done' : 'idle'} bytes={source?.file.size}
                    sub={source ? (isAudio ? formatTime(source.duration) : `${source.origW || source.width}×${source.origH || source.height}`) : undefined}
                    accent="#f97316" />
                  <span className="grid shrink-0 place-items-center text-[#6d5a4e]"><IcoArrow size={13} /></span>
                  {params.workflow === 'split' ? (
                    <>
                      <Node label="Compress"
                        state={busy && job.stageKind === 'compress' ? 'active' : compressed ? 'done' : 'idle'}
                        bytes={compressed?.bytes}
                        sub={compressed ? `${compressed.codec?.toUpperCase()} · ${compressed.path}` : 'chain off'}
                        accent="#22d3ee" />
                      <span className="grid shrink-0 place-items-center text-[#6d5a4e]"><IcoArrow size={13} /></span>
                      <Node label="Restore"
                        state={busy && job.stageKind === 'restore' ? 'active' : restored ? 'done' : compressed ? 'idle' : 'skip'}
                        bytes={restored?.bytes}
                        sub={restored ? `${restored.codec?.toUpperCase()} · ${restored.path}` : 'optional'}
                        accent="#a3e635" />
                    </>
                  ) : (
                    <Node label="Compress + Restore"
                      state={busy && job.stageKind === 'direct' ? 'active' : restored ? 'done' : 'idle'}
                      bytes={restored?.bytes}
                      sub={restored ? `${restored.codec?.toUpperCase()} · ${restored.path}` : 'chain on'}
                      accent="#e879f9" />
                  )}
                </div>

                {best && source ? (
                  <div className="rounded-lg border border-[#a3e635]/30 bg-[#a3e635]/[.07] p-2.5">
                    <div className="flex items-baseline justify-between">
                      <span className="text-[10px] uppercase tracking-wider text-[#8d7566]">Total saving</span>
                      <span className="font-mono text-[15px] font-semibold" style={{ color: savedPct >= 0 ? '#a3e635' : '#fbbf24' }}>
                        {savedPct >= 0 ? '−' : '+'}{Math.abs(savedPct).toFixed(1)}%
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[10px] text-[#c9b3a3]">
                      {formatBytes(source.file.size)} → {formatBytes(best.bytes)}
                    </p>
                  </div>
                ) : null}

                {compressed ? (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#8d7566]">Compressed artefact</p>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => saveArtifact(compressed)}
                        className="flex-1 rounded-lg border border-[#22d3ee]/35 bg-[#22d3ee]/[.08] py-1.5 text-[10.5px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/16">Save</button>
                      <button type="button" onClick={() => void useAsSource(compressed)}
                        className="flex-1 rounded-lg border border-white/12 bg-white/[.04] py-1.5 text-[10.5px] font-medium text-[#c9b3a3] transition hover:text-[#f7ece4]">Use as source</button>
                      {!restored ? (
                        <button type="button" onClick={() => void runRestore()} disabled={busy}
                          className="flex-1 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#22d3ee] py-1.5 text-[10.5px] font-semibold text-black transition hover:brightness-110 disabled:opacity-40">Restore</button>
                      ) : null}
                    </div>
                    {compressed.audio?.chunks.length ? (
                      <p className="text-[10px] leading-snug text-[#bef264]">
                        {compressed.audio.chunks.length} Opus packets retained — restoration reuses them instead of re-encoding audio.
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {restored ? (
                  <div className="space-y-1.5">
                    <p className="font-mono text-[9.5px] uppercase tracking-wider text-[#8d7566]">
                      {restored.stage === 'direct' ? 'Direct artefact' : restored.stage === 'audio' ? 'Opus artefact' : 'Restored artefact'}
                    </p>
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => saveArtifact(restored)}
                        className="flex-1 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#22d3ee] py-1.5 text-[10.5px] font-semibold text-black transition hover:brightness-110">Save</button>
                      {restored.kind !== 'image' ? (
                        <button type="button" onClick={() => void useAsSource(restored)}
                          className="flex-1 rounded-lg border border-white/12 bg-white/[.04] py-1.5 text-[10.5px] font-medium text-[#c9b3a3] transition hover:text-[#f7ece4]">Use as source</button>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </div>
            </Panel>

            {isAudio ? (
              <Panel title="Audio output" icon={<IcoMusic size={13} />}
                right={<Chip tone="cyan">{restored?.audioStrategy === 'stream' ? 'STREAM' : 'EXACT'}</Chip>}>
                <div className="space-y-3">
                  <Slider label="Opus bitrate" value={params.audioBitrate} min={32} max={320} step={8} unit=" kb"
                    accent="#22d3ee" onChange={(v) => patchLook({ audioBitrate: v })} onCommit={() => sfx.tick()}
                    hint={`≈ ${formatBytes(estAudioBytes)} for ${(span / params.speed).toFixed(2)}s`} />
                  <Segmented label="Channels" value={params.channels} accent="#a3e635"
                    options={[{ v: 1 as const, l: 'Mono' }, { v: 2 as const, l: 'Stereo' }]}
                    onChange={(v) => { patchLook({ channels: v }); sfx.tick(); }} />
                  <Slider label="Gain" value={params.gainDb} min={-24} max={24} step={0.5} unit=" dB"
                    accent="#f97316" onChange={(v) => patchLook({ gainDb: v })} onCommit={() => sfx.tick()}
                    hint="Applied before encoding. Watch the peak meter for clipping." />
                  <Slider label="Fade in" value={params.fadeIn} min={0} max={10} step={0.1} unit=" s"
                    accent="#c084fc" onChange={(v) => patchLook({ fadeIn: v })} onCommit={() => sfx.tick()} />
                  <Slider label="Fade out" value={params.fadeOut} min={0} max={10} step={0.1} unit=" s"
                    accent="#e879f9" onChange={(v) => patchLook({ fadeOut: v })} onCommit={() => sfx.tick()} />
                  <Segmented label="Speed" value={params.speed} accent="#fbbf24"
                    options={[{ v: 0.25 as const, l: '.25×' }, { v: 0.5 as const, l: '.5×' }, { v: 1 as const, l: '1×' }, { v: 1.5 as const, l: '1.5×' }, { v: 2 as const, l: '2×' }, { v: 4 as const, l: '4×' }]}
                    onChange={(v) => { patchLook({ speed: v }); sfx.tick(); }} />
                  <div className="flex flex-wrap gap-1.5">
                    <Toggle label="Monitor" on={params.monitor} icon={<IcoSound size={12} />}
                      onClick={() => { ensureGraph(mediaRef.current); patchLook({ monitor: !params.monitor }); sfx.tick(); }} />
                    <Toggle label="Size warning" on={params.optimize} icon={<IcoBolt size={12} />}
                      onClick={() => { patchLook({ optimize: !params.optimize }); sfx.tick(); }} />
                  </div>
                </div>
              </Panel>
            ) : isVideo ? (
              <Panel title="Video output" icon={<IcoFilm size={13} />}
                right={<Chip tone={params.exportMode === 'offline' ? 'lime' : 'amber'}>{params.exportMode === 'offline' ? 'EXACT' : 'LIVE'}</Chip>}>
                <div className="space-y-3">
                  <Segmented label={params.workflow === 'split' ? 'Restore / direct path' : 'Export path'}
                    value={params.exportMode} accent="#a3e635"
                    options={[{ v: 'offline' as ExportMode, l: 'Offline · exact' }, { v: 'live' as ExportMode, l: 'Live · fast' }]}
                    onChange={(v) => { patch({ exportMode: v }); sfx.select(); }} />
                  {params.workflow === 'split' ? (
                    <p className="text-[10px] leading-snug text-[#6d5a4e]">
                      Stage one always captures live with the chain off. This setting governs the restore pass.
                    </p>
                  ) : null}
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
                  <Slider label="Safety cap" value={params.maxSide} min={720} max={7680} step={64} unit="px"
                    accent="#8d7566" onChange={(v) => patch({ maxSide: v })} onCommit={() => sfx.tick()}
                    hint="Longest output side. Raise it for 4K/8K masters." />
                  <Segmented label="Frame rate" value={params.fps} accent="#c084fc"
                    options={[{ v: 12 as const, l: '12' }, { v: 24 as const, l: '24' }, { v: 30 as const, l: '30' }, { v: 48 as const, l: '48' }, { v: 60 as const, l: '60' }]}
                    onChange={(v) => { patch({ fps: v }); sfx.tick(); }} />
                  <Segmented label="Speed" value={params.speed} accent="#e879f9"
                    options={[{ v: 0.25 as const, l: '.25×' }, { v: 0.5 as const, l: '.5×' }, { v: 1 as const, l: '1×' }, { v: 1.5 as const, l: '1.5×' }, { v: 2 as const, l: '2×' }, { v: 4 as const, l: '4×' }]}
                    onChange={(v) => { patch({ speed: v }); sfx.tick(); }} />
                  <Segmented label="Rate control" value={params.rateMode} accent="#f97316"
                    options={[{ v: 'bitrate' as RateMode, l: 'Bitrate' }, { v: 'target' as RateMode, l: 'Target size' }]}
                    onChange={(v) => { patch({ rateMode: v }); sfx.tick(); }} />
                  {params.rateMode === 'bitrate' ? (
                    <Slider label="Bitrate" value={params.bitrate} min={0.5} max={120} step={0.5} unit=" Mb"
                      accent="#f97316" onChange={(v) => patch({ bitrate: v })} onCommit={() => sfx.tick()}
                      hint={`≈ ${formatBytes(estBytes)} for ${totalFrames} frames`} />
                  ) : (
                    <Slider label="Target size" value={params.targetMB} min={1} max={8000} step={1} unit=" MB"
                      accent="#a3e635" onChange={(v) => patchLook({ targetMB: v })} onCommit={() => sfx.tick()}
                      hint={`Derives ${(bps / 1e6).toFixed(2)} Mb/s from ${totalFrames} frames.`} />
                  )}
                  <Slider label="Keyframe every" value={params.keySeconds} min={0.5} max={10} step={0.5} unit=" s"
                    accent="#fbbf24" onChange={(v) => patch({ keySeconds: v })} onCommit={() => sfx.tick()}
                    hint="Shorter seeks better; longer compresses better." />
                  <div className="flex flex-wrap gap-1.5">
                    <Toggle label="Audio (Opus)" on={params.audio} icon={<IcoSound size={12} />}
                      onClick={() => { patchLook({ audio: !params.audio }); sfx.tick(); }} />
                    <Toggle label="Monitor" on={params.monitor} icon={<IcoWave size={12} />}
                      onClick={() => { ensureGraph(mediaRef.current); patchLook({ monitor: !params.monitor }); sfx.tick(); }} />
                    <Toggle label="Size warning" on={params.optimize} icon={<IcoBolt size={12} />}
                      onClick={() => { patchLook({ optimize: !params.optimize }); sfx.tick(); }} />
                  </div>
                  {params.audio ? (
                    <Slider label="Audio bitrate" value={params.audioBitrate} min={32} max={320} step={8} unit=" kb"
                      accent="#22d3ee" onChange={(v) => patchLook({ audioBitrate: v })} onCommit={() => sfx.tick()} />
                  ) : null}
                  <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                    {[
                      ['Output', `${outDims.w}×${outDims.h} @ ${params.fps}`],
                      ['Frames', `${totalFrames} · ${(span / params.speed).toFixed(2)}s`],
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
            ) : (
              <Panel title="Engine" icon={<IcoBolt size={13} />}
                right={
                  <div className="flex gap-1">
                    <button type="button" onClick={randomize} aria-label="Randomise chain"
                      className="rounded p-1 text-[#8d7566] transition hover:text-[#c084fc]"><IcoDice size={13} /></button>
                    <button type="button" onClick={resetParams} aria-label="Reset chain"
                      className="rounded p-1 text-[#8d7566] transition hover:text-[#f97316]"><IcoReset size={13} /></button>
                  </div>
                }>
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-1.5">
                    {(['neural', 'dsp'] as Engine[]).map((e) => (
                      <button key={e} type="button" onClick={() => { patchLook({ engine: e }); sfx.select(); }}
                        className={`rounded-lg border px-2 py-2 text-[11px] font-medium transition ${params.engine === e ? 'border-[#c084fc]/50 bg-[#c084fc]/12 text-[#d8b4fe]' : 'border-white/[.07] bg-white/[.02] text-[#8d7566] hover:border-white/20'}`}>
                        {e === 'neural' ? 'Neural ONNX' : 'Local DSP'}
                      </button>
                    ))}
                  </div>
                  <Segmented label="Upscale factor" value={params.scale}
                    options={[{ v: 1 as const, l: '1×' }, { v: 2 as const, l: '2×' }, { v: 4 as const, l: '4×' }]}
                    onChange={(v) => { patch({ scale: v }); sfx.tick(); }} />
                  <Slider label="Safety cap" value={params.maxSide} min={1024} max={16384} step={128} unit="px"
                    accent="#8d7566" onChange={(v) => patch({ maxSide: v })} onCommit={() => sfx.tick()}
                    hint={source && source.origW !== source.width ? `Source ${source.origW}×${source.origH} decoded to ${source.width}×${source.height}.` : 'Longest working side.'} />
                </div>
              </Panel>
            )}

            <Panel title="Encoder contract" icon={<IcoTarget size={13} />}
              right={<Chip tone={params.preset === 'custom' ? 'amber' : 'lime'}>{params.preset === 'custom' ? 'CUSTOM' : 'PRESET'}</Chip>}>
              <div className="space-y-3">
                <Segmented label="Latency mode" value={params.latencyMode} accent="#22d3ee"
                  options={[{ v: 'quality' as LatencyMode, l: 'Quality' }, { v: 'realtime' as LatencyMode, l: 'Realtime' }]}
                  onChange={(v) => { patch({ latencyMode: v }); sfx.tick(); }} />
                <Segmented label="Hardware" value={params.hwAccel} accent="#c084fc"
                  options={[
                    { v: 'no-preference' as HwAccel, l: 'Auto' },
                    { v: 'prefer-hardware' as HwAccel, l: 'GPU' },
                    { v: 'prefer-software' as HwAccel, l: 'CPU' },
                  ]}
                  onChange={(v) => { patch({ hwAccel: v }); sfx.tick(); }} />
                <Segmented label="Bitrate mode" value={params.bitrateMode} accent="#a3e635"
                  options={[{ v: 'variable' as BitrateMode, l: 'Variable' }, { v: 'constant' as BitrateMode, l: 'Constant' }]}
                  onChange={(v) => { patch({ bitrateMode: v }); sfx.tick(); }} />
                <p className="text-[10px] leading-snug text-[#6d5a4e]">
                  Passed straight to <code className="font-mono text-[#c9b3a3]">VideoEncoder.configure</code> and
                  to the capability probe, so an unsupported combination falls back before any work starts.
                </p>
              </div>
            </Panel>

            {!isAudio ? (
              <Panel title="Restoration chain" icon={<IcoWave size={13} />}
                right={
                  <div className="flex items-center gap-1">
                    {params.workflow === 'split' ? <Chip tone="cyan">STAGE 2</Chip> : null}
                    <button type="button" onClick={randomize} aria-label="Randomise chain"
                      className="rounded p-1 text-[#8d7566] transition hover:text-[#c084fc]"><IcoDice size={13} /></button>
                    <button type="button" onClick={resetParams} aria-label="Reset chain"
                      className="rounded p-1 text-[#8d7566] transition hover:text-[#f97316]"><IcoReset size={13} /></button>
                  </div>
                }>
                <div className="space-y-3.5">
                  {params.workflow === 'split' ? (
                    <p className="rounded-lg border border-[#22d3ee]/25 bg-[#22d3ee]/[.06] px-2.5 py-2 text-[10px] leading-snug text-[#67e8f9]">
                      These sliders do not touch the compress pass — it runs with the chain bypassed.
                      They shape the optional restore.
                    </p>
                  ) : null}
                  <Slider label="Denoise" value={params.denoise} min={0} max={100} accent="#22d3ee"
                    onChange={(v) => patch({ denoise: v })} onCommit={() => sfx.tick()} hint="Edge-preserving cleanup · hqdn3d · one blur" />
                  <Slider label="Deband" value={params.deband} min={0} max={100} accent="#c084fc"
                    onChange={(v) => patch({ deband: v })} onCommit={() => sfx.tick()} hint="Gradient dither · gradfun · fused with grade" />
                  <Slider label="Contrast" value={params.contrast} min={-50} max={50} accent="#f97316"
                    onChange={(v) => patch({ contrast: v })} onCommit={() => sfx.tick()} />
                  <Slider label="Saturation" value={params.saturation} min={-50} max={50} accent="#e879f9"
                    onChange={(v) => patch({ saturation: v })} onCommit={() => sfx.tick()} />
                  <Slider label="Sharpen" value={params.sharpen} min={0} max={100} accent="#a3e635"
                    onChange={(v) => patch({ sharpen: v })} onCommit={() => sfx.tick()} hint="Halo-clamped · cas · second blur. 0 halves frame cost." />
                  <Slider label="Grain" value={params.grain} min={0} max={100} accent="#fbbf24"
                    onChange={(v) => patch({ grain: v })} onCommit={() => sfx.tick()} />
                </div>
              </Panel>
            ) : null}

            {isImage ? (
              <Panel title="Image export" icon={<IcoDownload size={13} />}>
                <div className="space-y-3">
                  <Segmented value={params.format} accent="#a3e635"
                    options={[{ v: 'png' as const, l: 'PNG' }, { v: 'jpeg' as const, l: 'JPEG' }, { v: 'webp' as const, l: 'WEBP' }]}
                    onChange={(v) => { patchLook({ format: v }); sfx.tick(); }} />
                  <Slider label="Quality" value={params.quality} min={40} max={100} accent="#a3e635"
                    onChange={(v) => patchLook({ quality: v })} onCommit={() => sfx.tick()} />
                  <Toggle label="Size-gate to source" on={params.optimize}
                    onClick={() => { patchLook({ optimize: !params.optimize }); sfx.tick(); }} icon={<IcoBolt size={12} />} />
                </div>
              </Panel>
            ) : null}

            <Panel title="FFmpeg command" icon={<IcoCopy size={13} />}>
              <div className="space-y-2">
                <pre className="rx-scroll max-h-32 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-white/[.07] bg-[#0f0b09] p-2.5 font-mono text-[10px] leading-relaxed text-[#bef264]">{ffmpegCommand}</pre>
                <button type="button" onClick={() => void copyChain()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#a3e635]/35 bg-[#a3e635]/[.08] py-2 text-[11px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/16">
                  <IcoCopy size={12} /> Copy command
                </button>
              </div>
            </Panel>

            <Panel title="Run report" icon={<IcoSpark size={13} />}>
              {job.status === 'error' ? (
                <p className="rounded-lg border border-[#fb7185]/35 bg-[#fb7185]/10 px-2.5 py-2 text-[11px] leading-snug text-[#fda4af]">{job.error}</p>
              ) : job.status === 'done' ? (
                <div className="space-y-3">
                  {job.notice ? <p className="rounded-lg border border-[#fbbf24]/30 bg-[#fbbf24]/[.08] px-2.5 py-2 text-[10.5px] leading-snug text-[#fcd34d]">{job.notice}</p> : null}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                      <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">{job.stageKind}</p>
                      <p className="font-mono text-[16px] font-semibold text-[#c084fc]">
                        {job.frames || (restored?.duration.toFixed(1) ?? '0')}
                      </p>
                    </div>
                    <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                      <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">Runtime</p>
                      <p className="font-mono text-[16px] font-semibold text-[#22d3ee]">{(job.elapsed / 1000).toFixed(2)}s</p>
                    </div>
                  </div>
                  <div className="space-y-1.5 rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                    {[
                      ['Source', formatBytes(source?.file.size || 0)],
                      ['Compressed', compressed ? formatBytes(compressed.bytes) : '—'],
                      ['Restored', restored ? formatBytes(restored.bytes) : '—'],
                    ].map(([k, v]) => (
                      <div key={k} className="flex justify-between text-[10.5px]"><span className="text-[#8d7566]">{k}</span><span className="font-mono text-[#c9b3a3]">{v}</span></div>
                    ))}
                    <div className="h-px bg-white/[.07]" />
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[#8d7566]">Saving</span>
                      <span className="font-mono font-semibold" style={{ color: savedPct >= 0 ? '#a3e635' : '#fbbf24' }}>
                        {savedPct >= 0 ? '−' : '+'}{Math.abs(savedPct).toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[#8d7566]">Codec</span>
                      <span className="font-mono text-[#d8b4fe]">
                        {best?.kind === 'audio' ? `opus ${params.audioBitrate}k`
                          : best?.codec ? best.codec.toUpperCase()
                            : params.engine === 'neural' ? activeModel.name : 'local dsp'}
                      </span>
                    </div>
                    {job.renderFps > 0 ? (
                      <div className="flex justify-between text-[10.5px]">
                        <span className="text-[#8d7566]">Render rate</span>
                        <span className="font-mono text-[#c9b3a3]">{job.renderFps.toFixed(1)} fps</span>
                      </div>
                    ) : null}
                  </div>
                  <button type="button" onClick={() => saveArtifact(best)}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#22d3ee] py-2.5 text-[12px] font-semibold text-black transition hover:brightness-110">
                    <IcoDownload size={13} /> Download {best?.kind === 'image' ? 'image' : 'WebM'}
                  </button>
                </div>
              ) : busy ? (
                <div className="space-y-2">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-[#fdba74]">
                    {job.stageKind} · {job.stage}{job.totalFrames ? ` ${job.frames}/${job.totalFrames}` : ''}
                  </p>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/[.07]">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#f97316] to-[#e879f9] transition-[width] duration-300" style={{ width: `${job.progress}%` }} />
                  </div>
                  <p className="font-mono text-[10px] text-[#6d5a4e]">
                    {formatClock(job.elapsed)} · {job.renderFps.toFixed(1)} fps
                    {job.frameMs > 0 ? ` · ${job.frameMs.toFixed(1)} ms/f` : ''} · esc to cancel
                  </p>
                  {!job.chainOn ? (
  <p className="text-[10px] leading-snug text-[#bef264]">
    Chain bypassed — frames go straight from the decoder to the encoder with no pixel readback.
  </p>
) : job.pathUsed === 'offline' ? (
  <p className="text-[10px] leading-snug text-[#8d7566]">
    Rendering slower than playback is expected and harmless — timestamps are written per frame, not from the clock.
  </p>
) : null}
                </div>
              ) : (
                <p className="text-[10.5px] leading-snug text-[#6d5a4e]">
                  {isAudio ? 'Set the trim, gain and fades, then Export Opus. The muxed file is decode-checked before Save lights up.'
                    : isVideo ? (params.workflow === 'split'
                      ? 'Compress first. When it lands, choose whether to restore — the compressed artefact stays available either way.'
                      : 'One pass compresses and restores together. The result is decode-checked before Save lights up.')
                      : 'Load a frame and press Restore. The report shows size delta and which engine ran.'}
                </p>
              )}
            </Panel>
          </aside>
        ) : null}
      </div>

      <footer className="relative z-20 flex h-7 shrink-0 items-center gap-2.5 border-t border-white/[.08] bg-[#160f0b]/85 px-3 font-mono text-[10px] text-[#6d5a4e]">
        <span className={`flex items-center gap-1.5 ${busy ? 'text-[#fdba74]' : 'text-[#a3e635]'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${busy ? 'animate-pulse bg-[#f97316]' : 'bg-[#a3e635]'}`} />
          {busy ? (job.stageKind ?? 'working') : 'ready'}
        </span>
        <span className="h-3 w-px bg-white/10" />
        <span className="truncate">{source ? `${source.file.name} · ${formatBytes(source.file.size)}` : 'no media loaded'}</span>
        {source && !isAudio ? (
          <><span className="hidden h-3 w-px bg-white/10 sm:block" />
            <span className="hidden sm:inline">{source.origW || source.width}×{source.origH || source.height} → {outDims.w}×{outDims.h}</span></>
        ) : null}
        <span className="ml-auto hidden items-center gap-2.5 md:flex">
          <span>{params.workflow === 'split' ? 'SPLIT' : 'DIRECT'}</span>
          <span className="h-3 w-px bg-white/10" />
          <span>{isAudio ? `OPUS ${params.audioBitrate}k` : isVideo ? `${params.codec.toUpperCase()} ${params.fps}fps` : activeModel.name}</span>
          <span className="h-3 w-px bg-white/10" />
          <span>{isVideo ? `${(bps / 1e6).toFixed(1)} Mb/s` : isAudio ? (params.channels === 1 ? 'mono' : 'stereo') : `${params.format.toUpperCase()} q${params.quality}`}</span>
        </span>
        <span className="h-3 w-px bg-white/10" />
        <span className="text-[#c9b3a3]">{clock}</span>
      </footer>

      <div className="pointer-events-none absolute bottom-11 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-1.5">
        {toasts.map((t) => (
          <div key={t.id} className={`rx-toast pointer-events-auto rounded-xl border px-3.5 py-2 text-[11.5px] backdrop-blur-xl ${
            t.tone === 'ok' ? 'border-[#a3e635]/40 bg-[#1c2416]/90 text-[#bef264]'
              : t.tone === 'warn' ? 'border-[#fbbf24]/40 bg-[#241d10]/90 text-[#fcd34d]'
                : 'border-[#22d3ee]/35 bg-[#101f22]/90 text-[#67e8f9]'}`}>{t.text}</div>
        ))}
      </div>

      {helpOpen ? (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black/65 p-6 backdrop-blur-sm" onClick={() => setHelpOpen(false)}>
          <div className="rx-scroll max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-white/12 bg-[#1a120d] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center gap-2">
              <IcoKey size={16} /><h2 className="text-[15px] font-semibold">Studio shortcuts</h2>
              <button type="button" onClick={() => setHelpOpen(false)} className="ml-auto rounded p-1 text-[#8d7566] hover:text-[#f7ece4]" aria-label="Close"><IcoClose size={14} /></button>
            </div>
            <div className="space-y-1.5">
              {[
                ['⌘ / Ctrl + O', 'Open media'],
                ['⌘ / Ctrl + Enter', 'Compress · restore · export'],
                ['⌘ / Ctrl + S', 'Save the best artefact'],
                ['⌘ / Ctrl + R', 'Reset the chain'],
                ['Q / W / E', 'Speed · Balanced · Performance'],
                ['Space', 'Play / pause · hold to compare stills'],
                ['← / →', 'Step one frame'],
                ['I / O', 'Set trim in / out at the playhead'],
                ['1 – 3', 'Switch restoration model'],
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
                  <strong>Why split is faster:</strong> the pixel chain is what costs milliseconds — two full-frame
                  blurs plus a GPU readback. Stage one turns it off entirely, so compression runs at capture speed.
                  Restore then works on the smaller artefact and reuses its Opus packets.
                </p>
              </div>
              <div className="rounded-lg border border-[#a3e635]/25 bg-[#a3e635]/[.06] p-3">
                <p className="text-[11px] leading-snug text-[#bef264]">
                  <strong>No ceilings.</strong> Video and audio stream from disk. Oversized stills decode
                  downsampled. Muxed clusters flush to Blob parts. Audio decodes exactly when memory allows
                  and streams through a worklet otherwise — no file is ever refused for its size.
                </p>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <input ref={inputRef} type="file" accept={ACCEPT} className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadFile(f); e.target.value = ''; }} />
    </div>
  );
}

function StyleBlock() {
  return (
    <style>{`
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
      .rx-scan::after { content: ''; position: absolute; inset: 0; background: linear-gradient(180deg, transparent 0%, rgba(249,115,22,.30) 48%, rgba(232,121,249,.22) 52%, transparent 100%); height: 34%; animation: rx-sweep 1.5s cubic-bezier(.45,0,.55,1) infinite; }
      @keyframes rx-sweep { 0% { transform: translateY(-40%); opacity: 0; } 18% { opacity: 1; } 82% { opacity: 1; } 100% { transform: translateY(300%); opacity: 0; } }
      .rx-ring { animation: rx-pulse 3.3s ease-out infinite; }
      @keyframes rx-pulse { 0% { transform: scale(.55); opacity: 0; } 22% { opacity: .85; } 100% { transform: scale(1.5); opacity: 0; } }
      .rx-toast { animation: rx-rise .26s cubic-bezier(.2,.9,.3,1); }
      @keyframes rx-rise { from { transform: translateY(9px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
      .rx-reveal { animation: rx-reveal .32s cubic-bezier(.2,.8,.3,1); }
      @keyframes rx-reveal { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: none; } }
      .rx-grain { opacity: .045; mix-blend-mode: overlay; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
      @media (prefers-reduced-motion: reduce) { .rx-ring, .rx-scan::after, .rx-toast, .rx-reveal { animation: none !important; } .rx-root * { transition-duration: .01ms !important; } }
    `}</style>
  );
}