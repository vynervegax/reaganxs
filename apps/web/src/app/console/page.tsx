// apps/web/src/app/console/page.tsx
// ReaganXS — Scenario Engine Console
// Shared decision surface for Web + PWA. Runs the 10-scenario table client-side,
// proves the model-free DSP path end to end, and emits the exact backend graph.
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

/* ═══════════════════════════════════════════════════════════════════════════
   Scenario engine — exact port of compressionService / restorationService
   ═══════════════════════════════════════════════════════════════════════════ */

type Network = 'slow' | 'fast';
type Device = 'weak' | 'strong';
type Content = 'video' | 'screen' | 'image' | 'other';
type Tier = 'demo' | 'free' | 'premium' | 'desktop';
type Platform = 'web' | 'pwa' | 'tauri';
type Codec = 'av1' | 'vp9';
type ModelId = 'none' | 'real-web-photo-rgt-s' | 'bhi' | 'dat2';

type Decision = {
  codec: Codec;
  crf: number;
  preset: number;
  shouldRestore: boolean;
  restoreModel: ModelId;
  scenario: number;
};

type Plan = { shouldRestore: boolean; model: ModelId; reason: string };

type Conditions = {
  network: Network;
  device: Device;
  sizeMB: number;
  content: Content;
  tier: Tier;
  platform: Platform;
  savings: number;
  modelFree: boolean;
};

const LARGE_MB = 800;

type Scenario = {
  id: number;
  label: string;
  when: string;
  codec: Codec;
  crf: number;
  preset: number;
  restore: boolean;
  model: ModelId;
  match: (c: Conditions) => boolean;
};

const SCENARIOS: Scenario[] = [
  {
    id: 10,
    label: 'Demo gate',
    when: 'tier = demo',
    codec: 'vp9', crf: 40, preset: 8, restore: false, model: 'none',
    match: (c) => c.tier === 'demo',
  },
  {
    id: 9,
    label: 'Screen capture',
    when: 'content = screen',
    codec: 'av1', crf: 30, preset: 6, restore: false, model: 'none',
    match: (c) => c.content === 'screen',
  },
  {
    id: 1,
    label: 'Constrained · small',
    when: 'slow + weak + <50 MB',
    codec: 'vp9', crf: 40, preset: 8, restore: false, model: 'none',
    match: (c) => c.network === 'slow' && c.device === 'weak' && c.sizeMB < 50,
  },
  {
    id: 2,
    label: 'Constrained · medium',
    when: 'slow + weak + 50–200 MB',
    codec: 'vp9', crf: 38, preset: 7, restore: false, model: 'none',
    match: (c) =>
      c.network === 'slow' && c.device === 'weak' && c.sizeMB >= 50 && c.sizeMB <= 200,
  },
  {
    id: 3,
    label: 'Slow link · capable device',
    when: 'slow + strong',
    codec: 'av1', crf: 36, preset: 6, restore: true, model: 'real-web-photo-rgt-s',
    match: (c) => c.network === 'slow' && c.device === 'strong',
  },
  {
    id: 4,
    label: 'Fast link · light device',
    when: 'fast + weak + ≤200 MB',
    codec: 'av1', crf: 34, preset: 6, restore: true, model: 'real-web-photo-rgt-s',
    match: (c) => c.network === 'fast' && c.device === 'weak' && c.sizeMB <= 200,
  },
  {
    id: 5,
    label: 'Fast link · heavy payload',
    when: 'fast + weak + >200 MB',
    codec: 'vp9', crf: 36, preset: 6, restore: false, model: 'none',
    match: (c) => c.network === 'fast' && c.device === 'weak' && c.sizeMB > 200,
  },
  {
    id: 6,
    label: 'Full quality · small',
    when: 'fast + strong + <50 MB',
    codec: 'av1', crf: 32, preset: 4, restore: true, model: 'bhi',
    match: (c) => c.network === 'fast' && c.device === 'strong' && c.sizeMB < 50,
  },
  {
    id: 7,
    label: 'Full quality · medium',
    when: 'fast + strong + 50–200 MB',
    codec: 'av1', crf: 34, preset: 5, restore: true, model: 'bhi',
    match: (c) =>
      c.network === 'fast' && c.device === 'strong' && c.sizeMB >= 50 && c.sizeMB <= 200,
  },
  {
    id: 8,
    label: 'Full quality · large',
    when: 'fast + strong + >200 MB',
    codec: 'av1', crf: 36, preset: 6, restore: true, model: 'real-web-photo-rgt-s',
    match: (c) => c.network === 'fast' && c.device === 'strong' && c.sizeMB > 200,
  },
];

const FALLBACK: Decision = {
  codec: 'vp9', crf: 38, preset: 7,
  shouldRestore: false, restoreModel: 'none', scenario: 0,
};

function decide(c: Conditions): Decision {
  const s = SCENARIOS.find((x) => x.match(c));
  if (!s) return { ...FALLBACK };

  let model = s.model;
  if ((c.platform === 'pwa' || c.platform === 'tauri') && s.restore && c.device === 'strong') {
    if (s.id === 6) model = 'dat2';
    else if (s.id === 7) model = 'bhi';
  }

  let crf = s.crf;
  let preset = s.preset;

  if (c.sizeMB >= LARGE_MB) {
    if (s.codec === 'av1') {
      preset = Math.max(preset, 10);
      crf = Math.min(42, crf + 4);
    } else {
      preset = Math.max(preset, 8);
      crf = Math.min(44, crf + 2);
    }
  }

  if (c.tier === 'free') {
    if (s.codec === 'av1') {
      crf = Math.min(42, crf + 2);
      if (c.sizeMB < LARGE_MB) preset = Math.max(preset, 9);
    } else {
      crf = Math.min(44, crf + 2);
    }
  }

  return {
    codec: s.codec, crf, preset,
    shouldRestore: s.restore, restoreModel: model, scenario: s.id,
  };
}

function planRestoration(d: Decision, savings: number, platform: Platform): Plan {
  if (!d.shouldRestore) {
    return { shouldRestore: false, model: 'none', reason: `scenario-${d.scenario}-no-restore` };
  }
  const min = d.scenario === 3 || d.scenario === 8 ? 40 : 35;
  if (savings < min) {
    return { shouldRestore: false, model: 'none', reason: `savings-${savings.toFixed(0)}%-below-${min}%` };
  }
  if (platform === 'web') {
    return { shouldRestore: true, model: 'real-web-photo-rgt-s', reason: `scenario-${d.scenario}-web-rgt-s` };
  }
  return { shouldRestore: true, model: d.restoreModel, reason: `scenario-${d.scenario}-${platform}-${d.restoreModel}` };
}

const MODEL_LABEL: Record<ModelId, string> = {
  none: 'No model',
  'real-web-photo-rgt-s': 'RGT-S x4',
  bhi: 'BHI RealPLKSR',
  dat2: 'DAT2 x4',
};

/* ═══════════════════════════════════════════════════════════════════════════
   DSP restoration chain — the model-free path
   ═══════════════════════════════════════════════════════════════════════════ */

type Chain = {
  scale: 1 | 2 | 4;
  denoise: number;
  deband: number;
  contrast: number;
  saturation: number;
  sharpen: number;
  grain: number;
  format: 'png' | 'jpeg' | 'webp';
  quality: number;
};

const DEFAULT_CHAIN: Chain = {
  scale: 2, denoise: 26, deband: 22, contrast: 5,
  saturation: 6, sharpen: 38, grain: 0, format: 'webp', quality: 88,
};

const DEFAULT_CONDITIONS: Conditions = {
  network: 'fast', device: 'strong', sizeMB: 120,
  content: 'video', tier: 'premium', platform: 'pwa',
  savings: 46, modelFree: true,
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function fmtBytes(n: number) {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(2)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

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
        sum += data[row + clamp(x + r + 1, 0, w - 1) * 4 + c] - data[row + clamp(x - r, 0, w - 1) * 4 + c];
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
        sum += tmp[(clamp(y + r + 1, 0, h - 1) * w + x) * 4 + c] - tmp[(clamp(y - r, 0, h - 1) * w + x) * 4 + c];
      }
    }
    for (let y = 0; y < h; y++) out[(y * w + x) * 4 + 3] = tmp[(y * w + x) * 4 + 3];
  }
  return out;
}

