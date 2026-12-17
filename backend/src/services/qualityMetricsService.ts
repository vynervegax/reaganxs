// backend/src/services/qualityMetricsService.ts

import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { encoderCapabilityService } from './encoderCapabilityService';
import { vmafFloor, vmafSubsample } from '../core/policy';

export type VmafResult = {
  vmaf: number;
  harmonicMean: number | null;
  min: number | null;
  max: number | null;
  model: string;
  subsample: number;
  frames: number | null;
  durationMs: number;
  measured: true;
} | {
  vmaf: null;
  measured: false;
  reason: string;
  durationMs: number;
};

function ffprobeDims(file: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const p = spawn('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', file,
    ]);
    let out = '';
    const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* ignore */ } resolve(null); }, 12_000);
    p.stdout.on('data', (d) => (out += d.toString()));
    p.on('close', () => {
      clearTimeout(t);
      const m = out.trim().match(/^(\d+)x(\d+)/);
      resolve(m ? { w: Number(m[1]), h: Number(m[2]) } : null);
    });
    p.on('error', () => { clearTimeout(t); resolve(null); });
  });
}

function runFfmpeg(args: string[], timeoutMs: number): Promise<{ ok: boolean; err: string }> {
  return new Promise((resolve) => {
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* ignore */ } }, timeoutMs);
    p.stderr.on('data', (d) => { if (err.length < 6000) err += d.toString(); });
    p.on('close', (code) => { clearTimeout(t); resolve({ ok: code === 0, err }); });
    p.on('error', (e) => { clearTimeout(t); resolve({ ok: false, err: e.message }); });
  });
}

export const qualityMetricsService = {
  async available(): Promise<boolean> {
    return (await encoderCapabilityService.caps()).filters.libvmaf;
  },

  /**
   * VMAF of `distorted` against `reference`.
   * VMAF requires identical geometry, so the distorted file is scaled to the
   * reference dimensions with lanczos before comparison.
   */
  async runVMAF(
    reference: string,
    distorted: string,
    opts: { tier?: string; subsample?: number; timeoutMs?: number } = {}
  ): Promise<VmafResult> {
    const started = performance.now();
    const fail = (reason: string): VmafResult => ({
      vmaf: null, measured: false, reason, durationMs: Math.round(performance.now() - started),
    });

    if (!fs.existsSync(reference) || !fs.existsSync(distorted)) return fail('input missing');
    if (!(await this.available())) return fail('ffmpeg built without libvmaf');

    const refDims = await ffprobeDims(reference);
    const distDims = await ffprobeDims(distorted);
    if (!refDims || !distDims) return fail('could not read dimensions');

    const subsample = Math.max(1, opts.subsample ?? vmafSubsample(opts.tier ?? 'free'));
    const threads = Math.max(1, Math.min(4, os.cpus().length));
    const logFile = path.join(os.tmpdir(), `vmaf_${Date.now()}_${Math.random().toString(36).slice(2)}.json`);

    const scale = refDims.w === distDims.w && refDims.h === distDims.h
      ? 'null'
      : `scale=${refDims.w}:${refDims.h}:flags=lanczos+accurate_rnd`;

    const filter =
      `[0:v]setpts=PTS-STARTPTS,format=yuv420p[d];` +
      `[1:v]setpts=PTS-STARTPTS,${scale},format=yuv420p[r];` +
      `[d][r]libvmaf=log_fmt=json:log_path=${logFile}:n_threads=${threads}` +
      `:n_subsample=${subsample}:model=version=vmaf_v0.6.1`;

    const r = await runFfmpeg(
      ['-hide_banner', '-nostats', '-i', distorted, '-i', reference,
        '-lavfi', filter, '-an', '-f', 'null', '-'],
      opts.timeoutMs ?? 12 * 60 * 1000
    );

    if (!fs.existsSync(logFile)) {
      return fail(r.err.slice(-300).replace(/\s+/g, ' ').trim() || 'libvmaf produced no log');
    }

    try {
      const json = JSON.parse(fs.readFileSync(logFile, 'utf8'));
      const pooled = json?.pooled_metrics?.vmaf ?? {};
      const mean = Number(pooled.mean ?? json?.VMAF_score ?? NaN);
      if (!Number.isFinite(mean)) return fail('no pooled VMAF in log');
      const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : null);
      return {
        vmaf: Math.round(mean * 100) / 100,
        harmonicMean: num(pooled.harmonic_mean),
        min: num(pooled.min),
        max: num(pooled.max),
        model: 'vmaf_v0.6.1',
        subsample,
        frames: Array.isArray(json?.frames) ? json.frames.length : null,
        durationMs: Math.round(performance.now() - started),
        measured: true,
      };
    } catch {
      return fail('could not parse libvmaf log');
    } finally {
      try { fs.unlinkSync(logFile); } catch { /* ignore */ }
    }
  },

  /** A restore may only replace the compressed file if it clears the tier floor. */
  qualityGate(result: VmafResult, tier: string): { pass: boolean; reason: string } {
    const floor = vmafFloor(tier);
    if (!result.measured) {
      return { pass: true, reason: `VMAF unmeasured (${result.reason}) — size gate only` };
    }
    const score = result.harmonicMean ?? result.vmaf;
    if (score >= floor) return { pass: true, reason: `VMAF ${score.toFixed(2)} ≥ ${floor}` };
    return { pass: false, reason: `VMAF ${score.toFixed(2)} < ${floor} — restore rejected` };
  },
};