//desktop PWA — ReaganXS Studio
'use client';

import {
  useCallback, useEffect, useMemo, useRef, useState,
  type CSSProperties, type PointerEvent as RPE,
} from 'react';
import { MODELS, DEFAULT_MODEL, isModelId, type ModelId } from '@/lib/models';

/* ════════════════════════════════════════════════════════════════════════
   Two separate passes, both fully local. No upload, no size ceiling.

   COMPRESS — plays the clip once through requestVideoFrameCallback and
   encodes every presented frame with a timestamp derived from its own
   mediaTime. No pixel chain, so the encoder keeps up easily; wall time is
   about the clip length and never longer. Quality comes from a generous
   bit-per-pixel budget, not from filtering.

   RESTORE  — opt-in second pass. Seeks frame by frame so the denoise /
   deband / crisp / tone chain and optional neural upscale can take as long
   as they need, then stamps each frame explicitly. Runs on the source, not
   on the compressed file, so there is no generation loss.
   ════════════════════════════════════════════════════════════════════════ */

const API = (process.env.NEXT_PUBLIC_API_URL || process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:4000').trim().replace(/\/+$/, '');
const K_SESSION = 'rx_studio_session';
const K_PARAMS = 'rx_studio_v6';

type Tier = 'demo' | 'free' | 'premium' | 'desktop';
type Kind = 'image' | 'video' | 'audio';
type Codec = 'av1' | 'vp9';
type Res = 'source' | 480 | 720 | 1080 | 1440 | 2160;
type Pass = 'compress' | 'restore';

type P = {
  codec: Codec; quality: number; resolution: Res; fps: 24 | 30 | 60;
  speed: 0.5 | 1 | 2; audio: boolean; guard: boolean;
  clean: number; smooth: number; crisp: number; tone: number;
  upscale: 1 | 2 | 4; neural: boolean; model: ModelId;
};

const DEF: P = {
  codec: 'av1', quality: 82, resolution: 1080, fps: 30, speed: 1,
  audio: true, guard: true,
  clean: 24, smooth: 20, crisp: 30, tone: 4, upscale: 1, neural: false, model: DEFAULT_MODEL,
};

type Src = {
  kind: Kind; file: File; url: string; w: number; h: number;
  ow: number; oh: number; dur: number; bmp: ImageBitmap | null;
};

type Out = {
  pass: Pass; blob: Blob; url: string; bytes: number; w: number; h: number;
  codec: Codec | null; frames: number; secs: number; ms: number; note: string;
};

type Job = { on: boolean; pass: Pass | null; label: string; pct: number; frames: number; total: number; ms: number; err: string | null };

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const bytes = (n: number) => !n ? '0 B' : n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(2)} GB`;
const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const tc = (s: number) => { s = Math.max(0, s || 0); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}.${String(Math.floor((s % 1) * 100)).padStart(2, '0')}`; };
const rd = <T,>(k: string, f: T): T => { try { const r = localStorage.getItem(k); return r ? { ...f, ...JSON.parse(r) } : f; } catch { return f; } };
const wr = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* quota */ } };

/** Bit-per-pixel budget from the quality dial. AV1 needs far less than VP9. */
function budget(p: P, w: number, h: number) {
  const q = p.quality / 100;
  const bpp = (0.028 + q * q * 0.26) * (p.codec === 'vp9' ? 1.45 : 1);
  return Math.round(clamp(w * h * p.fps * bpp, 250_000, 120_000_000));
}
function dims(s: Src, p: P, pass: Pass) {
  if (s.kind === 'image') {
    const f = pass === 'restore' ? p.upscale : 1;
    const cap = 8192;
    const k = Math.min(1, cap / Math.max(s.w * f, s.h * f));
    return { w: even(s.w * f * k), h: even(s.h * f * k) };
  }
  const lim = p.resolution === 'source' ? Math.max(s.w, s.h) : p.resolution;
  const k = Math.min(1, lim / Math.max(s.w, s.h));
  return { w: even(s.w * k), h: even(s.h * k) };
}

const AV1 = ['av01.0.09M.08', 'av01.0.08M.08', 'av01.0.05M.08', 'av01.0.04M.08'];
const VP9 = ['vp09.00.51.08', 'vp09.00.41.08', 'vp09.00.40.08'];
type VE = { isConfigSupported(c: unknown): Promise<{ supported?: boolean }> };
async function pickCodec(p: P, w: number, h: number, bps: number) {
  if (typeof window === 'undefined' || !('VideoEncoder' in window)) return null;
  const V = (window as unknown as { VideoEncoder: VE }).VideoEncoder;
  for (const kind of (p.codec === 'av1' ? ['av1', 'vp9'] : ['vp9', 'av1']) as Codec[]) {
    for (const codec of kind === 'av1' ? AV1 : VP9) {
      try {
        const r = await V.isConfigSupported({ codec, width: w, height: h, bitrate: bps, framerate: p.fps, latencyMode: 'quality' });
        if (r?.supported) return { codec, kind };
      } catch { /* next */ }
    }
  }
  return null;
}

/* ── sound ─────────────────────────────────────────────────────────────── */
class Sfx {
  private c: AudioContext | null = null;
  muted = false;
  private get() { try { if (!this.c) { const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!C) return null; this.c = new C(); } if (this.c.state === 'suspended') void this.c.resume(); return this.c; } catch { return null; } }
  t(f: number, d = .07, ty: OscillatorType = 'sine', g = .022) {
    if (this.muted) return; const c = this.get(); if (!c) return;
    const n = c.currentTime, o = c.createOscillator(), a = c.createGain();
    o.type = ty; o.frequency.setValueAtTime(f, n);
    a.gain.setValueAtTime(.0001, n); a.gain.linearRampToValueAtTime(g, n + .008); a.gain.exponentialRampToValueAtTime(.0001, n + d);
    o.connect(a); a.connect(c.destination); o.start(n); o.stop(n + d + .03);
  }
  tick() { this.t(1180, .03, 'square', .01); }
  pick() { this.t(660, .07, 'triangle', .02); }
  open() { this.t(392, .08); setTimeout(() => this.t(587, .09, 'sine', .018), 55); }
  good() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.t(f, .22, 'triangle', .018), i * 70)); }
  bad() { this.t(196, .2, 'sawtooth', .016); setTimeout(() => this.t(147, .26, 'sine', .016), 85); }
  bye() { this.c?.close().catch(() => undefined); this.c = null; }
}

/* ── pixel chain (restore only) ────────────────────────────────────────── */
type Scr = { a: Uint8ClampedArray; b: Uint8ClampedArray; n: number };
const scr = (s: Scr | null, n: number): Scr => s && s.n === n ? s : { a: new Uint8ClampedArray(n), b: new Uint8ClampedArray(n), n };

function blur(src: Uint8ClampedArray, s: Scr, w: number, h: number) {
  const { a, b } = s, st = w * 4, lx = (w - 1) * 4, ly = (h - 1) * st;
  for (let y = 0; y < h; y++) { const r = y * st; for (let c = 0; c < 3; c++) { let sum = src[r + c] * 2 + src[r + (w > 1 ? 4 : 0) + c]; for (let x = 0; x < w; x++) { a[r + x * 4 + c] = sum / 3; sum += src[r + (x + 2 < w ? (x + 2) * 4 : lx) + c] - src[r + (x > 0 ? (x - 1) * 4 : 0) + c]; } } }
  for (let x = 0; x < w; x++) { const col = x * 4; for (let c = 0; c < 3; c++) { let sum = a[col + c] * 2 + a[(h > 1 ? st : 0) + col + c]; for (let y = 0; y < h; y++) { b[y * st + col + c] = sum / 3; sum += a[(y + 2 < h ? (y + 2) * st : ly) + col + c] - a[(y > 0 ? (y - 1) * st : 0) + col + c]; } } }
}
function noise(i: number) { let x = (i ^ 0x9e3779b9) >>> 0; x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0; x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0; return (((x ^ (x >>> 16)) >>> 0) / 4294967295) - .5; }

