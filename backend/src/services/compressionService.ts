import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { COMPRESS } from '../config/constants';
import { encoderCapabilityService, type EncoderProbe } from './encoderCapabilityService';
import {
  type Priority, type EncoderId, encoderKind, isHardware,
  svtPreset, av1Crf, vp9Crf, vp9CpuUsed, hwCq, hwPreset,
} from '../core/policy';

const AV1_TIMEOUT_MS = 60 * 60 * 1000;
const AV1_TIMEOUT_LARGE_MS = 90 * 60 * 1000;
const AV1_TIMEOUT_HUGE_MS = 150 * 60 * 1000;
const HW_TIMEOUT_MS = 25 * 60 * 1000;
const VP9_TIMEOUT_MS = 30 * 60 * 1000;
const VP9_TIMEOUT_LARGE_MS = 90 * 60 * 1000;

const LARGE_MB = 500;
const HUGE_MB = 1000;

export type CompressOptions = {
  tier?: string;
  priority?: Priority;
  forceSoftware?: boolean;
  /** Legacy flag honoured for slow free-web connections. */
  forceVp9?: boolean;
  maxWidth?: number;
};

export type CompressResult = {
  outputPath: string;
  codec: string;
  codecKind: 'av1' | 'vp9';
  encoder: EncoderId;
  hardware: boolean;
  compressedSize: number;
  originalSize: number;
  savingsPercent: number;
  priority: Priority;
  width: number | null;
  height: number | null;
  encoderNotes: string[];
};

function inputMb(p: string): number {
  try { return fs.statSync(p).size / (1024 * 1024); } catch { return 0; }
}
function sizeOf(p: string): number {
  try { return fs.statSync(p).size; } catch { return 0; }
}
function savings(original: number, out: number): number {
  return original > 0 ? Math.round(((original - out) / original) * 1000) / 10 : 0;
}
function timeoutFor(id: EncoderId, mb: number): number {
  if (isHardware(id)) return HW_TIMEOUT_MS;
  if (id === 'libvpx-vp9') return mb >= LARGE_MB ? VP9_TIMEOUT_LARGE_MS : VP9_TIMEOUT_MS;
  if (mb >= HUGE_MB) return AV1_TIMEOUT_HUGE_MS;
  if (mb >= LARGE_MB) return AV1_TIMEOUT_LARGE_MS;
  return AV1_TIMEOUT_MS;
}

