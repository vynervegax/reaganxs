'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { StudioEngine, clamp, type ChainParams } from './studioEngine';

/* ══════════════════════════════════════════════════════════════════════════
   Pipeline hook. Owns the engine lifecycle, a decode pool that overlaps
   per-frame seek latency, and a governor that sheds optional passes before
   it ever touches resolution.

   The GPU chain does the pixel work, so main-thread cost per frame is a few
   milliseconds — a worker would add serialisation fragility for no gain.
   ══════════════════════════════════════════════════════════════════════════ */

export type PipelineStats = {
  accelerated: boolean;
  passes: number;
  msPerFrame: number;
  shed: number;
  frames: number;
  seekMs: number;
};

export class DecodePool {
  private els: HTMLVideoElement[] = [];
  private ready: Promise<void>[] = [];
  private rr = 0;
  readonly lanes: number;
  lastSeekMs = 0;

  constructor(url: string, lanes: number, primary?: HTMLVideoElement | null) {
    this.lanes = Math.max(1, lanes);
    for (let i = 0; i < this.lanes; i++) {
      const v = i === 0 && primary ? primary : document.createElement('video');
      v.playsInline = true;
      v.preload = 'auto';
      if (i > 0) v.muted = true;
      if (v.src !== url) { v.src = url; v.load(); }
      this.els.push(v);
      this.ready.push(new Promise<void>((resolve) => {
        if (v.readyState >= 1) return resolve();
        const on = () => { v.removeEventListener('loadedmetadata', on); resolve(); };
        v.addEventListener('loadedmetadata', on);
        window.setTimeout(resolve, 12000);
      }));
    }
  }

  async warm() { await Promise.all(this.ready); }

  async grab(t: number): Promise<HTMLVideoElement> {
    const v = this.els[this.rr++ % this.els.length];
    const t0 = performance.now();
    await new Promise<void>((resolve) => {
      let done = false;
      const fin = () => {
        if (done) return;
        done = true;
        v.removeEventListener('seeked', fin);
        resolve();
      };
      v.addEventListener('seeked', fin);
      try {
        if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2) { fin(); return; }
        v.currentTime = t;
      } catch { fin(); return; }
      window.setTimeout(fin, 1500);
    });
    this.lastSeekMs = performance.now() - t0;
    return v;
  }

  prime(t: number) {
    const v = this.els[this.rr % this.els.length];
    try { if (Math.abs(v.currentTime - t) > 0.0005) v.currentTime = t; } catch { /* ignore */ }
  }

  dispose(keep?: HTMLVideoElement | null) {
    for (const v of this.els) {
      if (v === keep) continue;
      try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* ignore */ }
    }
    this.els = [];
    this.ready = [];
  }
}

class Governor {
  private ema = 0;
  private n = 0;
  shed = 0;
  constructor(private budget: number) {}
  sample(ms: number) {
    this.n++;
    this.ema = this.n === 1 ? ms : this.ema * 0.82 + ms * 0.18;
    if (this.ema > this.budget * 1.4 && this.shed < 3) this.shed++;
    else if (this.ema < this.budget * 0.6 && this.shed > 0) this.shed--;
  }
  apply(p: ChainParams): ChainParams {
    if (this.shed === 0) return p;
    if (this.shed === 1) return { ...p, grain: 0 };
    if (this.shed === 2) return { ...p, grain: 0, denoise: 0 };
    return { ...p, grain: 0, denoise: 0, deband: Math.min(p.deband, 6) };
  }
  get ms() { return this.ema; }
  reset(budget: number) { this.budget = budget; this.ema = 0; this.n = 0; this.shed = 0; }
}

export type FrameResult = { canvas: HTMLCanvasElement; exact: boolean };

export type StudioPipeline = {
  stats: PipelineStats;
  setBudget: (fps: number) => void;
  render: (
    src: TexImageSource, sw: number, sh: number, dw: number, dh: number, seed: number
  ) => FrameResult | null;
};

export function useStudioPipeline(params: ChainParams, fps: number, active: boolean) {
  const engineRef = useRef<StudioEngine | null>(null);
  const govRef = useRef(new Governor(1000 / Math.max(1, fps)));
  const paramsRef = useRef(params);
  const framesRef = useRef(0);
  const seekRef = useRef(0);
  const [stats, setStats] = useState<PipelineStats>({
    accelerated: false, passes: 0, msPerFrame: 0, shed: 0, frames: 0, seekMs: 0,
  });

  paramsRef.current = params;

  useEffect(() => {
    if (!active) return;
    const e = new StudioEngine();
    engineRef.current = e;
    setStats((s) => ({ ...s, accelerated: e.accelerated }));
    return () => { e.dispose(); engineRef.current = null; };
  }, [active]);

  useEffect(() => { govRef.current.reset(1000 / Math.max(1, fps)); }, [fps]);

  useEffect(() => {
    if (!active) return;
    const iv = window.setInterval(() => {
      const e = engineRef.current;
      const g = govRef.current;
      setStats({
        accelerated: e ? e.accelerated : false,
        passes: e ? e.passes : 0,
        msPerFrame: g.ms,
        shed: g.shed,
        frames: framesRef.current,
        seekMs: seekRef.current,
      });
    }, 600);
    return () => window.clearInterval(iv);
  }, [active]);

  const render = useCallback((
    src: TexImageSource, sw: number, sh: number, dw: number, dh: number, seed: number
  ): FrameResult | null => {
    const e = engineRef.current;
    if (!e) return null;
    const t0 = performance.now();
    const out = e.run(src, sw, sh, dw, dh, govRef.current.apply(paramsRef.current), seed);
    govRef.current.sample(performance.now() - t0);
    framesRef.current++;
    return out;
  }, []);

  const noteSeek = useCallback((ms: number) => { seekRef.current = ms; }, []);
  const setBudget = useCallback((f: number) => govRef.current.reset(1000 / clamp(f, 1, 120)), []);

  return { stats, render, noteSeek, setBudget, engineRef };
}