/** Cheap banding guard used during compress: dither only, never a blur. */
function guard(img: ImageData, seed: number) {
  const d = img.data;
  for (let i = 0, px = 0; i < d.length; i += 4, px++) { const n = noise(px + seed) * 1.1; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
}

function chain(img: ImageData, p: P, s: Scr, seed = 0) {
  const w = img.width, h = img.height, d = img.data, n = d.length;
  const cl = p.clean / 100, sm = p.smooth / 100, cr = p.crisp / 100;
  const ct = 1 + p.tone / 100, sat = 1 + p.tone / 140;
  if (cl > 0) { blur(d, s, w, h); const b = s.b; for (let i = 0; i < n; i += 4) for (let c = 0; c < 3; c++) { const v = d[i + c], u = b[i + c]; d[i + c] = v + (u - v) * (cl * Math.max(0, 1 - Math.abs(v - u) / 26)); } }
  if (sm > 0 || p.tone !== 0) {
    const amp = sm * 2.6;
    for (let i = 0, px = 0; i < n; i += 4, px++) {
      let r = d[i], g = d[i + 1], bl = d[i + 2];
      if (sm > 0) { const q = noise(px + seed) * amp; r += q; g += q; bl += q; }
      if (p.tone !== 0) { r = (r - 128) * ct + 128; g = (g - 128) * ct + 128; bl = (bl - 128) * ct + 128; const l = .2126 * r + .7152 * g + .0722 * bl; r = l + (r - l) * sat; g = l + (g - l) * sat; bl = l + (bl - l) * sat; }
      d[i] = r; d[i + 1] = g; d[i + 2] = bl;
    }
  }
  if (cr > 0) { blur(d, s, w, h); const b = s.b, k = cr * 1.75; for (let i = 0; i < n; i += 4) for (let c = 0; c < 3; c++) { const v = d[i + c], t = (v - b[i + c]) * k; d[i + c] = v + (t > 36 ? 36 : t < -36 ? -36 : t); } }
  return img;
}

function scaleTo(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, tw: number, th: number) {
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  let cw = sw, ch = sh, cur = src;
  while (cw * 2 < tw && ch * 2 < th) {
    const c = document.createElement('canvas'); c.width = Math.round(cw * 2); c.height = Math.round(ch * 2);
    const x = c.getContext('2d'); if (!x) break;
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(cur, 0, 0, c.width, c.height);
    cur = c; cw = c.width; ch = c.height;
  }
  ctx.clearRect(0, 0, tw, th); ctx.drawImage(cur, 0, 0, tw, th);
}
const toBlob = (c: HTMLCanvasElement, t: string, q: number) => new Promise<Blob>((r, j) => c.toBlob((b) => b ? r(b) : j(new Error('encode failed')), t, q));

/* ── WebM writer: clusters flush to Blob parts, so length is disk-bound ── */
class B {
  b: Uint8Array; n = 0;
  constructor(c = 4096) { this.b = new Uint8Array(c); }
  private need(k: number) { if (this.n + k <= this.b.length) return; let c = this.b.length * 2; while (c < this.n + k) c *= 2; const t = new Uint8Array(c); t.set(this.b.subarray(0, this.n)); this.b = t; }
  u8(v: number) { this.need(1); this.b[this.n++] = v & 255; }
  raw(a: Uint8Array) { this.need(a.length); this.b.set(a, this.n); this.n += a.length; }
  id(a: number[]) { for (const v of a) this.u8(v); }
  be(v: number, k: number) { for (let i = k - 1; i >= 0; i--) this.u8(Math.floor(v / 2 ** (8 * i))); }
  i16(v: number) { const x = v < 0 ? v + 65536 : v; this.u8(x >> 8); this.u8(x); }
  f64(v: number) { const t = new Uint8Array(8); new DataView(t.buffer).setFloat64(0, v); this.raw(t); }
  vint(v: number) { let k = 1; while (k < 8 && v >= 2 ** (7 * k) - 1) k++; for (let i = k - 1; i >= 0; i--) this.u8(Math.floor(v / 2 ** (8 * i))); this.b[this.n - k] |= 1 << (8 - k); }
  el(id: number[], p: B) { this.id(id); this.vint(p.n); this.raw(this.b.subarray(0, 0)); this.raw(p.b.subarray(0, p.n)); }
  u(id: number[], v: number) { let k = 1; while (k < 8 && v >= 2 ** (8 * k)) k++; const p = new B(k); p.be(v, k); this.el(id, p); }
  f(id: number[], v: number) { const p = new B(8); p.f64(v); this.el(id, p); }
  s(id: number[], v: string) { const p = new B(v.length || 1); for (let i = 0; i < v.length; i++) p.u8(v.charCodeAt(i)); this.el(id, p); }
  bin(id: number[], v: Uint8Array) { const p = new B(v.length || 1); p.raw(v); this.el(id, p); }
  take() { const c = new Uint8Array(this.n); c.set(this.b.subarray(0, this.n)); return c; }
}
function opusHead(ch: number, skip: number) {
  const b = new Uint8Array(19), d = new DataView(b.buffer);
  'OpusHead'.split('').forEach((c, i) => b[i] = c.charCodeAt(0));
  b[8] = 1; b[9] = ch; d.setUint16(10, skip, true); d.setUint32(12, 48000, true); d.setInt16(16, 0, true);
  return b;
}
type AC = { d: Uint8Array; us: number };
class Mux {
  private parts: BlobPart[] = []; private cl: B | null = null; private ms = 0;
  private ai = 0; private av: boolean;
  constructor(cfg: { codec?: 'V_AV1' | 'V_VP9'; priv?: Uint8Array | null; w?: number; h?: number; fps?: number; audio?: { head: Uint8Array; delay: number; ch: number } | null; ms: number }, private a: AC[] = []) {
    this.av = !!cfg.codec;
    const hd = new B(600), eb = new B(64);
    eb.u([0x42, 0x86], 1); eb.u([0x42, 0xf7], 1); eb.u([0x42, 0xf2], 4); eb.u([0x42, 0xf3], 8);
    eb.s([0x42, 0x82], 'webm'); eb.u([0x42, 0x87], 2); eb.u([0x42, 0x85], 2);
    hd.el([0x1a, 0x45, 0xdf, 0xa3], eb);
    hd.id([0x18, 0x53, 0x80, 0x67]); hd.raw(new Uint8Array([1, 255, 255, 255, 255, 255, 255, 255]));
    const inf = new B(96);
    inf.u([0x2a, 0xd7, 0xb1], 1e6); inf.f([0x44, 0x89], Math.max(1, cfg.ms));
    inf.s([0x4d, 0x80], 'ReaganXS'); inf.s([0x57, 0x41], 'ReaganXS Studio');
    hd.el([0x15, 0x49, 0xa9, 0x66], inf);
    const tr = new B(400);
    if (cfg.codec) {
      const v = new B(140);
      v.u([0xd7], 1); v.u([0x73, 0xc5], 1); v.u([0x83], 1); v.s([0x86], cfg.codec);
      v.u([0x23, 0xe3, 0x83], Math.round(1e9 / (cfg.fps || 30)));
      if (cfg.priv?.length) v.bin([0x63, 0xa2], cfg.priv);
      const g = new B(24); g.u([0xb0], cfg.w || 2); g.u([0xba], cfg.h || 2); v.el([0xe0], g);
      tr.el([0xae], v);
    }
    if (cfg.audio) {
      const n = cfg.codec ? 2 : 1, t = new B(170);
      t.u([0xd7], n); t.u([0x73, 0xc5], n); t.u([0x83], 2); t.s([0x86], 'A_OPUS');
      t.bin([0x63, 0xa2], cfg.audio.head); t.u([0x56, 0xaa], cfg.audio.delay); t.u([0x56, 0xbb], 8e7);
      const g = new B(24); g.f([0xb5], 48000); g.u([0x9f], cfg.audio.ch); t.el([0xe1], g);
      tr.el([0xae], t);
    }
    hd.el([0x16, 0x54, 0xae, 0x6b], tr);
    this.parts.push(hd.take());
  }
  private flush() { if (this.cl) { this.parts.push(this.cl.take()); this.cl = null; } }
  private open(ms: number) { this.flush(); this.cl = new B(1 << 18); this.ms = Math.max(0, Math.round(ms)); const t = new B(16); t.u([0xe7], this.ms); this.cl.raw(t.take()); }
  private put(track: number, d: Uint8Array, us: number, key: boolean) {
    const ms = Math.round(us / 1000);
    if (!this.cl || (this.av && track === 1 && key) || ms - this.ms > 1000) this.open(ms);
    let rel = ms - this.ms; if (rel < -32000 || rel > 32000) { this.open(ms); rel = 0; }
    const b = new B(d.length + 8); b.vint(track); b.i16(rel); b.u8(key ? 0x80 : 0); b.raw(d);
    const w = new B(b.n + 8); w.el([0xa3], b); this.cl!.raw(w.take());
  }
  video(us: number, d: Uint8Array, key: boolean) {
    const t = this.av ? 2 : 1;
    while (this.ai < this.a.length && this.a[this.ai].us <= us) { const x = this.a[this.ai++]; this.put(t, x.d, x.us, true); }
    this.put(1, d, us, key);
  }
  audioOnly(us: number, d: Uint8Array) { this.put(1, d, us, true); }
  done() { const t = this.av ? 2 : 1; while (this.ai < this.a.length) { const x = this.a[this.ai++]; this.put(t, x.d, x.us, true); } this.flush(); return new Blob(this.parts, { type: 'video/webm' }); }
}
const desc = (d: unknown): Uint8Array | null => d instanceof ArrayBuffer ? new Uint8Array(d) : ArrayBuffer.isView(d) ? new Uint8Array((d as ArrayBufferView).buffer.slice((d as ArrayBufferView).byteOffset, (d as ArrayBufferView).byteOffset + (d as ArrayBufferView).byteLength)) : null;
const skipOf = (h: Uint8Array | null) => h && h.length >= 12 ? h[10] | (h[11] << 8) : 312;

async function sane(blob: Blob, w: number, secs: number, audioOnly: boolean) {
  if (blob.size < 512) return false;
  const u = URL.createObjectURL(blob), el = document.createElement(audioOnly ? 'audio' : 'video');
  el.preload = 'metadata'; (el as HTMLVideoElement).muted = true;
  const ok = await new Promise<boolean>((r) => {
    const t = window.setTimeout(() => r(false), 12000);
    el.onloadedmetadata = () => { clearTimeout(t); const d = el.duration; r((audioOnly || (el as HTMLVideoElement).videoWidth === w) && (!isFinite(d) || (d > secs * .55 && d < secs * 1.7))); };
    el.onerror = () => { clearTimeout(t); r(false); };
    el.src = u;
  });
  el.removeAttribute('src'); el.load(); URL.revokeObjectURL(u);
  return ok;
}

/* ── audio tap: bounded memory, any file size ──────────────────────────── */
const TAP = `class T extends AudioWorkletProcessor{constructor(){super();this.n=0;this.b=new Float32Array(1920);this.on=true;this.port.onmessage=e=>{if(e.data==='stop')this.on=false}}process(i){if(!this.on)return false;const p=i[0];if(!p||!p.length)return true;const L=p[0],R=p.length>1?p[1]:p[0];let k=0;while(k<L.length){const t=Math.min(960-this.n,L.length-k);this.b.set(L.subarray(k,k+t),this.n);this.b.set(R.subarray(k,k+t),960+this.n);this.n+=t;k+=t;if(this.n===960){const o=this.b.slice(0);this.port.postMessage(o,[o.buffer]);this.n=0}}return true}}registerProcessor('rx-tap',T);`;

/* ── icons ─────────────────────────────────────────────────────────────── */
const ic = (d: React.ReactNode) => ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);
const IBolt = ic(<path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" />);
const IFolder = ic(<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" />);
const IDown = ic(<><path d="M12 3v12" /><path d="m7 11 5 5 5-5" /><path d="M4 20h16" /></>);
const IPlay = ic(<path d="M7 4.5 19 12 7 19.5Z" />);
const IPause = ic(<path d="M8.5 4.5v15M15.5 4.5v15" />);
const ISound = ic(<><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" /><path d="M16 9a4.5 4.5 0 0 1 0 6" /><path d="M18.8 6.4a8 8 0 0 1 0 11.2" /></>);
const IMute = ic(<><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4Z" /><path d="m16.5 9.5 5 5M21.5 9.5l-5 5" /></>);
const IClose = ic(<path d="m6 6 12 12M18 6 6 18" />);
const IKey = ic(<><circle cx="8" cy="12" r="4" /><path d="M12 12h9M17.5 12v3.2M20 12v2.2" /></>);
const IOut = ic(<><path d="M14 4.5h4.5a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H14" /><path d="M10 8.5 6 12l4 3.5M6 12h9" /></>);
const ISpark = ic(<path d="M12 3.5 13.7 9l5.5 1.7-5.5 1.7L12 18l-1.7-5.6L4.8 10.7 10.3 9Z" />);
const IWave = ic(<path d="M2 12h3l2.2-6 3 13 3-9.5 2.3 5.5H22" />);
const IFilm = ic(<><rect x="2.5" y="4.5" width="19" height="15" rx="2" /><path d="M7 4.5v15M17 4.5v15M2.5 12h19" /></>);
const IImg = ic(<><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="9.5" r="1.6" /><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5" /></>);
const IMusic = ic(<><path d="M9 18V5.5l11-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="15.5" r="2.5" /></>);
const IInf = ic(<path d="M6.5 8.5a3.5 3.5 0 1 0 0 7c2.5 0 3.5-3.5 5.5-3.5s3 3.5 5.5 3.5a3.5 3.5 0 1 0 0-7c-2.5 0-3.5 3.5-5.5 3.5S9 8.5 6.5 8.5Z" />);
const ILock = ic(<><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d="M8 10.5V7.6a4 4 0 0 1 8 0v2.9" /></>);
const IReset = ic(<><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1" /><path d="M3 4v5h5" /></>);
const IBack = ic(<><path d="M18 5.5v13L8.5 12Z" /><path d="M6 5.5v13" /></>);
const IFwd = ic(<><path d="M6 5.5v13L15.5 12Z" /><path d="M18 5.5v13" /></>);
const IInstall = ic(<><rect x="4" y="3.5" width="16" height="17" rx="2.5" /><path d="M12 7.5v7M9 11.5l3 3 3-3" /></>);

/* ── atoms ─────────────────────────────────────────────────────────────── */
const TONE: Record<string, string> = {
  n: 'border-white/12 bg-white/[.04] text-[#c9b3a3]',
  o: 'border-[#f97316]/40 bg-[#f97316]/12 text-[#fdba74]',
  v: 'border-[#c084fc]/40 bg-[#c084fc]/12 text-[#d8b4fe]',
  c: 'border-[#22d3ee]/40 bg-[#22d3ee]/12 text-[#67e8f9]',
  l: 'border-[#a3e635]/40 bg-[#a3e635]/12 text-[#bef264]',
  r: 'border-[#fb7185]/40 bg-[#fb7185]/12 text-[#fda4af]',
  a: 'border-[#fbbf24]/40 bg-[#fbbf24]/12 text-[#fcd34d]',
};
const Chip = ({ children, t = 'n' }: { children: React.ReactNode; t?: keyof typeof TONE }) =>
  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[3px] text-[10px] font-medium tracking-wide ${TONE[t]}`}>{children}</span>;

const Panel = ({ title, icon, right, children }: { title: string; icon?: React.ReactNode; right?: React.ReactNode; children: React.ReactNode }) => (
  <section className="rounded-2xl border border-white/[.07] bg-[#1c140f]/80">
    <header className="flex items-center gap-2 border-b border-white/[.06] px-3.5 py-2.5">
      <span className="text-[#f97316]">{icon}</span>
      <h2 className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#c9b3a3]">{title}</h2>
      <div className="ml-auto flex items-center gap-1.5">{right}</div>
    </header>
    <div className="p-3.5">{children}</div>
  </section>
);

function Slide({ label, v, min, max, step = 1, unit = '', accent = '#f97316', on, done, hint, off }: {
  label: string; v: number; min: number; max: number; step?: number; unit?: string;
  accent?: string; on: (n: number) => void; done?: () => void; hint?: string; off?: boolean;
}) {
  return (
    <label className={`block select-none ${off ? 'opacity-40' : ''}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        <span className="text-[11px] font-medium text-[#c9b3a3]">{label}</span>
        <span className="font-mono text-[11px] tabular-nums" style={{ color: accent }}>{v > 0 && min < 0 ? '+' : ''}{v}{unit}</span>
      </div>
      <input type="range" className="rx-range" min={min} max={max} step={step} value={v} disabled={off} aria-label={label}
        onChange={(e) => on(Number(e.target.value))} onPointerUp={done} onKeyUp={done}
        style={{ '--pct': `${((v - min) / (max - min)) * 100}%`, '--accent': accent } as CSSProperties} />
      {hint ? <p className="mt-1 text-[10px] leading-snug text-[#8d7566]">{hint}</p> : null}
    </label>
  );
}

function Seg<T extends string | number>({ label, v, opts, on, accent = '#f97316', off }: {
  label?: string; v: T; opts: { v: T; l: string }[]; on: (t: T) => void; accent?: string; off?: boolean;
}) {
  return (
    <div className={off ? 'opacity-40' : ''}>
      {label ? <p className="mb-1.5 text-[11px] font-medium text-[#c9b3a3]">{label}</p> : null}
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${opts.length},minmax(0,1fr))` }}>
        {opts.map((o) => (
          <button key={String(o.v)} type="button" disabled={off} onClick={() => on(o.v)}
            className="rounded-lg border py-1.5 font-mono text-[10.5px] transition"
            style={o.v === v ? { borderColor: `${accent}80`, background: `${accent}1f`, color: accent } : { borderColor: 'rgba(255,255,255,.07)', background: 'rgba(255,255,255,.02)', color: '#8d7566' }}>
            {o.l}
          </button>
        ))}
      </div>
    </div>
  );
}

const Toggle = ({ label, on, click, icon, off }: { label: string; on: boolean; click: () => void; icon?: React.ReactNode; off?: boolean }) => (
  <button type="button" onClick={click} aria-pressed={on} disabled={off}
    className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] transition disabled:opacity-40 ${on ? 'border-[#f97316]/45 bg-[#f97316]/12 text-[#fdba74]' : 'border-white/10 bg-white/[.03] text-[#8d7566] hover:border-white/20 hover:text-[#c9b3a3]'}`}>
    {icon}{label}
  </button>
);

const Meter = ({ v, accent, label }: { v: number; accent: string; label: string }) => (
  <div className="flex items-center gap-2">
    <span className="w-12 shrink-0 text-[10px] uppercase tracking-wider text-[#8d7566]">{label}</span>
    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[.06]">
      <div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${clamp(v, 0, 100)}%`, background: accent }} />
    </div>
  </div>
);

/* ── gate ──────────────────────────────────────────────────────────────── */
function Gate({ enter, sfx, muted, mute, install, canInstall, caps }: {
  enter: (s: { email: string; tier: Tier; demo: boolean }) => void;
  sfx: Sfx; muted: boolean; mute: () => void; install: () => void; canInstall: boolean;
  caps: { wc: boolean; av1: boolean };
}) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState('');
  const [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null), [locked, setLocked] = useState<Tier | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setErr(null); setLocked(null);
    if (!email.trim() || !pw) { setErr('Enter your account email and password.'); sfx.bad(); return; }
    setBusy(true);
    try {
      const r = await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim(), password: pw }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d?.message || `Sign-in failed (${r.status})`);
      const token = d?.token || d?.accessToken;
      if (!token) throw new Error('No session token returned.');
      const me = await fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
      const md = await me.json().catch(() => ({}));
      const tier: Tier = md?.user?.tier || d?.user?.tier || 'free';
      localStorage.setItem('token', token); localStorage.setItem('tier', tier);
      if (tier !== 'premium' && tier !== 'desktop') { setLocked(tier); sfx.bad(); return; }
      sfx.good(); enter({ email: md?.user?.email || email.trim(), tier, demo: false });
    } catch (e) { setErr(e instanceof Error ? e.message : 'Could not reach the API.'); sfx.bad(); }
    finally { setBusy(false); }
  };

  return (
    <div className="rx relative flex h-full w-full flex-col overflow-hidden bg-[#120d0a] text-[#f7ece4]">
      <div className="rx-aurora pointer-events-none absolute inset-0" />
      <div className="rx-grain pointer-events-none absolute inset-0" />
      <header className="relative z-10 flex h-11 shrink-0 items-center gap-3 border-b border-white/[.07] bg-[#160f0b]/70 px-4 backdrop-blur-xl">
        <span className="flex gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-[#fb7185]/80" /><i className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]/80" /><i className="h-2.5 w-2.5 rounded-full bg-[#a3e635]/80" /></span>
        <span className="text-[12px] font-semibold">Reagan<span className="text-[#c084fc]">XS</span> Studio</span>
        <Chip t="l"><IInf size={10} /> NO SIZE CAP</Chip>
        <div className="ml-auto flex items-center gap-2">
          {canInstall ? <button type="button" onClick={install} className="flex items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-2.5 py-1 text-[11px] text-[#d8b4fe]"><IInstall size={13} /> Install</button> : null}
          <button type="button" onClick={mute} aria-label={muted ? 'Unmute' : 'Mute'} className={`rounded-lg border p-1.5 ${muted ? 'border-white/10 text-[#8d7566]' : 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#67e8f9]'}`}>{muted ? <IMute size={14} /> : <ISound size={14} />}</button>
        </div>
      </header>

      <div className="rx-scroll relative z-10 flex-1 overflow-y-auto">
        <div className="mx-auto grid min-h-full max-w-6xl items-center gap-10 px-6 py-10 lg:grid-cols-[1.05fr_.95fr]">
          <div className="space-y-7">
            <Chip t="v"><ILock size={11} /> PREMIUM GATE</Chip>
            <h1 className="text-[40px] font-semibold leading-[1.03] tracking-tight sm:text-[54px]">
              Compress now.<br />
              <span className="bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] bg-clip-text text-transparent">Restore only if you want to.</span>
            </h1>
            <p className="max-w-lg text-[15px] leading-relaxed text-[#c9b3a3]">
              Two separate passes, both on this machine. Compression plays the clip once and encodes
              every frame at a generous bit budget — nothing is uploaded, so there is no queue and no
              ceiling. If the result looks crushed, run Restore as a second, optional pass.
            </p>
            <div className="grid gap-2.5 sm:grid-cols-2">
              {[
                { i: <IBolt size={15} />, t: 'Compress', d: 'One playback pass · frame-exact timestamps' },
                { i: <ISpark size={15} />, t: 'Restore', d: 'Opt-in chain · runs on the source, not the lossy copy' },
                { i: <IInf size={15} />, t: 'Any size', d: 'Streams from disk · memory stays bounded' },
                { i: <IFilm size={15} />, t: caps.wc ? 'WebCodecs ready' : 'Encoder unavailable', d: caps.av1 ? 'AV1 first, VP9 fallback' : 'VP9 fallback path' },
              ].map((f) => (
                <div key={f.t} className="rounded-xl border border-white/[.07] bg-white/[.025] p-3.5 transition hover:border-[#f97316]/30 hover:bg-white/[.05]">
                  <div className="mb-1.5 flex items-center gap-2 text-[#f97316]">{f.i}<span className="text-[12.5px] font-semibold text-[#f7ece4]">{f.t}</span></div>
                  <p className="text-[11.5px] leading-snug text-[#8d7566]">{f.d}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2"><Chip t="l">AV1 · VP9 · OPUS</Chip><Chip t="c">0 BYTES UPLOADED</Chip><Chip t="r">NO VP8 · NO H.264</Chip></div>
          </div>

          <div className="relative">
            <div className="absolute -inset-3 rounded-[26px] opacity-60 blur-2xl" style={{ background: 'conic-gradient(from 210deg,rgba(249,115,22,.35),rgba(232,121,249,.3),rgba(34,211,238,.28),rgba(163,230,53,.22),rgba(249,115,22,.35))' }} />
            <div className="relative rounded-[22px] border border-white/[.1] bg-[#1a120d]/90 p-6 backdrop-blur-2xl">
              <div className="mb-5 flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-[#f97316] to-[#e879f9] text-black"><IBolt size={18} /></span>
                <div><h2 className="text-[15px] font-semibold leading-tight">Sign in to Studio</h2><p className="text-[11px] text-[#8d7566]">Premium or Desktop required</p></div>
              </div>
              <form onSubmit={submit} className="space-y-3">
                {([['rx-e', 'Account email', 'email', email, setEmail, 'you@studio.com'], ['rx-p', 'Password', 'password', pw, setPw, '••••••••']] as const).map(([id, lab, type, val, set, ph]) => (
                  <div key={id}>
                    <label htmlFor={id} className="mb-1.5 block text-[11px] font-medium text-[#c9b3a3]">{lab}</label>
                    <input id={id} type={type} value={val} onChange={(e) => set(e.target.value)} placeholder={ph}
                      autoComplete={type === 'email' ? 'username' : 'current-password'}
                      className="w-full rounded-xl border border-white/10 bg-[#120d0a] px-3.5 py-2.5 text-[13px] outline-none transition placeholder:text-[#6d5a4e] focus:border-[#f97316]/60 focus:ring-2 focus:ring-[#f97316]/20" />
                  </div>
                ))}
                {err ? <p className="rounded-xl border border-[#fb7185]/35 bg-[#fb7185]/10 px-3 py-2 text-[11.5px] text-[#fda4af]">{err}</p> : null}
                {locked ? (
                  <div className="rounded-xl border border-[#fbbf24]/35 bg-[#fbbf24]/10 px-3 py-2.5">
                    <p className="text-[11.5px] text-[#fcd34d]">Signed in on <strong className="uppercase">{locked}</strong>. Studio needs Premium or Desktop.</p>
                    <a href="/settings" className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] px-3 py-1.5 text-[11px] font-semibold text-black"><ISpark size={12} /> Upgrade</a>
                  </div>
                ) : null}
                <button type="submit" disabled={busy} className="w-full rounded-xl bg-gradient-to-r from-[#f97316] via-[#fb923c] to-[#e879f9] py-2.5 text-[13px] font-semibold text-black transition hover:brightness-110 disabled:opacity-50">{busy ? 'Verifying…' : 'Enter Studio'}</button>
              </form>
              <div className="my-4 flex items-center gap-3"><span className="h-px flex-1 bg-white/[.08]" /><span className="text-[10px] uppercase tracking-[.18em] text-[#6d5a4e]">or</span><span className="h-px flex-1 bg-white/[.08]" /></div>
              <button type="button" onClick={() => { sfx.open(); enter({ email: 'studio@reaganxs.local', tier: 'desktop', demo: true }); }}
                className="w-full rounded-xl border border-[#22d3ee]/35 bg-[#22d3ee]/[.07] py-2.5 text-[12.5px] font-medium text-[#67e8f9] transition hover:bg-[#22d3ee]/15">
                Explore a local demo session
              </button>
              <p className="mt-2.5 text-center text-[10.5px] text-[#6d5a4e]">Same pipeline. No account, no upload.</p>
            </div>
          </div>
        </div>
      </div>
      <footer className="relative z-10 flex h-7 shrink-0 items-center gap-3 border-t border-white/[.07] bg-[#160f0b]/80 px-4 font-mono text-[10px] text-[#6d5a4e]">
        <span>reaganxs.studio</span><span className="ml-auto">compress first · restore selectively</span>
      </footer>
    </div>
  );
}

/* ── page ──────────────────────────────────────────────────────────────── */
export default function Studio() {
  const sfxRef = useRef<Sfx>(new Sfx()); const sfx = sfxRef.current;
  const [boot, setBoot] = useState(false);
  const [sess, setSess] = useState<{ email: string; tier: Tier; demo: boolean } | null>(null);
  const [muted, setMuted] = useState(false);
  const [wide, setWide] = useState(true);
  const [pane, setPane] = useState<'stage' | 'controls'>('stage');
  const [help, setHelp] = useState(false);
  const [installEvt, setInstallEvt] = useState<{ prompt(): void } | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; t: 'ok' | 'warn' | 'info' }[]>([]);
  const [p, setP] = useState<P>(DEF);
  const [src, setSrc] = useState<Src | null>(null);
  const [outs, setOuts] = useState<Partial<Record<Pass, Out>>>({});
  const [view, setView] = useState<Pass>('compress');
  const [job, setJob] = useState<Job>({ on: false, pass: null, label: '', pct: 0, frames: 0, total: 0, ms: 0, err: null });
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [tin, setTin] = useState(0), [tout, setTout] = useState(0);
  const [split, setSplit] = useState(50);
  const [hold, setHold] = useState(false);
  const [drag, setDrag] = useState(false);
  const [caps, setCaps] = useState({ wc: false, av1: false, vp9: false });
  const [hw, setHw] = useState({ cores: 4, mem: 8, gpu: 'Detecting…' });
  const [fps, setFps] = useState(0);
  const [now, setNow] = useState('');

  const media = useRef<HTMLVideoElement | null>(null);
  const before = useRef<HTMLCanvasElement | null>(null);
  const after = useRef<HTMLCanvasElement | null>(null);
  const stage = useRef<HTMLDivElement | null>(null);
  const line = useRef<HTMLDivElement | null>(null);
  const fileIn = useRef<HTMLInputElement | null>(null);
  const work = useRef<HTMLCanvasElement | null>(null);
  const scratch = useRef<Scr | null>(null);
  const srcUrl = useRef<string | null>(null);
  const outUrls = useRef<string[]>([]);
  const abort = useRef(false);
  const timer = useRef<number | null>(null);
  const raf = useRef<number | null>(null);
  const splitDrag = useRef(false);
  const scrub = useRef<'play' | 'in' | 'out' | null>(null);
  const pRef = useRef(p); const srcRef = useRef<Src | null>(null); const trim = useRef({ a: 0, b: 0 });
  const lastT = useRef(-1);
  const ac = useRef<AudioContext | null>(null);
  const aSrc = useRef<MediaElementAudioSourceNode | null>(null);
  const aMon = useRef<GainNode | null>(null);
  const aCap = useRef<GainNode | null>(null);
  const aSink = useRef<GainNode | null>(null);
  const tap = useRef<AudioWorkletNode | null>(null);
  const tapUrl = useRef<string | null>(null);
  const audioCache = useRef<{ key: string; chunks: AC[]; head: Uint8Array; delay: number; ch: number; secs: number } | null>(null);

  useEffect(() => { pRef.current = p; }, [p]);
  useEffect(() => { srcRef.current = src; }, [src]);
  useEffect(() => { trim.current = { a: tin, b: tout }; }, [tin, tout]);

  const say = useCallback((text: string, t: 'ok' | 'warn' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToast((x) => [...x.slice(-2), { id, text, t }]);
    window.setTimeout(() => setToast((x) => x.filter((y) => y.id !== id)), 4000);
  }, []);
  const set = useCallback((q: Partial<P>) => setP((o) => ({ ...o, ...q })), []);
  const model = useMemo(() => MODELS.find((m) => m.id === p.model) || MODELS[0], [p.model]);

  useEffect(() => {
    const st = rd(K_PARAMS, DEF);
    setP({ ...st, model: isModelId(st.model) ? st.model : DEFAULT_MODEL, codec: st.codec === 'vp9' ? 'vp9' : 'av1' });
    const mq = window.matchMedia('(min-width:1120px)'); setWide(mq.matches);
    const onW = (e: MediaQueryListEvent) => setWide(e.matches); mq.addEventListener?.('change', onW);
    const bip = (e: Event) => { e.preventDefault(); setInstallEvt(e as unknown as { prompt(): void }); };
    window.addEventListener('beforeinstallprompt', bip);
    setCaps({ wc: 'VideoEncoder' in window && 'VideoFrame' in window, av1: AV1.some((c) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(`video/webm;codecs=${c}`)), vp9: typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm;codecs=vp9') });
    let gpu = 'Software rasteriser';
    try {
      const c = document.createElement('canvas');
      const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
      if (gl) { const d = gl.getExtension('WEBGL_debug_renderer_info'); const r = d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); if (typeof r === 'string') gpu = r.replace(/ANGLE \(|\)$/g, '').slice(0, 42); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
    } catch { /* fallback */ }
    setHw({ cores: navigator.hardwareConcurrency || 4, mem: (navigator as unknown as { deviceMemory?: number }).deviceMemory || 8, gpu });
    const s = rd<{ email?: string; tier?: Tier; demo?: boolean } | null>(K_SESSION, null);
    if (s?.email) setSess({ email: s.email, tier: s.tier || 'desktop', demo: !!s.demo });
    setBoot(true);
    const tick = () => setNow(new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    tick(); const iv = window.setInterval(tick, 1000);
    const v = document.createElement('video'); v.playsInline = true; v.preload = 'auto'; media.current = v;
    return () => {
      window.clearInterval(iv); window.removeEventListener('beforeinstallprompt', bip); mq.removeEventListener?.('change', onW);
      if (timer.current) clearInterval(timer.current); if (raf.current) cancelAnimationFrame(raf.current);
      if (srcUrl.current) URL.revokeObjectURL(srcUrl.current);
      outUrls.current.forEach(URL.revokeObjectURL);
      if (tapUrl.current) URL.revokeObjectURL(tapUrl.current);
      ac.current?.close().catch(() => undefined);
      v.pause(); v.removeAttribute('src'); v.load(); sfx.bye();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { sfx.muted = muted; }, [muted, sfx]);
  useEffect(() => { if (sess) wr(K_SESSION, sess); }, [sess]);
  useEffect(() => { wr(K_PARAMS, p); }, [p]);

  const graph = useCallback(() => {
    const el = media.current; if (!el) return null;
    try {
      if (!ac.current) { const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; if (!C) return null; try { ac.current = new C({ sampleRate: 48000 }); } catch { ac.current = new C(); } }
      const c = ac.current;
      if (!aSrc.current) {
        aSrc.current = c.createMediaElementSource(el);
        aSink.current = c.createGain(); aSink.current.gain.value = 0; aSink.current.connect(c.destination);
        aMon.current = c.createGain(); aMon.current.gain.value = 0; aSrc.current.connect(aMon.current); aMon.current.connect(c.destination);
        aCap.current = c.createGain(); aCap.current.gain.value = 1; aSrc.current.connect(aCap.current);
      }
      if (c.state === 'suspended') void c.resume();
      return c;
    } catch { return null; }
  }, []);

  const ensureTap = useCallback(async () => {
    const c = graph(); if (!c || !aCap.current || !aSink.current || !('audioWorklet' in c)) return null;
    try {
      if (!tapUrl.current) tapUrl.current = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
      if (!tap.current) {
        await c.audioWorklet.addModule(tapUrl.current);
        const t = new AudioWorkletNode(c, 'rx-tap', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
        aCap.current.connect(t); t.connect(aSink.current); tap.current = t;
      }
      return tap.current;
    } catch { return null; }
  }, [graph]);

  /* load — no ceiling */
  const load = useCallback(async (f: File) => {
    const n = f.name.toLowerCase();
    const img = f.type.startsWith('image/') || /\.(png|jpe?g|webp|avif|gif|bmp|tiff?)$/.test(n);
    const aud = !img && (f.type.startsWith('audio/') || /\.(mp3|wav|flac|m4a|aac|ogg|opus|weba)$/.test(n));
    const vid = !img && !aud && (f.type.startsWith('video/') || /\.(mp4|webm|mov|mkv|m4v|avi|ts)$/.test(n));
    if (!img && !aud && !vid) { say('Drop a video, an audio track or an image.', 'warn'); sfx.bad(); return; }

    abort.current = true;
    const el = media.current; if (el) { el.pause(); el.removeAttribute('src'); el.load(); }
    srcRef.current?.bmp?.close();
    if (srcUrl.current) URL.revokeObjectURL(srcUrl.current);
    outUrls.current.forEach(URL.revokeObjectURL); outUrls.current = [];
    audioCache.current = null; scratch.current = null;
    setOuts({}); setView('compress'); setPlaying(false); setTime(0); setTin(0); setTout(0);
    setJob({ on: false, pass: null, label: '', pct: 0, frames: 0, total: 0, ms: 0, err: null });

    const url = URL.createObjectURL(f); srcUrl.current = url;

    if (img) {
      try {
        const probe = new Image(); probe.decoding = 'async';
        await new Promise<void>((r, j) => { probe.onload = () => r(); probe.onerror = () => j(new Error('decode')); probe.src = url; });
        const ow = probe.naturalWidth, oh = probe.naturalHeight; probe.src = '';
        const cap = 4096, k = Math.min(1, cap / Math.max(ow, oh));
        const bmp = k < 1
          ? await createImageBitmap(f, { resizeWidth: even(ow * k), resizeHeight: even(oh * k), resizeQuality: 'high' }).catch(() => createImageBitmap(f))
          : await createImageBitmap(f);
        setSrc({ kind: 'image', file: f, url, w: bmp.width, h: bmp.height, ow, oh, dur: 0, bmp });
        sfx.open(); say(`${f.name} · ${ow}×${oh}${k < 1 ? ` → working ${bmp.width}×${bmp.height}` : ''}`, 'ok');
      } catch { say('Could not decode that image.', 'warn'); sfx.bad(); }
      return;
    }

    if (!el) return;
    const ok = await new Promise<boolean>((r) => {
      const fin = (g: boolean) => { el.onloadedmetadata = null; el.onerror = null; clearTimeout(t); r(g); };
      const t = window.setTimeout(() => fin(false), 30000);
      el.onloadedmetadata = () => fin(true); el.onerror = () => fin(false);
      el.src = url; el.load();
    });
    if (!ok) { say(aud ? 'This browser cannot decode that audio file.' : 'This browser cannot decode that clip. HEVC is unsupported in Chromium — try H.264 MP4 or WebM.', 'warn'); sfx.bad(); URL.revokeObjectURL(url); srcUrl.current = null; return; }
    const dur = isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
    const kind: Kind = aud || (!el.videoWidth && !el.videoHeight) ? 'audio' : 'video';
    setSrc({ kind, file: f, url, w: el.videoWidth || 1280, h: el.videoHeight || 720, ow: el.videoWidth, oh: el.videoHeight, dur, bmp: null });
    setTout(dur); graph(); lastT.current = -1;
    try { el.currentTime = 0; } catch { /* ignore */ }
    sfx.open(); say(`${f.name} · ${kind === 'audio' ? 'audio' : `${el.videoWidth}×${el.videoHeight}`} · ${tc(dur)} · ${bytes(f.size)}`, 'ok');
    if (!wide) setPane('stage');
  }, [say, sfx, wide, graph]);

  /* preview */
  useEffect(() => {
    if (!src) return;
    const out = outs[view];
    let id = 0, frames = 0, mark = performance.now();

    const still = async () => {
      const b = before.current, a = after.current; if (!b || !a || !src.bmp) return;
      const target = out ? await createImageBitmap(out.blob).catch(() => null) : null;
      const base = target || src.bmp;
      const cap = 1200, k = Math.min(1, cap / Math.max(base.width, base.height));
      const w = Math.max(2, Math.round(base.width * k)), h = Math.max(2, Math.round(base.height * k));
      b.width = w; b.height = h; a.width = w; a.height = h;
      const bx = b.getContext('2d'), ax = a.getContext('2d', { willReadFrequently: true }); if (!bx || !ax) return;
      scaleTo(bx, src.bmp, src.bmp.width, src.bmp.height, w, h);
      scaleTo(ax, base, base.width, base.height, w, h);
      if (!target && view === 'restore') { scratch.current = scr(scratch.current, w * h * 4); const d = ax.getImageData(0, 0, w, h); chain(d, pRef.current, scratch.current); ax.putImageData(d, 0, 0); }
      target?.close();
    };

    if (src.kind === 'image') { void still(); return; }

    if (src.kind === 'audio') {
      const a = after.current; if (!a) return;
      const loopA = () => {
        const host = a.parentElement, w = Math.max(320, host?.clientWidth || 800), h = Math.max(180, host?.clientHeight || 300);
        if (a.width !== w) a.width = w; if (a.height !== h) a.height = h;
        const x = a.getContext('2d'); if (!x) return;
        x.fillStyle = '#0f0b09'; x.fillRect(0, 0, w, h);
        x.strokeStyle = 'rgba(255,225,200,.05)';
        for (let i = 1; i < 6; i++) { const y = h / 6 * i; x.beginPath(); x.moveTo(0, y); x.lineTo(w, y); x.stroke(); }
        const el = media.current;
        const bars = 64, bw = w / bars;
        for (let i = 0; i < bars; i++) {
          const amp = el && !el.paused ? (.25 + Math.abs(Math.sin(i * .4 + performance.now() / 260)) * .7) : .12;
          const bh = Math.max(3, amp * h * .62);
          x.fillStyle = ['#f97316', '#fb923c', '#fbbf24', '#a3e635', '#22d3ee', '#c084fc', '#e879f9', '#fb7185'][i % 8];
          x.globalAlpha = .3 + amp * .7;
          x.fillRect(i * bw + 1.5, h - 12 - bh, bw - 3, bh);
        }
        x.globalAlpha = 1;
        if (el && !el.paused) { setTime(el.currentTime); if (trim.current.b > 0 && el.currentTime >= trim.current.b) { el.pause(); setPlaying(false); } }
        id = requestAnimationFrame(loopA);
      };
      id = requestAnimationFrame(loopA);
      return () => cancelAnimationFrame(id);
    }

    const loop = () => {
      const el = media.current, b = before.current, a = after.current;
      if (el && b && a && el.readyState >= 2 && Math.abs(el.currentTime - lastT.current) > .001) {
        lastT.current = el.currentTime;
        const d = dims(src, pRef.current, 'compress');
        const k = Math.min(1, 1200 / Math.max(d.w, d.h));
        const w = Math.max(2, Math.round(d.w * k)), h = Math.max(2, Math.round(d.h * k));
        if (b.width !== w) { b.width = w; b.height = h; } if (a.width !== w) { a.width = w; a.height = h; }
        const bx = b.getContext('2d'), ax = a.getContext('2d', { willReadFrequently: true });
        if (bx && ax) {
          bx.drawImage(el, 0, 0, w, h); ax.drawImage(el, 0, 0, w, h);
          if (view === 'restore' && !outs.restore) { scratch.current = scr(scratch.current, w * h * 4); const im = ax.getImageData(0, 0, w, h); chain(im, pRef.current, scratch.current, Math.floor(el.currentTime * 60)); ax.putImageData(im, 0, 0); }
          else if (pRef.current.guard) { const im = ax.getImageData(0, 0, w, h); guard(im, Math.floor(el.currentTime * 60)); ax.putImageData(im, 0, 0); }
          frames++;
        }
      }
      if (el && !el.paused) { setTime(el.currentTime); if (trim.current.b > 0 && el.currentTime >= trim.current.b) { el.pause(); setPlaying(false); } }
      const t = performance.now();
      if (t - mark >= 1000) { setFps(frames); frames = 0; mark = t; }
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [src, view, outs, p]);

  const seek = useCallback((t: number) => {
    const s = srcRef.current, el = media.current; if (!s || s.kind === 'image' || !el) return;
    const c = clamp(t, 0, s.dur || 0); try { el.currentTime = c; } catch { /* ignore */ }
    setTime(c); lastT.current = -1;
  }, []);
  const play = useCallback(() => {
    const s = srcRef.current, el = media.current; if (!s || s.kind === 'image' || !el) return;
    if (el.paused) {
      if (trim.current.b > 0 && el.currentTime >= trim.current.b - .05) { try { el.currentTime = trim.current.a; } catch { /* ignore */ } }
      el.playbackRate = pRef.current.speed; graph();
      void el.play().then(() => { setPlaying(true); sfx.tick(); }).catch(() => say('Playback blocked — click the stage once, then play.', 'warn'));
    } else { el.pause(); setPlaying(false); sfx.tick(); }
  }, [graph, sfx, say]);
  const step = useCallback((d: 1 | -1) => { const el = media.current; if (!el) return; el.pause(); setPlaying(false); seek(el.currentTime + d / pRef.current.fps); sfx.tick(); }, [seek, sfx]);
  useEffect(() => { const el = media.current; if (el) el.playbackRate = p.speed; }, [p.speed]);

  const seekExact = (el: HTMLVideoElement, t: number) => new Promise<void>((r) => {
    let done = false; const fin = () => { if (done) return; done = true; el.removeEventListener('seeked', fin); r(); };
    el.addEventListener('seeked', fin); try { el.currentTime = t; } catch { fin(); return; }
    window.setTimeout(fin, 1200);
  });

  /* audio: one real-time tap, sample-count timestamps, any file size */
  const grabAudio = useCallback(async (s: Src, el: HTMLVideoElement, q: P, a: number, b: number, onP: (f: number, l: string) => void) => {
    const key = `${s.file.name}:${s.file.size}:${a.toFixed(2)}:${b.toFixed(2)}:${q.speed}`;
    if (audioCache.current?.key === key) return audioCache.current;
    const t = await ensureTap(); const c = ac.current;
    if (!t || !c || c.sampleRate !== 48000) return null;
    const AE = (window as unknown as { AudioEncoder?: new (i: unknown) => { configure(c: unknown): void; encode(d: unknown): void; flush(): Promise<void>; close(): void } }).AudioEncoder;
    const AD = (window as unknown as { AudioData?: new (i: unknown) => { close(): void } }).AudioData;
    if (!AE || !AD) return null;

    const chunks: AC[] = []; let head: Uint8Array | null = null; let samples = 0;
    const enc = new AE({
      output: (ch: { byteLength: number; timestamp: number; copyTo(b: Uint8Array): void }, m?: { decoderConfig?: { description?: unknown } }) => {
        const buf = new Uint8Array(ch.byteLength); ch.copyTo(buf); chunks.push({ d: buf, us: ch.timestamp });
        if (!head) head = desc(m?.decoderConfig?.description);
      },
      error: () => undefined,
    });
    enc.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: 128_000 });

    const queue: Float32Array[] = []; let wake: (() => void) | null = null;
    t.port.onmessage = (e: MessageEvent) => { queue.push(e.data as Float32Array); if (wake) { wake(); wake = null; } };
    await seekExact(el, a); el.playbackRate = q.speed;
    try { await el.play(); } catch { enc.close(); return null; }
    setPlaying(true);

    while (!abort.current) {
      while (queue.length) {
        const blk = queue.shift()!; const n = 960; const planar = new Float32Array(n * 2);
        planar.set(blk.subarray(0, n), 0); planar.set(blk.subarray(960, 960 + n), n);
        const ad = new AD({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: n, numberOfChannels: 2, timestamp: Math.round(samples / 48000 * 1e6), data: planar });
        enc.encode(ad); ad.close(); samples += n;
      }
      if (el.ended || el.currentTime >= b - .004) { if (!queue.length) break; }
      onP(clamp((el.currentTime - a) / Math.max(.1, b - a), 0, 1), 'audio');
      await new Promise<void>((r) => { wake = r; window.setTimeout(() => { if (wake) { wake(); wake = null; } }, 40); });
    }
    el.pause(); setPlaying(false);
    t.port.postMessage('stop'); await new Promise<void>((r) => window.setTimeout(r, 50));
    await enc.flush(); enc.close();
    const h = head ?? opusHead(2, 312);
    const res = { key, chunks, head: h as Uint8Array, delay: Math.round(skipOf(h) / 48000 * 1e9), ch: 2, secs: samples / 48000 };
    audioCache.current = res;
    return res;
  }, [ensureTap]);

  /* ── COMPRESS: one playback pass, rVFC timestamps, no chain ── */
  const compress = useCallback(async () => {
    const s = srcRef.current, el = media.current;
    if (!s || !el || s.kind === 'image' || job.on) return;
    const q = pRef.current;
    const a = clamp(trim.current.a, 0, s.dur), b = clamp(trim.current.b || s.dur, a + .1, s.dur);
    const span = b - a, secs = span / q.speed;
    if (span < .1) { say('Trim range is too short.', 'warn'); sfx.bad(); return; }

    abort.current = false; el.pause(); setPlaying(false);
    const t0 = performance.now();
    if (timer.current) clearInterval(timer.current);
    timer.current = window.setInterval(() => setJob((j) => j.on ? { ...j, ms: performance.now() - t0 } : j), 80);

    const audioOnly = s.kind === 'audio';
    const d = audioOnly ? { w: 0, h: 0 } : dims(s, q, 'compress');
    const bps = budget(q, d.w || 1280, d.h || 720);
    setJob({ on: true, pass: 'compress', label: 'probe', pct: 2, frames: 0, total: audioOnly ? 0 : Math.round(secs * q.fps), ms: 0, err: null });
    sfx.pick();

    try {
      const au = q.audio ? await grabAudio(s, el, q, a, b, (f, l) => setJob((j) => ({ ...j, label: l, pct: Math.round(2 + f * (audioOnly ? 90 : 34)) }))) : null;
      if (abort.current) throw new Error('cancelled');

      if (audioOnly) {
        if (!au?.chunks.length) throw new Error('No audio was captured. Check the browser blocked playback or the file has no audio.');
        const m = new Mux({ audio: { head: au.head, delay: au.delay, ch: au.ch }, ms: au.secs * 1000 });
        au.chunks.forEach((c) => m.audioOnly(c.us, c.d));
        const blob = m.done();
        if (!await sane(blob, 0, au.secs, true)) throw new Error('Muxed audio failed its decode check.');
        finish('compress', blob, 0, 0, null, 0, au.secs, performance.now() - t0, `${au.secs.toFixed(2)}s of Opus at 128 kb/s, captured from disk in one pass.`);
        return;
      }

      const wc = await pickCodec(q, d.w, d.h, bps);
      if (!wc) throw new Error('No AV1 or VP9 encoder in this browser. Studio never falls back to VP8 or H.264.');

      const canvas = work.current ?? document.createElement('canvas'); work.current = canvas;
      canvas.width = d.w; canvas.height = d.h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
      if (!ctx) throw new Error('Canvas unavailable.');

      const VEnc = (window as unknown as { VideoEncoder: new (i: unknown) => { configure(c: unknown): void; encode(f: unknown, o?: unknown): void; flush(): Promise<void>; close(): void; readonly encodeQueueSize: number } }).VideoEncoder;
      const VFr = (window as unknown as { VideoFrame: new (s: CanvasImageSource, i: unknown) => { close(): void } }).VideoFrame;

      const mux = new Mux({ codec: wc.kind === 'av1' ? 'V_AV1' : 'V_VP9', w: d.w, h: d.h, fps: q.fps, ms: secs * 1000, audio: au ? { head: au.head, delay: au.delay, ch: au.ch } : null }, au?.chunks ?? []);
      let priv: Uint8Array | null = null; let encErr: string | null = null; let made = 0; let bucket = -1;
      const enc = new VEnc({
        output: (c: { byteLength: number; timestamp: number; type: string; copyTo(b: Uint8Array): void }, m?: { decoderConfig?: { description?: unknown } }) => {
          const buf = new Uint8Array(c.byteLength); c.copyTo(buf);
          if (!priv) priv = desc(m?.decoderConfig?.description);
          mux.video(c.timestamp, buf, c.type === 'key');
        },
        error: (e: unknown) => { encErr = e instanceof Error ? e.message : 'encoder error'; },
      });
      enc.configure({ codec: wc.codec, width: d.w, height: d.h, bitrate: bps, framerate: q.fps, latencyMode: 'quality' });

      const total = Math.max(1, Math.round(secs * q.fps));
      const emit = (mediaTime: number) => {
        const rel = (mediaTime - a) / q.speed;
        const idx = Math.round(rel * q.fps);
        if (idx < 0 || idx === bucket) return;
        bucket = idx;
        ctx.drawImage(el, 0, 0, d.w, d.h);
        if (q.guard) { const im = ctx.getImageData(0, 0, d.w, d.h); guard(im, idx); ctx.putImageData(im, 0, 0); }
        const f = new VFr(canvas, { timestamp: Math.round(idx / q.fps * 1e6), duration: Math.round(1e6 / q.fps) });
        enc.encode(f, { keyFrame: idx % (q.fps * 2) === 0 }); f.close();
        made++;
        if (made % 4 === 0) setJob((j) => ({ ...j, label: 'encode', frames: made, pct: Math.round(38 + clamp(rel / secs, 0, 1) * 56) }));
      };

      await seekExact(el, a);
      el.playbackRate = q.speed;
      const rvfc = (el as unknown as { requestVideoFrameCallback?: (cb: (n: number, m: { mediaTime: number }) => void) => number }).requestVideoFrameCallback;

      if (rvfc) {
        await new Promise<void>((resolve) => {
          let stop = false;
          const cb = (_n: number, m: { mediaTime: number }) => {
            if (stop || abort.current || encErr) { stop = true; resolve(); return; }
            if (m.mediaTime >= b - .002) { stop = true; resolve(); return; }
            emit(m.mediaTime);
            setTime(m.mediaTime);
            rvfc.call(el, cb);
          };
          rvfc.call(el, cb);
          void el.play().then(() => setPlaying(true)).catch(() => { stop = true; resolve(); });
          const guardT = window.setInterval(() => { if (el.ended || el.paused || abort.current || encErr) { stop = true; clearInterval(guardT); resolve(); } }, 120);
          window.setTimeout(() => { stop = true; clearInterval(guardT); resolve(); }, (secs + 6) * 1000);
        });
        el.pause(); setPlaying(false);
      } else {
        for (let i = 0; i < total; i++) {
          if (abort.current || encErr) break;
          await seekExact(el, clamp(a + i / q.fps * q.speed, a, b - .001));
          emit(a + i / q.fps * q.speed);
          if (i % 6 === 0) await new Promise<void>((r) => window.setTimeout(r, 0));
        }
      }

      if (encErr) { try { enc.close(); } catch { /* ignore */ } throw new Error(encErr); }
      if (abort.current) { try { enc.close(); } catch { /* ignore */ } throw new Error('cancelled'); }
      if (!made) throw new Error('No frames were captured.');

      setJob((j) => ({ ...j, label: 'mux', pct: 95 }));
      await enc.flush(); enc.close();
      const blob = mux.done();
      if (!await sane(blob, d.w, secs, false)) throw new Error('Muxed file failed its decode check.');

      const notes = [`${made} frames encoded in ${(performance.now() - t0) / 1000 | 0}s at ${(bps / 1e6).toFixed(1)} Mb/s ${wc.kind.toUpperCase()}.`];
      if (q.codec === 'av1' && wc.kind === 'vp9') notes.push('AV1 unavailable — VP9 used. VP8 and H.264 are never used.');
      if (q.audio && !au) notes.push('Audio could not be captured — video only.');
      if (blob.size > s.file.size) notes.push('Larger than the source. Lower Quality or Resolution and compress again.');
      notes.push('Not happy with it? Run Restore — it works from the original, not this file.');
      finish('compress', blob, d.w, d.h, wc.kind, made, secs, performance.now() - t0, notes.join(' '));
    } catch (e) { fail(e); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.on, grabAudio, say, sfx]);

  /* ── RESTORE: opt-in, seek-based, full chain, from the source ── */
  const restore = useCallback(async () => {
    const s = srcRef.current, el = media.current;
    if (!s || !el || s.kind === 'image' || job.on) return;
    const q = pRef.current;
    const a = clamp(trim.current.a, 0, s.dur), b = clamp(trim.current.b || s.dur, a + .1, s.dur);
    const span = b - a, secs = span / q.speed;
    if (span < .1) { say('Trim range is too short.', 'warn'); sfx.bad(); return; }

    abort.current = false; el.pause(); setPlaying(false);
    const t0 = performance.now();
    if (timer.current) clearInterval(timer.current);
    timer.current = window.setInterval(() => setJob((j) => j.on ? { ...j, ms: performance.now() - t0 } : j), 80);

    const audioOnly = s.kind === 'audio';
    const d = audioOnly ? { w: 0, h: 0 } : dims(s, q, 'restore');
    const bps = Math.round(budget(q, d.w || 1280, d.h || 720) * 1.25);
    const total = audioOnly ? 0 : Math.max(1, Math.round(secs * q.fps));
    setJob({ on: true, pass: 'restore', label: 'prepare', pct: 2, frames: 0, total, ms: 0, err: null });
    sfx.pick();

    try {
      const au = q.audio ? await grabAudio(s, el, q, a, b, (f, l) => setJob((j) => ({ ...j, label: l, pct: Math.round(2 + f * 22) }))) : null;
      if (abort.current) throw new Error('cancelled');

      if (audioOnly) {
        if (!au?.chunks.length) throw new Error('No audio was captured.');
        const m = new Mux({ audio: { head: au.head, delay: au.delay, ch: au.ch }, ms: au.secs * 1000 });
        au.chunks.forEach((c) => m.audioOnly(c.us, c.d));
        const blob = m.done();
        finish('restore', blob, 0, 0, null, 0, au.secs, performance.now() - t0, 'Audio has no pixel chain — this is the same Opus pass. Adjust Quality or Resolution on video instead.');
        return;
      }

      const wc = await pickCodec(q, d.w, d.h, bps);
      if (!wc) throw new Error('No AV1 or VP9 encoder available.');

      const canvas = work.current ?? document.createElement('canvas'); work.current = canvas;
      canvas.width = d.w; canvas.height = d.h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false });
      if (!ctx) throw new Error('Canvas unavailable.');
      const S = scr(scratch.current, d.w * d.h * 4); scratch.current = S;

      const VEnc = (window as unknown as { VideoEncoder: new (i: unknown) => { configure(c: unknown): void; encode(f: unknown, o?: unknown): void; flush(): Promise<void>; close(): void; readonly encodeQueueSize: number } }).VideoEncoder;
      const VFr = (window as unknown as { VideoFrame: new (s: CanvasImageSource, i: unknown) => { close(): void } }).VideoFrame;

      const mux = new Mux({ codec: wc.kind === 'av1' ? 'V_AV1' : 'V_VP9', w: d.w, h: d.h, fps: q.fps, ms: secs * 1000, audio: au ? { head: au.head, delay: au.delay, ch: au.ch } : null }, au?.chunks ?? []);
      let priv: Uint8Array | null = null; let encErr: string | null = null; let made = 0;
      const enc = new VEnc({
        output: (c: { byteLength: number; timestamp: number; type: string; copyTo(b: Uint8Array): void }, m?: { decoderConfig?: { description?: unknown } }) => {
          const buf = new Uint8Array(c.byteLength); c.copyTo(buf);
          if (!priv) priv = desc(m?.decoderConfig?.description);
          mux.video(c.timestamp, buf, c.type === 'key');
        },
        error: (e: unknown) => { encErr = e instanceof Error ? e.message : 'encoder error'; },
      });
      enc.configure({ codec: wc.codec, width: d.w, height: d.h, bitrate: bps, framerate: q.fps, latencyMode: 'quality' });

      for (let i = 0; i < total; i++) {
        if (abort.current || encErr) break;
        await seekExact(el, clamp(a + i / q.fps * q.speed, a, b - .001));
        ctx.drawImage(el, 0, 0, d.w, d.h);
        const im = ctx.getImageData(0, 0, d.w, d.h);
        chain(im, q, S, i);
        ctx.putImageData(im, 0, 0);
        const f = new VFr(canvas, { timestamp: Math.round(i / q.fps * 1e6), duration: Math.round(1e6 / q.fps) });
        enc.encode(f, { keyFrame: i % (q.fps * 2) === 0 }); f.close();
        made++;
        if (i % 3 === 0 || i === total - 1) {
          setJob((j) => ({ ...j, label: 'restore', frames: made, pct: Math.round(24 + made / total * 68) }));
          await new Promise<void>((r) => window.setTimeout(r, 0));
        }
      }
      if (encErr) { try { enc.close(); } catch { /* ignore */ } throw new Error(encErr); }
      if (abort.current) { try { enc.close(); } catch { /* ignore */ } throw new Error('cancelled'); }
      if (!made) throw new Error('No frames were restored.');

      setJob((j) => ({ ...j, label: 'mux', pct: 95 }));
      await enc.flush(); enc.close();
      const blob = mux.done();
      if (!await sane(blob, d.w, secs, false)) throw new Error('Restored file failed its decode check.');
      finish('restore', blob, d.w, d.h, wc.kind, made, secs, performance.now() - t0,
        `${made} frames restored from the original at ${d.w}×${d.h}. Clean ${q.clean} · smooth ${q.smooth} · crisp ${q.crisp} · tone ${q.tone > 0 ? '+' : ''}${q.tone}. Compare it against the compressed pass below.`);
    } catch (e) { fail(e); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.on, grabAudio, say, sfx]);

  /* ── stills ── */
  const still = useCallback(async (pass: Pass) => {
    const s = srcRef.current; if (!s || s.kind !== 'image' || !s.bmp || job.on) return;
    abort.current = false; const q = pRef.current; const t0 = performance.now();
    if (timer.current) clearInterval(timer.current);
    timer.current = window.setInterval(() => setJob((j) => j.on ? { ...j, ms: performance.now() - t0 } : j), 80);
    setJob({ on: true, pass, label: pass, pct: 6, frames: 0, total: 1, ms: 0, err: null });
    sfx.pick();
    try {
      let base: ImageBitmap = s.bmp; let note = '';
      if (pass === 'restore' && q.neural) {
        setJob((j) => ({ ...j, label: 'neural', pct: 24 }));
        try {
          const mod = await import('@/lib/restore');
          const b = await mod.restoreImage(s.file, q.model);
          base = await createImageBitmap(b);
          note = `Neural ${model.name} · `;
        } catch { note = 'Neural weights unavailable — DSP chain used. '; }
      }
      if (abort.current) throw new Error('cancelled');
      const d = dims(s, q, pass);
      const c = document.createElement('canvas'); c.width = d.w; c.height = d.h;
      const x = c.getContext('2d', { willReadFrequently: true }); if (!x) throw new Error('Canvas unavailable.');
      scaleTo(x, base, base.width, base.height, d.w, d.h);
      setJob((j) => ({ ...j, label: 'chain', pct: 62 }));
      await new Promise<void>((r) => window.setTimeout(r, 0));
      const im = x.getImageData(0, 0, d.w, d.h);
      if (pass === 'restore') { scratch.current = scr(scratch.current, d.w * d.h * 4); chain(im, q, scratch.current); }
      else guard(im, 0);
      x.putImageData(im, 0, 0);
      setJob((j) => ({ ...j, label: 'encode', pct: 90 }));
      let blob = await toBlob(c, 'image/webp', pass === 'restore' ? .95 : .82 + q.quality / 100 * .16);
      if (pass === 'compress' && blob.size > s.file.size) { for (const qq of [.8, .7, .6]) { blob = await toBlob(c, 'image/webp', qq); if (blob.size <= s.file.size) break; } }
      if (base !== s.bmp) base.close();
      finish(pass, blob, d.w, d.h, null, 1, 0, performance.now() - t0, `${note}${d.w}×${d.h} WebP from ${s.ow}×${s.oh} source.`);
    } catch (e) { fail(e); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.on, model, sfx]);

  const finish = (pass: Pass, blob: Blob, w: number, h: number, codec: Codec | null, frames: number, secs: number, ms: number, note: string) => {
    if (timer.current) clearInterval(timer.current);
    const url = URL.createObjectURL(blob); outUrls.current.push(url);
    setOuts((o) => { const prev = o[pass]; if (prev) URL.revokeObjectURL(prev.url); return { ...o, [pass]: { pass, blob, url, bytes: blob.size, w, h, codec, frames, secs, ms, note } }; });
    setView(pass);
    setJob({ on: false, pass, label: 'done', pct: 100, frames, total: frames, ms, err: null });
    sfx.good();
    say(`${pass === 'compress' ? 'Compressed' : 'Restored'} · ${bytes(blob.size)}${frames ? ` · ${frames} frames` : ''}`, 'ok');
  };
  const fail = (e: unknown) => {
    if (timer.current) clearInterval(timer.current);
    const el = media.current; if (el) { el.pause(); setPlaying(false); }
    const cancelled = e instanceof Error && e.message === 'cancelled';
    setJob((j) => ({ ...j, on: false, label: '', pct: 0, err: cancelled ? null : e instanceof Error ? e.message : 'Run failed' }));
    if (cancelled) say('Cancelled.', 'info'); else { sfx.bad(); say('Run failed — see the report.', 'warn'); }
  };

  const run = useCallback((pass: Pass) => {
    const s = srcRef.current; if (!s) return;
    if (s.kind === 'image') void still(pass);
    else if (pass === 'compress') void compress();
    else void restore();
  }, [still, compress, restore]);

  const cancel = useCallback(() => { abort.current = true; const el = media.current; if (el) { el.pause(); setPlaying(false); } }, []);
  const save = useCallback(() => {
    const o = outs[view]; if (!o) { say('Run a pass first.', 'warn'); return; }
    const s = srcRef.current, a = document.createElement('a');
    a.href = o.url;
    const base = (s?.file.name || 'media').replace(/\.[^.]+$/, '');
    a.download = s?.kind === 'image' ? `${base}_rx_${view}_${o.w}x${o.h}.webp` : s?.kind === 'audio' ? `${base}_rx_opus.webm` : `${base}_rx_${view}_${o.codec}_${o.w}x${o.h}.webm`;
    a.click(); sfx.pick(); say('Saved to downloads.', 'ok');
  }, [outs, view, say, sfx]);

  const reset = useCallback(() => { setP((o) => ({ ...DEF, model: o.model, codec: o.codec, resolution: o.resolution })); sfx.tick(); say('Controls reset.', 'info'); }, [sfx, say]);
  const signOut = useCallback(() => { cancel(); localStorage.removeItem(K_SESSION); localStorage.removeItem('token'); localStorage.removeItem('tier'); setSess(null); setSrc(null); setOuts({}); sfx.pick(); }, [cancel, sfx]);

  useEffect(() => {
    if (!sess) return;
    const k = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey, tag = (e.target as HTMLElement)?.tagName;
      const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      const timed = srcRef.current?.kind !== 'image';
      if (mod && e.key.toLowerCase() === 'o') { e.preventDefault(); fileIn.current?.click(); }
      else if (mod && e.key === 'Enter') { e.preventDefault(); run('compress'); }
      else if (mod && e.shiftKey && e.key.toLowerCase() === 'r') { e.preventDefault(); run('restore'); }
      else if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); save(); }
      else if (e.key === 'Escape') { if (help) setHelp(false); else if (job.on) cancel(); }
      else if (!typing && e.key === ' ') { e.preventDefault(); if (timed) play(); else setHold(true); }
      else if (!typing && timed && e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      else if (!typing && timed && e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      else if (!typing && timed && e.key.toLowerCase() === 'i') { setTin(clamp(media.current?.currentTime ?? 0, 0, tout - .1)); sfx.tick(); }
      else if (!typing && timed && e.key.toLowerCase() === 'o' && !mod) { setTout(clamp(media.current?.currentTime ?? 0, tin + .1, srcRef.current?.dur ?? 0)); sfx.tick(); }
      else if (!typing && !mod && ['1', '2', '3'].includes(e.key)) { const m = MODELS[+e.key - 1]; if (m) { set({ model: m.id }); sfx.pick(); } }
      else if (!typing && e.key === '?') setHelp((v) => !v);
    };
    const up = (e: KeyboardEvent) => { if (e.key === ' ') setHold(false); };
    window.addEventListener('keydown', k); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('keyup', up); };
  }, [sess, run, save, job.on, help, cancel, play, step, tin, tout, set, sfx]);

  const tX = (cx: number) => { const r = line.current?.getBoundingClientRect(); const d = srcRef.current?.dur ?? 0; return !r || d <= 0 ? 0 : clamp((cx - r.left) / r.width * d, 0, d); };
  const pct = (t: number) => src?.dur ? clamp(t / src.dur * 100, 0, 100) : 0;

  const out = outs[view];
  const isImg = src?.kind === 'image', isAud = src?.kind === 'audio';
  const span = Math.max(0, tout - tin);
  const d = src && !isAud ? dims(src, p, view) : { w: 0, h: 0 };
  const bps = budget(p, d.w || 1280, d.h || 720);
  const est = (bps / 8 + (p.audio ? 16000 : 0)) * (span / p.speed);
  const frames = Math.max(1, Math.round(span / p.speed * p.fps));
  const delta = out && src ? (out.bytes - src.file.size) / src.file.size * 100 : 0;

  if (!boot) return <div className="rx grid h-full w-full place-items-center bg-[#120d0a] text-[#c9b3a3]"><Styles /><div className="h-8 w-8 animate-spin rounded-full border-2 border-[#f97316] border-t-transparent" /></div>;
  if (!sess) return <><Styles /><Gate enter={(s) => { setSess(s); say(`Welcome, ${s.email}`, 'ok'); }} sfx={sfx} muted={muted} mute={() => setMuted((m) => !m)} install={() => { installEvt?.prompt(); sfx.pick(); }} canInstall={!!installEvt} caps={caps} /></>;

  const showStage = wide || pane === 'stage';
  const showCtl = wide || pane === 'controls';

  return (
    <div className="rx relative flex h-full w-full flex-col overflow-hidden bg-[#120d0a] text-[#f7ece4]">
      <Styles />
      <div className="rx-aurora pointer-events-none absolute inset-0 opacity-70" />

      <header className="relative z-30 flex h-11 shrink-0 items-center gap-2.5 border-b border-white/[.08] bg-[#160f0b]/85 px-3 backdrop-blur-xl">
        <span className="flex gap-1.5">
          <button type="button" onClick={signOut} aria-label="Sign out" className="h-2.5 w-2.5 rounded-full bg-[#fb7185]/85 transition hover:brightness-125" />
          <i className="h-2.5 w-2.5 rounded-full bg-[#fbbf24]/70" /><i className="h-2.5 w-2.5 rounded-full bg-[#a3e635]/70" />
        </span>
        <span className="ml-1.5 flex items-center gap-2">
          <span className="grid h-6 w-6 place-items-center rounded-md bg-gradient-to-br from-[#f97316] to-[#e879f9] text-black"><IBolt size={13} /></span>
          <span className="text-[12.5px] font-semibold">Reagan<span className="text-[#c084fc]">XS</span><span className="ml-1.5 font-normal text-[#8d7566]">Studio</span></span>
        </span>
        <span className="ml-1 hidden items-center gap-1.5 sm:flex">
          <Chip t="l"><IInf size={10} /> NO CAP</Chip>
          {src ? <Chip t={isImg ? 'o' : isAud ? 'c' : 'v'}>{isImg ? <IImg size={10} /> : isAud ? <IMusic size={10} /> : <IFilm size={10} />}{src.kind.toUpperCase()}</Chip> : null}
          <Chip t={caps.wc ? 'l' : 'r'}>{caps.wc ? 'WEBCODECS' : 'NO ENCODER'}</Chip>
        </span>
        {!wide ? (
          <div className="mx-auto flex rounded-lg border border-white/10 bg-white/[.03] p-0.5">
            {(['stage', 'controls'] as const).map((x) => (
              <button key={x} type="button" onClick={() => { setPane(x); sfx.tick(); }} className={`rounded-md px-3 py-1 text-[10.5px] font-medium capitalize ${pane === x ? 'bg-[#f97316]/20 text-[#fdba74]' : 'text-[#8d7566]'}`}>{x}</button>
            ))}
          </div>
        ) : null}
        <span className="ml-auto flex items-center gap-1.5">
          {installEvt ? <button type="button" onClick={() => { installEvt.prompt(); sfx.pick(); }} className="hidden items-center gap-1.5 rounded-lg border border-[#c084fc]/40 bg-[#c084fc]/10 px-2.5 py-1 text-[11px] text-[#d8b4fe] sm:flex"><IInstall size={13} /> Install</button> : null}
          <button type="button" onClick={() => setHelp(true)} className="rounded-lg border border-white/10 bg-white/[.03] px-2 py-1 font-mono text-[11px] text-[#8d7566]" aria-label="Shortcuts">?</button>
          <button type="button" onClick={() => { setMuted((m) => !m); if (muted) sfx.pick(); }} aria-label={muted ? 'Unmute' : 'Mute'} className={`rounded-lg border p-1.5 ${muted ? 'border-white/10 text-[#8d7566]' : 'border-[#22d3ee]/40 bg-[#22d3ee]/10 text-[#67e8f9]'}`}>{muted ? <IMute size={14} /> : <ISound size={14} />}</button>
          <button type="button" onClick={signOut} aria-label="Sign out" className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#8d7566] hover:text-[#fda4af]"><IOut size={14} /></button>
        </span>
      </header>

      <div className="relative z-10 flex min-h-0 flex-1">
        {showStage ? (
          <main className="flex min-w-0 flex-1 flex-col">
            {/* two passes, always reachable */}
            <div className="rx-scroll flex h-12 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/[.06] bg-[#1a120d]/60 px-3">
              <button type="button" onClick={() => fileIn.current?.click()} className="flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[.04] px-2.5 py-1.5 text-[11px] text-[#c9b3a3] hover:border-[#f97316]/40 hover:text-[#fdba74]"><IFolder size={13} /> Open</button>
              <span className="mx-1 h-5 w-px shrink-0 bg-white/10" />
              {job.on ? (
                <button type="button" onClick={cancel} className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#fb7185]/45 bg-[#fb7185]/12 px-3.5 py-1.5 text-[11.5px] font-semibold text-[#fda4af]"><IClose size={12} /> Cancel {job.pass}</button>
              ) : (
                <>
                  <button type="button" onClick={() => run('compress')} disabled={!src || (!isImg && !caps.wc)}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#f97316] to-[#fb923c] px-3.5 py-1.5 text-[11.5px] font-semibold text-black transition hover:brightness-110 disabled:opacity-35">
                    <IBolt size={12} /> Compress
                  </button>
                  <button type="button" onClick={() => run('restore')} disabled={!src || (!isImg && !caps.wc)}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#c084fc]/50 bg-[#c084fc]/12 px-3.5 py-1.5 text-[11.5px] font-semibold text-[#d8b4fe] transition hover:bg-[#c084fc]/22 disabled:opacity-35">
                    <ISpark size={12} /> Restore
                  </button>
                </>
              )}
              <button type="button" onClick={save} disabled={!out} className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[#a3e635]/40 bg-[#a3e635]/10 px-3 py-1.5 text-[11px] font-medium text-[#bef264] disabled:opacity-30"><IDown size={12} /> Save</button>
              {outs.compress || outs.restore ? (
                <div className="ml-auto flex shrink-0 rounded-lg border border-white/10 bg-white/[.03] p-0.5">
                  {(['compress', 'restore'] as Pass[]).map((x) => (
                    <button key={x} type="button" onClick={() => { setView(x); sfx.tick(); }} disabled={!outs[x]}
                      className={`rounded-md px-2.5 py-1 text-[10.5px] font-medium capitalize disabled:opacity-30 ${view === x ? 'bg-[#f97316]/20 text-[#fdba74]' : 'text-[#8d7566]'}`}>
                      {x}{outs[x] ? ` · ${bytes(outs[x]!.bytes)}` : ''}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {/* stage */}
            <div ref={stage}
              onPointerMove={(e: RPE<HTMLDivElement>) => { if (!splitDrag.current) return; const r = stage.current?.getBoundingClientRect(); if (r) setSplit(clamp((e.clientX - r.left) / r.width * 100, 2, 98)); }}
              onPointerUp={() => { splitDrag.current = false; }} onPointerLeave={() => { splitDrag.current = false; }}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
              onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) void load(f); }}
              className={`relative min-h-0 flex-1 overflow-hidden ${isAud ? 'bg-[#0f0b09]' : 'rx-checker'} ${drag ? 'ring-2 ring-inset ring-[#f97316]' : ''}`}>
              {!src ? (
                <div className="absolute inset-0 grid place-items-center p-6">
                  <div className="relative w-full max-w-lg text-center">
                    <div className="pointer-events-none absolute left-1/2 top-1/2 -z-10 h-64 w-64 -translate-x-1/2 -translate-y-1/2">
                      {[0, 1, 2].map((i) => <span key={i} className="rx-ring absolute inset-0 rounded-full border border-[#f97316]/25" style={{ animationDelay: `${i * 1.1}s` }} />)}
                    </div>
                    <div className="mx-auto mb-5 flex justify-center gap-3">
                      {[[<IFilm key="f" size={26} />, 'from-[#f97316]/20 to-[#c084fc]/20 text-[#fdba74]'], [<IMusic key="m" size={26} />, 'from-[#22d3ee]/18 to-[#a3e635]/15 text-[#67e8f9]'], [<IImg key="i" size={26} />, 'from-[#e879f9]/18 to-[#c084fc]/15 text-[#f0abfc]']].map(([ic2, cls], i) => (
                        <span key={i} className={`grid h-16 w-16 place-items-center rounded-2xl border border-white/10 bg-gradient-to-br ${cls}`}>{ic2}</span>
                      ))}
                    </div>
                    <h2 className="text-[20px] font-semibold tracking-tight">Drop a clip, a track or a frame</h2>
                    <p className="mx-auto mt-2 max-w-md text-[12.5px] leading-relaxed text-[#8d7566]">
                      Any size — media streams from disk. <strong className="text-[#c9b3a3]">Compress</strong> plays the clip once and
                      encodes every frame at a generous bit budget. If it looks crushed, <strong className="text-[#c9b3a3]">Restore</strong> runs
                      a second pass from the original.
                    </p>
                    <button type="button" onClick={() => fileIn.current?.click()} className="mt-5 rounded-xl bg-gradient-to-r from-[#f97316] to-[#e879f9] px-4 py-2.5 text-[12.5px] font-semibold text-black transition hover:brightness-110">Choose media</button>
                    <p className="mt-4 font-mono text-[10px] tracking-wider text-[#6d5a4e]">⌘O OPEN · ⌘↵ COMPRESS · ⇧⌘R RESTORE</p>
                  </div>
                </div>
              ) : isAud ? (
                <div className="absolute inset-0 p-4">
                  <div className="relative h-full w-full overflow-hidden rounded-lg ring-1 ring-inset ring-white/12">
                    <canvas ref={after} className="absolute inset-0 h-full w-full" />
                    <span className="pointer-events-none absolute left-3 top-3 flex flex-wrap gap-1.5">
                      <Chip t="c"><IMusic size={10} /> {src.file.name.slice(0, 26)}</Chip><Chip>{bytes(src.file.size)}</Chip><Chip>{tc(src.dur)}</Chip>
                    </span>
                    {job.on ? <Progress job={job} /> : null}
                  </div>
                </div>
              ) : (
                <div className="absolute inset-0 grid place-items-center p-4">
                  <div className="relative max-h-full max-w-full" style={{ aspectRatio: `${src.w} / ${src.h}`, width: `min(100%, calc((100vh - ${isImg ? 200 : 300}px) * ${src.w / src.h}))` }}>
                    <canvas ref={before} className="absolute inset-0 h-full w-full rounded-lg" />
                    <div className="absolute inset-0 overflow-hidden rounded-lg" style={{ clipPath: `inset(0 ${100 - (hold ? 0 : split)}% 0 0)` }}>
                      <canvas ref={after} className="absolute inset-0 h-full w-full" />
                    </div>
                    <div className="pointer-events-none absolute inset-0 rounded-lg ring-1 ring-inset ring-white/15" />
                    {!hold && split > 2 && split < 98 ? (
                      <div onPointerDown={(e) => { e.stopPropagation(); splitDrag.current = true; (e.target as HTMLElement).setPointerCapture(e.pointerId); }}
                        className="absolute inset-y-0 z-20 -ml-3 w-6 cursor-ew-resize touch-none" style={{ left: `${split}%` }} role="separator" aria-label="Compare divider">
                        <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gradient-to-b from-[#f97316] via-[#e879f9] to-[#22d3ee]" />
                        <span className="absolute left-1/2 top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25 bg-[#1a120d]/90 backdrop-blur" />
                      </div>
                    ) : null}
                    <span className="pointer-events-none absolute left-2 top-2 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[9.5px] text-[#c9b3a3] backdrop-blur">SOURCE {src.ow || src.w}×{src.oh || src.h}</span>
                    <span className="pointer-events-none absolute right-2 top-2 rounded-md bg-black/60 px-2 py-0.5 font-mono text-[9.5px] text-[#bef264] backdrop-blur">{view.toUpperCase()} {d.w}×{d.h}</span>
                    {job.on ? <Progress job={job} /> : null}
                  </div>
                </div>
              )}
              {src && !isAud ? (
                <button type="button" onPointerDown={() => setHold(true)} onPointerUp={() => setHold(false)} onPointerLeave={() => setHold(false)}
                  className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 rounded-full border border-white/15 bg-[#1a120d]/85 px-3.5 py-1.5 text-[10.5px] text-[#c9b3a3] backdrop-blur hover:text-[#fdba74]">
                  {hold ? 'Showing source' : 'Hold to compare'}
                </button>
              ) : null}
            </div>

            {/* transport */}
            {src && !isImg ? (
              <div className="shrink-0 border-t border-white/[.06] bg-[#1a120d]/70 px-3 py-2.5">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <button type="button" onClick={() => step(-1)} aria-label="Back" className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#c9b3a3]"><IBack size={13} /></button>
                  <button type="button" onClick={play} disabled={job.on} aria-label={playing ? 'Pause' : 'Play'} className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-r from-[#f97316] to-[#e879f9] text-black disabled:opacity-40">{playing ? <IPause size={14} /> : <IPlay size={14} />}</button>
                  <button type="button" onClick={() => step(1)} aria-label="Forward" className="rounded-lg border border-white/10 bg-white/[.03] p-1.5 text-[#c9b3a3]"><IFwd size={13} /></button>
                  <span className="ml-2 font-mono text-[11px] tabular-nums">{tc(time)}</span>
                  <span className="font-mono text-[10px] text-[#6d5a4e]">/ {tc(src.dur)}</span>
                  <span className="ml-auto flex items-center gap-1.5">
                    <button type="button" onClick={() => { setTin(clamp(time, 0, tout - .1)); sfx.tick(); }} className="rounded-lg border border-[#a3e635]/35 bg-[#a3e635]/[.08] px-2 py-1 text-[10px] font-medium text-[#bef264]">In</button>
                    <button type="button" onClick={() => { setTout(clamp(time, tin + .1, src.dur)); sfx.tick(); }} className="rounded-lg border border-[#fb7185]/35 bg-[#fb7185]/[.08] px-2 py-1 text-[10px] font-medium text-[#fda4af]">Out</button>
                    <button type="button" onClick={() => { setTin(0); setTout(src.dur); sfx.tick(); }} className="rounded-lg border border-white/10 bg-white/[.03] px-2 py-1 text-[10px] text-[#8d7566]">Full</button>
                    <span className="rounded-md border border-[#c084fc]/30 bg-[#c084fc]/[.08] px-2 py-1 font-mono text-[10px] text-[#d8b4fe]">{isAud ? `${(span / p.speed).toFixed(2)}s` : `${frames}f`}</span>
                  </span>
                </div>
                <div ref={line}
                  onPointerDown={(e) => { scrub.current = 'play'; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); seek(tX(e.clientX)); }}
                  onPointerMove={(e) => { if (!scrub.current) return; const t = tX(e.clientX); if (scrub.current === 'play') seek(t); else if (scrub.current === 'in') setTin(clamp(t, 0, tout - .1)); else setTout(clamp(t, tin + .1, src.dur)); }}
                  onPointerUp={() => { scrub.current = null; }} onPointerLeave={() => { scrub.current = null; }}
                  className="relative h-10 cursor-pointer touch-none select-none overflow-hidden rounded-lg border border-white/[.08] bg-[#0f0b09]">
                  <span className="pointer-events-none absolute inset-0 flex">{Array.from({ length: 44 }).map((_, i) => <i key={i} className="h-full flex-1 border-r border-white/[.04]" />)}</span>
                  <span className="pointer-events-none absolute inset-y-0 bg-[#f97316]/[.10]" style={{ left: `${pct(tin)}%`, width: `${pct(tout) - pct(tin)}%` }} />
                  <span className="pointer-events-none absolute inset-y-0 left-0 bg-black/55" style={{ width: `${pct(tin)}%` }} />
                  <span className="pointer-events-none absolute inset-y-0 right-0 bg-black/55" style={{ width: `${100 - pct(tout)}%` }} />
                  {(['in', 'out'] as const).map((h) => (
                    <span key={h} onPointerDown={(e) => { e.stopPropagation(); scrub.current = h; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); }}
                      className="absolute inset-y-0 z-20 -ml-1.5 w-3 cursor-ew-resize" style={{ left: `${pct(h === 'in' ? tin : tout)}%` }}>
                      <i className={`mx-auto block h-full w-[3px] rounded ${h === 'in' ? 'bg-[#a3e635]' : 'bg-[#fb7185]'}`} />
                    </span>
                  ))}
                  <span className="pointer-events-none absolute inset-y-0 z-10 -ml-px w-[2px] bg-gradient-to-b from-[#22d3ee] to-[#c084fc]" style={{ left: `${pct(time)}%` }} />
                  {job.on ? <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/10"><i className="block h-full bg-gradient-to-r from-[#f97316] to-[#e879f9]" style={{ width: `${job.pct}%` }} /></span> : null}
                </div>
              </div>
            ) : null}
          </main>
        ) : null}

        {showCtl ? (
          <aside className="rx-scroll flex w-full shrink-0 flex-col gap-3 overflow-y-auto border-l border-white/[.06] p-3 lg:w-[326px]">
            <Panel title="Compress" icon={<IBolt size={13} />} right={<Chip t="o">{p.codec.toUpperCase()}</Chip>}>
              <div className="space-y-3">
                <Slide label="Quality" v={p.quality} min={40} max={100} accent="#f97316" on={(v) => set({ quality: v })} done={() => sfx.tick()}
                  hint={`${(bps / 1e6).toFixed(1)} Mb/s at ${d.w || 1280}×${d.h || 720} · ≈ ${bytes(est)} for the trim`} />
                <Seg label="Codec" v={p.codec} accent="#a3e635" opts={[{ v: 'av1' as Codec, l: 'AV1 first' }, { v: 'vp9' as Codec, l: 'VP9 first' }]} on={(v) => { set({ codec: v }); sfx.tick(); }} />
                <Seg label="Resolution" v={p.resolution} accent="#22d3ee" opts={[{ v: 480 as Res, l: '480' }, { v: 720 as Res, l: '720' }, { v: 1080 as Res, l: '1080' }, { v: 1440 as Res, l: '1440' }, { v: 2160 as Res, l: '2160' }, { v: 'source' as Res, l: 'SRC' }]} on={(v) => { set({ resolution: v }); sfx.tick(); }} />
                <Seg label="Frame rate" v={p.fps} accent="#c084fc" opts={[{ v: 24 as const, l: '24' }, { v: 30 as const, l: '30' }, { v: 60 as const, l: '60' }]} on={(v) => { set({ fps: v }); sfx.tick(); }} off={isImg} />
                <Seg label="Speed" v={p.speed} accent="#e879f9" opts={[{ v: .5 as const, l: '.5×' }, { v: 1 as const, l: '1×' }, { v: 2 as const, l: '2×' }]} on={(v) => { set({ speed: v }); sfx.tick(); }} off={isImg} />
                <div className="flex flex-wrap gap-1.5">
                  <Toggle label="Audio" on={p.audio} icon={<ISound size={12} />} click={() => { set({ audio: !p.audio }); sfx.tick(); }} off={isImg} />
                  <Toggle label="Banding guard" on={p.guard} icon={<IWave size={12} />} click={() => { set({ guard: !p.guard }); sfx.tick(); }} />
                </div>
                <p className="text-[10px] leading-snug text-[#6d5a4e]">
                  One playback pass, no pixel chain. Every presented frame is encoded with a timestamp from its own
                  media time, so wall clock never distorts timing. The guard adds dither only — never a blur.
                </p>
              </div>
            </Panel>

            <Panel title="Restore · optional" icon={<ISpark size={13} />}
              right={<button type="button" onClick={reset} aria-label="Reset controls" className="rounded p-1 text-[#8d7566] hover:text-[#f97316]"><IReset size={13} /></button>}>
              <div className="space-y-3">
                <Slide label="Clean" v={p.clean} min={0} max={100} accent="#22d3ee" on={(v) => set({ clean: v })} done={() => sfx.tick()} hint="Edge-preserving denoise · one blur" />
                <Slide label="Smooth" v={p.smooth} min={0} max={100} accent="#c084fc" on={(v) => set({ smooth: v })} done={() => sfx.tick()} hint="Gradient dither · fused with tone" />
                <Slide label="Crisp" v={p.crisp} min={0} max={100} accent="#a3e635" on={(v) => set({ crisp: v })} done={() => sfx.tick()} hint="Halo-clamped sharpen · 0 halves cost" />
                <Slide label="Tone" v={p.tone} min={-30} max={30} accent="#fbbf24" on={(v) => set({ tone: v })} done={() => sfx.tick()} hint="Contrast and saturation together" />
                {isImg ? (
                  <>
                    <Seg label="Upscale" v={p.upscale} opts={[{ v: 1 as const, l: '1×' }, { v: 2 as const, l: '2×' }, { v: 4 as const, l: '4×' }]} on={(v) => { set({ upscale: v }); sfx.tick(); }} />
                    <Toggle label={`Neural · ${model.name}`} on={p.neural} icon={<ISpark size={12} />} click={() => { set({ neural: !p.neural }); sfx.pick(); }} />
                    {p.neural ? (
                      <div className="grid grid-cols-3 gap-1.5">
                        {MODELS.map((m, i) => (
                          <button key={m.id} type="button" onClick={() => { set({ model: m.id }); sfx.pick(); }}
                            className={`rounded-lg border py-1.5 text-[10px] font-medium ${p.model === m.id ? 'border-[#f97316]/50 bg-[#f97316]/12 text-[#fdba74]' : 'border-white/[.07] bg-white/[.02] text-[#8d7566]'}`}>
                            {i + 1} · {m.name.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </>
                ) : (
                  <p className="text-[10px] leading-snug text-[#6d5a4e]">
                    Seeks frame by frame from the original, so the chain can take as long as it needs. Neural weights
                    apply to stills; video restore uses the DSP chain.
                  </p>
                )}
              </div>
            </Panel>

            <Panel title="Report" icon={<IWave size={13} />} right={out ? <Chip t={view === 'compress' ? 'o' : 'v'}>{view.toUpperCase()}</Chip> : null}>
              {job.err ? <p className="rounded-lg border border-[#fb7185]/35 bg-[#fb7185]/10 px-2.5 py-2 text-[11px] text-[#fda4af]">{job.err}</p>
                : job.on ? (
                  <div className="space-y-2">
                    <p className="font-mono text-[11px] uppercase tracking-widest text-[#fdba74]">{job.label}{job.total ? ` · ${job.frames}/${job.total}` : ''}</p>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/[.07]"><i className="block h-full rounded-full bg-gradient-to-r from-[#f97316] to-[#e879f9] transition-[width] duration-300" style={{ width: `${job.pct}%` }} /></div>
                    <p className="font-mono text-[10px] text-[#6d5a4e]">{clock(job.ms)} · esc to cancel</p>
                  </div>
                ) : out ? (
                  <div className="space-y-3">
                    <p className="rounded-lg border border-white/[.07] bg-white/[.02] px-2.5 py-2 text-[10.5px] leading-snug text-[#c9b3a3]">{out.note}</p>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                        <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">{out.frames ? 'Frames' : 'Seconds'}</p>
                        <p className="font-mono text-[16px] font-semibold text-[#c084fc]">{out.frames || out.secs.toFixed(1)}</p>
                      </div>
                      <div className="rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                        <p className="text-[9.5px] uppercase tracking-wider text-[#8d7566]">Runtime</p>
                        <p className="font-mono text-[16px] font-semibold text-[#22d3ee]">{(out.ms / 1000).toFixed(1)}s</p>
                      </div>
                    </div>
                    <div className="space-y-1.5 rounded-lg border border-white/[.07] bg-white/[.02] p-2.5">
                      <div className="flex justify-between text-[10.5px]"><span className="text-[#8d7566]">Source</span><span className="font-mono">{bytes(src?.file.size || 0)}</span></div>
                      <div className="flex justify-between text-[10.5px]"><span className="text-[#8d7566]">Output</span><span className="font-mono">{bytes(out.bytes)}</span></div>
                      <div className="h-px bg-white/[.07]" />
                      <div className="flex justify-between text-[10.5px]"><span className="text-[#8d7566]">Delta</span><span className="font-mono font-semibold" style={{ color: delta <= 0 ? '#a3e635' : '#fbbf24' }}>{delta > 0 ? '+' : ''}{delta.toFixed(1)}%</span></div>
                      {out.codec ? <div className="flex justify-between text-[10.5px]"><span className="text-[#8d7566]">Codec</span><span className="font-mono text-[#d8b4fe]">{out.codec.toUpperCase()}</span></div> : null}
                    </div>
                    {view === 'compress' && !outs.restore && src && src.kind !== 'audio' ? (
                      <button type="button" onClick={() => run('restore')} className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#c084fc]/50 bg-[#c084fc]/12 py-2.5 text-[12px] font-semibold text-[#d8b4fe] transition hover:bg-[#c084fc]/22">
                        <ISpark size={13} /> Looks crushed? Restore it
                      </button>
                    ) : null}
                    <button type="button" onClick={save} className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#a3e635] to-[#22d3ee] py-2.5 text-[12px] font-semibold text-black transition hover:brightness-110"><IDown size={13} /> Download</button>
                  </div>
                ) : (
                  <p className="text-[10.5px] leading-snug text-[#6d5a4e]">Compress first. If the result looks lossy, run Restore and compare the two outputs with the switch above the stage.</p>
                )}
            </Panel>

            <Panel title="Device" icon={<IFilm size={13} />}>
              <div className="space-y-2">
                <p className="truncate font-mono text-[10.5px] text-[#c9b3a3]" title={hw.gpu}>{hw.gpu}</p>
                <Meter v={hw.cores / 16 * 100} accent="#f97316" label="cores" />
                <Meter v={hw.mem / 16 * 100} accent="#c084fc" label="memory" />
                <Meter v={fps / Math.max(1, p.fps) * 100} accent="#a3e635" label="preview" />
                <div className="flex flex-wrap gap-1.5 pt-0.5"><Chip>{hw.cores} threads</Chip><Chip>{hw.mem} GB</Chip><Chip t={caps.av1 ? 'l' : 'a'}>{caps.av1 ? 'AV1' : caps.vp9 ? 'VP9' : 'none'}</Chip><Chip t="c">{fps} fps</Chip></div>
              </div>
            </Panel>
          </aside>
        ) : null}
      </div>

      <footer className="relative z-20 flex h-7 shrink-0 items-center gap-2.5 border-t border-white/[.08] bg-[#160f0b]/85 px-3 font-mono text-[10px] text-[#6d5a4e]">
        <span className={`flex items-center gap-1.5 ${job.on ? 'text-[#fdba74]' : 'text-[#a3e635]'}`}><i className={`h-1.5 w-1.5 rounded-full ${job.on ? 'animate-pulse bg-[#f97316]' : 'bg-[#a3e635]'}`} />{job.on ? job.pass : 'ready'}</span>
        <span className="h-3 w-px bg-white/10" />
        <span className="truncate">{src ? `${src.file.name} · ${bytes(src.file.size)}` : 'no media'}</span>
        <span className="ml-auto hidden md:inline">{p.codec.toUpperCase()} · {p.quality}q · {p.fps}fps</span>
        <span className="h-3 w-px bg-white/10" /><span className="text-[#c9b3a3]">{now}</span>
      </footer>

      <div className="pointer-events-none absolute bottom-11 left-1/2 z-40 flex -translate-x-1/2 flex-col items-center gap-1.5">
        {toast.map((t) => (
          <div key={t.id} className={`rx-toast pointer-events-auto rounded-xl border px-3.5 py-2 text-[11.5px] backdrop-blur-xl ${t.t === 'ok' ? 'border-[#a3e635]/40 bg-[#1c2416]/90 text-[#bef264]' : t.t === 'warn' ? 'border-[#fbbf24]/40 bg-[#241d10]/90 text-[#fcd34d]' : 'border-[#22d3ee]/35 bg-[#101f22]/90 text-[#67e8f9]'}`}>{t.text}</div>
        ))}
      </div>

      {help ? (
        <div className="absolute inset-0 z-50 grid place-items-center bg-black/65 p-6 backdrop-blur-sm" onClick={() => setHelp(false)}>
          <div className="rx-scroll max-h-full w-full max-w-md overflow-y-auto rounded-2xl border border-white/12 bg-[#1a120d] p-5" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center gap-2"><IKey size={16} /><h2 className="text-[15px] font-semibold">Shortcuts</h2>
              <button type="button" onClick={() => setHelp(false)} className="ml-auto rounded p-1 text-[#8d7566]" aria-label="Close"><IClose size={14} /></button></div>
            <div className="space-y-1.5">
              {[['⌘ / Ctrl + O', 'Open media'], ['⌘ / Ctrl + Enter', 'Compress'], ['⇧ ⌘ / Ctrl + R', 'Restore'], ['⌘ / Ctrl + S', 'Save current output'], ['Space', 'Play / pause · hold to compare stills'], ['← / →', 'Step one frame'], ['I / O', 'Trim in / out at playhead'], ['1 – 3', 'Neural model (stills)'], ['Esc', 'Cancel · close']].map(([k, v]) => (
                <div key={k} className="flex items-center justify-between gap-4 rounded-lg bg-white/[.02] px-3 py-2">
                  <kbd className="shrink-0 rounded border border-white/12 bg-white/[.05] px-2 py-0.5 font-mono text-[10.5px] text-[#fdba74]">{k}</kbd>
                  <span className="text-right text-[11.5px] text-[#c9b3a3]">{v}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-lg border border-[#a3e635]/25 bg-[#a3e635]/[.06] p-3">
              <p className="text-[11px] leading-snug text-[#bef264]"><strong>Compress</strong> is one playback pass with no filtering, so it finishes in about the clip length regardless of resolution. <strong>Restore</strong> is separate and seek-based — slower, but it can apply the full chain without dropping a frame.</p>
            </div>
          </div>
        </div>
      ) : null}

      <input ref={fileIn} type="file" accept="video/*,audio/*,image/*,.mp4,.webm,.mov,.mkv,.m4v,.mp3,.wav,.flac,.m4a,.ogg,.opus,.png,.jpg,.jpeg,.webp,.avif" className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void load(f); e.target.value = ''; }} />
    </div>
  );
}

function Progress({ job }: { job: Job }) {
  return (
    <>
      <div className="rx-scan pointer-events-none absolute inset-0 rounded-lg" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-lg bg-black/72 px-3 py-2 backdrop-blur">
        <div className="mb-1.5 flex items-center justify-between font-mono text-[10px]">
          <span className="uppercase tracking-widest text-[#fdba74]">{job.pass} · {job.label}{job.total ? ` ${job.frames}/${job.total}` : ''}</span>
          <span className="text-[#c9b3a3]">{job.pct}% · {clock(job.ms)}</span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-white/10"><i className="block h-full rounded-full bg-gradient-to-r from-[#f97316] via-[#e879f9] to-[#22d3ee] transition-[width] duration-300" style={{ width: `${job.pct}%` }} /></div>
      </div>
    </>
  );
}

function Styles() {
  return (
    <style>{`
.rx,.rx *{box-sizing:border-box}
.rx{font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased;overscroll-behavior:none}
.rx :focus-visible{outline:2px solid #f97316;outline-offset:2px;border-radius:6px}
.rx-scroll{scrollbar-width:thin;scrollbar-color:#8a4f28 #150f0b}
.rx-scroll::-webkit-scrollbar{width:10px;height:10px}
.rx-scroll::-webkit-scrollbar-track{background:#150f0b;border-radius:9px}
.rx-scroll::-webkit-scrollbar-thumb{background:linear-gradient(180deg,#8a4f28,#6b3f6d);border-radius:9px;border:2px solid #150f0b}
.rx-scroll::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,#f97316,#c084fc)}
.rx-scroll::-webkit-scrollbar-corner{background:#150f0b}
.rx-range{-webkit-appearance:none;appearance:none;width:100%;height:18px;background:transparent;cursor:pointer;display:block}
.rx-range:disabled{cursor:not-allowed}
.rx-range::-webkit-slider-runnable-track{height:4px;border-radius:99px;background:linear-gradient(90deg,var(--accent) 0%,var(--accent) var(--pct),rgba(255,255,255,.09) var(--pct),rgba(255,255,255,.09) 100%)}
.rx-range::-moz-range-track{height:4px;border-radius:99px;background:linear-gradient(90deg,var(--accent) 0%,var(--accent) var(--pct),rgba(255,255,255,.09) var(--pct),rgba(255,255,255,.09) 100%)}
.rx-range::-webkit-slider-thumb{-webkit-appearance:none;width:13px;height:13px;margin-top:-4.5px;border-radius:50%;background:#f7ece4;border:2px solid var(--accent);box-shadow:0 0 0 3px rgba(0,0,0,.35),0 0 10px var(--accent);transition:transform .12s}
.rx-range::-moz-range-thumb{width:13px;height:13px;border-radius:50%;background:#f7ece4;border:2px solid var(--accent);box-shadow:0 0 0 3px rgba(0,0,0,.35),0 0 10px var(--accent)}
.rx-range:hover::-webkit-slider-thumb{transform:scale(1.18)}
.rx-checker{background-color:#100c09;background-image:linear-gradient(45deg,rgba(255,255,255,.028) 25%,transparent 25%),linear-gradient(-45deg,rgba(255,255,255,.028) 25%,transparent 25%),linear-gradient(45deg,transparent 75%,rgba(255,255,255,.028) 75%),linear-gradient(-45deg,transparent 75%,rgba(255,255,255,.028) 75%);background-size:22px 22px;background-position:0 0,0 11px,11px -11px,-11px 0}
.rx-aurora{background:radial-gradient(900px 460px at 8% -10%,rgba(249,115,22,.18),transparent 60%),radial-gradient(760px 420px at 96% 4%,rgba(192,132,252,.16),transparent 60%),radial-gradient(680px 480px at 50% 118%,rgba(34,211,238,.10),transparent 62%);animation:rx-drift 26s ease-in-out infinite alternate}
@keyframes rx-drift{0%{transform:translate3d(0,0,0) scale(1)}100%{transform:translate3d(-2%,1.5%,0) scale(1.06)}}
.rx-scan::after{content:'';position:absolute;inset:0;height:34%;background:linear-gradient(180deg,transparent,rgba(249,115,22,.3) 48%,rgba(232,121,249,.22) 52%,transparent);animation:rx-sweep 1.5s cubic-bezier(.45,0,.55,1) infinite}
@keyframes rx-sweep{0%{transform:translateY(-40%);opacity:0}18%{opacity:1}82%{opacity:1}100%{transform:translateY(300%);opacity:0}}
.rx-ring{animation:rx-pulse 3.3s ease-out infinite}
@keyframes rx-pulse{0%{transform:scale(.55);opacity:0}22%{opacity:.85}100%{transform:scale(1.5);opacity:0}}
.rx-toast{animation:rx-rise .26s cubic-bezier(.2,.9,.3,1)}
@keyframes rx-rise{from{transform:translateY(9px);opacity:0}to{transform:none;opacity:1}}
.rx-grain{opacity:.045;mix-blend-mode:overlay;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
@media (prefers-reduced-motion:reduce){.rx-ring,.rx-scan::after,.rx-toast,.rx-aurora{animation:none!important}.rx *{transition-duration:.01ms!important}}
`}</style>
  );
}