function run(args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    console.log('[compress]', args.join(' '));
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    const t = setTimeout(() => {
      try { p.kill('SIGKILL'); } catch { /* ignore */ }
      reject(new Error(`FFmpeg timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    p.stderr.on('data', (d) => { if (err.length < 6000) err += d.toString(); });
    p.on('close', (code, signal) => {
      clearTimeout(t);
      if (code === 0) return resolve();
      if (signal === 'SIGKILL') return reject(new Error('FFmpeg killed (OOM or timeout)'));
      reject(new Error(err.slice(-1500) || `FFmpeg exited ${code}`));
    });
    p.on('error', (e) => { clearTimeout(t); reject(e); });
  });
}

function probeVideo(file: string): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const p = spawn('ffprobe', ['-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height', '-of', 'csv=p=0:s=x', file]);
    let out = '';
    const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* ignore */ } resolve(null); }, 10_000);
    p.stdout.on('data', (d) => (out += d.toString()));
    p.on('close', () => {
      clearTimeout(t);
      const m = out.trim().match(/^(\d+)x(\d+)/);
      resolve(m ? { w: Number(m[1]), h: Number(m[2]) } : null);
    });
    p.on('error', () => { clearTimeout(t); resolve(null); });
  });
}

function scaleFilter(mb: number, dims: { w: number; h: number } | null, maxWidth?: number): string[] {
  const cap = maxWidth
    ?? (mb >= 1500 ? 1280 : mb >= HUGE_MB ? 1600 : mb >= LARGE_MB ? 1920 : 0);
  if (!cap || !dims || dims.w <= cap) return [];
  const h = Math.max(2, Math.round((dims.h * cap) / dims.w / 2) * 2);
  return ['-vf', `scale=${cap}:${h}:flags=lanczos+accurate_rnd`];
}

function videoArgs(id: EncoderId, priority: Priority, mb: number): string[] {
  switch (id) {
    case 'av1_nvenc':
      return ['-c:v', 'av1_nvenc', '-preset', hwPreset(id, priority),
        '-rc', 'vbr', '-cq', String(hwCq(priority)), '-b:v', '0',
        '-multipass', 'fullres', '-spatial-aq', '1', '-aq-strength', '8'];
    case 'av1_qsv':
      return ['-c:v', 'av1_qsv', '-preset', hwPreset(id, priority),
        '-global_quality', String(hwCq(priority)), '-look_ahead', '1', '-look_ahead_depth', '20'];
    case 'av1_vaapi':
      return ['-c:v', 'av1_vaapi', '-qp', String(hwCq(priority)), '-compression_level', '2'];
    case 'libsvtav1':
      return ['-c:v', 'libsvtav1', '-preset', String(svtPreset(priority, mb)),
        '-crf', String(av1Crf(priority, mb)),
        '-svtav1-params', 'lp=4:tune=0:fast-decode=1', '-threads', '0'];
    case 'libvpx-vp9':
      return ['-c:v', 'libvpx-vp9', '-crf', String(vp9Crf(priority, mb)), '-b:v', '0',
        '-cpu-used', String(vp9CpuUsed(priority)),
        '-deadline', priority === 'speed' ? 'realtime' : 'good',
        '-row-mt', '1', '-threads', '0'];
  }
}

function outPathFor(id: EncoderId, dir: string, stem: string): string {
  return encoderKind(id) === 'vp9'
    ? path.join(dir, `${stem}_vp9.webm`)
    : path.join(dir, `${stem}_av1.mp4`);
}

async function encodeWith(
  probe: EncoderProbe, input: string, out: string,
  priority: Priority, mb: number, scale: string[], audio: string[]
): Promise<number> {
  const isVp9 = encoderKind(probe.id) === 'vp9';
  const hwUpload = probe.id === 'av1_vaapi'
    ? ['-vf', [...(scale.length ? [scale[1] + ','] : []), 'format=nv12,hwupload'].join('')]
    : probe.id === 'av1_qsv'
      ? ['-vf', [...(scale.length ? [scale[1] + ','] : []), 'format=nv12,hwupload=extra_hw_frames=24'].join('')]
      : scale;

  await run([
    '-hide_banner', '-y',
    ...probe.initArgs,
    '-i', input,
    '-map', '0:v:0', '-map', '0:a:0?',
    ...hwUpload,
    ...videoArgs(probe.id, priority, mb),
    '-pix_fmt', isHardware(probe.id) ? 'nv12' : 'yuv420p',
    ...audio,
    ...(isVp9 ? [] : ['-movflags', '+faststart']),
    '-sn',
    out,
  ], timeoutFor(probe.id, mb));

  const size = sizeOf(out);
  if (size === 0) throw new Error(`${probe.id} produced empty output`);
  return size;
}

export const compressionService = {
  async compress(inputPath: string, opts: CompressOptions = {}): Promise<CompressResult> {
    const dir = path.dirname(inputPath);
    const stem = path.basename(inputPath, path.extname(inputPath));
    const mb = inputMb(inputPath);
    const originalSize = sizeOf(inputPath);
    const dims = await probeVideo(inputPath);
    const scale = scaleFilter(mb, dims, opts.maxWidth);

    const priority: Priority =
      opts.priority ?? (opts.tier === 'demo' || opts.forceVp9 ? 'speed' : 'balanced');

    const audio = [
      '-c:a', COMPRESS.audio.codec, '-b:a', COMPRESS.audio.bitrate,
      '-ac', COMPRESS.audio.channels, '-ar', COMPRESS.audio.rate,
    ];

    const notes: string[] = [];
    let probe: EncoderProbe;

    if (opts.forceVp9 || opts.tier === 'demo') {
      const caps = await encoderCapabilityService.caps();
      const vp9 = caps.encoders['libvpx-vp9'];
      if (!vp9?.available) throw new Error('libvpx-vp9 unavailable');
      probe = vp9;
      notes.push('VP9 forced (demo tier or slow connection).');
    } else {
      const picked = await encoderCapabilityService.pick(
        opts.forceSoftware ? 'quality' : priority
      );
      probe = picked.probe;
      if (opts.forceSoftware && isHardware(probe.id)) {
        const sw = picked.caps.encoders['libsvtav1'];
        if (sw?.available) probe = sw;
      }
    }

    const chain: EncoderProbe[] = [probe];
    let cursor: EncoderId = probe.id;
    for (let i = 0; i < 4; i++) {
      const next = await encoderCapabilityService.fallbackAfter(cursor, priority);
      if (!next) break;
      chain.push(next);
      cursor = next.id;
    }

    let lastErr: unknown = null;
    for (const cand of chain) {
      const out = outPathFor(cand.id, dir, stem);
      try {
        const size = await encodeWith(cand, inputPath, out, priority, mb, scale, audio);
        if (size >= originalSize) {
          console.warn(`[compress] ${cand.id} ${size} >= original ${originalSize} — returning original`);
          try { fs.unlinkSync(out); } catch { /* ignore */ }
          return {
            outputPath: inputPath, codec: 'original', codecKind: encoderKind(cand.id),
            encoder: cand.id, hardware: isHardware(cand.id),
            compressedSize: originalSize, originalSize, savingsPercent: 0,
            priority, width: dims?.w ?? null, height: dims?.h ?? null,
            encoderNotes: [...notes, 'Re-encode was not smaller; original returned unchanged.'],
          };
        }
        if (cand.id !== probe.id) notes.push(`Fell back from ${probe.id} to ${cand.id}.`);
        if (isHardware(cand.id)) notes.push(`Hardware ${encoderKind(cand.id).toUpperCase()} encoder — lower energy per minute than software.`);
        return {
          outputPath: out,
          codec: cand.id,
          codecKind: encoderKind(cand.id),
          encoder: cand.id,
          hardware: isHardware(cand.id),
          compressedSize: size,
          originalSize,
          savingsPercent: savings(originalSize, size),
          priority,
          width: dims?.w ?? null,
          height: dims?.h ?? null,
          encoderNotes: notes,
        };
      } catch (e: any) {
        lastErr = e;
        console.warn(`[compress] ${cand.id} failed → next`, e?.message?.slice?.(0, 200));
        try { if (fs.existsSync(out)) fs.unlinkSync(out); } catch { /* ignore */ }
      }
    }
    throw lastErr instanceof Error ? lastErr : new Error('All royalty-free encoders failed');
  },

  async capabilities() {
    const caps = await encoderCapabilityService.caps();
    return encoderCapabilityService.summary(caps);
  },
};