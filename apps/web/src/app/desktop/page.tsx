//desktop PWA — ReaganXS Studio
'use client';

import {
  useCallback, useEffect, useMemo, useRef, useState,
  type CSSProperties, type PointerEvent as RPointerEvent,
} from 'react';

/* ══════════════════════════════════════════════════════════════════════════
   ReaganXS Studio — on-device restoration workspace.

   Restoration is carried by three real WebGL2 kernels compiled in this file:
   EWA-Jinc, EWA-Robidoux and FSR 1.0 (EASU → RCAS). They replace the neural
   weights entirely. Real-ESRGAN and Real-CUGAN occupy the two neural slots as
   declared placeholders until weights ship.

   One dispatch point — renderProcessed() — serves the preview, the offline
   encoder and the live recorder, so the comparison you drag is the file you
   download.

   OFFLINE  seek → kernel → chain → VideoFrame(i/fps) → VideoEncoder → WebM
   LIVE     canvas.captureStream + MediaRecorder (realtime fallback)
   AV1 first, VP9 only fallback. VP8 and H.264 are never selected.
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

const LARGE_ADVISORY_BYTES = 2 * 1024 * 1024 * 1024;

function audioDecodeBudget(): number {
  const gb = (navigator as unknown as { deviceMemory?: number })?.deviceMemory ?? 4;
  return Math.max(256, Math.min(3072, gb * 256)) * 1024 * 1024;
}

/* ── engines ─────────────────────────────────────────────────────────────── */

type ShaderId = 'jinc' | 'robidoux' | 'fsr';
type NeuralId = 'esrgan' | 'cugan';
type EngineId = ShaderId | NeuralId;

type EngineSpec = {
  id: EngineId;
  name: string;
  family: string;
  note: string;
  detail: string;
  live: boolean;
  speed: number;
  quality: number;
  accent: string;
};

const ENGINES: readonly EngineSpec[] = [
  {
    id: 'jinc',
    name: 'EWA · Jinc',
    family: 'Elliptical weighted average',
    note: 'Windowed-Jinc resample. The most analog, theater-like presentation.',
    detail: 'Radial jinc(x)·jinc(x/3) kernel gathered over an elliptical footprint. Clean, ringing-resistant — first choice for live action at 1080p and above.',
    live: true, speed: 88, quality: 86, accent: '#22d3ee',
  },
  {
    id: 'robidoux',
    name: 'EWA · Robidoux',
    family: 'Keys cubic · B 0.378 / C 0.311',
    note: 'Softer lobes. Avoids amplifying compression artefacts.',
    detail: 'Robidoux Keys cubic under the same EWA gather. Tighter support than Jinc, gentler lobes — best on noisy, archival or low-bitrate sources.',
    live: true, speed: 92, quality: 80, accent: '#c084fc',
  },
  {
    id: 'fsr',
    name: 'FSR 1.0',
    family: 'EASU → RCAS',
    note: 'Edge-directed upsample then robust contrast sharpen.',
    detail: 'EASU builds an anisotropic lanczos2 kernel oriented by the local luma gradient, then RCAS sharpens without halos. Excels at drawn line-art, UI and text.',
    live: true, speed: 96, quality: 84, accent: '#a3e635',
  },
  {
    id: 'esrgan',
    name: 'Real-ESRGAN',
    family: 'RRDB · 4× · neural slot',
    note: 'Placeholder. Weights not shipped in this build.',
    detail: 'Reserved neural slot. When weights land it runs through ONNX on stills and the poster frame — never per video frame.',
    live: false, speed: 34, quality: 93, accent: '#e879f9',
  },
  {
    id: 'cugan',
    name: 'Real-CUGAN',
    family: 'UNet · 2–4× · neural slot',
    note: 'Placeholder. Weights not shipped in this build.',
    detail: 'Reserved neural slot for anime and line-art. Denoise levels 1–3 will expose a conservative-to-aggressive range once weights land.',
    live: false, speed: 58, quality: 88, accent: '#fbbf24',
  },
] as const;

const SHADERS = ENGINES.filter((e) => e.live);
const DEFAULT_SHADER: ShaderId = 'jinc';

function isShaderId(v: unknown): v is ShaderId {
  return v === 'jinc' || v === 'robidoux' || v === 'fsr';
}
function engineSpec(id: EngineId): EngineSpec {
  return ENGINES.find((e) => e.id === id) ?? ENGINES[0];
}

/* ── params ──────────────────────────────────────────────────────────────── */

type Tier = 'demo' | 'free' | 'premium' | 'desktop';
type MediaKind = 'image' | 'video';
type VideoCodec = 'av1' | 'vp9';
type Resolution = 'source' | 480 | 720 | 1080 | 1440 | 2160;
type RateMode = 'bitrate' | 'target';
type ExportMode = 'offline' | 'live';
type QualityMode = 'speed' | 'balanced' | 'performance';

type Params = {
  shader: ShaderId;
  doRestore: boolean;
  antiring: number;
  scale: 1 | 2 | 4;
  denoise: number; deband: number; contrast: number; saturation: number;
  sharpen: number; grain: number;
  format: 'png' | 'jpeg' | 'webp'; quality: number; optimize: boolean;
  codec: VideoCodec; fps: 12 | 24 | 30 | 48 | 60;
  rateMode: RateMode; bitrate: number; targetMB: number;
  resolution: Resolution; maxSide: number;
  speed: 0.25 | 0.5 | 1 | 1.5 | 2 | 4;
  audio: boolean; monitor: boolean;
  exportMode: ExportMode; qualityMode: QualityMode;
};

type View = { split: number; zoom: number; grid: boolean; checker: boolean; panX: number; panY: number };
type Session = { email: string; tier: Tier; demo: boolean; token?: string };

type Source = {
  kind: MediaKind; file: File; url: string;
  width: number; height: number; duration: number;
  bitmap: ImageBitmap | null;
};

type Job = {
  status: 'idle' | 'running' | 'done' | 'error';
  phase: string; stage: string; progress: number; elapsed: number;
  error: string | null; notice: string | null;
  shaderUsed: string | null; shaderExact: boolean;
  codecUsed: VideoCodec | null; pathUsed: ExportMode | null;
  outW: number; outH: number; outBytes: number;
  url: string | null; kind: MediaKind | null; mime: string | null;
  frames: number; totalFrames: number; renderFps: number;
};

type HistoryItem = {
  id: string; name: string; at: number; thumb: string; params: Params;
  srcBytes: number; outBytes: number; w: number; h: number;
  kind: MediaKind; shader: string | null; codec: VideoCodec | null;
  path: ExportMode | null; duration: number;
};

type UserPreset = { id: string; name: string; patch: Partial<Params> };

const DEFAULT_PARAMS: Params = {
  shader: DEFAULT_SHADER, doRestore: true, antiring: 80, scale: 2,
  denoise: 22, deband: 18, contrast: 4, saturation: 5, sharpen: 34, grain: 0,
  format: 'webp', quality: 88, optimize: true,
  codec: 'av1', fps: 30, rateMode: 'bitrate', bitrate: 8, targetMB: 25,
  resolution: 720, maxSide: 2560, speed: 1,
  audio: true, monitor: false,
  exportMode: 'offline', qualityMode: 'balanced',
};

const DEFAULT_VIEW: View = { split: 50, zoom: 1, grid: false, checker: true, panX: 0, panY: 0 };

function modeSettings(mode: QualityMode): Partial<Params> {
  if (mode === 'speed') {
    return { resolution: 720, fps: 24, bitrate: 4, denoise: 0, sharpen: 0, deband: 6, grain: 0, contrast: 0, saturation: 0, exportMode: 'live', shader: 'fsr' };
  }
  if (mode === 'performance') {
    return { resolution: 1080, fps: 30, bitrate: 14, denoise: 28, sharpen: 40, deband: 22, exportMode: 'offline', shader: 'jinc' };
  }
  return { resolution: 720, fps: 30, bitrate: 6, denoise: 10, sharpen: 18, deband: 10, grain: 0, contrast: 2, saturation: 2, exportMode: 'offline' };
}

const LOOK_PRESETS: { id: string; name: string; hint: string; patch: Partial<Params> }[] = [
  { id: 'cinema', name: 'Cinema', hint: 'Live action, 1080p and up', patch: { shader: 'jinc', antiring: 85, denoise: 18, deband: 14, contrast: 4, saturation: 5, sharpen: 30, grain: 0 } },
  { id: 'archival', name: 'Archival', hint: 'Noisy, old, low bitrate', patch: { shader: 'robidoux', antiring: 70, denoise: 48, deband: 30, contrast: 5, saturation: 4, sharpen: 24, grain: 4 } },
  { id: 'lineart', name: 'Line art', hint: 'Anime, flat regions, hard edges', patch: { shader: 'fsr', antiring: 75, denoise: 26, deband: 30, contrast: 6, saturation: 10, sharpen: 48, grain: 0 } },
  { id: 'screen', name: 'Screen / text', hint: 'Preserve glyphs, kill banding', patch: { shader: 'fsr', antiring: 90, denoise: 0, deband: 46, contrast: 3, saturation: 0, sharpen: 62, grain: 0 } },
  { id: 'film', name: 'Film grain', hint: 'Soft grade, synthetic grain', patch: { shader: 'robidoux', antiring: 65, denoise: 30, deband: 22, contrast: 9, saturation: -6, sharpen: 22, grain: 26 } },
  { id: 'motion', name: 'Smooth motion', hint: 'Cheap chain, 60 fps headroom', patch: { shader: 'fsr', denoise: 12, deband: 10, contrast: 2, saturation: 3, sharpen: 0, grain: 0, resolution: 720, fps: 60 } },
  { id: 'archive', name: 'Archive master', hint: 'Source resolution, high bitrate', patch: { shader: 'jinc', antiring: 88, denoise: 10, deband: 14, contrast: 0, saturation: 0, sharpen: 16, grain: 0, resolution: 'source', maxSide: 3840, bitrate: 32, rateMode: 'bitrate' } },
  { id: 'neutral', name: 'Neutral', hint: 'Resample only, no shaping', patch: { denoise: 0, deband: 0, contrast: 0, saturation: 0, sharpen: 0, grain: 0 } },
];

const STAGES = ['decode', 'shader', 'denoise', 'deband', 'grade', 'sharpen', 'grain', 'encode'] as const;

const ACCEPT = [
  'video/*', 'image/*',
  '.mp4', '.webm', '.mov', '.mkv', '.m4v', '.avi', '.ts',
  '.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.bmp', '.tif', '.tiff',
].join(',');

/* ── codec probes ────────────────────────────────────────────────────────── */

const AV1_MR = ['av01.0.09M.08', 'av01.0.08M.08', 'av01.0.05M.08', 'av01.0.04M.08', 'av01'];
const AV1_WC = ['av01.0.09M.08', 'av01.0.08M.08', 'av01.0.05M.08', 'av01.0.04M.08'];
const VP9_WC = ['vp09.00.51.08', 'vp09.00.41.08', 'vp09.00.40.08', 'vp09.00.31.08'];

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

async function probeWebCodecs(
  pref: VideoCodec, w: number, h: number, fps: number, bitrate: number
): Promise<{ codec: string; codecKind: VideoCodec } | null> {
  if (typeof window === 'undefined' || !('VideoEncoder' in window)) return null;
  const VE = (window as unknown as {
    VideoEncoder: { isConfigSupported: (c: unknown) => Promise<{ supported?: boolean }> };
  }).VideoEncoder;
  const order: VideoCodec[] = pref === 'av1' ? ['av1', 'vp9'] : ['vp9', 'av1'];
  for (const kind of order) {
    for (const codec of kind === 'av1' ? AV1_WC : VP9_WC) {
      try {
        const r = await VE.isConfigSupported({
          codec, width: w, height: h, bitrate, framerate: fps,
          latencyMode: 'quality', hardwareAcceleration: 'no-preference',
        });
        if (r?.supported) return { codec, codecKind: kind };
      } catch { /* next */ }
    }
  }
  return null;
}

/* ── helpers ─────────────────────────────────────────────────────────────── */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

function formatBytes(n: number) {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(2)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}
function formatClock(ms: number) {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
function formatTime(sec: number) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60), s = Math.floor(sec % 60), cs = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
function readJSON<T>(key: string, fb: T): T {
  if (typeof window === 'undefined') return fb;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fb;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && fb && typeof fb === 'object') {
      return { ...(fb as object), ...(parsed as object) } as T;
    }
    return parsed as T;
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
function effectiveBitrate(p: Params, span: number) {
  const dur = Math.max(0.1, span / p.speed);
  if (p.rateMode === 'target') {
    const v = (p.targetMB * 1024 * 1024 * 8) / dur - (p.audio ? 96_000 : 0);
    return Math.round(clamp(v, 200_000, 120_000_000));
  }
  return Math.round(p.bitrate * 1_000_000);
}
function needsChain(p: Params): boolean {
  return p.denoise > 0 || p.deband > 0 || p.sharpen > 0 || p.grain > 0 || p.contrast !== 0 || p.saturation !== 0;
}
function webScenarioFor(mb: number, demo: boolean) {
  if (demo) return { id: 10, codec: 'vp9', crf: 40, preset: 8 };
  if (mb < 50) return { id: 6, codec: 'av1', crf: 32, preset: 4 };
  if (mb <= 200) return { id: 7, codec: 'av1', crf: 34, preset: 5 };
  return { id: 8, codec: 'av1', crf: 36, preset: 6 };
}