function noiseAt(i: number) {
  let x = (i ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (((x ^ (x >>> 16)) >>> 0) / 4294967295) - 0.5;
}

function applyChain(img: ImageData, p: Chain) {
  const { width: w, height: h } = img;
  const d = img.data;
  const dn = p.denoise / 100, db = p.deband / 100, sh = p.sharpen / 100, gr = p.grain / 100;
  const ct = 1 + p.contrast / 100, sat = 1 + p.saturation / 100;

  if (dn > 0) {
    const b = boxBlur(d, w, h, 1);
    for (let i = 0; i < d.length; i += 4)
      for (let c = 0; c < 3; c++) {
        const s = d[i + c];
        const a = dn * Math.max(0, 1 - Math.abs(s - b[i + c]) / 26);
        d[i + c] = s + (b[i + c] - s) * a;
      }
  }
  if (db > 0) {
    const amp = db * 2.6;
    for (let i = 0, px = 0; i < d.length; i += 4, px++) {
      const n = noiseAt(px) * amp;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
  }
  if (p.contrast !== 0 || p.saturation !== 0) {
    for (let i = 0; i < d.length; i += 4) {
      const r = (d[i] - 128) * ct + 128;
      const g = (d[i + 1] - 128) * ct + 128;
      const b = (d[i + 2] - 128) * ct + 128;
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      d[i] = l + (r - l) * sat;
      d[i + 1] = l + (g - l) * sat;
      d[i + 2] = l + (b - l) * sat;
    }
  }
  if (sh > 0) {
    const b = boxBlur(d, w, h, 1);
    const amt = sh * 1.75;
    for (let i = 0; i < d.length; i += 4)
      for (let c = 0; c < 3; c++) {
        const s = d[i + c];
        d[i + c] = s + clamp((s - b[i + c]) * amt, -36, 36);
      }
  }
  if (gr > 0) {
    const amp = gr * 18;
    for (let i = 0, px = 0; i < d.length; i += 4, px++) {
      const n = noiseAt(px * 3 + 7717) * amp;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
  }
  return img;
}

function drawUp(
  ctx: CanvasRenderingContext2D, src: CanvasImageSource,
  sw: number, sh: number, tw: number, th: number
) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  let cw = sw, ch = sh, cur: CanvasImageSource = src;
  while (cw * 2 < tw && ch * 2 < th) {
    const step = document.createElement('canvas');
    step.width = Math.round(cw * 2);
    step.height = Math.round(ch * 2);
    const sc = step.getContext('2d');
    if (!sc) break;
    sc.imageSmoothingEnabled = true;
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(cur, 0, 0, step.width, step.height);
    cur = step; cw = step.width; ch = step.height;
  }
  ctx.clearRect(0, 0, tw, th);
  ctx.drawImage(cur, 0, 0, tw, th);
}

function toBlob(c: HTMLCanvasElement, type: string, q: number): Promise<Blob> {
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('encode failed')), type, q))
  );
}

async function testChart(): Promise<Blob> {
  const S = 600;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const x = c.getContext('2d')!;
  const bg = x.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, '#1b1410'); bg.addColorStop(1, '#0e0b09');
  x.fillStyle = bg; x.fillRect(0, 0, S, S);

  const ramp = x.createLinearGradient(22, 0, S - 22, 0);
  ramp.addColorStop(0, '#120d0a'); ramp.addColorStop(0.5, '#6b5a4d'); ramp.addColorStop(1, '#f7ece4');
  x.fillStyle = ramp; x.fillRect(22, 22, S - 44, 58);

  const hue = x.createLinearGradient(22, 0, S - 22, 0);
  ['#f97316', '#fbbf24', '#a3e635', '#22d3ee', '#c084fc', '#e879f9', '#fb7185']
    .forEach((h, i, a) => hue.addColorStop(i / (a.length - 1), h));
  x.fillStyle = hue; x.fillRect(22, 90, S - 44, 30);

  x.save(); x.translate(22, 140);
  for (let g = 0; g < 6; g++) {
    const bw = (S - 44) / 6;
    for (let i = 0; i < 20; i++) {
      const lw = 1 + g * 0.55;
      x.fillStyle = i % 2 ? '#f7ece4' : '#17110d';
      x.fillRect(g * bw + i * lw * 2, 0, lw, 80);
    }
  }
  x.restore();

  x.strokeStyle = '#c084fc'; x.lineWidth = 1.3;
  for (let r = 11; r < 90; r += 8) { x.beginPath(); x.arc(112, 330, r, 0, Math.PI * 2); x.stroke(); }
  x.strokeStyle = '#22d3ee';
  for (let a = 0; a < 36; a++) {
    x.beginPath(); x.moveTo(300, 330);
    x.lineTo(300 + Math.cos((a / 36) * Math.PI * 2) * 86, 330 + Math.sin((a / 36) * Math.PI * 2) * 86);
    x.stroke();
  }
  ['#fb7185', '#f97316', '#fbbf24', '#a3e635', '#22d3ee', '#c084fc'].forEach((p, i) => {
    x.fillStyle = p;
    x.fillRect(414 + (i % 3) * 52, 252 + Math.floor(i / 3) * 52, 44, 44);
  });

  x.fillStyle = '#f7ece4';
  x.font = '600 25px ui-sans-serif, system-ui, sans-serif';
  x.fillText('ReaganXS', 22, 462);
  x.font = '400 14px ui-monospace, monospace'; x.fillStyle = '#c9b3a3';
  x.fillText('RESOLUTION · GRADIENT · CHROMA', 22, 486);
  x.font = '400 11.5px ui-monospace, monospace'; x.fillStyle = '#8d7566';
  x.fillText('the quick brown fox jumps over 0123456789', 22, 508);

  const nz = x.getImageData(0, 0, S, S);
  for (let i = 0, px = 0; i < nz.data.length; i += 4, px++) {
    const n = noiseAt(px * 5 + 31) * 26;
    nz.data[i] += n; nz.data[i + 1] += n; nz.data[i + 2] += n;
  }
  x.putImageData(nz, 0, 0);
  x.strokeStyle = 'rgba(249,115,22,.5)'; x.lineWidth = 2;
  x.strokeRect(1, 1, S - 2, S - 2);
  return toBlob(c, 'image/png', 1);
}

/* ═══════════════════════════════════════════════════════════════════════════
   Sound
   ═══════════════════════════════════════════════════════════════════════════ */

class Sfx {
  private ctx: AudioContext | null = null;
  muted = false;
  private ensure() {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const C = window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!C) return null;
        this.ctx = new C();
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return this.ctx;
    } catch { return null; }
  }
  tone(f: number, dur = 0.06, type: OscillatorType = 'sine', g = 0.024) {
    if (this.muted) return;
    const c = this.ensure(); if (!c) return;
    const t = c.currentTime;
    const o = c.createOscillator(), gain = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(g, t + 0.007);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(gain); gain.connect(c.destination);
    o.start(t); o.stop(t + dur + 0.03);
  }
  tick() { this.tone(1180, 0.03, 'square', 0.01); }
  route() { this.tone(587, 0.07, 'triangle', 0.022); setTimeout(() => this.tone(880, 0.08, 'sine', 0.018), 55); }
  done() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.24, 'triangle', 0.02), i * 72)); }
  fail() { this.tone(180, 0.2, 'sawtooth', 0.018); }
  close() { this.ctx?.close().catch(() => undefined); this.ctx = null; }
}

/* ═══════════════════════════════════════════════════════════════════════════
   Icons
   ═══════════════════════════════════════════════════════════════════════════ */

const mk = (p: React.ReactNode) =>
  function I({ size = 15, className = '' }: { size?: number; className?: string }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
        {p}
      </svg>
    );
  };