/* ══ WebGL2 kernels ═════════════════════════════════════════════════════════ */

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main(){
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uSrc;
uniform vec2 uDst;
uniform float uSharp;
uniform float uRing;

vec3 tap(ivec2 p){
  ivec2 c = clamp(p, ivec2(0), ivec2(uSrc) - ivec2(1));
  return texelFetch(uTex, c, 0).rgb;
}
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

const KEYS = `
float keys(float x, float B, float C){
  float ax = abs(x);
  if (ax < 1.0)
    return ((12.0-9.0*B-6.0*C)*ax*ax*ax + (-18.0+12.0*B+6.0*C)*ax*ax + (6.0-2.0*B)) / 6.0;
  if (ax < 2.0)
    return ((-B-6.0*C)*ax*ax*ax + (6.0*B+30.0*C)*ax*ax + (-12.0*B-48.0*C)*ax + (8.0*B+24.0*C)) / 6.0;
  return 0.0;
}
float robidoux(float x){ return keys(x, 0.37821575509399867, 0.31089212245300069); }
`;

const JINC = `
float j1(float x){
  float ax = abs(x);
  if (ax < 8.0){
    float y = x*x;
    float a = x*(72362614232.0 + y*(-789505995.0 + y*(2709616.0 + y*(-4170.0 + y*3.0))));
    float b = 144725228464.0 + y*(2300535.0 + y*(31097.0 + y*(221.0 + y)));
    return a/b;
  }
  float z = 8.0/ax; float y = z*z; float xx = ax - 2.356194491;
  float p = 1.0 + y*(0.183105e-2 + y*(-0.3516396496e-4 + y*(0.2457520174e-5 + y*(-0.240337019e-6))));
  float q = 0.04687499995 + y*(-0.2002690873e-3 + y*(0.8449199096e-5 + y*(-0.88228987e-6 + y*0.105787412e-6)));
  float ans = sqrt(0.636619772/ax)*(cos(xx)*p - z*sin(xx)*q);
  return x < 0.0 ? -ans : ans;
}
float jinc(float x){
  if (abs(x) < 1e-5) return 1.0;
  float px = 3.141592653589793 * x;
  return 2.0 * j1(px) / px;
}
float jincWindow(float x, float R){
  if (x >= R) return 0.0;
  return jinc(x) * jinc(x / R);
}
`;

function ewaBody(kind: 'jinc' | 'robidoux') {
  const support = kind === 'jinc' ? 3.0 : 2.0;
  const weight = kind === 'jinc' ? `jincWindow(dist, ${support.toFixed(1)})` : 'robidoux(dist)';
  return `
${KEYS}
${JINC}
void main(){
  vec2 scale = uSrc / uDst;
  float r = max(max(scale.x, scale.y), 1.0);
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 base = ivec2(floor(pos));
  int reach = min(int(ceil(r * ${support.toFixed(1)})) + 1, 8);

  vec3 sum = vec3(0.0);
  float wsum = 0.0;
  vec3 mn = vec3(1e9), mx = vec3(-1e9);

  for (int dy = -8; dy <= 8; dy++){
    if (dy < -reach || dy > reach) continue;
    for (int dx = -8; dx <= 8; dx++){
      if (dx < -reach || dx > reach) continue;
      ivec2 p = base + ivec2(dx, dy);
      vec2 d = vec2(p) - pos;
      float dist = length(d) / r;
      float w = ${weight};
      if (abs(w) < 1e-6) continue;
      vec3 c = tap(p);
      sum += c * w; wsum += w;
      mn = min(mn, c); mx = max(mx, c);
    }
  }
  vec3 outC = wsum != 0.0 ? sum / wsum : tap(base);
  outC = mix(outC, clamp(outC, mn, mx), uRing);
  fragColor = vec4(clamp(outC, 0.0, 1.0), 1.0);
}`;
}

const EASU_BODY = `
float lanczos2(float x){
  float ax = abs(x);
  if (ax < 1e-5) return 1.0;
  if (ax >= 2.0) return 0.0;
  float px = 3.141592653589793 * ax;
  return (sin(px) * sin(px * 0.5)) / (px * px * 0.5);
}
void main(){
  vec2 scale = uSrc / uDst;
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 b = ivec2(floor(pos));
  vec2 f = pos - vec2(b);

  float lB = luma(tap(b + ivec2(0,-1)));
  float lD = luma(tap(b + ivec2(-1,0)));
  float lF = luma(tap(b + ivec2(1,0)));
  float lH = luma(tap(b + ivec2(0,1)));

  float gx = lF - lD;
  float gy = lH - lB;
  float len = max(length(vec2(gx, gy)), 1e-4);
  vec2 dir = vec2(-gy, gx) / len;
  float stretch = mix(1.0, 2.0, clamp(len * 4.0, 0.0, 1.0));
  float rs = max(max(scale.x, scale.y), 1.0);

  vec3 sum = vec3(0.0); float wsum = 0.0;
  vec3 mn = vec3(1e9), mx = vec3(-1e9);

  for (int dy = -1; dy <= 2; dy++){
    for (int dx = -1; dx <= 2; dx++){
      if ((dx == -1 && dy == -1) || (dx == 2 && dy == -1) ||
          (dx == -1 && dy == 2)  || (dx == 2 && dy == 2)) continue;
      vec2 d = vec2(float(dx), float(dy)) - f;
      float along = dot(d, dir);
      float across = dot(d, vec2(-dir.y, dir.x));
      float dist = sqrt((along / stretch) * (along / stretch) + across * across) / rs;
      float w = lanczos2(dist);
      if (abs(w) < 1e-6) continue;
      vec3 c = tap(b + ivec2(dx, dy));
      sum += c * w; wsum += w;
      mn = min(mn, c); mx = max(mx, c);
    }
  }
  vec3 outC = wsum != 0.0 ? sum / wsum : tap(b);
  outC = mix(outC, clamp(outC, mn, mx), max(uRing, 0.6));
  fragColor = vec4(clamp(outC, 0.0, 1.0), 1.0);
}`;

const RCAS_BODY = `
void main(){
  ivec2 s = ivec2(floor(vUv * uSrc));
  vec3 b = tap(s + ivec2(0,-1));
  vec3 d = tap(s + ivec2(-1,0));
  vec3 e = tap(s);
  vec3 f = tap(s + ivec2(1,0));
  vec3 h = tap(s + ivec2(0,1));

  vec3 mn = min(min(min(b,d), min(f,h)), e);
  vec3 mx = max(max(max(b,d), max(f,h)), e);

  vec3 a = tap(s + ivec2(-1,-1));
  vec3 c = tap(s + ivec2( 1,-1));
  vec3 g = tap(s + ivec2(-1, 1));
  vec3 i = tap(s + ivec2( 1, 1));
  mn = min(mn, mix(mn, min(min(a,c), min(g,i)), 0.5));
  mx = max(mx, mix(mx, max(max(a,c), max(g,i)), 0.5));

  float peak = -1.0 / mix(8.0, 4.0, clamp(uSharp, 0.0, 1.0));
  vec3 hitMin = mn / max(4.0 * mx, vec3(1e-4));
  vec3 hitMax = (vec3(1.0) - mx) / min(4.0 * mn - vec3(4.0), vec3(-1e-4));
  vec3 lobe3 = max(-hitMin, hitMax);
  float lobe = clamp(max(peak, max(lobe3.r, max(lobe3.g, lobe3.b))), -0.24, 0.0);

  vec3 outC = (e + lobe * (b + d + f + h)) / (1.0 + 4.0 * lobe);
  fragColor = vec4(clamp(outC, 0.0, 1.0), 1.0);
}`;

type GlProg = { program: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

let gl: WebGL2RenderingContext | null = null;
let glCanvas: HTMLCanvasElement | null = null;
let glVao: WebGLVertexArrayObject | null = null;
let glLost = false;
const glProgs = new Map<string, GlProg>();
let midTex: WebGLTexture | null = null;
let midFbo: WebGLFramebuffer | null = null;
let midW = 0;
let midH = 0;

function glContext(): WebGL2RenderingContext | null {
  if (glLost || typeof document === 'undefined') return null;
  if (gl && glCanvas) return gl;
  const c = document.createElement('canvas');
  const ctx = c.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false,
    premultipliedAlpha: false, preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!ctx) { glLost = true; return null; }
  c.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    glLost = true; gl = null; glCanvas = null;
    glProgs.clear(); midTex = null; midFbo = null; midW = 0; midH = 0;
  });
  const buf = ctx.createBuffer();
  ctx.bindBuffer(ctx.ARRAY_BUFFER, buf);
  ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), ctx.STATIC_DRAW);
  const vao = ctx.createVertexArray();
  ctx.bindVertexArray(vao);
  ctx.enableVertexAttribArray(0);
  ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 0, 0);
  gl = ctx; glCanvas = c; glVao = vao;
  return ctx;
}

function shadersAvailable(): boolean { return glContext() !== null; }

function compileProg(key: string, body: string): GlProg | null {
  const ctx = glContext();
  if (!ctx) return null;
  const hit = glProgs.get(key);
  if (hit) return hit;
  const mk = (type: number, src: string) => {
    const s = ctx.createShader(type);
    if (!s) return null;
    ctx.shaderSource(s, src); ctx.compileShader(s);
    if (!ctx.getShaderParameter(s, ctx.COMPILE_STATUS)) {
      console.warn('[studio] shader compile', key, ctx.getShaderInfoLog(s));
      ctx.deleteShader(s); return null;
    }
    return s;
  };
  const vs = mk(ctx.VERTEX_SHADER, VERT);
  const fs = mk(ctx.FRAGMENT_SHADER, HEAD + body);
  if (!vs || !fs) return null;
  const program = ctx.createProgram();
  if (!program) return null;
  ctx.attachShader(program, vs); ctx.attachShader(program, fs);
  ctx.bindAttribLocation(program, 0, 'aPos');
  ctx.linkProgram(program);
  ctx.deleteShader(vs); ctx.deleteShader(fs);
  if (!ctx.getProgramParameter(program, ctx.LINK_STATUS)) {
    console.warn('[studio] shader link', key, ctx.getProgramInfoLog(program));
    ctx.deleteProgram(program); return null;
  }
  const u: Record<string, WebGLUniformLocation | null> = {};
  for (const n of ['uTex', 'uSrc', 'uDst', 'uSharp', 'uRing']) u[n] = ctx.getUniformLocation(program, n);
  const p = { program, u };
  glProgs.set(key, p);
  return p;
}

function bodyFor(id: ShaderId | 'easu' | 'rcas'): { key: string; body: string } {
  if (id === 'jinc') return { key: 'ewa-jinc', body: ewaBody('jinc') };
  if (id === 'robidoux') return { key: 'ewa-robidoux', body: ewaBody('robidoux') };
  if (id === 'rcas') return { key: 'rcas', body: RCAS_BODY };
  return { key: 'easu', body: EASU_BODY };
}

function uploadTex(ctx: WebGL2RenderingContext, src: TexImageSource, w: number, h: number) {
  const tex = ctx.createTexture();
  if (!tex) return null;
  ctx.bindTexture(ctx.TEXTURE_2D, tex);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
  ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, 1);
  ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, w, h, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, src);
  ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, 0);
  return tex;
}

function drawPass(
  ctx: WebGL2RenderingContext, prog: GlProg, tex: WebGLTexture,
  sw: number, sh: number, dw: number, dh: number,
  sharp: number, ring: number, fbo: WebGLFramebuffer | null
) {
  ctx.bindFramebuffer(ctx.FRAMEBUFFER, fbo);
  ctx.viewport(0, 0, dw, dh);
  ctx.useProgram(prog.program);
  ctx.bindVertexArray(glVao);
  ctx.activeTexture(ctx.TEXTURE0);
  ctx.bindTexture(ctx.TEXTURE_2D, tex);
  ctx.uniform1i(prog.u.uTex, 0);
  ctx.uniform2f(prog.u.uSrc, sw, sh);
  ctx.uniform2f(prog.u.uDst, dw, dh);
  ctx.uniform1f(prog.u.uSharp, sharp);
  ctx.uniform1f(prog.u.uRing, ring);
  ctx.drawArrays(ctx.TRIANGLES, 0, 3);
}

function ensureMid(ctx: WebGL2RenderingContext, w: number, h: number) {
  if (midTex && midFbo && midW === w && midH === h) return { tex: midTex, fbo: midFbo };
  if (midTex) ctx.deleteTexture(midTex);
  if (midFbo) ctx.deleteFramebuffer(midFbo);
  const tex = ctx.createTexture();
  const fbo = ctx.createFramebuffer();
  if (!tex || !fbo) return null;
  ctx.bindTexture(ctx.TEXTURE_2D, tex);
  ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, w, h, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, null);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
  ctx.bindFramebuffer(ctx.FRAMEBUFFER, fbo);
  ctx.framebufferTexture2D(ctx.FRAMEBUFFER, ctx.COLOR_ATTACHMENT0, ctx.TEXTURE_2D, tex, 0);
  const ok = ctx.checkFramebufferStatus(ctx.FRAMEBUFFER) === ctx.FRAMEBUFFER_COMPLETE;
  ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
  if (!ok) { ctx.deleteTexture(tex); ctx.deleteFramebuffer(fbo); return null; }
  midTex = tex; midFbo = fbo; midW = w; midH = h;
  return { tex, fbo };
}

/** Runs a kernel and returns the GL canvas, valid until the next call. */
function applyShader(
  id: ShaderId, src: CanvasImageSource, sw: number, sh: number,
  opts: { width: number; height: number; sharpen: number; antiring: number }
): HTMLCanvasElement | null {
  const ctx = glContext();
  if (!ctx || !glCanvas) return null;
  const w = Math.max(2, Math.round(opts.width));
  const h = Math.max(2, Math.round(opts.height));
  const sharp = clamp(opts.sharpen, 0, 1);
  const ring = clamp(opts.antiring, 0, 1);

  const spec = bodyFor(id === 'fsr' ? 'easu' : id);
  const prog = compileProg(spec.key, spec.body);
  if (!prog) return null;

  if (glCanvas.width !== w) glCanvas.width = w;
  if (glCanvas.height !== h) glCanvas.height = h;

  const tex = uploadTex(ctx, src as TexImageSource, sw, sh);
  if (!tex) return null;

  if (id !== 'fsr') {
    drawPass(ctx, prog, tex, sw, sh, w, h, sharp, ring, null);
    ctx.deleteTexture(tex);
    return glCanvas;
  }

  const mid = ensureMid(ctx, w, h);
  if (!mid) {
    drawPass(ctx, prog, tex, sw, sh, w, h, sharp, ring, null);
    ctx.deleteTexture(tex);
    return glCanvas;
  }
  drawPass(ctx, prog, tex, sw, sh, w, h, sharp, ring, mid.fbo);
  const rcasSpec = bodyFor('rcas');
  const rcas = compileProg(rcasSpec.key, rcasSpec.body);
  if (rcas) drawPass(ctx, rcas, mid.tex, w, h, w, h, sharp, ring, null);
  else drawPass(ctx, prog, mid.tex, w, h, w, h, 0, ring, null);
  ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
  ctx.deleteTexture(tex);
  return glCanvas;
}

function disposeShaders() {
  if (!gl) return;
  for (const p of glProgs.values()) { try { gl.deleteProgram(p.program); } catch { /* ignore */ } }
  glProgs.clear();
  try { if (midTex) gl.deleteTexture(midTex); } catch { /* ignore */ }
  try { if (midFbo) gl.deleteFramebuffer(midFbo); } catch { /* ignore */ }
  midTex = null; midFbo = null; midW = 0; midH = 0;
  try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ }
  gl = null; glCanvas = null; glVao = null; glLost = false;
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

function drawScaled(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, tw: number, th: number) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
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

/**
 * The single dispatch point. Preview, offline encoder, live recorder and the
 * still pipeline all call this, so the selected kernel is exactly what exports.
 */
function renderProcessed(
  ctx: CanvasRenderingContext2D,
  src: CanvasImageSource, sw: number, sh: number,
  w: number, h: number,
  p: Params, scratch: Scratch, seed: number
): { shader: ShaderId | null; exact: boolean } {
  let used: ShaderId | null = null;
  let exact = false;

  if (p.doRestore) {
    const out = applyShader(p.shader, src, sw, sh, {
      width: w, height: h,
      sharpen: p.sharpen / 100,
      antiring: p.antiring / 100,
    });
    if (out) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(out, 0, 0, w, h);
      used = p.shader; exact = true;
    }
  }
  if (!used) drawScaled(ctx, src, sw, sh, w, h);

  // FSR already sharpened through RCAS — never sharpen twice.
  const chain = used === 'fsr' ? { ...p, sharpen: 0 } : p;
  if (needsChain(chain)) {
    const img = ctx.getImageData(0, 0, w, h);
    applyChain(img, chain, scratch, seed);
    ctx.putImageData(img, 0, 0);
  }
  return { shader: used, exact };
}

function canvasToBlob(c: HTMLCanvasElement, type: string, q: number): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Encode failed'))), type, q));
}

/* ── EBML / WebM muxer ───────────────────────────────────────────────────── */

class Bytes {
  buf: Uint8Array; len = 0;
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
  view() { return this.buf.subarray(0, this.len); }
  take(): BlobPart {
    const c = new Uint8Array(this.len);
    c.set(this.view());
    // Slice to a plain ArrayBuffer so it satisfies BlobPart under TS 5.x
    return c.buffer.slice(c.byteOffset, c.byteOffset + c.byteLength);
  }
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

type MuxCfg = {
  videoCodecId: 'V_AV1' | 'V_VP9';
  videoPrivate?: Uint8Array | null;
  width: number; height: number; fps: number; durationMs: number;
  audio?: { head: Uint8Array; codecDelayNs: number } | null;
};

class WebMMuxer {
  private parts: BlobPart[] = [];
  private cluster: Bytes | null = null;
  private clusterMs = 0;

  constructor(cfg: MuxCfg) {
    const head = new Bytes(512);
    const ebml = new Bytes(64);
    ebml.elU([0x42, 0x86], 1); ebml.elU([0x42, 0xF7], 1);
    ebml.elU([0x42, 0xF2], 4); ebml.elU([0x42, 0xF3], 8);
    ebml.elS([0x42, 0x82], 'webm');
    ebml.elU([0x42, 0x87], 2); ebml.elU([0x42, 0x85], 2);
    head.el([0x1A, 0x45, 0xDF, 0xA3], ebml);

    head.id([0x18, 0x53, 0x80, 0x67]);
    head.raw(new Uint8Array([0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF]));

    const info = new Bytes(96);
    info.elU([0x2A, 0xD7, 0xB1], 1_000_000);
    info.elF([0x44, 0x89], Math.max(1, cfg.durationMs));
    info.elS([0x4D, 0x80], 'ReaganXS Studio');
    info.elS([0x57, 0x41], 'ReaganXS Studio');
    head.el([0x15, 0x49, 0xA9, 0x66], info);

    const tracks = new Bytes(320);
    const v = new Bytes(128);
    v.elU([0xD7], 1); v.elU([0x73, 0xC5], 1); v.elU([0x83], 1);
    v.elS([0x86], cfg.videoCodecId);
    v.elU([0x23, 0xE3, 0x83], Math.round(1e9 / cfg.fps));
    if (cfg.videoPrivate?.length) v.elB([0x63, 0xA2], cfg.videoPrivate);
    const vid = new Bytes(24);
    vid.elU([0xB0], cfg.width); vid.elU([0xBA], cfg.height);
    v.el([0xE0], vid);
    tracks.el([0xAE], v);

    if (cfg.audio) {
      const a = new Bytes(160);
      a.elU([0xD7], 2); a.elU([0x73, 0xC5], 2); a.elU([0x83], 2);
      a.elS([0x86], 'A_OPUS');
      a.elB([0x63, 0xA2], cfg.audio.head);
      a.elU([0x56, 0xAA], cfg.audio.codecDelayNs);
      a.elU([0x56, 0xBB], 80_000_000);
      const aud = new Bytes(24);
      aud.elF([0xB5], 48000); aud.elU([0x9F], 2);
      a.el([0xE1], aud);
      tracks.el([0xAE], a);
    }
    head.el([0x16, 0x54, 0xAE, 0x6B], tracks);
    this.parts.push(head.take());
  }