const IBolt = mk(<path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" />);
const IRoute = mk(<><circle cx="5.5" cy="6" r="2.5" /><circle cx="18.5" cy="18" r="2.5" /><path d="M8 6h5.5a4 4 0 0 1 0 8H10a4 4 0 0 0 0 8h6" /></>);
const IChip = mk(<><rect x="6.5" y="6.5" width="11" height="11" rx="2" /><path d="M10 3v3.5M14 3v3.5M10 17.5V21M14 17.5V21M3 10h3.5M3 14h3.5M17.5 10H21M17.5 14H21" /></>);
const IWave = mk(<path d="M2 12h3l2.2-6 3 13 3-9.5 2.3 5.5H22" />);
const IPlay = mk(<path d="M7 4.5 19 12 7 19.5Z" />);
const IDown = mk(<><path d="M12 3v12" /><path d="m7 11 5 5 5-5" /><path d="M4 20h16" /></>);
const ICopy = mk(<><rect x="8.5" y="8.5" width="12" height="12" rx="2.2" /><path d="M15.5 5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2" /></>);
const IReset = mk(<><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" /><path d="M3 4v5h5" /></>);
const IDice = mk(<><rect x="3.5" y="3.5" width="17" height="17" rx="4" /><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></>);
const ISound = mk(<><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" /><path d="M16 9a4.5 4.5 0 0 1 0 6" /><path d="M18.8 6.4a8 8 0 0 1 0 11.2" /></>);
const IMute = mk(<><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" /><path d="m16.5 9.5 5 5M21.5 9.5l-5 5" /></>);
const IGrid = mk(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M9.2 3.5v17M14.8 3.5v17M3.5 9.2h17M3.5 14.8h17" /></>);
const IFolder = mk(<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />);
const ISplit = mk(<><rect x="3.5" y="3.5" width="17" height="17" rx="2" /><path d="M12 3.5v17" /><path d="m8.6 10-2 2 2 2M15.4 10l2 2-2 2" /></>);
const ICheck = mk(<path d="m4.5 12.5 5 5 10-11" />);
const IX = mk(<path d="m6 6 12 12M18 6 6 18" />);
const ISpark = mk(<><path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9Z" /><path d="M18.5 3.5v3M20 5h-3" /></>);
const ILayers = mk(<><path d="m12 3 9 5-9 5-9-5 9-5Z" /><path d="m3 13 9 5 9-5" /></>);

/* ═══════════════════════════════════════════════════════════════════════════
   Atoms
   ═══════════════════════════════════════════════════════════════════════════ */

const TONES = {
  neutral: 'border-white/12 bg-white/[.04] text-[#c9b3a3]',
  orange: 'border-[#f97316]/45 bg-[#f97316]/12 text-[#fdba74]',
  violet: 'border-[#c084fc]/45 bg-[#c084fc]/12 text-[#d8b4fe]',
  cyan: 'border-[#22d3ee]/45 bg-[#22d3ee]/12 text-[#67e8f9]',
  lime: 'border-[#a3e635]/45 bg-[#a3e635]/12 text-[#bef264]',
  amber: 'border-[#fbbf24]/45 bg-[#fbbf24]/12 text-[#fcd34d]',
  rose: 'border-[#fb7185]/45 bg-[#fb7185]/12 text-[#fda4af]',
} as const;

function Chip({ children, tone = 'neutral', className = '' }: {
  children: React.ReactNode; tone?: keyof typeof TONES; className?: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[3px] text-[10px] font-medium tracking-wide ${TONES[tone]} ${className}`}>
      {children}
    </span>
  );
}

function Panel({ title, icon, right, children, className = '' }: {
  title: string; icon?: React.ReactNode; right?: React.ReactNode;
  children: React.ReactNode; className?: string;
}) {
  return (
    <section className={`rounded-2xl border border-white/[.07] bg-[#1c140f]/80 ${className}`}>
      <header className="flex items-center gap-2 border-b border-white/[.06] px-3.5 py-2.5">
        <span className="text-[#f97316]">{icon}</span>
        <h2 className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#c9b3a3]">{title}</h2>
        <div className="ml-auto flex items-center gap-1.5">{right}</div>
      </header>
      <div className="p-3.5">{children}</div>
    </section>
  );
}

function Seg<T extends string>({ label, value, options, onChange, accent = '#f97316' }: {
  label: string; value: T; options: { v: T; l: string }[];
  onChange: (v: T) => void; accent?: string;
}) {
  return (
    <div>
      <p className="mb-1.5 text-[11px] font-medium text-[#c9b3a3]">{label}</p>
      <div className="flex gap-1 rounded-lg border border-white/[.07] bg-white/[.02] p-0.5">
        {options.map((o) => {
          const on = o.v === value;
          return (
            <button key={o.v} type="button" onClick={() => onChange(o.v)}
              className="flex-1 rounded-md px-2 py-1.5 text-[11px] font-medium capitalize transition"
              style={on ? { background: `${accent}22`, color: accent, boxShadow: `inset 0 0 0 1px ${accent}55` }
                : { color: '#8d7566' }}>
              {o.l}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Slider({ label, value, min, max, step = 1, unit = '', accent = '#f97316', hint, onChange, onCommit }: {
  label: string; value: number; min: number; max: number; step?: number; unit?: string;
  accent?: string; hint?: string; onChange: (v: number) => void; onCommit?: () => void;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <label className="block select-none">
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-[#c9b3a3]">{label}</span>
        <span className="font-mono text-[11px] tabular-nums" style={{ color: accent }}>
          {value > 0 && min < 0 ? '+' : ''}{value}{unit}
        </span>
      </div>
      <input type="range" className="rx-range" min={min} max={max} step={step} value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={onCommit} onKeyUp={onCommit}
        style={{ '--pct': `${pct}%`, '--accent': accent } as CSSProperties} />
      {hint ? <p className="mt-1 text-[10px] leading-snug text-[#8d7566]">{hint}</p> : null}
    </label>
  );
}

function Toggle({ label, on, onClick, icon }: {
  label: string; on: boolean; onClick: () => void; icon?: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on}
      className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] transition ${
        on ? 'border-[#a3e635]/45 bg-[#a3e635]/12 text-[#bef264]'
          : 'border-white/10 bg-white/[.03] text-[#8d7566] hover:border-white/20'}`}>
      {icon}{label}
      <span className={`ml-auto h-3.5 w-6 rounded-full border transition ${on ? 'border-[#a3e635]/60 bg-[#a3e635]/30' : 'border-white/15 bg-white/[.05]'}`}>
        <span className={`block h-2.5 w-2.5 translate-y-[1px] rounded-full transition-all ${on ? 'ml-[13px] bg-[#a3e635]' : 'ml-[2px] bg-[#6d5a4e]'}`} />
      </span>
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Ambient
   ═══════════════════════════════════════════════════════════════════════════ */

function Ambient() {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    let raf = 0, t = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const hues = ['249,115,22', '192,132,252', '34,211,238', '232,121,249', '163,230,53'];
    const dots = Array.from({ length: 40 }, () => ({
      x: Math.random(), y: Math.random(), s: 0.25 + Math.random() * 0.8,
      r: 0.5 + Math.random() * 1.6, h: Math.random(),
    }));
    const resize = () => {
      const w = c.clientWidth || 1, h = c.clientHeight || 1;
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize); ro.observe(c);
    const draw = () => {
      const w = c.clientWidth || 1, h = c.clientHeight || 1;
      t += 0.0035;
      ctx.clearRect(0, 0, w, h);
      for (let l = 0; l < 3; l++) {
        ctx.beginPath();
        const amp = 18 + l * 14, yb = h * (0.28 + l * 0.22);
        for (let x = 0; x <= w; x += 7) {
          const y = yb + Math.sin(x * 0.005 + t * (1 + l * 0.3) + l) * amp
            + Math.sin(x * 0.012 - t * 0.6) * (amp * 0.3);
          x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.strokeStyle = `rgba(${hues[l]},.10)`; ctx.lineWidth = 1; ctx.stroke();
      }
      for (const d of dots) {
        d.x += d.s * 0.00035; if (d.x > 1.05) d.x = -0.05;
        ctx.beginPath();
        ctx.arc(d.x * w, (d.y + Math.sin(t * 0.6 + d.h * 9) * 0.012) * h, d.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${hues[Math.floor(d.h * hues.length) % hues.length]},.32)`;
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(draw); };
    document.addEventListener('visibilitychange', vis);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener('visibilitychange', vis); };
  }, []);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full" />;
}

/* ═══════════════════════════════════════════════════════════════════════════
   Page
   ═══════════════════════════════════════════════════════════════════════════ */

export default function ScenarioConsole() {
  const sfxRef = useRef<Sfx>(new Sfx());
  const sfx = sfxRef.current;

  const [cond, setCond] = useState<Conditions>(DEFAULT_CONDITIONS);
  const [chain, setChain] = useState<Chain>(DEFAULT_CHAIN);
  const [muted, setMuted] = useState(false);
  const [tab, setTab] = useState<'route' | 'lab'>('route');
  const [wide, setWide] = useState(true);
  const [toasts, setToasts] = useState<{ id: number; text: string; tone: 'ok' | 'warn' | 'info' }[]>([]);
  const [simOpen, setSimOpen] = useState(false);

  const [file, setFile] = useState<File | null>(null);
  const [bmp, setBmp] = useState<ImageBitmap | null>(null);
  const [split, setSplit] = useState(52);
  const [hold, setHold] = useState(false);
  const [grid, setGrid] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [run, setRun] = useState<{
    state: 'idle' | 'running' | 'done' | 'error';
    stage: string; progress: number; ms: number;
    url: string | null; bytes: number; w: number; h: number; err: string | null;
  }>({ state: 'idle', stage: '', progress: 0, ms: 0, url: null, bytes: 0, w: 0, h: 0, err: null });

  const beforeRef = useRef<HTMLCanvasElement | null>(null);
  const afterRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const tokenRef = useRef(0);
  const dragRef = useRef(false);
  const abortRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  const toast = useCallback((text: string, tone: 'ok' | 'warn' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text, tone }]);
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1220px)');
    setWide(mq.matches);
    const on = (e: MediaQueryListEvent) => setWide(e.matches);
    mq.addEventListener?.('change', on);
    const nav = navigator as unknown as { deviceMemory?: number; connection?: { effectiveType?: string } };
    const cores = navigator.hardwareConcurrency || 4;
    const mem = nav.deviceMemory || 8;
    const et = nav.connection?.effectiveType;
    setCond((c) => ({
      ...c,
      device: mem >= 4 && cores >= 4 ? 'strong' : 'weak',
      network: et && ['slow-2g', '2g', '3g'].includes(et) ? 'slow' : 'fast',
      platform:
        window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as unknown as { standalone?: boolean }).standalone === true ? 'pwa' : 'web',
    }));
    return () => {
      mq.removeEventListener?.('change', on);
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      if (timerRef.current) window.clearInterval(timerRef.current);
      sfx.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { sfx.muted = muted; }, [muted, sfx]);

  const decision = useMemo(() => decide(cond), [cond]);
  const plan = useMemo(() => planRestoration(decision, cond.savings, cond.platform), [decision, cond.savings, cond.platform]);
  const scenario = useMemo(() => SCENARIOS.find((s) => s.id === decision.scenario) || null, [decision.scenario]);

  const coverage = useMemo(() => {
    const noModel = SCENARIOS.filter((s) => !s.restore).length;
    return { noModel, total: SCENARIOS.length, av1: SCENARIOS.filter((s) => s.codec === 'av1').length };
  }, []);

  const patchC = useCallback((p: Partial<Conditions>) => setCond((c) => ({ ...c, ...p })), []);
  const patchK = useCallback((p: Partial<Chain>) => setChain((c) => ({ ...c, ...p })), []);

  const effectiveEngine = cond.modelFree || !plan.shouldRestore ? 'dsp' : 'neural';

  const ffmpeg = useMemo(() => {
    const enc = decision.codec === 'av1'
      ? `-c:v libsvtav1 -preset ${decision.preset} -crf ${decision.crf} -svtav1-params lp=1:tune=0`
      : `-c:v libvpx-vp9 -crf ${decision.crf} -b:v 0 -cpu-used ${decision.preset} -deadline realtime -row-mt 1`;
    const dn = (chain.denoise / 100) * 3;
    const vf: string[] = [];
    if (chain.scale > 1) vf.push(`scale=iw*${chain.scale}:ih*${chain.scale}:flags=lanczos+accurate_rnd`);
    if (chain.denoise > 0) vf.push(`hqdn3d=${dn.toFixed(2)}:${dn.toFixed(2)}:${(dn * 1.8).toFixed(2)}:${(dn * 1.8).toFixed(2)}`);
    if (chain.deband > 0) vf.push(`gradfun=${(0.6 + (chain.deband / 100) * 1.6).toFixed(2)}:8`);
    if (chain.contrast !== 0 || chain.saturation !== 0)
      vf.push(`eq=contrast=${(1 + chain.contrast / 100).toFixed(3)}:saturation=${(1 + chain.saturation / 100).toFixed(3)}`);
    if (chain.sharpen > 0) vf.push(`cas=${((chain.sharpen / 100) * 0.8).toFixed(2)}`);
    if (chain.grain > 0) vf.push(`noise=alls=${Math.round((chain.grain / 100) * 14)}:allf=t`);
    const filter = vf.length ? `-vf "${vf.join(',')}"` : '';
    const ext = decision.codec === 'av1' ? 'mp4' : 'webm';
    return `ffmpeg -i input ${enc} ${filter} -c:a libopus -b:a 96k -ac 2 -ar 48000 -threads 2 -sn out.${ext}`.replace(/\s+/g, ' ').trim();
  }, [decision, chain]);

  const copyCmd = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(ffmpeg);
      sfx.route(); toast('FFmpeg command copied.', 'ok');
    } catch { toast('Clipboard blocked — select the text manually.', 'warn'); }
  }, [ffmpeg, sfx, toast]);

  /* preview */
  useEffect(() => {
    if (!bmp) return;
    const tk = ++tokenRef.current;
    const h = window.setTimeout(() => {
      if (tk !== tokenRef.current) return;
      const b = beforeRef.current, a = afterRef.current;
      if (!b || !a) return;
      const tw = bmp.width * chain.scale, th = bmp.height * chain.scale;
      const s = Math.min(1, 1100 / Math.max(tw, th));
      const pw = Math.max(2, Math.round(tw * s)), ph = Math.max(2, Math.round(th * s));
      b.width = pw; b.height = ph; a.width = pw; a.height = ph;
      const bc = b.getContext('2d'), ac = a.getContext('2d', { willReadFrequently: true });
      if (!bc || !ac) return;
      drawUp(bc, bmp, bmp.width, bmp.height, pw, ph);
      drawUp(ac, bmp, bmp.width, bmp.height, pw, ph);
      const d = ac.getImageData(0, 0, pw, ph);
      applyChain(d, chain);
      ac.putImageData(d, 0, 0);
    }, 80);
    return () => window.clearTimeout(h);
  }, [bmp, chain]);

  const loadFile = useCallback(async (f: File) => {
    if (!f.type.startsWith('image/')) { toast('The lab restores stills. Video runs on the worker.', 'warn'); sfx.fail(); return; }
    if (f.size > 24 * 1024 * 1024) { toast('Above the 24 MB on-device budget.', 'warn'); sfx.fail(); return; }
    try {
      const nb = await createImageBitmap(f);
      setBmp((old) => { old?.close(); return nb; });
      setFile(f);
      patchC({ sizeMB: Math.max(1, Math.round(f.size / (1024 * 1024))) || 1, content: 'image' });
      if (urlRef.current) { URL.revokeObjectURL(urlRef.current); urlRef.current = null; }
      setRun({ state: 'idle', stage: '', progress: 0, ms: 0, url: null, bytes: 0, w: 0, h: 0, err: null });
      setSplit(52);
      sfx.route();
      toast(`${f.name} · ${nb.width}×${nb.height}`, 'ok');
      if (!wide) setTab('lab');
    } catch { toast('Could not decode that image.', 'warn'); sfx.fail(); }
  }, [patchC, sfx, toast, wide]);

  const loadChart = useCallback(async () => {
    const b = await testChart();
    await loadFile(new File([b], 'reaganxs-chart.png', { type: 'image/png' }));
  }, [loadFile]);

  const execute = useCallback(async () => {
    if (!bmp || !file || run.state === 'running') return;
    abortRef.current = false;
    const t0 = performance.now();
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = window.setInterval(() => {
      setRun((r) => (r.state === 'running' ? { ...r, ms: performance.now() - t0 } : r));
    }, 70);
    setRun({ state: 'running', stage: 'upscale', progress: 8, ms: 0, url: null, bytes: 0, w: 0, h: 0, err: null });
    sfx.route();
    const yieldF = () => new Promise<void>((r) => window.setTimeout(r, 0));

    try {
      await yieldF();
      const tw0 = bmp.width * chain.scale, th0 = bmp.height * chain.scale;
      const shrink = Math.min(1, 4096 / Math.max(tw0, th0));
      const tw = Math.max(2, Math.round(tw0 * shrink)), th = Math.max(2, Math.round(th0 * shrink));
      const work = document.createElement('canvas');
      work.width = tw; work.height = th;
      const wc = work.getContext('2d', { willReadFrequently: true });
      if (!wc) throw new Error('Canvas unavailable');
      drawUp(wc, bmp, bmp.width, bmp.height, tw, th);

      const img = wc.getImageData(0, 0, tw, th);
      const passes: [string, number, Partial<Chain>][] = [
        ['denoise', 30, { deband: 0, contrast: 0, saturation: 0, sharpen: 0, grain: 0 }],
        ['deband', 46, { denoise: 0, contrast: 0, saturation: 0, sharpen: 0, grain: 0 }],
        ['grade', 62, { denoise: 0, deband: 0, sharpen: 0, grain: 0 }],
        ['sharpen', 78, { denoise: 0, deband: 0, contrast: 0, saturation: 0, grain: 0 }],
        ['grain', 88, { denoise: 0, deband: 0, contrast: 0, saturation: 0, sharpen: 0 }],
      ];
      for (const [name, prog, over] of passes) {
        if (abortRef.current) throw new Error('cancelled');
        setRun((r) => ({ ...r, stage: name, progress: prog }));
        await yieldF();
        applyChain(img, { ...chain, ...over });
      }
      wc.putImageData(img, 0, 0);
      if (abortRef.current) throw new Error('cancelled');

      setRun((r) => ({ ...r, stage: 'encode', progress: 95 }));
      await yieldF();
      const mime = chain.format === 'png' ? 'image/png' : chain.format === 'jpeg' ? 'image/jpeg' : 'image/webp';
      let blob = await toBlob(work, mime, chain.quality / 100);
      let q = chain.quality;
      if (chain.format !== 'png' && blob.size > file.size) {
        for (const cand of [80, 70, 60, 50, 42]) {
          const nb = await toBlob(work, mime, cand / 100);
          q = cand; blob = nb;
          if (nb.size <= file.size) break;
        }
      }
      if (abortRef.current) throw new Error('cancelled');
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      const url = URL.createObjectURL(blob);
      urlRef.current = url;
      if (timerRef.current) window.clearInterval(timerRef.current);
      setRun({
        state: 'done', stage: 'encode', progress: 100, ms: performance.now() - t0,
        url, bytes: blob.size, w: work.width, h: work.height, err: null,
      });
      sfx.done();
      toast(`${work.width}×${work.height} · ${fmtBytes(blob.size)}${q !== chain.quality ? ` @ q${q}` : ''}`, 'ok');
    } catch (e) {
      if (timerRef.current) window.clearInterval(timerRef.current);
      const cancelled = e instanceof Error && e.message === 'cancelled';
      setRun((r) => ({ ...r, state: cancelled ? 'idle' : 'error', progress: 0, err: cancelled ? null : (e instanceof Error ? e.message : 'failed') }));
      if (cancelled) toast('Run cancelled.', 'info');
      else { sfx.fail(); toast('Run failed.', 'warn'); }
    }
  }, [bmp, file, chain, run.state, sfx, toast]);

  const exportRun = useCallback(() => {
    if (!run.url) { toast('Execute the chain first.', 'warn'); return; }
    const a = document.createElement('a');
    a.href = run.url;
    a.download = `${(file?.name || 'frame').replace(/\.[^.]+$/, '')}_rx_${run.w}x${run.h}.${chain.format === 'jpeg' ? 'jpg' : chain.format}`;
    a.click(); sfx.route(); toast('Saved to downloads.', 'ok');
  }, [run, file, chain.format, sfx, toast]);

  const simulate = useMemo(() => {
    const presets: { name: string; patch: Partial<Conditions> }[] = [
      { name: 'Demo visitor', patch: { tier: 'demo', network: 'fast', device: 'weak', sizeMB: 30, content: 'video' } },
      { name: 'Screen recording', patch: { tier: 'premium', network: 'fast', device: 'strong', sizeMB: 90, content: 'screen' } },
      { name: 'Weak phone · slow', patch: { tier: 'free', network: 'slow', device: 'weak', sizeMB: 30, content: 'video' } },
      { name: 'Weak phone · 4G', patch: { tier: 'free', network: 'slow', device: 'weak', sizeMB: 120, content: 'video' } },
      { name: 'Desktop · slow link', patch: { tier: 'premium', network: 'slow', device: 'strong', sizeMB: 400, content: 'video' } },
      { name: 'Laptop · fast', patch: { tier: 'free', network: 'fast', device: 'weak', sizeMB: 150, content: 'video' } },
      { name: 'Laptop · big file', patch: { tier: 'free', network: 'fast', device: 'weak', sizeMB: 600, content: 'video' } },
      { name: 'Workstation · clip', patch: { tier: 'premium', network: 'fast', device: 'strong', sizeMB: 24, content: 'video' } },
      { name: 'Workstation · feature', patch: { tier: 'premium', network: 'fast', device: 'strong', sizeMB: 160, content: 'video' } },
      { name: 'Workstation · master', patch: { tier: 'desktop', network: 'fast', device: 'strong', sizeMB: 1400, content: 'video' } },
    ];
    return presets.map((p) => {
      const c: Conditions = { ...cond, ...p.patch };
      const d = decide(c);
      const pl = planRestoration(d, c.savings, c.platform);
      return { name: p.name, c, d, pl };
    });
  }, [cond]);

  const randomize = useCallback(() => {
    const r = (a: number, b: number) => Math.round(a + Math.random() * (b - a));
    patchK({
      denoise: r(6, 62), deband: r(4, 48), contrast: r(-8, 14),
      saturation: r(-12, 18), sharpen: r(14, 66), grain: Math.random() > 0.7 ? r(6, 26) : 0,
    });
    sfx.tick(); toast('Chain randomised.', 'info');
  }, [patchK, sfx, toast]);

  const resetAll = useCallback(() => {
    setChain(DEFAULT_CHAIN); setCond(DEFAULT_CONDITIONS);
    sfx.tick(); toast('Console reset.', 'info');
  }, [sfx, toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); inputRef.current?.click(); }
      else if (mod && e.key === 'Enter') { e.preventDefault(); void execute(); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); exportRun(); }
      else if (mod && e.key.toLowerCase() === 'r') { e.preventDefault(); resetAll(); }
      else if (e.key === 'Escape') { if (simOpen) setSimOpen(false); else if (run.state === 'running') abortRef.current = true; }
      else if (!typing && e.key === ' ') { e.preventDefault(); setHold(true); }
    };
    const onUp = (e: KeyboardEvent) => { if (e.key === ' ') setHold(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onUp);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onUp); };
  }, [execute, exportRun, resetAll, simOpen, run.state]);

  const onSplitDown = (e: RPointerEvent<HTMLDivElement>) => {
    e.stopPropagation(); dragRef.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onStageMove = (e: RPointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const r = stageRef.current?.getBoundingClientRect(); if (!r) return;
    setSplit(clamp(((e.clientX - r.left) / r.width) * 100, 2, 98));
  };
  const onStageUp = () => { dragRef.current = false; };

  const codecAccent = decision.codec === 'av1' ? '#f97316' : '#22d3ee';
  const delta = run.bytes && file ? ((run.bytes - file.size) / file.size) * 100 : 0;

  const ConditionRail = (
    <div className="space-y-3">
      <Panel title="Input conditions" icon={<IRoute size={13} />}
        right={<button type="button" onClick={resetAll} aria-label="Reset console" className="rounded p-1 text-[#8d7566] transition hover:text-[#f97316]"><IReset size={13} /></button>}>
        <div className="space-y-3">
          <Seg label="Network" value={cond.network} accent="#22d3ee"
            options={[{ v: 'slow', l: 'slow' }, { v: 'fast', l: 'fast' }]}
            onChange={(v) => { patchC({ network: v }); sfx.tick(); }} />
          <Seg label="Device class" value={cond.device} accent="#c084fc"
            options={[{ v: 'weak', l: 'weak' }, { v: 'strong', l: 'strong' }]}
            onChange={(v) => { patchC({ device: v }); sfx.tick(); }} />
          <Slider label="Payload" value={cond.sizeMB} min={1} max={2000} unit=" MB" accent="#f97316"
            hint={cond.sizeMB >= LARGE_MB ? 'Large-file guard active — faster preset, higher CRF' : undefined}
            onChange={(v) => patchC({ sizeMB: v })} onCommit={() => sfx.tick()} />
          <Seg label="Content" value={cond.content} accent="#a3e635"
            options={[{ v: 'video', l: 'video' }, { v: 'screen', l: 'screen' }, { v: 'image', l: 'image' }, { v: 'other', l: 'other' }]}
            onChange={(v) => { patchC({ content: v }); sfx.tick(); }} />
          <Seg label="Tier" value={cond.tier} accent="#fbbf24"
            options={[{ v: 'demo', l: 'demo' }, { v: 'free', l: 'free' }, { v: 'premium', l: 'prem' }, { v: 'desktop', l: 'desk' }]}
            onChange={(v) => { patchC({ tier: v }); sfx.tick(); }} />
          <Seg label="Surface" value={cond.platform} accent="#e879f9"
            options={[{ v: 'web', l: 'web' }, { v: 'pwa', l: 'pwa' }, { v: 'tauri', l: 'tauri' }]}
            onChange={(v) => { patchC({ platform: v }); sfx.tick(); }} />
          <Slider label="Savings achieved" value={cond.savings} min={0} max={80} unit="%" accent="#a3e635"
            hint={`Restore gate opens at ${decision.scenario === 3 || decision.scenario === 8 ? 40 : 35}%`}
            onChange={(v) => patchC({ savings: v })} onCommit={() => sfx.tick()} />
          <Toggle label="Model-free mode" on={cond.modelFree} icon={<ILayers size={12} />}
            onClick={() => { patchC({ modelFree: !cond.modelFree }); sfx.tick(); }} />
          <p className="text-[10px] leading-snug text-[#6d5a4e]">
            Routes every restoration through the local DSP chain. No weights, no download, no licence review.
          </p>
        </div>
      </Panel>

      <Panel title="Model dependency" icon={<IChip size={13} />}>
        <div className="space-y-2.5">
          <div className="flex items-end gap-2">
            <span className="font-mono text-[30px] font-bold leading-none text-[#a3e635]">{coverage.noModel}</span>
            <span className="pb-1 text-[11px] text-[#8d7566]">of {coverage.total} scenarios need no model</span>
          </div>
          <div className="flex h-2.5 gap-[3px] overflow-hidden rounded-full">
            {SCENARIOS.map((s) => (
              <span key={s.id} className="flex-1 rounded-sm transition-all"
                style={{
                  background: s.restore ? (cond.modelFree ? '#a3e635' : '#e879f9') : '#a3e635',
                  opacity: decision.scenario === s.id ? 1 : 0.42,
                }} />
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Chip tone="lime">DSP covers {coverage.total}/10</Chip>
            <Chip tone="orange">{coverage.av1} AV1</Chip>
            <Chip tone="cyan">{coverage.total - coverage.av1} VP9</Chip>
          </div>
        </div>
      </Panel>
    </div>
  );

  const RouteBoard = (
    <div className="space-y-3">
      <Panel title="Live decision" icon={<IBolt size={13} />}
        right={<Chip tone={decision.codec === 'av1' ? 'orange' : 'cyan'}>{decision.codec.toUpperCase()}</Chip>}>
        <div className="space-y-3.5">
          <div className="flex items-center gap-3.5">
            <div className="relative grid h-16 w-16 shrink-0 place-items-center rounded-2xl border"
              style={{ borderColor: `${codecAccent}55`, background: `linear-gradient(140deg, ${codecAccent}22, transparent)` }}>
              <span className="font-mono text-[26px] font-bold leading-none" style={{ color: codecAccent }}>
                {decision.scenario}
              </span>
              <span className="absolute -bottom-1.5 rounded-full border border-white/12 bg-[#1c140f] px-1.5 py-[1px] text-[8.5px] uppercase tracking-wider text-[#8d7566]">
                scenario
              </span>
            </div>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold">{scenario?.label || 'Fallback route'}</p>
              <p className="mt-0.5 font-mono text-[10.5px] text-[#8d7566]">{scenario?.when || 'no match'}</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <Chip tone="neutral">CRF {decision.crf}</Chip>
                <Chip tone="neutral">{decision.codec === 'av1' ? 'preset' : 'cpu-used'} {decision.preset}</Chip>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/[.07] bg-white/[.02] p-2.5">
              <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">Restore plan</p>
              <p className="mt-0.5 text-[12.5px] font-semibold" style={{ color: plan.shouldRestore ? '#bef264' : '#8d7566' }}>
                {plan.shouldRestore ? 'Engaged' : 'Skipped'}
              </p>
            </div>
            <div className="rounded-xl border border-white/[.07] bg-white/[.02] p-2.5">
              <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">Engine</p>
              <p className="mt-0.5 text-[12.5px] font-semibold" style={{ color: effectiveEngine === 'dsp' ? '#a3e635' : '#e879f9' }}>
                {effectiveEngine === 'dsp' ? 'Local DSP' : MODEL_LABEL[plan.model]}
              </p>
            </div>
          </div>

          <p className="rounded-lg border border-white/[.06] bg-[#0f0b09] px-2.5 py-1.5 font-mono text-[10px] text-[#c9b3a3]">
            {plan.reason}
          </p>

          <button type="button" onClick={() => { setSimOpen(true); sfx.route(); }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#c084fc]/35 bg-[#c084fc]/[.08] py-2 text-[11px] font-medium text-[#d8b4fe] transition hover:bg-[#c084fc]/16">
            <ILayers size={12} /> Simulate all 10 routes
          </button>
        </div>
      </Panel>

      <Panel title="Scenario board" icon={<IRoute size={13} />}
        right={<span className="font-mono text-[10px] text-[#6d5a4e]">first match wins</span>}>
        <div className="space-y-1">
          {SCENARIOS.map((s) => {
            const active = decision.scenario === s.id;
            const ac = s.codec === 'av1' ? '#f97316' : '#22d3ee';
            return (
              <div key={s.id}
                className={`relative overflow-hidden rounded-xl border px-2.5 py-2 transition-all duration-300 ${
                  active ? 'border-white/20 bg-white/[.06]' : 'border-white/[.05] bg-white/[.015]'}`}
                style={active ? { boxShadow: `inset 3px 0 0 ${ac}, 0 0 22px -8px ${ac}` } : undefined}>
                {active ? <span className="rx-trace pointer-events-none absolute inset-y-0 left-0 w-full" style={{ '--ac': ac } as CSSProperties} /> : null}
                <div className="relative flex items-center gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded font-mono text-[10px] font-bold"
                    style={active ? { background: ac, color: '#120d0a' } : { background: 'rgba(255,255,255,.05)', color: '#6d5a4e' }}>
                    {s.id}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-[11.5px] font-medium ${active ? 'text-[#f7ece4]' : 'text-[#8d7566]'}`}>
                      {s.label}
                    </p>
                    <p className="truncate font-mono text-[9.5px] text-[#6d5a4e]">{s.when}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <span className="rounded px-1.5 py-[1px] font-mono text-[9px] uppercase"
                      style={{ background: `${ac}1f`, color: ac }}>{s.codec}</span>
                    <span className="font-mono text-[9.5px] text-[#8d7566]">{s.crf}</span>
                    <span className={`h-1.5 w-1.5 rounded-full ${s.restore ? (cond.modelFree ? 'bg-[#a3e635]' : 'bg-[#e879f9]') : 'bg-[#a3e635]'}`} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Panel>

      <Panel title="Backend command" icon={<ICopy size={13} />}>
        <pre className="rx-scroll max-h-28 overflow-auto rounded-lg border border-white/[.07] bg-[#0f0b09] p-2.5 font-mono text-[10px] leading-relaxed text-[#bef264]">
{ffmpeg}
        </pre>
        <button type="button" onClick={() => void copyCmd()}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#a3e635]/35 bg-[#a3e635]/[.08] py-2 text-[11px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/16">
          <ICopy size={12} /> Copy command
        </button>
      </Panel>
    </div>
  );

  const Lab = (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border border-white/[.07] bg-[#1c140f]/80 px-2.5">
        <button type="button" onClick={() => inputRef.current?.click()}
          className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-[11px] text-[#c9b3a3] transition hover:border-[#f97316]/40 hover:text-[#fdba74]">
          <IFolder size={13} /> Open
        </button>
        <button type="button" onClick={() => void loadChart()}
          className="hidden items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-[11px] text-[#c9b3a3] transition hover:border-[#22d3ee]/40 hover:text-[#67e8f9] sm:flex">
          <IGrid size={13} /> Test chart
        </button>
        <span className="mx-0.5 h-5 w-px bg-white/10" />
        <button type="button" onClick={() => { setGrid((g) => !g); sfx.tick(); }} aria-pressed={grid}
          className={`rounded-lg border p-1.5 transition ${grid ? 'border-[#f97316]/45 bg-[#f97316]/12 text-[#fdba74]' : 'border-white/10 bg-white/[.03] text-[#8d7566]'}`}
          aria-label="Toggle grid"><IGrid size={13} /></button>
        <button type="button" onClick={() => { setSplit((s) => (s > 2 && s < 98 ? 100 : 52)); sfx.tick(); }}
          className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] transition hover:text-[#c9b3a3]"
          aria-label="Toggle split"><ISplit size={13} /></button>
        <div className="ml-auto flex items-center gap-1.5">
          {run.state === 'running' ? (
            <button type="button" onClick={() => { abortRef.current = true; }}
              className="flex items-center gap-1.5 rounded-lg border border-[#fb7185]/45 bg-[#fb7185]/12 px-3 py-1.5 text-[11px] font-medium text-[#fda4af]">
              <IX size={12} /> Cancel
            </button>
          ) : (
            <button type="button" onClick={() => void execute()} disabled={!bmp}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] px-3.5 py-1.5 text-[11.5px] font-semibold text-black transition hover:brightness-110 disabled:opacity-35">
              <IPlay size={12} /> Execute
            </button>
          )}
          <button type="button" onClick={exportRun} disabled={!run.url}
            className="flex items-center gap-1.5 rounded-lg border border-[#a3e635]/40 bg-[#a3e635]/10 px-3 py-1.5 text-[11px] font-medium text-[#bef264] transition hover:bg-[#a3e635]/20 disabled:opacity-30">
            <IDown size={12} /> Export
          </button>
        </div>
      </div>

      <div ref={stageRef} onPointerMove={onStageMove} onPointerUp={onStageUp} onPointerLeave={onStageUp}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) void loadFile(f); }}
        className={`rx-checker relative min-h-[280px] flex-1 overflow-hidden rounded-2xl border border-white/[.07] ${dragOver ? 'ring-2 ring-inset ring-[#f97316]' : ''}`}>
        {!bmp ? (
          <div className="absolute inset-0 grid place-items-center p-6">
            <div className="relative w-full max-w-sm text-center">
              <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-56 w-56 -translate-x-1/2 -translate-y-1/2">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="rx-ring absolute inset-0 rounded-full border border-[#f97316]/25" style={{ animationDelay: `${i * 1.1}s` }} />
                ))}
              </div>
              <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br from-[#f97316]/20 to-[#c084fc]/20 text-[#fdba74]">
                <IFolder size={24} />
              </div>
              <h2 className="text-[18px] font-semibold tracking-tight">Prove the model-free path</h2>
              <p className="mx-auto mt-2 max-w-xs text-[12px] leading-relaxed text-[#8d7566]">
                Drop a frame or load the test chart. The DSP chain runs entirely here — the same
                filters your worker applies, with zero weights downloaded.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                <button type="button" onClick={() => void loadChart()}
                  className="rounded-xl bg-gradient-to-r from-[#f97316] to-[#e879f9] px-4 py-2.5 text-[12px] font-semibold text-black transition hover:brightness-110">
                  Load test chart
                </button>
                <button type="button" onClick={() => inputRef.current?.click()}
                  className="rounded-xl border border-[#22d3ee]/40 bg-[#22d3ee]/[.08] px-4 py-2.5 text-[12px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/16">
                  Choose image
                </button>
              </div>
              <p className="mt-3.5 font-mono text-[9.5px] tracking-wider text-[#6d5a4e]">⌘O · ⌘↵ EXECUTE · ⌘S EXPORT</p>
            </div>
          </div>
        ) : (
          <div className="absolute inset-0 grid place-items-center p-4">
            <div className="relative max-h-full max-w-full"
              style={{ aspectRatio: `${bmp.width} / ${bmp.height}`, width: 'min(100%, calc((100vh - 340px) * ' + bmp.width / bmp.height + '))' }}>
              <canvas ref={beforeRef} className="absolute inset-0 h-full w-full rounded-lg" />
              <div className="absolute inset-0 overflow-hidden rounded-lg" style={{ clipPath: `inset(0 ${100 - (hold ? 0 : split)}% 0 0)` }}>
                <canvas ref={afterRef} className="absolute inset-0 h-full w-full" />
              </div>
              {grid ? <div className="rx-grid pointer-events-none absolute inset-0 rounded-lg" /> : null}
              <div className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-white/15" />
              {!hold && split > 2 && split < 98 ? (
                <div onPointerDown={onSplitDown} role="separator" aria-label="Compare divider"
                  className="absolute inset-y-0 z-20 -ml-3 w-6 cursor-ew-resize touch-none" style={{ left: `${split}%` }}>
                  <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gradient-to-b from-[#f97316] via-[#e879f9] to-[#22d3ee]" />
                  <div className="absolute left-1/2 top-1/2 grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-white/25 bg-[#1a120d]/90 text-[#fdba74] backdrop-blur">
                    <ISplit size={13} />
                  </div>
                </div>
              ) : null}
              <span className="pointer-events-none absolute left-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[9px] tracking-wider text-[#c9b3a3] backdrop-blur">
                SOURCE {bmp.width}×{bmp.height}
              </span>
              <span className="pointer-events-none absolute right-2 top-2 rounded bg-black/60 px-2 py-0.5 font-mono text-[9px] tracking-wider text-[#bef264] backdrop-blur">
                DSP · {chain.scale}× · S{decision.scenario}
              </span>
              {run.state === 'running' ? (
                <>
                  <div className="rx-scan pointer-events-none absolute inset-0 rounded-lg" />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-lg bg-black/70 px-3 py-2 backdrop-blur">
                    <div className="mb-1.5 flex justify-between font-mono text-[10px]">
                      <span className="uppercase tracking-widest text-[#fdba74]">{run.stage}</span>
                      <span className="text-[#c9b3a3]">{Math.round(run.progress)}%</span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] transition-[width] duration-300" style={{ width: `${run.progress}%` }} />
                    </div>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        )}
        {bmp ? (
          <button type="button" onPointerDown={() => setHold(true)} onPointerUp={() => setHold(false)} onPointerLeave={() => setHold(false)}
            className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-[#1a120d]/85 px-3.5 py-1.5 text-[10.5px] text-[#c9b3a3] backdrop-blur transition hover:border-[#f97316]/40 hover:text-[#fdba74]">
            {hold ? 'Showing source' : 'Hold to compare · Space'}
          </button>
        ) : null}
      </div>

      <div className="grid shrink-0 gap-3 lg:grid-cols-[1fr_260px]">
        <Panel title="Restoration chain" icon={<IWave size={13} />}
          right={
            <div className="flex gap-1">
              <button type="button" onClick={randomize} aria-label="Randomise" className="rounded p-1 text-[#8d7566] transition hover:text-[#c084fc]"><IDice size={13} /></button>
              <button type="button" onClick={() => { setChain(DEFAULT_CHAIN); sfx.tick(); }} aria-label="Reset chain" className="rounded p-1 text-[#8d7566] transition hover:text-[#f97316]"><IReset size={13} /></button>
            </div>
          }>
          <div className="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            <Slider label="Denoise" value={chain.denoise} min={0} max={100} accent="#22d3ee" hint="hqdn3d" onChange={(v) => patchK({ denoise: v })} onCommit={() => sfx.tick()} />
            <Slider label="Deband" value={chain.deband} min={0} max={100} accent="#c084fc" hint="gradfun" onChange={(v) => patchK({ deband: v })} onCommit={() => sfx.tick()} />
            <Slider label="Contrast" value={chain.contrast} min={-50} max={50} accent="#f97316" onChange={(v) => patchK({ contrast: v })} onCommit={() => sfx.tick()} />
            <Slider label="Saturation" value={chain.saturation} min={-50} max={50} accent="#e879f9" onChange={(v) => patchK({ saturation: v })} onCommit={() => sfx.tick()} />
            <Slider label="Sharpen" value={chain.sharpen} min={0} max={100} accent="#a3e635" hint="cas" onChange={(v) => patchK({ sharpen: v })} onCommit={() => sfx.tick()} />
            <Slider label="Grain" value={chain.grain} min={0} max={100} accent="#fbbf24" onChange={(v) => patchK({ grain: v })} onCommit={() => sfx.tick()} />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/[.06] pt-3">
            <span className="text-[11px] text-[#8d7566]">Scale</span>
            {([1, 2, 4] as const).map((s) => (
              <button key={s} type="button" onClick={() => { patchK({ scale: s }); sfx.tick(); }}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${chain.scale === s ? 'border-[#f97316]/50 bg-[#f97316]/12 text-[#fdba74]' : 'border-white/[.07] bg-white/[.02] text-[#8d7566]'}`}>
                {s}×
              </button>
            ))}
            <span className="ml-2 text-[11px] text-[#8d7566]">Format</span>
            {(['png', 'jpeg', 'webp'] as const).map((f) => (
              <button key={f} type="button" onClick={() => { patchK({ format: f }); sfx.tick(); }}
                className={`rounded-lg border px-2.5 py-1 font-mono text-[10.5px] uppercase transition ${chain.format === f ? 'border-[#a3e635]/45 bg-[#a3e635]/12 text-[#bef264]' : 'border-white/[.07] bg-white/[.02] text-[#8d7566]'}`}>
                {f}
              </button>
            ))}
            <div className="min-w-[130px] flex-1">
              <Slider label="Quality" value={chain.quality} min={40} max={100} accent="#a3e635" onChange={(v) => patchK({ quality: v })} onCommit={() => sfx.tick()} />
            </div>
          </div>
        </Panel>

        <Panel title="Run report" icon={<ISpark size={13} />}>
          {run.state === 'done' ? (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2">
                  <p className="text-[9px] uppercase tracking-wider text-[#8d7566]">Pixels</p>
                  <p className="font-mono text-[15px] font-semibold text-[#c084fc]">
                    {bmp ? ((run.w * run.h) / (bmp.width * bmp.height)).toFixed(1) : '—'}×
                  </p>
                </div>
                <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2">
                  <p className="text-[9px] uppercase tracking-wider text-[#8d7566]">Runtime</p>
                  <p className="font-mono text-[15px] font-semibold text-[#22d3ee]">{(run.ms / 1000).toFixed(2)}s</p>
                </div>
              </div>
              <div className="space-y-1 rounded-lg border border-white/[.07] bg-white/[.02] p-2.5 text-[10.5px]">
                <div className="flex justify-between"><span className="text-[#8d7566]">Source</span><span className="font-mono text-[#c9b3a3]">{fmtBytes(file?.size || 0)}</span></div>
                <div className="flex justify-between"><span className="text-[#8d7566]">Export</span><span className="font-mono text-[#c9b3a3]">{fmtBytes(run.bytes)}</span></div>
                <div className="h-px bg-white/[.07]" />
                <div className="flex justify-between">
                  <span className="text-[#8d7566]">Delta</span>
                  <span className="font-mono font-semibold" style={{ color: delta <= 0 ? '#a3e635' : '#fbbf24' }}>
                    {delta > 0 ? '+' : ''}{delta.toFixed(1)}%
                  </span>
                </div>
                <div className="flex justify-between"><span className="text-[#8d7566]">Weights</span><span className="font-mono text-[#a3e635]">0 bytes</span></div>
              </div>
              <button type="button" onClick={exportRun}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#22d3ee] py-2.5 text-[12px] font-semibold text-black transition hover:brightness-110">
                <IDown size={13} /> Download
              </button>
            </div>
          ) : run.state === 'error' ? (
            <p className="rounded-lg border border-[#fb7185]/35 bg-[#fb7185]/10 px-2.5 py-2 text-[11px] text-[#fda4af]">{run.err}</p>
          ) : run.state === 'running' ? (
            <div className="space-y-2">
              <p className="font-mono text-[11px] uppercase tracking-widest text-[#fdba74]">{run.stage}…</p>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[.07]">
                <div className="h-full rounded-full bg-gradient-to-r from-[#f97316] to-[#e879f9] transition-[width] duration-300" style={{ width: `${run.progress}%` }} />
              </div>
              <p className="font-mono text-[10px] text-[#6d5a4e]">esc to cancel</p>
            </div>
          ) : (
            <p className="text-[10.5px] leading-snug text-[#6d5a4e]">
              Execute the chain to produce a real export. The report shows pixel gain, runtime and
              size delta — with zero model bytes transferred.
            </p>
          )}
        </Panel>
      </div>
    </div>
  );

  return (
    <div className="rx-root relative flex h-full min-h-screen w-full flex-col overflow-hidden bg-[#120d0a] text-[#f7ece4]">
      <Styles />
      <div className="pointer-events-none absolute inset-0 opacity-70"
        style={{
          background:
            'radial-gradient(900px 460px at 6% -10%, rgba(249,115,22,.15), transparent 60%), radial-gradient(760px 420px at 96% 2%, rgba(192,132,252,.14), transparent 60%), radial-gradient(680px 480px at 50% 118%, rgba(34,211,238,.09), transparent 62%)',
        }} />
      <div className="pointer-events-none absolute inset-0 opacity-40"><Ambient /></div>

      <header className="relative z-30 flex h-12 shrink-0 items-center gap-2.5 border-b border-white/[.08] bg-[#160f0b]/85 px-3 backdrop-blur-xl">
        <div className="grid h-7 w-7 place-items-center rounded-lg bg-gradient-to-br from-[#f97316] to-[#e879f9] text-black">
          <IBolt size={15} />
        </div>
        <div className="min-w-0">
          <p className="text-[13px] font-semibold leading-tight tracking-tight">
            Reagan<span className="text-[#c084fc]">XS</span>
            <span className="ml-1.5 font-normal text-[#8d7566]">Scenario Console</span>
          </p>
        </div>
        <div className="ml-1 hidden items-center gap-1.5 md:flex">
          <Chip tone={decision.codec === 'av1' ? 'orange' : 'cyan'}>S{decision.scenario} · {decision.codec.toUpperCase()}</Chip>
          <Chip tone={cond.modelFree ? 'lime' : 'violet'}>{cond.modelFree ? 'MODEL-FREE' : 'NEURAL'}</Chip>
          <Chip tone="neutral">{cond.platform.toUpperCase()}</Chip>
        </div>

        {!wide ? (
          <div className="mx-auto flex rounded-lg border border-white/10 bg-white/[.03] p-0.5">
            {(['route', 'lab'] as const).map((t) => (
              <button key={t} type="button" onClick={() => { setTab(t); sfx.tick(); }}
                className={`rounded-md px-3 py-1 text-[10.5px] font-medium capitalize transition ${tab === t ? 'bg-[#f97316]/20 text-[#fdba74]' : 'text-[#8d7566]'}`}>
                {t === 'route' ? 'Routing' : 'Lab'}
              </button>
            ))}
          </div>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={() => { setMuted((m) => !m); if (muted) sfx.route(); }}
            aria-label={muted ? 'Unmute interface sound' : 'Mute interface sound'}
            className={`rounded-lg border p-1.5 transition ${muted ? 'border-white/10 bg-white/[.03] text-[#8d7566]' : 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#67e8f9]'}`}>
            {muted ? <IMute size={14} /> : <ISound size={14} />}
          </button>
        </div>
      </header>

      <div className="rx-scroll relative z-10 flex min-h-0 flex-1 gap-3 overflow-y-auto p-3">
        {wide ? (
          <>
            <aside className="rx-scroll w-[272px] shrink-0 overflow-y-auto pr-0.5">{ConditionRail}</aside>
            <main className="flex min-w-0 flex-1 flex-col">{Lab}</main>
            <aside className="rx-scroll w-[300px] shrink-0 overflow-y-auto pr-0.5">{RouteBoard}</aside>
          </>
        ) : (
          <div className="min-w-0 flex-1">
            {tab === 'route' ? (
              <div className="grid gap-3 md:grid-cols-2">
                <div>{ConditionRail}</div>
                <div>{RouteBoard}</div>
              </div>
            ) : (
              <div className="flex min-h-[70vh] flex-col">{Lab}</div>
            )}
          </div>
        )}
      </div>

      <footer className="relative z-20 flex h-7 shrink-0 items-center gap-2.5 border-t border-white/[.08] bg-[#160f0b]/85 px-3 font-mono text-[10px] text-[#6d5a4e]">
        <span className="flex items-center gap-1.5 text-[#a3e635]">
          <span className="h-1.5 w-1.5 rounded-full bg-[#a3e635]" /> engine ready
        </span>
        <span className="h-3 w-px bg-white/10" />
        <span className="truncate">{file ? file.name : 'no frame'}</span>
        <span className="ml-auto hidden items-center gap-2.5 sm:flex">
          <span>{cond.network}/{cond.device}</span>
          <span className="h-3 w-px bg-white/10" />
          <span>{cond.sizeMB} MB</span>
          <span className="h-3 w-px bg-white/10" />
          <span style={{ color: codecAccent }}>{decision.codec} crf{decision.crf}</span>
        </span>
        <span className="h-3 w-px bg-white/10" />
        <span className="text-[#c9b3a3]">0 model bytes</span>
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

      {simOpen ? (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setSimOpen(false)}>
          <div className="rx-scroll max-h-[85vh] w-full max-w-3xl overflow-auto rounded-2xl border border-white/12 bg-[#1a120d] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center gap-2">
              <ILayers size={16} />
              <h2 className="text-[15px] font-semibold">All routes · savings {cond.savings}% · {cond.platform}</h2>
              <button type="button" onClick={() => setSimOpen(false)} className="ml-auto rounded p-1 text-[#8d7566] hover:text-[#f7ece4]" aria-label="Close"><IX size={14} /></button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[620px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-white/10 text-[9.5px] uppercase tracking-wider text-[#8d7566]">
                    <th className="pb-2 pr-3 font-medium">Case</th>
                    <th className="pb-2 pr-3 font-medium">S</th>
                    <th className="pb-2 pr-3 font-medium">Codec</th>
                    <th className="pb-2 pr-3 font-medium">CRF</th>
                    <th className="pb-2 pr-3 font-medium">Preset</th>
                    <th className="pb-2 pr-3 font-medium">Restore</th>
                    <th className="pb-2 font-medium">Engine</th>
                  </tr>
                </thead>
                <tbody>
                  {simulate.map((r) => {
                    const ac = r.d.codec === 'av1' ? '#f97316' : '#22d3ee';
                    const dsp = cond.modelFree || !r.pl.shouldRestore;
                    return (
                      <tr key={r.name} className="border-b border-white/[.05] text-[11.5px]">
                        <td className="py-2 pr-3 text-[#c9b3a3]">{r.name}</td>
                        <td className="py-2 pr-3 font-mono font-bold" style={{ color: ac }}>{r.d.scenario}</td>
                        <td className="py-2 pr-3">
                          <span className="rounded px-1.5 py-[1px] font-mono text-[9.5px] uppercase" style={{ background: `${ac}1f`, color: ac }}>{r.d.codec}</span>
                        </td>
                        <td className="py-2 pr-3 font-mono text-[#c9b3a3]">{r.d.crf}</td>
                        <td className="py-2 pr-3 font-mono text-[#c9b3a3]">{r.d.preset}</td>
                        <td className="py-2 pr-3">
                          {r.pl.shouldRestore
                            ? <span className="inline-flex items-center gap-1 text-[#bef264]"><ICheck size={11} /> yes</span>
                            : <span className="text-[#6d5a4e]">—</span>}
                        </td>
                        <td className="py-2 font-mono text-[10.5px]" style={{ color: dsp ? '#a3e635' : '#e879f9' }}>
                          {dsp ? 'local dsp' : MODEL_LABEL[r.pl.model]}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-4 rounded-lg border border-[#a3e635]/25 bg-[#a3e635]/[.06] px-3 py-2 text-[11px] leading-snug text-[#bef264]">
              With model-free mode {cond.modelFree ? 'on' : 'off'},{' '}
              {simulate.filter((r) => cond.modelFree || !r.pl.shouldRestore).length} of 10 routes execute
              without downloading any weights.
            </p>
          </div>
        </div>
      ) : null}

      <input ref={inputRef} type="file" accept="image/*" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void loadFile(f); e.target.value = ''; }} />
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════════
   Styles
   ═══════════════════════════════════════════════════════════════════════════ */

function Styles() {
  return (
    <style>{`
      .rx-root, .rx-root * { box-sizing: border-box; }
      .rx-root { font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; overscroll-behavior: none; }
      .rx-root :focus-visible { outline: 2px solid #f97316; outline-offset: 2px; border-radius: 6px; }

      .rx-scroll { scrollbar-width: thin; scrollbar-color: #8a4f28 #150f0b; }
      .rx-scroll::-webkit-scrollbar { width: 9px; height: 9px; }
      .rx-scroll::-webkit-scrollbar-track { background: #150f0b; border-radius: 8px; }
      .rx-scroll::-webkit-scrollbar-thumb { background: linear-gradient(180deg,#8a4f28,#6b3f6d); border-radius: 8px; border: 2px solid #150f0b; }
      .rx-scroll::-webkit-scrollbar-thumb:hover { background: linear-gradient(180deg,#f97316,#c084fc); }
      .rx-scroll::-webkit-scrollbar-corner { background: #150f0b; }

      .rx-range { -webkit-appearance: none; appearance: none; width: 100%; height: 18px; background: transparent; cursor: pointer; display: block; }
      .rx-range::-webkit-slider-runnable-track { height: 4px; border-radius: 999px;
        background: linear-gradient(90deg, var(--accent) 0%, var(--accent) var(--pct), rgba(255,255,255,.09) var(--pct), rgba(255,255,255,.09) 100%); }
      .rx-range::-moz-range-track { height: 4px; border-radius: 999px;
        background: linear-gradient(90deg, var(--accent) 0%, var(--accent) var(--pct), rgba(255,255,255,.09) var(--pct), rgba(255,255,255,.09) 100%); }
      .rx-range::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 13px; height: 13px; margin-top: -4.5px; border-radius: 50%;
        background: #f7ece4; border: 2px solid var(--accent); box-shadow: 0 0 0 3px rgba(0,0,0,.35), 0 0 10px var(--accent); transition: transform .12s ease; }
      .rx-range::-moz-range-thumb { width: 13px; height: 13px; border-radius: 50%; background: #f7ece4; border: 2px solid var(--accent); box-shadow: 0 0 0 3px rgba(0,0,0,.35); }
      .rx-range:hover::-webkit-slider-thumb { transform: scale(1.18); }

      .rx-checker { background-color: #100c09;
        background-image:
          linear-gradient(45deg, rgba(255,255,255,.028) 25%, transparent 25%),
          linear-gradient(-45deg, rgba(255,255,255,.028) 25%, transparent 25%),
          linear-gradient(45deg, transparent 75%, rgba(255,255,255,.028) 75%),
          linear-gradient(-45deg, transparent 75%, rgba(255,255,255,.028) 75%);
        background-size: 22px 22px; background-position: 0 0, 0 11px, 11px -11px, -11px 0; }
      .rx-grid { background-image:
          linear-gradient(rgba(249,115,22,.22) 1px, transparent 1px),
          linear-gradient(90deg, rgba(249,115,22,.22) 1px, transparent 1px),
          linear-gradient(rgba(192,132,252,.14) 1px, transparent 1px),
          linear-gradient(90deg, rgba(192,132,252,.14) 1px, transparent 1px);
        background-size: 25% 25%, 25% 25%, 5% 5%, 5% 5%; }

      .rx-trace { background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--ac) 22%, transparent), transparent);
        animation: rx-trace 2.4s ease-in-out infinite; }
      @keyframes rx-trace { 0% { transform: translateX(-100%); } 100% { transform: translateX(100%); } }

      .rx-scan::after { content: ''; position: absolute; inset: 0; height: 34%;
        background: linear-gradient(180deg, transparent, rgba(249,115,22,.3) 48%, rgba(232,121,249,.22) 52%, transparent);
        animation: rx-sweep 1.5s cubic-bezier(.45,0,.55,1) infinite; }
      @keyframes rx-sweep { 0% { transform: translateY(-40%); opacity: 0; } 18% { opacity: 1; } 82% { opacity: 1; } 100% { transform: translateY(300%); opacity: 0; } }

      .rx-ring { animation: rx-pulse 3.3s ease-out infinite; }
      @keyframes rx-pulse { 0% { transform: scale(.55); opacity: 0; } 22% { opacity: .85; } 100% { transform: scale(1.5); opacity: 0; } }

      .rx-toast { animation: rx-rise .26s cubic-bezier(.2,.9,.3,1); }
      @keyframes rx-rise { from { transform: translateY(9px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }

      @media (prefers-reduced-motion: reduce) {
        .rx-ring, .rx-scan::after, .rx-toast, .rx-trace { animation: none !important; }
        .rx-root * { transition-duration: .01ms !important; }
      }
    `}</style>
  );
}