  private flush() {
    if (!this.cluster) return;
    const wrapped = new Bytes(this.cluster.len + 12);
    wrapped.el([0x1F, 0x43, 0xB6, 0x75], this.cluster);
    this.parts.push(wrapped.take());
    this.cluster = null;
  }
  private open(ms: number) {
    this.flush();
    this.cluster = new Bytes(1 << 18);
    this.clusterMs = Math.max(0, Math.round(ms));
    this.cluster.elU([0xE7], this.clusterMs);
  }
  add(track: number, data: Uint8Array, us: number, key: boolean) {
    const ms = Math.round(us / 1000);
    if (!this.cluster || (track === 1 && key) || ms - this.clusterMs > 1000) this.open(ms);
    let rel = ms - this.clusterMs;
    if (rel < -32000 || rel > 32000) { this.open(ms); rel = 0; }
    const b = new Bytes(data.length + 8);
    b.vint(track); b.int16(rel); b.u8(key ? 0x80 : 0x00); b.raw(data);
    this.cluster!.el([0xA3], b);
  }
  finish() {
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

async function validateWebM(blob: Blob, w: number, expectDur: number) {
  if (blob.size < 4096) return false;
  const url = URL.createObjectURL(blob);
  const v = document.createElement('video');
  v.preload = 'metadata'; v.muted = true;
  const ok = await new Promise<boolean>((res) => {
    const t = window.setTimeout(() => res(false), 9000);
    v.onloadedmetadata = () => {
      window.clearTimeout(t);
      const d = v.duration;
      const durOk = !isFinite(d) || (d > expectDur * 0.6 && d < expectDur * 1.6);
      res(v.videoWidth === w && durOk);
    };
    v.onerror = () => { window.clearTimeout(t); res(false); };
    v.src = url;
  });
  v.removeAttribute('src'); v.load();
  URL.revokeObjectURL(url);
  return ok;
}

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
  x.strokeStyle = 'rgba(249,115,22,.55)'; x.lineWidth = 2;
  x.strokeRect(1, 1, S - 2, S - 2);
  return canvasToBlob(c, 'image/png', 1);
}

/* ── icons ───────────────────────────────────────────────────────────────── */

type IconProps = { size?: number; className?: string };
const svg = (path: React.ReactNode) =>
  function Icon({ size = 16, className = '' }: IconProps) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"
        className={className} aria-hidden="true">{path}</svg>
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
const IcoClock = svg(<><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>);
const IcoLayers = svg(<><path d="m12 3 8.5 4.5L12 12 3.5 7.5Z" /><path d="m3.5 12 8.5 4.5L20.5 12" /><path d="m3.5 16.5 8.5 4.5 8.5-4.5" /></>);
const IcoSoon = svg(<><circle cx="12" cy="12" r="8.5" /><path d="M12 8v4l2.5 1.5" /><path d="M4.5 4.5 19.5 19.5" /></>);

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
        for (let x = 0; x <= w; x += 7) {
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

function Meter({ value, accent, label, muted }: { value: number; accent: string; label: string; muted?: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-12 shrink-0 text-[9.5px] uppercase tracking-wider text-[#8d7566]">{label}</span>
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[.06]">
        <div className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${clamp(value, 0, 100)}%`, background: muted ? '#5c4b41' : accent }} />
      </div>
      <span className="w-6 shrink-0 text-right font-mono text-[9.5px] text-[#c9b3a3]">{Math.round(value)}</span>
    </div>
  );
}

/* ── lock screen ─────────────────────────────────────────────────────────── */

function LockScreen({ onSession, sfx, muted, onMute, standalone, installReady, onInstall, caps, shaders }: {
  onSession: (s: Session) => void; sfx: Sfx; muted: boolean; onMute: () => void;
  standalone: boolean; installReady: boolean; onInstall: () => void;
  caps: { av1: string | null; vp9: string | null; webcodecs: boolean }; shaders: boolean;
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
        <Chip tone="lime"><IcoLayers size={10} /> GPU KERNELS</Chip>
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
                Three kernels.
                <br />
                <span className="bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] bg-clip-text text-transparent">No weights to download.</span>
              </h1>
              <p className="max-w-lg text-[15px] leading-relaxed text-[#c9b3a3]">
                Restoration runs on <strong className="text-[#f7ece4]">EWA-Jinc</strong>,{' '}
                <strong className="text-[#f7ece4]">EWA-Robidoux</strong> and{' '}
                <strong className="text-[#f7ece4]">FSR 1.0</strong> — real WebGL2 shaders compiled
                in this page, dispatched identically in preview and export. Real-ESRGAN and
                Real-CUGAN hold the two neural slots until weights ship. AV1 first, VP9 fallback,
                Opus audio. Nothing is uploaded.
              </p>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {[
                { i: <IcoLayers size={15} />, t: shaders ? 'Kernels compiled' : 'Canvas fallback', d: shaders ? 'Jinc · Robidoux · EASU + RCAS on WebGL2' : 'WebGL2 unavailable — high-quality resample used' },
                { i: <IcoClock size={15} />, t: 'No duplicated frames', d: 'Offline render · exact 1/fps timestamps' },
                { i: <IcoChip size={15} />, t: caps.webcodecs ? 'WebCodecs ready' : 'Recorder fallback', d: caps.av1 ? `AV1 · ${caps.av1}` : caps.vp9 ? 'VP9 ready' : 'No encoder in this browser' },
                { i: <IcoSoon size={15} />, t: 'Two neural slots', d: 'Real-ESRGAN and Real-CUGAN reserved' },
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
                Demo has the same kernels and the same unrestricted pipeline. No account, no upload.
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
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [trimIn, setTrimIn] = useState(0);
  const [trimOut, setTrimOut] = useState(0);
  const [renderFps, setRenderFps] = useState(0);
  const [frameMs, setFrameMs] = useState(0);
  const [liveShader, setLiveShader] = useState<string | null>(null);
  const [slotNote, setSlotNote] = useState<EngineId | null>(null);

  const [caps, setCaps] = useState({ av1: null as string | null, vp9: null as string | null, webcodecs: false });
  const [gpuShaders, setGpuShaders] = useState(false);

  const [job, setJob] = useState<Job>({
    status: 'idle', phase: '', stage: '', progress: 0, elapsed: 0, error: null, notice: null,
    shaderUsed: null, shaderExact: false, codecUsed: null, pathUsed: null,
    outW: 0, outH: 0, outBytes: 0, url: null, kind: null, mime: null,
    frames: 0, totalFrames: 0, renderFps: 0,
  });

  const [hw, setHw] = useState({ cores: 4, memory: 8, gpu: 'Detecting…', webgpu: false });
  const [clock, setClock] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [holding, setHolding] = useState(false);

  const beforeRef = useRef<HTMLCanvasElement | null>(null);
  const afterRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);

  const jobTimer = useRef<number | null>(null);
  const renderToken = useRef(0);
  const resultUrlRef = useRef<string | null>(null);
  const srcUrlRef = useRef<string | null>(null);
  const abortRef = useRef(false);
  const splitDrag = useRef(false);
  const panDrag = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const scrubDrag = useRef<'play' | 'in' | 'out' | null>(null);
  const scratchRef = useRef<Scratch | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioSrcRef = useRef<MediaElementAudioSourceNode | null>(null);
  const audioGainRef = useRef<GainNode | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const liveRafRef = useRef<number | null>(null);

  const paramsRef = useRef(params);
  const sourceRef = useRef<Source | null>(source);
  const trimRef = useRef({ in: 0, out: 0 });
  const lastDrawRef = useRef({ t: -1, sig: '' });

  useEffect(() => { paramsRef.current = params; }, [params]);
  useEffect(() => { sourceRef.current = source; }, [source]);
  useEffect(() => { trimRef.current = { in: trimIn, out: trimOut }; }, [trimIn, trimOut]);

  const toast = useCallback((text: string, tone: 'ok' | 'warn' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4200);
  }, []);

  const patch = useCallback((p: Partial<Params>) => setParams((o) => ({ ...o, ...p })), []);
  const activeEngine = useMemo(() => engineSpec(params.shader), [params.shader]);

  /* boot */
  useEffect(() => {
    const st = readJSON(PARAMS_KEY, DEFAULT_PARAMS);
    const legacy = (st as unknown as { restoreMethod?: string }).restoreMethod;
    setParams({
      ...st,
      shader: isShaderId(st.shader) ? st.shader : isShaderId(legacy) ? legacy : DEFAULT_SHADER,
      codec: st.codec === 'vp9' ? 'vp9' : 'av1',
      exportMode: st.exportMode === 'live' ? 'live' : 'offline',
      qualityMode: (['speed', 'balanced', 'performance'] as QualityMode[]).includes(st.qualityMode) ? st.qualityMode : 'balanced',
      antiring: typeof st.antiring === 'number' ? clamp(st.antiring, 0, 100) : 80,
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
    setCaps({ ...rc, webcodecs: 'VideoEncoder' in window && 'VideoFrame' in window });
    setGpuShaders(shadersAvailable());

    let gpu = 'Software rasteriser';
    try {
      const c = document.createElement('canvas');
      const g2 = c.getContext('webgl2') || c.getContext('webgl');
      const glc = g2 as WebGLRenderingContext | null;
      if (glc) {
        const dbg = glc.getExtension('WEBGL_debug_renderer_info');
        const r = dbg ? glc.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : glc.getParameter(glc.RENDERER);
        if (typeof r === 'string' && r.trim()) gpu = r.replace(/ANGLE \(|\)$/g, '').slice(0, 46);
        glc.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch { /* fallback */ }
    setHw({
      cores: navigator.hardwareConcurrency || 4,
      memory: (navigator as unknown as { deviceMemory?: number }).deviceMemory || 8,
      gpu, webgpu: 'gpu' in navigator,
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

    const v = document.createElement('video');
    v.playsInline = true; v.preload = 'auto';
    hiddenVideoRef.current = v;

    return () => {
      window.clearInterval(iv);
      window.removeEventListener('beforeinstallprompt', onBip);
      mq.removeEventListener?.('change', onMq);
      wq.removeEventListener?.('change', onW);
      if (jobTimer.current) window.clearInterval(jobTimer.current);
      if (liveRafRef.current) cancelAnimationFrame(liveRafRef.current);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      if (srcUrlRef.current) URL.revokeObjectURL(srcUrlRef.current);
      try { recorderRef.current?.stop(); } catch { /* ignore */ }
      audioCtxRef.current?.close().catch(() => undefined);
      v.pause(); v.removeAttribute('src'); v.load();
      disposeShaders();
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

  const ensureAudioGraph = useCallback(() => {
    const v = hiddenVideoRef.current; if (!v) return null;
    try {
      if (!audioCtxRef.current) {
        const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!C) return null;
        audioCtxRef.current = new C();
      }
      const ctx = audioCtxRef.current;
      if (!audioSrcRef.current) {
        audioSrcRef.current = ctx.createMediaElementSource(v);
        audioGainRef.current = ctx.createGain();
        audioSrcRef.current.connect(audioGainRef.current);
        audioGainRef.current.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') void ctx.resume();
      return ctx;
    } catch { return null; }
  }, []);

  useEffect(() => {
    if (audioGainRef.current) audioGainRef.current.gain.value = params.monitor ? 1 : 0;
  }, [params.monitor, source]);

  const teardownSource = useCallback(() => {
    sourceRef.current?.bitmap?.close();
    if (srcUrlRef.current) { URL.revokeObjectURL(srcUrlRef.current); srcUrlRef.current = null; }
    const v = hiddenVideoRef.current;
    if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    setPlaying(false);
  }, []);

  const loadFile = useCallback(async (f: File) => {
    const n = f.name.toLowerCase();
    const isImage = f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif|bmp|tiff?)$/.test(n);
    const isVideo = !isImage && (f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v|avi|ts)$/.test(n));
    if (!isImage && !isVideo) { toast('Unsupported file. Drop a video or an image.', 'warn'); sfx.fail(); return; }
    if (f.size > LARGE_ADVISORY_BYTES) toast('Very large file — processing stays local but may take a while.', 'info');

    abortRef.current = true;
    try { recorderRef.current?.stop(); } catch { /* ignore */ }
    teardownSource();
    scratchRef.current = null;
    if (resultUrlRef.current) { URL.revokeObjectURL(resultUrlRef.current); resultUrlRef.current = null; }
    setJob({
      status: 'idle', phase: '', stage: '', progress: 0, elapsed: 0, error: null, notice: null,
      shaderUsed: null, shaderExact: false, codecUsed: null, pathUsed: null,
      outW: 0, outH: 0, outBytes: 0, url: null, kind: null, mime: null,
      frames: 0, totalFrames: 0, renderFps: 0,
    });

    const url = URL.createObjectURL(f);
    srcUrlRef.current = url;

    if (isImage) {
      try {
        const cap = Math.max(paramsRef.current.maxSide, 2048);
        let bmp: ImageBitmap;
        const probe = await createImageBitmap(f);
        const s = Math.min(1, cap / Math.max(probe.width, probe.height));
        if (s < 1) {
          const ow = probe.width, oh = probe.height;
          probe.close();
          try {
            bmp = await createImageBitmap(f, {
              resizeWidth: even(ow * s), resizeHeight: even(oh * s), resizeQuality: 'high',
            });
          } catch { bmp = await createImageBitmap(f); }
        } else bmp = probe;
        setSource({ kind: 'image', file: f, url, width: bmp.width, height: bmp.height, duration: 0, bitmap: bmp });
        setTime(0); setTrimIn(0); setTrimOut(0);
        setView((v) => ({ ...v, zoom: 1, panX: 0, panY: 0, split: 50 }));
        sfx.open();
        toast(`Loaded ${f.name} · ${bmp.width}×${bmp.height} · ${formatBytes(f.size)}`, 'ok');
        if (!wide) setPane('stage');
      } catch { toast('Could not decode that image.', 'warn'); sfx.fail(); }
      return;
    }

    const v = hiddenVideoRef.current; if (!v) return;
    const ok = await new Promise<boolean>((resolve) => {
      const done = (good: boolean) => {
        v.onloadedmetadata = null; v.onerror = null;
        window.clearTimeout(timer); resolve(good);
      };
      const timer = window.setTimeout(() => done(false), 25000);
      v.onloadedmetadata = () => done(true);
      v.onerror = () => done(false);
      v.src = url; v.load();
    });
    if (!ok || !v.videoWidth) {
      toast('This browser cannot decode that clip. HEVC is unsupported in Chromium — try H.264 MP4 or WebM.', 'warn');
      sfx.fail(); URL.revokeObjectURL(url); srcUrlRef.current = null; return;
    }
    const duration = isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    setSource({ kind: 'video', file: f, url, width: v.videoWidth, height: v.videoHeight, duration, bitmap: null });
    setTime(0); setTrimIn(0); setTrimOut(duration);
    setView((vw) => ({ ...vw, zoom: 1, panX: 0, panY: 0, split: 50 }));
    lastDrawRef.current = { t: -1, sig: '' };
    try { v.currentTime = 0; } catch { /* ignore */ }
    ensureAudioGraph();
    sfx.open();
    toast(`Loaded ${f.name} · ${v.videoWidth}×${v.videoHeight} · ${formatTime(duration)}`, 'ok');
    if (!wide) setPane('stage');
  }, [sfx, toast, wide, teardownSource, ensureAudioGraph]);

  const loadChart = useCallback(async () => {
    const blob = await makeTestChart();
    await loadFile(new File([blob], 'reaganxs-test-chart.png', { type: 'image/png' }));
  }, [loadFile]);

  const previewDims = useCallback((src: Source) => {
    const t = targetDims(src, paramsRef.current);
    const s = Math.min(1, 1240 / Math.max(t.w, t.h));
    return { w: Math.max(2, Math.round(t.w * s)), h: Math.max(2, Math.round(t.h * s)) };
  }, []);

  /* preview — same dispatch as export */
  useEffect(() => {
    if (!source) return;
    let raf = 0, frames = 0, mark = performance.now(), acc = 0;
    const sig = () => {
      const p = paramsRef.current;
      return [p.shader, p.doRestore, p.antiring, p.denoise, p.deband, p.contrast,
        p.saturation, p.sharpen, p.grain, p.scale, p.resolution, p.maxSide].join('|');
    };

    const still = () => {
      const b = beforeRef.current, a = afterRef.current;
      if (!b || !a || !source.bitmap) return;
      const { w, h } = previewDims(source);
      b.width = w; b.height = h; a.width = w; a.height = h;
      const bc = b.getContext('2d');
      const ac = a.getContext('2d', { willReadFrequently: true });
      if (!bc || !ac) return;
      drawScaled(bc, source.bitmap, source.width, source.height, w, h);
      scratchRef.current = ensureScratch(scratchRef.current, w * h * 4);
      const r = renderProcessed(ac, source.bitmap, source.width, source.height, w, h,
        paramsRef.current, scratchRef.current, 0);
      setLiveShader(r.shader ? engineSpec(r.shader).name : null);
    };

    const vid = () => {
      const v = hiddenVideoRef.current, b = beforeRef.current, a = afterRef.current;
      if (!v || !b || !a || v.readyState < 2) return;
      const t = v.currentTime, s = sig();
      if (Math.abs(t - lastDrawRef.current.t) < 0.001 && s === lastDrawRef.current.sig) return;
      lastDrawRef.current = { t, sig: s };
      const { w, h } = previewDims(source);
      if (b.width !== w) { b.width = w; b.height = h; }
      if (a.width !== w) { a.width = w; a.height = h; }
      const bc = b.getContext('2d');
      const ac = a.getContext('2d', { willReadFrequently: true });
      if (!bc || !ac) return;
      const t0 = performance.now();
      bc.drawImage(v, 0, 0, w, h);
      scratchRef.current = ensureScratch(scratchRef.current, w * h * 4);
      const r = renderProcessed(ac, v, source.width, source.height, w, h,
        paramsRef.current, scratchRef.current, Math.floor(t * 60));
      setLiveShader(r.shader ? engineSpec(r.shader).name : null);
      acc += performance.now() - t0;
      frames++;
    };

    if (source.kind === 'image') {
      const token = ++renderToken.current;
      const h = window.setTimeout(() => { if (token === renderToken.current) still(); }, 70);
      return () => window.clearTimeout(h);
    }

    const loop = () => {
      vid();
      const v = hiddenVideoRef.current;
      if (v && !v.paused && !v.ended) {
        setTime(v.currentTime);
        const out = trimRef.current.out;
        if (out > 0 && v.currentTime >= out) { v.pause(); setPlaying(false); }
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
  }, [source, params, previewDims]);

  /* transport */
  const seekTo = useCallback((t: number) => {
    const src = sourceRef.current, v = hiddenVideoRef.current;
    if (!src || src.kind !== 'video' || !v) return;
    const c = clamp(t, 0, src.duration || 0);
    try { v.currentTime = c; } catch { /* ignore */ }
    setTime(c); lastDrawRef.current.t = -1;
  }, []);

  const togglePlay = useCallback(() => {
    const src = sourceRef.current, v = hiddenVideoRef.current;
    if (!src || src.kind !== 'video' || !v) return;
    if (v.paused) {
      if (trimRef.current.out > 0 && v.currentTime >= trimRef.current.out - 0.05) {
        try { v.currentTime = trimRef.current.in; } catch { /* ignore */ }
      }
      v.playbackRate = paramsRef.current.speed;
      ensureAudioGraph();
      void v.play().then(() => { setPlaying(true); sfx.tick(); }).catch(() => {
        toast('Playback blocked — click the stage once, then press play.', 'warn');
      });
    } else { v.pause(); setPlaying(false); sfx.tick(); }
  }, [ensureAudioGraph, sfx, toast]);

  const stepFrame = useCallback((dir: 1 | -1) => {
    const src = sourceRef.current, v = hiddenVideoRef.current;
    if (!src || src.kind !== 'video' || !v) return;
    v.pause(); setPlaying(false);
    seekTo(v.currentTime + dir / (paramsRef.current.fps || 30));
    sfx.tick();
  }, [seekTo, sfx]);

  useEffect(() => { const v = hiddenVideoRef.current; if (v) v.playbackRate = params.speed; }, [params.speed]);

  const seekExact = useCallback((v: HTMLVideoElement, t: number) => new Promise<void>((resolve) => {
    let done = false;
    const finish = () => { if (done) return; done = true; v.removeEventListener('seeked', finish); resolve(); };
    v.addEventListener('seeked', finish);
    try { v.currentTime = t; } catch { finish(); return; }
    window.setTimeout(finish, 1200);
  }), []);

  /* OFFLINE export */
  const runOffline = useCallback(async (
    src: Source, v: HTMLVideoElement, p: Params,
    inPt: number, outPt: number, w: number, h: number, bps: number,
    wc: { codec: string; codecKind: VideoCodec }, started: number
  ): Promise<{ blob: Blob; frames: number; codec: VideoCodec; notice: string | null; shader: string | null; exact: boolean } | null> => {
    const span = outPt - inPt;
    const outDur = span / p.speed;
    const total = Math.max(1, Math.round(outDur * p.fps));
    const frameUs = Math.round(1e6 / p.fps);

    const canvas = workCanvasRef.current ?? document.createElement('canvas');
    workCanvasRef.current = canvas;
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
    if (!ctx) return null;
    const scratch = ensureScratch(scratchRef.current, w * h * 4);
    scratchRef.current = scratch;

    const VE = (window as unknown as {
      VideoEncoder: new (init: unknown) => {
        configure: (c: unknown) => void; encode: (f: unknown, o?: unknown) => void;
        flush: () => Promise<void>; close: () => void; readonly encodeQueueSize: number;
        addEventListener: (t: string, cb: () => void, o?: unknown) => void;
      };
    }).VideoEncoder;
    const VF = (window as unknown as { VideoFrame: new (s: CanvasImageSource, i: unknown) => { close: () => void } }).VideoFrame;

    type Chunk = { data: Uint8Array; us: number; key: boolean; track: number };
    const chunks: Chunk[] = [];
    let videoPrivate: Uint8Array | null = null;
    let encError: string | null = null;

    const encoder = new VE({
      output: (chunk: { byteLength: number; timestamp: number; type: string; copyTo: (b: Uint8Array) => void }, meta?: { decoderConfig?: { description?: unknown } }) => {
        const buf = new Uint8Array(chunk.byteLength);
        chunk.copyTo(buf);
        chunks.push({ data: buf, us: chunk.timestamp, key: chunk.type === 'key', track: 1 });
        if (!videoPrivate) videoPrivate = descBytes(meta?.decoderConfig?.description);
      },
      error: (e: unknown) => { encError = e instanceof Error ? e.message : 'VideoEncoder error'; },
    });
    encoder.configure({
      codec: wc.codec, width: w, height: h, bitrate: bps, framerate: p.fps,
      latencyMode: 'quality', hardwareAcceleration: 'no-preference',
    });

    setJob((j) => ({ ...j, phase: 'render', totalFrames: total, codecUsed: wc.codecKind, pathUsed: 'offline' }));

    let audioHead: Uint8Array | null = null;
    const audioDelayNs = Math.round((312 / 48000) * 1e9);
    let audioNote: string | null = null;
    const AE = (window as unknown as {
      AudioEncoder?: new (init: unknown) => {
        configure: (c: unknown) => void; encode: (d: unknown) => void;
        flush: () => Promise<void>; close: () => void;
      };
    }).AudioEncoder;
    const AD = (window as unknown as { AudioData?: new (init: unknown) => { close: () => void } }).AudioData;

    if (p.audio && AE && AD && src.file.size <= audioDecodeBudget()) {
      try {
        setJob((j) => ({ ...j, stage: 'audio', progress: 3 }));
        const raw = await src.file.arrayBuffer();
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const probe = new AC();
        const decoded = await probe.decodeAudioData(raw.slice(0));
        await probe.close();
        const startS = clamp(inPt, 0, decoded.duration);
        const endS = clamp(outPt, startS + 0.05, decoded.duration);
        const outLen = Math.max(1, Math.ceil(((endS - startS) / p.speed) * 48000));
        const off = new OfflineAudioContext(2, outLen, 48000);
        const bs = off.createBufferSource();
        bs.buffer = decoded; bs.playbackRate.value = p.speed;
        bs.connect(off.destination);
        bs.start(0, startS, endS - startS);
        const rendered = await off.startRendering();

        const aenc = new AE({
          output: (chunk: { byteLength: number; timestamp: number; copyTo: (b: Uint8Array) => void }, meta?: { decoderConfig?: { description?: unknown } }) => {
            const buf = new Uint8Array(chunk.byteLength);
            chunk.copyTo(buf);
            chunks.push({ data: buf, us: chunk.timestamp, key: true, track: 2 });
            if (!audioHead) audioHead = descBytes(meta?.decoderConfig?.description);
          },
          error: () => { audioNote = 'Audio encode failed — exported video only.'; },
        });
        aenc.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: 96_000 });

        const L = rendered.getChannelData(0);
        const R = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : L;
        const block = 960;
        for (let o = 0; o < rendered.length; o += block) {
          if (abortRef.current) break;
          const nFrames = Math.min(block, rendered.length - o);
          const planar = new Float32Array(nFrames * 2);
          planar.set(L.subarray(o, o + nFrames), 0);
          planar.set(R.subarray(o, o + nFrames), nFrames);
          const ad = new AD({
            format: 'f32-planar', sampleRate: 48000, numberOfFrames: nFrames,
            numberOfChannels: 2, timestamp: Math.round((o / 48000) * 1e6), data: planar,
          });
          aenc.encode(ad); ad.close();
        }
        await aenc.flush(); aenc.close();
        if (!audioHead) audioHead = opusHead(2, 312, 48000);
      } catch {
        audioNote = 'Source audio could not be decoded offline — exported video only.';
        audioHead = null;
      }
    } else if (p.audio) {
      audioNote = !AE || !AD
        ? 'AudioEncoder unavailable in this browser — exported video only.'
        : 'Source too large for offline audio decode — exported video only.';
    }

    const keyEvery = Math.max(1, Math.round(p.fps * 2));
    let made = 0;
    let lastShader: ShaderId | null = null;
    let shaderExact = false;

    for (let i = 0; i < total; i++) {
      if (abortRef.current || encError) break;
      const srcT = clamp(inPt + (i / p.fps) * p.speed, inPt, Math.max(inPt, outPt - 0.001));
      await seekExact(v, srcT);
      const r = renderProcessed(ctx, v, src.width, src.height, w, h, p, scratch, i);
      lastShader = r.shader; shaderExact = r.exact;

      const frame = new VF(canvas, { timestamp: i * frameUs, duration: frameUs });
      encoder.encode(frame, { keyFrame: i % keyEvery === 0 });
      frame.close();
      made++;

      if (encoder.encodeQueueSize > 6) {
        await new Promise<void>((r) => {
          let settled = false;
          const done = () => { if (!settled) { settled = true; r(); } };
          try { encoder.addEventListener('dequeue', done, { once: true }); } catch { /* ignore */ }
          window.setTimeout(done, 60);
        });
      }
      if (i % 3 === 0 || i === total - 1) {
        setJob((j) => ({
          ...j, stage: lastShader ? 'shader' : 'render', frames: made,
          progress: Math.round(6 + (made / total) * 76),
          renderFps: made / Math.max(0.001, (performance.now() - started) / 1000),
          shaderUsed: lastShader ? engineSpec(lastShader).name : null,
          shaderExact,
        }));
        await new Promise<void>((r) => window.setTimeout(r, 0));
      }
    }

    if (encError) { try { encoder.close(); } catch { /* ignore */ } throw new Error(encError); }
    if (abortRef.current) { try { encoder.close(); } catch { /* ignore */ } throw new Error('cancelled'); }

    setJob((j) => ({ ...j, stage: 'encode', progress: 86 }));
    await encoder.flush();
    encoder.close();
    if (!chunks.some((c) => c.track === 1)) return null;

    setJob((j) => ({ ...j, stage: 'mux', progress: 92 }));
    chunks.sort((a, b) => a.us - b.us || a.track - b.track);
    const mux = new WebMMuxer({
      videoCodecId: wc.codecKind === 'av1' ? 'V_AV1' : 'V_VP9',
      videoPrivate, width: w, height: h, fps: p.fps, durationMs: outDur * 1000,
      audio: audioHead ? { head: audioHead, codecDelayNs: audioDelayNs } : null,
    });
    for (const c of chunks) mux.add(c.track, c.data, c.us, c.key);
    const blob = mux.finish();

    setJob((j) => ({ ...j, stage: 'verify', progress: 96 }));
    if (!(await validateWebM(blob, w, outDur))) return null;

    const notes: string[] = [];
    if (p.codec === 'av1' && wc.codecKind === 'vp9') notes.push('AV1 encoder unavailable — used VP9. VP8 and H.264 are never used.');
    if (audioNote) notes.push(audioNote);
    if (lastShader) notes.push(`${engineSpec(lastShader).name} ran on GPU for all ${made} frames.`);
    else if (p.doRestore) notes.push('WebGL2 unavailable — high-quality canvas resample used instead of the GPU kernel.');
    notes.push(`Frame-exact: ${made} frames at ${p.fps} fps. Render ran at ${(made / Math.max(0.001, (performance.now() - started) / 1000)).toFixed(1)} fps; playback timing is independent of render speed.`);
    if (p.optimize && blob.size > src.file.size) notes.push(`Output exceeds source (${formatBytes(blob.size)} vs ${formatBytes(src.file.size)}). Use Target size or lower the bitrate.`);

    return {
      blob, frames: made, codec: wc.codecKind, notice: notes.join(' '),
      shader: lastShader ? engineSpec(lastShader).name : null, exact: shaderExact,
    };
  }, [seekExact]);

  /* LIVE fallback */
  const runLive = useCallback(async (
    src: Source, v: HTMLVideoElement, p: Params,
    inPt: number, outPt: number, w: number, h: number, bps: number
  ): Promise<{ blob: Blob; frames: number; codec: VideoCodec; mime: string; notice: string | null; shader: string | null; exact: boolean }> => {
    let picked = probeRecorder(p.codec, p.audio);
    let audioDropped = false;
    if (!picked && p.audio) { picked = probeRecorder(p.codec, false); audioDropped = !!picked; }
    if (!picked) throw new Error('No AV1 or VP9 encoder in this browser. Studio never falls back to VP8 or H.264.');

    const span = outPt - inPt;
    const canvas = workCanvasRef.current ?? document.createElement('canvas');
    workCanvasRef.current = canvas;
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
    if (!ctx) throw new Error('Canvas unavailable.');
    const scratch = ensureScratch(scratchRef.current, w * h * 4);
    scratchRef.current = scratch;

    let audioTracks: MediaStreamTrack[] = [];
    let dest: MediaStreamAudioDestinationNode | null = null;
    const actx = ensureAudioGraph();
    if (p.audio && !audioDropped && actx && audioSrcRef.current) {
      try {
        dest = actx.createMediaStreamDestination();
        audioSrcRef.current.connect(dest);
        audioTracks = dest.stream.getAudioTracks();
      } catch { audioTracks = []; }
    }
    const stream = canvas.captureStream(p.fps);
    audioTracks.forEach((t) => stream.addTrack(t));

    const rec = new MediaRecorder(stream, {
      mimeType: picked.mime, videoBitsPerSecond: bps, audioBitsPerSecond: 96_000,
    });
    recorderRef.current = rec;
    const codecUsed = picked.codec;
    const parts: Blob[] = [];
    rec.ondataavailable = (e) => { if (e.data?.size) parts.push(e.data); };
    const finished = new Promise<Blob>((res, rej) => {
      rec.onstop = () => res(new Blob(parts, { type: picked!.mime }));
      rec.onerror = () => rej(new Error('Recorder error'));
    });

    await seekExact(v, inPt);
    let lastShader: ShaderId | null = null;
    let shaderExact = false;
    {
      const r = renderProcessed(ctx, v, src.width, src.height, w, h, p, scratch, 0);
      lastShader = r.shader; shaderExact = r.exact;
    }

    let made = 0, mark = 0;
    rec.start(1000);
    v.playbackRate = p.speed;
    await v.play();
    setPlaying(true);

    const cleanup = () => {
      if (dest && audioSrcRef.current) { try { audioSrcRef.current.disconnect(dest); } catch { /* ignore */ } }
      stream.getTracks().forEach((t) => { if (t.kind === 'video') t.stop(); });
    };

    const tick = () => {
      if (abortRef.current) { try { rec.stop(); } catch { /* ignore */ } v.pause(); setPlaying(false); return; }
      try {
        const r = renderProcessed(ctx, v, src.width, src.height, w, h, paramsRef.current, scratch, made);
        lastShader = r.shader; shaderExact = r.exact;
        made++;
      } catch { /* keep last frame */ }
      setTime(v.currentTime);
      const now = performance.now();
      if (now - mark > 200) {
        mark = now;
        const ratio = clamp((v.currentTime - inPt) / span, 0, 1);
        setJob((j) => ({
          ...j, stage: lastShader ? 'shader' : 'capture', frames: made,
          progress: Math.round(6 + ratio * 88),
          shaderUsed: lastShader ? engineSpec(lastShader).name : null, shaderExact,
        }));
      }
      if (v.ended || v.currentTime >= outPt - 0.005) {
        v.pause(); setPlaying(false);
        setJob((j) => ({ ...j, stage: 'encode', progress: 95 }));
        window.setTimeout(() => { try { rec.stop(); } catch { /* ignore */ } }, 200);
        return;
      }
      liveRafRef.current = requestAnimationFrame(tick);
    };
    liveRafRef.current = requestAnimationFrame(tick);

    try {
      const blob = await finished;
      cleanup();
      if (liveRafRef.current) cancelAnimationFrame(liveRafRef.current);
      v.pause(); setPlaying(false);
      if (abortRef.current) throw new Error('cancelled');
      const notes: string[] = [];
      const achieved = made / Math.max(0.001, span / p.speed);
      if (achieved < p.fps * 0.85) {
        notes.push(`Live capture produced ${achieved.toFixed(1)} unique fps against a ${p.fps} fps target, so some frames repeat. Switch Export path to Offline for frame-exact smoothness.`);
      }
      if (lastShader) notes.push(`${engineSpec(lastShader).name} ran on GPU during capture.`);
      else if (p.doRestore) notes.push('WebGL2 unavailable — canvas resample used during capture.');
      if (audioDropped || (p.audio && !audioTracks.length)) notes.push('Exported without audio.');
      if (p.optimize && blob.size > src.file.size) notes.push('Output exceeds source — lower the bitrate or use Target size.');
      return {
        blob, frames: made, codec: codecUsed, mime: picked.mime,
        notice: notes.length ? notes.join(' ') : null,
        shader: lastShader ? engineSpec(lastShader).name : null, exact: shaderExact,
      };
    } finally {
      cleanup();
      recorderRef.current = null;
    }
  }, [ensureAudioGraph, seekExact]);

  /* video orchestrator */
  const runVideo = useCallback(async () => {
    const src = sourceRef.current, v = hiddenVideoRef.current;
    if (!src || src.kind !== 'video' || !v || job.status === 'running') return;
    const p = paramsRef.current;
    const inPt = clamp(trimRef.current.in, 0, src.duration);
    const outPt = clamp(trimRef.current.out || src.duration, inPt + 0.1, src.duration);
    const span = outPt - inPt;
    if (span < 0.1) { toast('Trim range is too short — set at least 0.1s.', 'warn'); sfx.fail(); return; }

    abortRef.current = false;
    v.pause(); setPlaying(false);
    const started = performance.now();
    const { w, h } = targetDims(src, p);
    const bps = effectiveBitrate(p, span);

    if (jobTimer.current) window.clearInterval(jobTimer.current);
    jobTimer.current = window.setInterval(() => {
      setJob((j) => (j.status === 'running' ? { ...j, elapsed: performance.now() - started } : j));
    }, 80);

    setJob({
      status: 'running', phase: 'prepare', stage: 'probe', progress: 2, elapsed: 0,
      error: null, notice: null, shaderUsed: null, shaderExact: false,
      codecUsed: null, pathUsed: null,
      outW: w, outH: h, outBytes: 0, url: null, kind: 'video', mime: null,
      frames: 0, totalFrames: 0, renderFps: 0,
    });
    sfx.select();

    let result: {
      blob: Blob; frames: number; codec: VideoCodec; mime: string;
      notice: string | null; path: ExportMode; shader: string | null; exact: boolean;
    } | null = null;
    let fallbackNote: string | null = null;

    try {
      if (p.exportMode === 'offline') {
        const wc = await probeWebCodecs(p.codec, w, h, p.fps, bps);
        if (wc) {
          try {
            const off = await runOffline(src, v, p, inPt, outPt, w, h, bps, wc, started);
            if (off) {
              result = {
                blob: off.blob, frames: off.frames, codec: off.codec, mime: 'video/webm',
                notice: off.notice, path: 'offline', shader: off.shader, exact: off.exact,
              };
            } else fallbackNote = 'Offline mux failed its decode check — fell back to live capture.';
          } catch (e) {
            if (e instanceof Error && e.message === 'cancelled') throw e;
            fallbackNote = `Offline encode failed (${e instanceof Error ? e.message : 'unknown'}) — fell back to live capture.`;
          }
        } else fallbackNote = 'WebCodecs unavailable for this codec/resolution — using live capture.';
      }

      if (!result) {
        if (abortRef.current) throw new Error('cancelled');
        setJob((j) => ({ ...j, phase: 'live', stage: 'capture', progress: 5, pathUsed: 'live', frames: 0 }));
        const live = await runLive(src, v, p, inPt, outPt, w, h, bps);
        result = { ...live, path: 'live' };
        if (fallbackNote) result.notice = `${fallbackNote} ${live.notice ?? ''}`.trim();
      }

      if (abortRef.current) throw new Error('cancelled');
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      const url = URL.createObjectURL(result.blob);
      resultUrlRef.current = url;

      const tc = document.createElement('canvas');
      const ts = 120 / Math.max(w, h);
      tc.width = Math.max(1, Math.round(w * ts)); tc.height = Math.max(1, Math.round(h * ts));
      const wc2 = workCanvasRef.current;
      if (wc2) tc.getContext('2d')?.drawImage(wc2, 0, 0, tc.width, tc.height);

      setHistory((hh) => [{
        id: `${Date.now()}`, name: src.file.name, at: Date.now(),
        thumb: tc.toDataURL('image/jpeg', 0.6), params: { ...p },
        srcBytes: src.file.size, outBytes: result!.blob.size, w, h,
        kind: 'video' as MediaKind, shader: result!.shader,
        codec: result!.codec, path: result!.path, duration: span / p.speed,
      }, ...hh].slice(0, 12));

      if (jobTimer.current) window.clearInterval(jobTimer.current);
      setJob({
        status: 'done', phase: 'complete', stage: 'encode', progress: 100,
        elapsed: performance.now() - started, error: null, notice: result.notice,
        shaderUsed: result.shader, shaderExact: result.exact,
        codecUsed: result.codec, pathUsed: result.path,
        outW: w, outH: h, outBytes: result.blob.size, url, kind: 'video',
        mime: result.mime, frames: result.frames, totalFrames: result.frames,
        renderFps: result.frames / Math.max(0.001, (performance.now() - started) / 1000),
      });
      sfx.success();
      toast(`${result.path === 'offline' ? 'Frame-exact' : 'Live'} · ${result.codec.toUpperCase()} · ${result.frames} frames · ${formatBytes(result.blob.size)}`, 'ok');
    } catch (e) {
      if (jobTimer.current) window.clearInterval(jobTimer.current);
      if (liveRafRef.current) cancelAnimationFrame(liveRafRef.current);
      v.pause(); setPlaying(false);
      const cancelled = e instanceof Error && e.message === 'cancelled';
      setJob((j) => ({
        ...j, status: cancelled ? 'idle' : 'error', phase: '', stage: '', progress: 0,
        error: cancelled ? null : e instanceof Error ? e.message : 'Export failed',
      }));
      if (cancelled) toast('Export cancelled.', 'info');
      else { sfx.fail(); toast('Export failed — see the run panel.', 'warn'); }
    } finally {
      recorderRef.current = null;
    }
  }, [job.status, runOffline, runLive, sfx, toast]);

  /* still pipeline */
  const runImage = useCallback(async () => {
    const src = sourceRef.current;
    if (!src || src.kind !== 'image' || !src.bitmap || job.status === 'running') return;
    abortRef.current = false;
    const started = performance.now();
    if (jobTimer.current) window.clearInterval(jobTimer.current);
    jobTimer.current = window.setInterval(() => {
      setJob((j) => (j.status === 'running' ? { ...j, elapsed: performance.now() - started } : j));
    }, 80);
    const stage = (s: string, pr: number) => setJob((j) => ({ ...j, stage: s, progress: pr }));
    setJob({
      status: 'running', phase: 'still', stage: 'decode', progress: 4, elapsed: 0,
      error: null, notice: null, shaderUsed: null, shaderExact: false,
      codecUsed: null, pathUsed: null, outW: 0, outH: 0, outBytes: 0,
      url: null, kind: 'image', mime: null, frames: 1, totalFrames: 1, renderFps: 0,
    });
    sfx.select();
    const yieldF = () => new Promise<void>((r) => window.setTimeout(r, 0));

    try {
      await yieldF();
      const p = paramsRef.current;
      stage('shader', 40); await yieldF();

      const shrink = Math.min(1, p.maxSide / Math.max(src.width * p.scale, src.height * p.scale));
      const tw = even(src.width * p.scale * shrink), th = even(src.height * p.scale * shrink);
      const work = workCanvasRef.current ?? document.createElement('canvas');
      workCanvasRef.current = work;
      work.width = tw; work.height = th;
      const wctx = work.getContext('2d', { willReadFrequently: true });
      if (!wctx) throw new Error('Canvas context unavailable.');
      scratchRef.current = ensureScratch(scratchRef.current, tw * th * 4);

      const r = renderProcessed(wctx, src.bitmap, src.width, src.height, tw, th, p, scratchRef.current, 0);
      const notes: string[] = [];
      if (r.shader) notes.push(`${engineSpec(r.shader).name} ran on GPU.`);
      else if (p.doRestore) notes.push('WebGL2 unavailable — canvas resample used.');

      stage('encode', 90); await yieldF();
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

      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;

      const tc = document.createElement('canvas');
      const ts = 120 / Math.max(tw, th);
      tc.width = Math.max(1, Math.round(tw * ts)); tc.height = Math.max(1, Math.round(th * ts));
      tc.getContext('2d')?.drawImage(work, 0, 0, tc.width, tc.height);

      const shaderName = r.shader ? engineSpec(r.shader).name : null;
      setHistory((h) => [{
        id: `${Date.now()}`, name: src.file.name, at: Date.now(),
        thumb: tc.toDataURL('image/jpeg', 0.6), params: { ...p, quality: usedQ },
        srcBytes: src.file.size, outBytes: blob.size, w: tw, h: th,
        kind: 'image' as MediaKind, shader: shaderName, codec: null, path: null, duration: 0,
      }, ...h].slice(0, 12));

      if (jobTimer.current) window.clearInterval(jobTimer.current);
      setJob({
        status: 'done', phase: 'complete', stage: 'encode', progress: 100,
        elapsed: performance.now() - started, error: null,
        notice: notes.length ? notes.join(' ') : null,
        shaderUsed: shaderName, shaderExact: r.exact,
        codecUsed: null, pathUsed: null, outW: tw, outH: th, outBytes: blob.size,
        url, kind: 'image', mime, frames: 1, totalFrames: 1, renderFps: 0,
      });
      sfx.success(); toast(`Restored ${tw}×${th} · ${formatBytes(blob.size)}`, 'ok');
    } catch (e) {
      if (jobTimer.current) window.clearInterval(jobTimer.current);
      const cancelled = e instanceof Error && e.message === 'cancelled';
      setJob((j) => ({
        ...j, status: cancelled ? 'idle' : 'error', phase: '', stage: '', progress: 0,
        error: cancelled ? null : e instanceof Error ? e.message : 'Processing failed',
      }));
      if (cancelled) toast('Run cancelled.', 'info');
      else { sfx.fail(); toast('Processing failed — see the run panel.', 'warn'); }
    }
  }, [job.status, sfx, toast]);

  const runProcess = useCallback(() => {
    const s = sourceRef.current; if (!s) return;
    if (s.kind === 'video') void runVideo(); else void runImage();
  }, [runVideo, runImage]);

  const cancelRun = useCallback(() => {
    abortRef.current = true;
    const v = hiddenVideoRef.current;
    if (v) { v.pause(); setPlaying(false); }
    try { recorderRef.current?.stop(); } catch { /* ignore */ }
    if (liveRafRef.current) cancelAnimationFrame(liveRafRef.current);
  }, []);

  /* shader-driven frame grab from the playhead */
  const saveFrame = useCallback(async () => {
    const src = sourceRef.current, v = hiddenVideoRef.current;
    if (!src || src.kind !== 'video' || !v) return;
    v.pause(); setPlaying(false);
    const p = paramsRef.current;
    try {
      const scale = 2;
      const cap = Math.min(p.maxSide, 3840);
      const s = Math.min(1, cap / Math.max(src.width * scale, src.height * scale));
      const tw = even(src.width * scale * s), th = even(src.height * scale * s);
      const c = workCanvasRef.current ?? document.createElement('canvas');
      workCanvasRef.current = c;
      c.width = tw; c.height = th;
      const cx = c.getContext('2d', { willReadFrequently: true });
      if (!cx) throw new Error('Canvas unavailable.');
      scratchRef.current = ensureScratch(scratchRef.current, tw * th * 4);
      const r = renderProcessed(cx, v, src.width, src.height, tw, th, p, scratchRef.current, Math.floor(v.currentTime * 60));
      const blob = await canvasToBlob(c, 'image/png', 1);
      if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
      const url = URL.createObjectURL(blob);
      resultUrlRef.current = url;
      const name = r.shader ? engineSpec(r.shader).name : 'canvas resample';
      setJob((j) => ({
        ...j, status: 'done', phase: 'complete', kind: 'image', url, outBytes: blob.size,
        mime: 'image/png', outW: tw, outH: th, codecUsed: null, pathUsed: null,
        shaderUsed: r.shader ? name : null, shaderExact: r.exact,
        notice: `Frame at ${formatTime(v.currentTime)} restored with ${name} at ${tw}×${th}.`,
      }));
      sfx.success(); toast(`Frame saved · ${name} · ${tw}×${th}`, 'ok');
    } catch { sfx.fail(); toast('Frame grab failed.', 'warn'); }
  }, [sfx, toast]);

  const exportResult = useCallback(() => {
    if (!job.url) { toast('Run the pipeline first to produce an export.', 'warn'); return; }
    const src = sourceRef.current;
    const a = document.createElement('a');
    a.href = job.url;
    const base = (src?.file.name || 'media').replace(/\.[^.]+$/, '');
    a.download = job.kind === 'video'
      ? `${base}_rx_${job.codecUsed ?? 'av1'}_${job.pathUsed ?? 'live'}_${job.outW}x${job.outH}.webm`
      : `${base}_rx_${job.outW}x${job.outH}.${params.format === 'jpeg' ? 'jpg' : params.format}`;
    a.click();
    sfx.select(); toast('Export saved to your downloads.', 'ok');
  }, [job.url, job.kind, job.codecUsed, job.pathUsed, job.outW, job.outH, params.format, sfx, toast]);

  /* ffmpeg mirror */
  const ffmpegChain = useMemo(() => {
    const src = sourceRef.current;
    const dn = (params.denoise / 100) * 3;
    const parts: string[] = [];
    if (params.denoise > 0) parts.push(`hqdn3d=${dn.toFixed(2)}:${dn.toFixed(2)}:${(dn * 1.8).toFixed(2)}:${(dn * 1.8).toFixed(2)}`);
    if (params.deband > 0) parts.push(`gradfun=${(0.6 + (params.deband / 100) * 1.6).toFixed(2)}:8`);
    if (params.contrast !== 0 || params.saturation !== 0) {
      parts.push(`eq=contrast=${(1 + params.contrast / 100).toFixed(3)}:saturation=${(1 + params.saturation / 100).toFixed(3)}`);
    }
    const sharpenInChain = !(params.doRestore && params.shader === 'fsr');
    if (sharpenInChain && params.sharpen > 0) parts.push(`cas=${((params.sharpen / 100) * 0.8).toFixed(2)}`);
    if (params.grain > 0) parts.push(`noise=alls=${Math.round((params.grain / 100) * 14)}:allf=t`);

    const up = params.shader === 'robidoux' ? 'ewa_robidoux' : 'ewa_lanczos';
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
    return parts.filter(Boolean).join(',') || 'null';
  }, [params, source]);

  const ffmpegCommand = useMemo(() => {
    const src = sourceRef.current;
    if (src?.kind !== 'video') return `-vf "${ffmpegChain}"`;
    const trim = trimOut > trimIn ? `-ss ${trimIn.toFixed(2)} -to ${trimOut.toFixed(2)} ` : '';
    const audio = params.audio ? '-c:a libopus -b:a 96k -ac 2 -ar 48000' : '-an';
    const bps = effectiveBitrate(params, Math.max(0.1, trimOut - trimIn));
    const preset = params.qualityMode === 'speed' ? 10 : params.qualityMode === 'performance' ? 4 : 6;
    const video = params.codec === 'av1'
      ? `-c:v libsvtav1 -preset ${preset} -crf 30 -svtav1-params lp=4:tune=0 -b:v ${Math.round(bps / 1000)}k`
      : `-c:v libvpx-vp9 -crf 30 -b:v ${Math.round(bps / 1000)}k -row-mt 1 -deadline good -cpu-used 2`;
    return `ffmpeg ${trim}-i input.mp4 -vf "${ffmpegChain}" ${video} ${audio} output.webm`;
  }, [ffmpegChain, source, trimIn, trimOut, params]);

  const copyChain = useCallback(async () => {
    try { await navigator.clipboard.writeText(ffmpegCommand); sfx.select(); toast('FFmpeg command copied.', 'ok'); }
    catch { toast('Clipboard blocked — select the text manually.', 'warn'); }
  }, [ffmpegCommand, sfx, toast]);

  const randomize = useCallback(() => {
    const r = (a: number, b: number) => Math.round(a + Math.random() * (b - a));
    const pick = SHADERS[Math.floor(Math.random() * SHADERS.length)].id as ShaderId;
    patch({
      shader: pick, antiring: r(45, 95),
      denoise: r(6, 62), deband: r(4, 48), contrast: r(-8, 14),
      saturation: r(-12, 18), sharpen: r(14, 66), grain: Math.random() > 0.65 ? r(6, 28) : 0,
    });
    sfx.tick(); toast(`Randomised · ${engineSpec(pick).name}`, 'info');
  }, [patch, sfx, toast]);

  const resetParams = useCallback(() => {
    setParams((p) => ({
      ...DEFAULT_PARAMS, codec: p.codec, resolution: p.resolution,
      maxSide: p.maxSide, exportMode: p.exportMode, format: p.format,
    }));
    sfx.tick(); toast('Reset to defaults.', 'info');
  }, [sfx, toast]);

  const savePreset = useCallback(() => {
    const name = presetName.trim();
    if (!name) { toast('Give the preset a name first.', 'warn'); sfx.fail(); return; }
    const p = paramsRef.current;
    setUserPresets((u) => [{
      id: `${Date.now()}`, name,
      patch: {
        shader: p.shader, doRestore: p.doRestore, antiring: p.antiring,
        denoise: p.denoise, deband: p.deband, contrast: p.contrast, saturation: p.saturation,
        sharpen: p.sharpen, grain: p.grain, scale: p.scale, resolution: p.resolution,
        maxSide: p.maxSide, bitrate: p.bitrate, rateMode: p.rateMode, targetMB: p.targetMB,
        fps: p.fps, codec: p.codec, speed: p.speed, exportMode: p.exportMode,
        qualityMode: p.qualityMode,
      },
    }, ...u].slice(0, 16));
    setPresetName(''); setSavingPreset(false);
    sfx.success(); toast(`Preset saved · ${name}`, 'ok');
  }, [presetName, sfx, toast]);

  const signOut = useCallback(() => {
    cancelRun(); teardownSource();
    localStorage.removeItem(SESSION_KEY); localStorage.removeItem('token'); localStorage.removeItem('tier');
    setSession(null); setSource(null);
    sfx.select();
  }, [sfx, cancelRun, teardownSource]);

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

  /* shortcuts */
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
      else if (e.key === 'Escape') { if (helpOpen) setHelpOpen(false); else if (job.status === 'running') cancelRun(); }
      else if (!typing && e.key === ' ') { e.preventDefault(); if (isVid) togglePlay(); else setHolding(true); }
      else if (!typing && isVid && e.key === 'ArrowLeft') { e.preventDefault(); stepFrame(-1); }
      else if (!typing && isVid && e.key === 'ArrowRight') { e.preventDefault(); stepFrame(1); }
      else if (!typing && isVid && e.key.toLowerCase() === 'i') { setTrimIn(clamp(hiddenVideoRef.current?.currentTime ?? 0, 0, trimOut - 0.1)); sfx.tick(); }
      else if (!typing && isVid && e.key.toLowerCase() === 'o' && !mod) { setTrimOut(clamp(hiddenVideoRef.current?.currentTime ?? 0, trimIn + 0.1, sourceRef.current?.duration ?? 0)); sfx.tick(); }
      else if (!typing && !mod && ['1', '2', '3'].includes(e.key)) { pickEngine(SHADERS[Number(e.key) - 1].id); }
      else if (!typing && !mod && ['q', 'w', 'e'].includes(e.key.toLowerCase())) {
        const m = (['speed', 'balanced', 'performance'] as QualityMode[])[['q', 'w', 'e'].indexOf(e.key.toLowerCase())];
        patch({ qualityMode: m, ...modeSettings(m) }); sfx.tick();
      }
      else if (!typing && !mod && e.key.toLowerCase() === 'b') { patch({ doRestore: !paramsRef.current.doRestore }); sfx.select(); }
      else if (!typing && e.key === '?') setHelpOpen((v) => !v);
    };
    const onUp = (e: KeyboardEvent) => { if (e.key === ' ') setHolding(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); };
  }, [session, runProcess, exportResult, resetParams, cancelRun, job.status, helpOpen, patch, pickEngine, sfx, togglePlay, stepFrame, trimIn, trimOut]);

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
    if (view.zoom <= 1) return;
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
  const estBytes = (bps / 8 + (params.audio ? 12_000 : 0)) * (span / params.speed);
  const totalFrames = Math.max(1, Math.round((span / params.speed) * params.fps));
  const delta = job.outBytes && source ? ((job.outBytes - source.file.size) / source.file.size) * 100 : 0;
  const pixelGain = source && job.outW ? (job.outW * job.outH) / (source.width * source.height) : 0;
  const isVideo = source?.kind === 'video';
  const busy = job.status === 'running';
  const webSc = source ? webScenarioFor(source.file.size / 1048576, false) : null;
  const encoderReady = !!(caps.av1 || caps.vp9 || caps.webcodecs);
  const budgetMs = 1000 / params.fps;
  const overBudget = isVideo && params.exportMode === 'live' && frameMs > budgetMs;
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
          standalone={standalone} installReady={!!installEvt} onInstall={doInstall}
          caps={caps} shaders={gpuShaders}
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
          <Chip tone={params.doRestore ? (gpuShaders ? 'lime' : 'amber') : 'neutral'}>
            <IcoLayers size={10} /> {params.doRestore ? activeEngine.name.toUpperCase() : 'BYPASS'}
          </Chip>
          <Chip tone={params.exportMode === 'offline' ? 'cyan' : 'amber'}>
            <IcoClock size={10} /> {params.exportMode === 'offline' ? 'EXACT' : 'LIVE'}
          </Chip>
          {source ? <Chip tone={isVideo ? 'violet' : 'orange'}>{isVideo ? <IcoFilm size={10} /> : <IcoImage size={10} />}{isVideo ? 'VIDEO' : 'STILL'}</Chip> : null}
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
            <Panel title="Restoration engine" icon={<IcoLayers size={13} />}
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

            <Panel title="Capability" icon={<IcoChip size={13} />}>
              <div className="space-y-2.5">
                {[
                  ['WebGL2 kernels', gpuShaders ? 'compiled' : 'absent', gpuShaders],
                  ['WebCodecs', caps.webcodecs ? 'available' : 'absent', caps.webcodecs],
                  ['AV1 recorder', caps.av1 ?? 'absent', !!caps.av1],
                  ['VP9 recorder', caps.vp9 ? 'ready' : 'absent', !!caps.vp9],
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
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <Chip tone="neutral">{hw.cores} threads</Chip>
                  <Chip tone="neutral">{hw.memory} GB</Chip>
                  {isVideo ? <Chip tone={overBudget ? 'amber' : 'lime'}>{frameMs.toFixed(1)} ms/f</Chip> : null}
                </div>
                {liveShader ? (
                  <p className="rounded-lg border border-[#a3e635]/30 bg-[#a3e635]/[.07] px-2 py-1.5 text-[10px] leading-snug text-[#bef264]">
                    Preview is running <strong>{liveShader}</strong> on the GPU — export uses the identical kernel.
                  </p>
                ) : params.doRestore ? (
                  <p className="rounded-lg border border-[#fbbf24]/30 bg-[#fbbf24]/[.08] px-2 py-1.5 text-[10px] leading-snug text-[#fcd34d]">
                    GPU kernel unavailable — preview and export both use the high-quality canvas resample.
                  </p>
                ) : null}
                {overBudget ? (
                  <p className="rounded-lg border border-[#fbbf24]/30 bg-[#fbbf24]/[.08] px-2 py-1.5 text-[10px] leading-snug text-[#fcd34d]">
                    Preview costs {frameMs.toFixed(0)} ms against a {budgetMs.toFixed(0)} ms budget. Offline export is unaffected — it stamps frames explicitly.
                  </p>
                ) : null}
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
                    <p className="mb-1 font-mono text-[9.5px] uppercase tracking-wider text-[#bef264]">Studio · uncapped</p>
                    <p className="font-mono text-[10.5px] text-[#f7ece4]">
                      {params.codec.toUpperCase()} · {outDims.w}×{outDims.h} · {(bps / 1e6).toFixed(1)} Mb/s
                    </p>
                  </div>
                </div>
              </Panel>
            ) : null}

            <Panel title="Look presets" icon={<IcoWave size={13} />}
              right={<button type="button" onClick={() => { setSavingPreset((s) => !s); sfx.tick(); }}
                className="rounded p-1 text-[#8d7566] transition hover:text-[#a3e635]" aria-label="Save current setup"><IcoSave size={13} /></button>}>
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
                      onClick={() => { patch(p.patch); sfx.tick(); toast(`Preset · ${p.name}`, 'info'); }}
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
                          <button type="button" onClick={() => { patch(u.patch); sfx.select(); toast(`Preset · ${u.name}`, 'info'); }}
                            className="min-w-0 flex-1 truncate rounded-lg border border-[#a3e635]/25 bg-[#a3e635]/[.06] px-2 py-1.5 text-left text-[10.5px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/12">{u.name}</button>
                          <button type="button" onClick={() => { setUserPresets((a) => a.filter((x) => x.id !== u.id)); sfx.tick(); }}
                            className="shrink-0 rounded p-1 text-[#6d5a4e] opacity-0 transition hover:text-[#fda4af] group-hover:opacity-100"
                            aria-label={`Delete preset ${u.name}`}><IcoTrash size={11} /></button>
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
                        onClick={() => {
                          setParams({ ...h.params, shader: isShaderId(h.params.shader) ? h.params.shader : DEFAULT_SHADER });
                          sfx.select(); toast(`Recalled ${h.name}`, 'info');
                        }}
                        className="min-w-0 flex-1 text-left">
                        <p className="flex items-center gap-1 truncate text-[10.5px] font-medium text-[#c9b3a3]">
                          {h.kind === 'video' ? <IcoFilm size={10} /> : <IcoImage size={10} />}
                          <span className="truncate">{h.name}</span>
                        </p>
                        <p className="truncate font-mono text-[9.5px] text-[#6d5a4e]">
                          {h.shader ? `${h.shader} · ` : ''}{h.w}×{h.h} · {formatBytes(h.outBytes)}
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
              <div className="ml-auto flex shrink-0 items-center gap-1.5 pl-2">
                {isVideo ? (
                  <button type="button" onClick={() => void saveFrame()} disabled={busy}
                    className="hidden items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-3 py-1.5 text-[11px] font-medium text-[#d8b4fe] transition hover:bg-[#c084fc]/20 disabled:opacity-35 md:flex">
                    <IcoImage size={12} /> Save frame
                  </button>
                ) : null}
                {busy ? (
                  <button type="button" onClick={cancelRun}
                    className="flex items-center gap-1.5 rounded-lg border border-[#fb7185]/45 bg-[#fb7185]/12 px-3 py-1.5 text-[11px] font-medium text-[#fda4af] transition hover:bg-[#fb7185]/20">
                    <IcoClose size={12} /> Cancel
                  </button>
                ) : (
                  <button type="button" onClick={runProcess} disabled={!source || (isVideo && !encoderReady)}
                    className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] px-3.5 py-1.5 text-[11.5px] font-semibold text-black transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-35">
                    <IcoPlay size={12} /> {isVideo ? `Export ${params.codec.toUpperCase()}` : 'Restore'}
                  </button>
                )}
                <button type="button" onClick={exportResult} disabled={!job.url}
                  className="flex items-center gap-1.5 rounded-lg border border-[#a3e635]/40 bg-[#a3e635]/10 px-3 py-1.5 text-[11px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/20 disabled:cursor-not-allowed disabled:opacity-30">
                  <IcoDownload size={12} /> Save
                </button>
              </div>
            </div>

            <div ref={stageRef}
              onPointerMove={onStageMove} onPointerUp={onStageUp} onPointerLeave={onStageUp}
              onPointerDown={onStageDown} onWheel={onWheel}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) void loadFile(f); }}
              className={`rx-stage relative min-h-0 flex-1 overflow-hidden ${view.checker ? 'rx-checker' : ''} ${dragOver ? 'ring-2 ring-inset ring-[#f97316]' : ''} ${view.zoom > 1 ? 'cursor-grab active:cursor-grabbing' : ''}`}>

              {!source ? (
                <div className="absolute inset-0 grid place-items-center p-6">
                  <div className="relative w-full max-w-lg text-center">
                    <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-64 w-64 -translate-x-1/2 -translate-y-1/2">
                      {[0, 1, 2].map((i) => <span key={i} className="rx-ring absolute inset-0 rounded-full border border-[#f97316]/25" style={{ animationDelay: `${i * 1.1}s` }} />)}
                    </div>
                    <div className="mx-auto mb-5 flex items-center justify-center gap-3">
                      <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#f97316]/20 to-[#c084fc]/20 text-[#fdba74]"><IcoFilm size={26} /></div>
                      <div className="grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#22d3ee]/15 to-[#a3e635]/15 text-[#67e8f9]"><IcoImage size={26} /></div>
                    </div>
                    <h2 className="text-[19px] font-semibold tracking-tight">Drop a clip or a frame</h2>
                    <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-[#8d7566]">
                      Jinc, Robidoux and FSR run on your GPU and are applied identically in preview
                      and export. Offline rendering stamps every frame at your exact rate, so heavy
                      kernels never cause stutter. AV1 first, VP9 fallback, Opus audio.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
                      <button type="button" onClick={() => inputRef.current?.click()}
                        className="rounded-xl bg-gradient-to-r from-[#f97316] to-[#e879f9] px-4 py-2.5 text-[12.5px] font-semibold text-black transition hover:brightness-110">Choose media</button>
                      <button type="button" onClick={() => void loadChart()}
                        className="rounded-xl border border-[#22d3ee]/40 bg-[#22d3ee]/[.08] px-4 py-2.5 text-[12.5px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/16">Load test chart</button>
                    </div>
                    <p className="mt-4 font-mono text-[10px] tracking-wider text-[#6d5a4e]">⌘O OPEN · ⌘↵ EXPORT · SPACE PLAY · 1 2 3 KERNEL</p>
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
                        <div className="absolute left-1/2 top-1/2 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-[#1a120d]/90 text-[#fdba74] shadow-lg backdrop-blur"><IcoSplit size={13} /></div>
                      </div>
                    ) : null}

                    <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[9.5px] tracking-wider text-[#c9b3a3] backdrop-blur">
                      SOURCE {source.width}×{source.height}
                    </span>
                    <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[9.5px] tracking-wider text-[#bef264] backdrop-blur">
                      {outDims.w}×{outDims.h} · {params.doRestore ? activeEngine.name.toUpperCase() : 'BYPASS'}
                    </span>

                    {busy ? (
                      <>
                        <div className="rx-scan pointer-events-none absolute inset-0 rounded-lg" />
                        <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-lg bg-black/72 px-3 py-2 backdrop-blur">
                          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
                            <span className="uppercase tracking-widest text-[#fdba74]">
                              {job.totalFrames ? `${job.stage} ${job.frames}/${job.totalFrames}` : job.stage}
                            </span>
                            <span className="text-[#c9b3a3]">
                              {Math.round(job.progress)}% · {formatClock(job.elapsed)}
                              {job.codecUsed ? ` · ${job.codecUsed.toUpperCase()}` : ''}
                            </span>
                          </div>
                          <div className="h-1 overflow-hidden rounded-full bg-white/10">
                            <div className="h-full rounded-full bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] transition-[width] duration-300" style={{ width: `${job.progress}%` }} />
                          </div>
                        </div>
                      </>
                    ) : null}
                  </div>
                </div>
              )}

              {source ? (
                <button type="button"
                  onPointerDown={() => setHolding(true)} onPointerUp={() => setHolding(false)} onPointerLeave={() => setHolding(false)}
                  className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-[#1a120d]/85 px-3.5 py-1.5 text-[10.5px] font-medium text-[#c9b3a3] backdrop-blur transition hover:border-[#f97316]/40 hover:text-[#fdba74]">
                  {holding ? 'Showing source' : isVideo ? 'Hold to compare' : 'Hold to compare · Space'}
                </button>
              ) : null}
            </div>

            {isVideo ? (
              <div className="shrink-0 border-t border-white/[.06] bg-[#1a120d]/70 px-3 py-2.5">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => stepFrame(-1)} aria-label="Previous frame"
                    className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#c9b3a3] transition hover:border-[#22d3ee]/40 hover:text-[#67e8f9]"><IcoStepBack size={13} /></button>
                  <button type="button" onClick={togglePlay} disabled={busy} aria-label={playing ? 'Pause' : 'Play'}
                    className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] text-black transition hover:brightness-110 disabled:opacity-40">
                    {playing ? <IcoPause size={14} /> : <IcoPlay size={14} />}
                  </button>
                  <button type="button" onClick={() => stepFrame(1)} aria-label="Next frame"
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
                    <span className="ml-1 rounded-md border border-[#c084fc]/30 bg-[#c084fc]/[.08] px-2 py-1 font-mono text-[10px] text-[#d8b4fe]">{totalFrames} frames</span>
                  </div>
                </div>
                <div ref={timelineRef}
                  onPointerDown={onTlDown} onPointerMove={onTlMove} onPointerUp={onTlUp} onPointerLeave={onTlUp}
                  className="rx-timeline relative h-11 cursor-pointer touch-none select-none overflow-hidden rounded-lg border border-white/[.08] bg-[#0f0b09]">
                  <div className="pointer-events-none absolute inset-0 flex">
                    {Array.from({ length: 40 }).map((_, i) => <span key={i} className="h-full flex-1 border-r border-white/[.04]" />)}
                  </div>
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
                  const skipped = s === 'shader' && !job.shaderUsed && !params.doRestore;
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
                  {job.status === 'done' ? (
                    <><span className="text-[#bef264]">{job.outW}×{job.outH}</span><span>·</span>
                      <span>{formatBytes(job.outBytes)}</span><span>·</span><span>{formatClock(job.elapsed)}</span></>
                  ) : <span>idle</span>}
                </div>
              </div>
            )}
          </main>
        ) : null}

        {showRight ? (
          <aside className="rx-scroll flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-l border-white/[.06] p-3 lg:w-[330px]">
            <Panel title="Kernel" icon={<IcoLayers size={13} />}
              right={<Chip tone={params.doRestore ? (gpuShaders ? 'lime' : 'amber') : 'neutral'}>{params.doRestore ? 'ACTIVE' : 'BYPASS'}</Chip>}>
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
                <Segmented label="Kernel · 1 2 3" value={params.shader} accent={activeEngine.accent}
                  disabled={!params.doRestore}
                  options={SHADERS.map((s) => ({ v: s.id as ShaderId, l: s.id === 'fsr' ? 'FSR' : s.id === 'jinc' ? 'Jinc' : 'Robidoux' }))}
                  onChange={(v) => pickEngine(v)} />
                <p className="text-[10px] leading-snug text-[#6d5a4e]">{activeEngine.detail}</p>
                <Slider label="Antiringing" value={params.antiring} min={0} max={100} unit="%" accent="#22d3ee"
                  disabled={!params.doRestore}
                  onChange={(v) => patch({ antiring: v })} onCommit={() => sfx.tick()}
                  hint="Clamps kernel output toward local neighbourhood bounds. Higher removes more ringing." />
                {!isVideo ? (
                  <Segmented label="Upscale factor" value={params.scale}
                    options={[{ v: 1 as const, l: '1×' }, { v: 2 as const, l: '2×' }, { v: 4 as const, l: '4×' }]}
                    onChange={(v) => { patch({ scale: v }); sfx.tick(); }} />
                ) : null}
                <Slider label="Safety cap" value={params.maxSide} min={720} max={isVideo ? 4096 : 8192} step={64} unit="px"
                  accent="#8d7566" onChange={(v) => patch({ maxSide: v })} onCommit={() => sfx.tick()}
                  hint="Hard ceiling on the longest output side." />
              </div>
            </Panel>

            <Panel title="Quality mode" icon={<IcoBolt size={13} />}>
              <div className="space-y-2">
                <Segmented value={params.qualityMode} accent="#22d3ee"
                  options={[
                    { v: 'speed' as QualityMode, l: 'Speed' },
                    { v: 'balanced' as QualityMode, l: 'Balanced' },
                    { v: 'performance' as QualityMode, l: 'Performance' },
                  ]}
                  onChange={(v) => { patch({ qualityMode: v, ...modeSettings(v) }); sfx.tick(); }} />
                <p className="text-[10px] leading-snug text-[#6d5a4e]">
                  Speed uses live capture at 24 fps with FSR. Balanced and Performance render offline with
                  explicit timestamps. Every slider below still overrides the mode.
                </p>
              </div>
            </Panel>

            {isVideo ? (
              <Panel title="Video output" icon={<IcoFilm size={13} />}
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
                    options={[{ v: 12 as const, l: '12' }, { v: 24 as const, l: '24' }, { v: 30 as const, l: '30' }, { v: 48 as const, l: '48' }, { v: 60 as const, l: '60' }]}
                    onChange={(v) => { patch({ fps: v }); sfx.tick(); }} />
                  <Segmented label="Speed" value={params.speed} accent="#e879f9"
                    options={[{ v: 0.25 as const, l: '.25×' }, { v: 0.5 as const, l: '.5×' }, { v: 1 as const, l: '1×' }, { v: 1.5 as const, l: '1.5×' }, { v: 2 as const, l: '2×' }, { v: 4 as const, l: '4×' }]}
                    onChange={(v) => { patch({ speed: v }); sfx.tick(); }} />
                  <Segmented label="Rate control" value={params.rateMode} accent="#f97316"
                    options={[{ v: 'bitrate' as RateMode, l: 'Bitrate' }, { v: 'target' as RateMode, l: 'Target size' }]}
                    onChange={(v) => { patch({ rateMode: v }); sfx.tick(); }} />
                  {params.rateMode === 'bitrate' ? (
                    <Slider label="Bitrate" value={params.bitrate} min={0.5} max={60} step={0.5} unit=" Mb"
                      accent="#f97316" onChange={(v) => patch({ bitrate: v })} onCommit={() => sfx.tick()}
                      hint={`≈ ${formatBytes(estBytes)} for ${totalFrames} frames`} />
                  ) : (
                    <Slider label="Target size" value={params.targetMB} min={1} max={2000} step={1} unit=" MB"
                      accent="#a3e635" onChange={(v) => patch({ targetMB: v })} onCommit={() => sfx.tick()}
                      hint={`Derives ${(bps / 1e6).toFixed(2)} Mb/s from ${totalFrames} frames.`} />
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    <Toggle label="Audio (Opus)" on={params.audio} icon={<IcoSound size={12} />}
                      onClick={() => { patch({ audio: !params.audio }); sfx.tick(); }} />
                    <Toggle label="Monitor" on={params.monitor} icon={<IcoWave size={12} />}
                      onClick={() => { ensureAudioGraph(); patch({ monitor: !params.monitor }); sfx.tick(); }} />
                    <Toggle label="Size warning" on={params.optimize} icon={<IcoBolt size={12} />}
                      onClick={() => { patch({ optimize: !params.optimize }); sfx.tick(); }} />
                  </div>
                  <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                    {[
                      ['Output', `${outDims.w}×${outDims.h} @ ${params.fps}`],
                      ['Frames', `${totalFrames} · ${(span / params.speed).toFixed(2)}s`],
                      ['Kernel', params.doRestore ? activeEngine.name : 'bypass'],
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

            <Panel title="Restoration chain" icon={<IcoWave size={13} />}
              right={
                <div className="flex gap-1">
                  <button type="button" onClick={randomize} aria-label="Randomise parameters"
                    className="rounded p-1 text-[#8d7566] transition hover:text-[#c084fc]"><IcoDice size={13} /></button>
                  <button type="button" onClick={resetParams} aria-label="Reset parameters"
                    className="rounded p-1 text-[#8d7566] transition hover:text-[#f97316]"><IcoReset size={13} /></button>
                </div>
              }>
              <div className="space-y-3.5">
                <Slider label="Denoise" value={params.denoise} min={0} max={100} accent="#22d3ee"
                  onChange={(v) => patch({ denoise: v })} onCommit={() => sfx.tick()} hint="Edge-preserving cleanup · hqdn3d · one blur" />
                <Slider label="Deband" value={params.deband} min={0} max={100} accent="#c084fc"
                  onChange={(v) => patch({ deband: v })} onCommit={() => sfx.tick()} hint="Gradient dither · gradfun · fused with grade" />
                <Slider label="Contrast" value={params.contrast} min={-50} max={50} accent="#f97316"
                  onChange={(v) => patch({ contrast: v })} onCommit={() => sfx.tick()} />
                <Slider label="Saturation" value={params.saturation} min={-50} max={50} accent="#e879f9"
                  onChange={(v) => patch({ saturation: v })} onCommit={() => sfx.tick()} />
                <Slider label="Sharpen" value={params.sharpen} min={0} max={100} accent="#a3e635"
                  onChange={(v) => patch({ sharpen: v })} onCommit={() => sfx.tick()}
                  hint={params.doRestore && params.shader === 'fsr'
                    ? 'Drives RCAS on the GPU. The CPU sharpen pass is skipped so edges are not sharpened twice.'
                    : 'Halo-clamped · cas · second blur. Set 0 to halve frame cost.'} />
                <Slider label="Grain" value={params.grain} min={0} max={100} accent="#fbbf24"
                  onChange={(v) => patch({ grain: v })} onCommit={() => sfx.tick()} />
              </div>
            </Panel>

            {!isVideo ? (
              <Panel title="Image export" icon={<IcoDownload size={13} />}>
                <div className="space-y-3">
                  <Segmented value={params.format} accent="#a3e635"
                    options={[{ v: 'png' as const, l: 'PNG' }, { v: 'jpeg' as const, l: 'JPEG' }, { v: 'webp' as const, l: 'WEBP' }]}
                    onChange={(v) => { patch({ format: v }); sfx.tick(); }} />
                  <Slider label="Quality" value={params.quality} min={40} max={100} accent="#a3e635"
                    onChange={(v) => patch({ quality: v })} onCommit={() => sfx.tick()} />
                  <Toggle label="Size-gate to source" on={params.optimize}
                    onClick={() => { patch({ optimize: !params.optimize }); sfx.tick(); }} icon={<IcoBolt size={12} />} />
                </div>
              </Panel>
            ) : null}

            <Panel title="FFmpeg command" icon={<IcoCopy size={13} />}>
              <div className="space-y-2">
                <pre className="rx-scroll max-h-28 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-white/[.07] bg-[#0f0b09] p-2.5 font-mono text-[10px] leading-relaxed text-[#bef264]">{ffmpegCommand}</pre>
                <button type="button" onClick={() => void copyChain()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#a3e635]/35 bg-[#a3e635]/[.08] py-2 text-[11px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/16">
                  <IcoCopy size={12} /> Copy command
                </button>
                <p className="text-[10px] leading-snug text-[#6d5a4e]">
                  Server-side mirror. <code className="font-mono text-[#c9b3a3]">libplacebo</code> runs the same EWA
                  family; build FFmpeg with <code className="font-mono text-[#c9b3a3]">--enable-libplacebo</code> for parity.
                </p>
              </div>
            </Panel>

            <Panel title="Run report" icon={<IcoSpark size={13} />}>
              {job.status === 'error' ? (
                <p className="rounded-lg border border-[#fb7185]/35 bg-[#fb7185]/10 px-2.5 py-2 text-[11px] leading-snug text-[#fda4af]">{job.error}</p>
              ) : job.status === 'done' ? (
                <div className="space-y-3">
                  {job.notice ? <p className="rounded-lg border border-[#fbbf24]/30 bg-[#fbbf24]/[.08] px-2.5 py-2 text-[10.5px] leading-snug text-[#fcd34d]">{job.notice}</p> : null}
                  {job.shaderUsed ? (
                    <div className="flex items-center gap-2 rounded-lg border border-[#c084fc]/35 bg-[#c084fc]/[.08] px-2.5 py-2">
                      <IcoLayers size={13} />
                      <span className="text-[10.5px] font-medium text-[#d8b4fe]">
                        {job.shaderUsed} · {job.shaderExact ? 'exact kernel' : 'canvas fallback'}
                      </span>
                    </div>
                  ) : null}
                  {job.kind === 'video' && job.pathUsed === 'offline' ? (
                    <div className="flex items-center gap-2 rounded-lg border border-[#a3e635]/35 bg-[#a3e635]/[.08] px-2.5 py-2">
                      <IcoClock size={13} />
                      <span className="text-[10.5px] font-medium text-[#bef264]">Frame-exact · decode-verified</span>
                    </div>
                  ) : null}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                      <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">{job.kind === 'video' ? 'Frames' : 'Pixels'}</p>
                      <p className="font-mono text-[16px] font-semibold text-[#c084fc]">{job.kind === 'video' ? job.frames : `${pixelGain.toFixed(1)}×`}</p>
                    </div>
                    <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                      <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">Runtime</p>
                      <p className="font-mono text-[16px] font-semibold text-[#22d3ee]">{(job.elapsed / 1000).toFixed(2)}s</p>
                    </div>
                  </div>
                  <div className="space-y-1.5 rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                    {[['Source', formatBytes(source?.file.size || 0)], ['Export', formatBytes(job.outBytes)]].map(([k, v]) => (
                      <div key={k} className="flex justify-between text-[10.5px]"><span className="text-[#8d7566]">{k}</span><span className="font-mono text-[#c9b3a3]">{v}</span></div>
                    ))}
                    <div className="h-px bg-white/[.07]" />
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[#8d7566]">Delta</span>
                      <span className="font-mono font-semibold" style={{ color: delta <= 0 ? '#a3e635' : '#fbbf24' }}>{delta > 0 ? '+' : ''}{delta.toFixed(1)}%</span>
                    </div>
                    <div className="flex justify-between text-[10.5px]">
                      <span className="text-[#8d7566]">Codec</span>
                      <span className="font-mono text-[#d8b4fe]">{job.kind === 'video' ? (job.mime || '').replace('video/webm;codecs=', '') : (job.mime || 'image')}</span>
                    </div>
                    {job.kind === 'video' ? (
                      <div className="flex justify-between text-[10.5px]">
                        <span className="text-[#8d7566]">Render rate</span>
                        <span className="font-mono text-[#c9b3a3]">{job.renderFps.toFixed(1)} fps</span>
                      </div>
                    ) : null}
                  </div>
                  <button type="button" onClick={exportResult}
                    className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#22d3ee] py-2.5 text-[12px] font-semibold text-black transition hover:brightness-110">
                    <IcoDownload size={13} /> Download {job.kind === 'video' ? 'WebM' : 'image'}
                  </button>
                </div>
              ) : busy ? (
                <div className="space-y-2">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-[#fdba74]">
                    {job.totalFrames ? `${job.stage} · ${job.frames}/${job.totalFrames}` : `${job.stage}…`}
                  </p>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/[.07]">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#f97316] to-[#e879f9] transition-[width] duration-300" style={{ width: `${job.progress}%` }} />
                  </div>
                  <p className="font-mono text-[10px] text-[#6d5a4e]">
                    {formatClock(job.elapsed)} · {job.pathUsed === 'offline' ? `${job.renderFps.toFixed(1)} render fps` : `${job.frames} frames`} · esc to cancel
                  </p>
                  {job.shaderUsed ? <p className="text-[10px] leading-snug text-[#c9b3a3]">Kernel: <strong>{job.shaderUsed}</strong></p> : null}
                  {job.pathUsed === 'offline' ? (
                    <p className="text-[10px] leading-snug text-[#8d7566]">
                      Rendering slower than playback is expected and harmless — timestamps are written per frame, not from the clock.
                    </p>
                  ) : null}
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
          {busy ? (job.pathUsed === 'offline' ? 'rendering' : 'capturing') : 'ready'}
        </span>
        <span className="h-3 w-px bg-white/10" />
        <span className="truncate">{source ? `${source.file.name} · ${formatBytes(source.file.size)}` : 'no media loaded'}</span>
        {source ? (
          <><span className="hidden h-3 w-px bg-white/10 sm:block" />
            <span className="hidden sm:inline">{source.width}×{source.height} → {outDims.w}×{outDims.h}</span></>
        ) : null}
        <span className="ml-auto hidden items-center gap-2.5 md:flex">
          <span>{params.doRestore ? activeEngine.name : 'bypass'}</span>
          <span className="h-3 w-px bg-white/10" />
          <span>{isVideo ? `${params.codec.toUpperCase()} ${params.fps}fps` : `${params.scale}×`}</span>
          <span className="h-3 w-px bg-white/10" />
          <span>{isVideo ? `${(bps / 1e6).toFixed(1)} Mb/s` : `${params.format.toUpperCase()} q${params.quality}`}</span>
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
                ['⌘ / Ctrl + Enter', 'Restore still · export video'],
                ['⌘ / Ctrl + S', 'Save the current result'],
                ['⌘ / Ctrl + R', 'Reset the chain'],
                ['1 / 2 / 3', 'Jinc · Robidoux · FSR'],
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
              <div className="rounded-lg border border-[#c084fc]/25 bg-[#c084fc]/[.06] p-3">
                <p className="text-[11px] leading-snug text-[#d8b4fe]">
                  <strong>Shaders carry restoration.</strong> Jinc, Robidoux and FSR are real WebGL2 kernels
                  compiled in this page. Real-ESRGAN and Real-CUGAN hold the two neural slots as placeholders
                  until weights ship — no model download is required today.
                </p>
              </div>
              <div className="rounded-lg border border-[#a3e635]/25 bg-[#a3e635]/[.06] p-3">
                <p className="text-[11px] leading-snug text-[#bef264]">
                  <strong>One dispatch point.</strong> Preview, offline encoder and live recorder all call the
                  same <code className="font-mono">renderProcessed()</code>. Offline hands each frame to
                  VideoEncoder with timestamp <code className="font-mono">i / fps</code>, so render speed
                  cannot affect playback timing.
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
      .rx-grain { opacity: .045; mix-blend-mode: overlay; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
      @media (prefers-reduced-motion: reduce) { .rx-ring, .rx-scan::after, .rx-toast { animation: none !important; } .rx-root * { transition-duration: .01ms !important; } }
    `}</style>
  );
}