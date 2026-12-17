import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { COMPRESS } from '../config/constants';
import { encoderCapabilityService, type EncoderProbe } from './encoderCapabilityService';
import {
  type Priority, type EncoderId, encoderKind, isHardware,
  svtPreset, av1Crf, vp9Crf, vp9CpuUsed, hwCq, hwPreset,
} from '../core/policy';

export type DeviceTier = 'weak' | 'strong';
export type NetworkSpeed = 'slow' | 'fast';
export type ContentType = 'video' | 'screen' | 'image' | 'other';
export type Platform = 'web' | 'pwa' | 'tauri';
export type RestoreModelId = 'none' | 'real-web-photo-rgt-s' | 'bhi' | 'dat2';

export interface CompressionDecision {
  codec: 'av1' | 'vp9';
  crf: number;
  preset: number;
  shouldRestore: boolean;
  restoreModel: RestoreModelId;
  scenario: number;
}

export type CompressOptions = {
  forceVp9?: boolean;
  tier?: string;
  priority?: Priority;
  forceSoftware?: boolean;
  network?: NetworkSpeed;
  device?: DeviceTier;
  content?: ContentType;
  platform?: Platform;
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
  scenario: number;
  decision: CompressionDecision;
  width: number | null;
  height: number | null;
  encoderNotes: string[];
};

const LARGE_MB = 500;
const HUGE_MB = 1000;

function inputMb(p: string): number {
  try { return fs.statSync(p).size / (1024 * 1024); } catch { return 0; }
}
function sizeOf(p: string): number {
  try { return fs.statSync(p).size; } catch { return 0; }
}
function savings(original: number, out: number): number {
  return original > 0 ? Math.round(((original - out) / original) * 1000) / 10 : 0;
}

export function detectContentFromPath(p: string): ContentType {
  const ext = path.extname(p).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.bmp', '.tif', '.tiff'].includes(ext)) return 'image';
  if (['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.ts'].includes(ext)) return 'video';
  return 'other';
}

export function decideCompression(opts: {
  network: NetworkSpeed;
  device: DeviceTier;
  sizeMB: number;
  content: ContentType;
  isDemo: boolean;
  platform: Platform;
}): CompressionDecision {
  const priority: Priority = opts.isDemo ? 'speed' : 'balanced';
  let crf = av1Crf(priority, opts.sizeMB);
  const preset = svtPreset(priority, opts.sizeMB);

  // Web is compression-only. Spend more bitrate so the result still looks good
  // without a restoration pass. Preset is unchanged so speed stays close.
  if (opts.platform === 'web') {
    crf = Math.max(20, crf - 5);
  }

  const forceVp9 = opts.isDemo || (opts.network === 'slow' && opts.device === 'weak');
  const shouldRestore = opts.platform !== 'web' && opts.content !== 'screen' && !opts.isDemo;

  return {
    codec: forceVp9 ? 'vp9' : 'av1',
    crf: forceVp9 ? vp9Crf(priority, opts.sizeMB) - (opts.platform === 'web' ? 4 : 0) : crf,
    preset: forceVp9 ? vp9CpuUsed(priority) : preset,
    shouldRestore,
    restoreModel: shouldRestore ? 'real-web-photo-rgt-s' : 'none',
    scenario: opts.isDemo ? 10
      : opts.content === 'screen' ? 9
      : opts.sizeMB >= HUGE_MB ? 8
      : opts.sizeMB >= LARGE_MB ? 7 : 6,
  };
}

function timeoutFor(id: EncoderId, mb: number): number {
  if (isHardware(id)) return 25 * 60 * 1000;
  if (id === 'libvpx-vp9') return mb >= LARGE_MB ? 90 * 60 * 1000 : 30 * 60 * 1000;
  if (mb >= HUGE_MB) return 150 * 60 * 1000;
  if (mb >= LARGE_MB) return 90 * 60 * 1000;
  return 60 * 60 * 1000;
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

function scaleArgs(mb: number, dims: { w: number; h: number } | null, maxWidth?: number): string[] {
  const cap = maxWidth ?? (mb >= 1500 ? 1280 : mb >= HUGE_MB ? 1600 : mb >= LARGE_MB ? 1920 : 0);
  if (!cap || !dims || dims.w <= cap) return [];
  const h = Math.max(2, Math.round((dims.h * cap) / dims.w / 2) * 2);
  return ['-vf', `scale=${cap}:${h}:flags=lanczos+accurate_rnd`];
}

function videoArgs(id: EncoderId, priority: Priority, mb: number, platform: Platform): string[] {
  const av1 = platform === 'web'
    ? Math.max(20, av1Crf(priority, mb) - 5)
    : av1Crf(priority, mb);
  const vp9 = platform === 'web'
    ? Math.max(22, vp9Crf(priority, mb) - 4)
    : vp9Crf(priority, mb);
  const hw = platform === 'web'
    ? Math.max(18, hwCq(priority) - 4)
    : hwCq(priority);

  switch (id) {
    case 'av1_nvenc':
      return ['-c:v', 'av1_nvenc', '-preset', hwPreset(id, priority),
        '-rc', 'vbr', '-cq', String(hw), '-b:v', '0', '-spatial-aq', '1'];
    case 'av1_qsv':
      return ['-c:v', 'av1_qsv', '-preset', hwPreset(id, priority),
        '-global_quality', String(hw)];
    case 'av1_vaapi':
      return ['-c:v', 'av1_vaapi', '-qp', String(hw)];
    case 'libsvtav1':
      return ['-c:v', 'libsvtav1', '-preset', String(svtPreset(priority, mb)),
        '-crf', String(av1),
        '-svtav1-params', 'lp=4:tune=0:fast-decode=1', '-threads', '0'];
    case 'libvpx-vp9':
      return ['-c:v', 'libvpx-vp9', '-crf', String(vp9), '-b:v', '0',
        '-cpu-used', String(vp9CpuUsed(priority)),
        '-deadline', priority === 'speed' ? 'realtime' : 'good',
        '-row-mt', '1', '-threads', '0'];
    default:
      return ['-c:v', 'libvpx-vp9', '-crf', '32', '-b:v', '0', '-cpu-used', '6'];
  }
}

function outPathFor(id: EncoderId, dir: string, stem: string): string {
  return encoderKind(id) === 'vp9'
    ? path.join(dir, `${stem}_vp9.webm`)
    : path.join(dir, `${stem}_av1.mp4`);
}

async function encodeWith(
  probe: EncoderProbe, input: string, out: string,
  priority: Priority, mb: number, scale: string[], audio: string[],
  platform: Platform
): Promise<number> {
  const isVp9 = encoderKind(probe.id) === 'vp9';
  const vf = probe.id === 'av1_vaapi'
    ? ['-vf', `${scale.length ? scale[1] + ',' : ''}format=nv12,hwupload`]
    : probe.id === 'av1_qsv'
      ? ['-vf', `${scale.length ? scale[1] + ',' : ''}format=nv12,hwupload=extra_hw_frames=24`]
      : scale;

  await run([
    '-hide_banner', '-y',
    ...probe.initArgs,
    '-i', input,
    '-map', '0:v:0', '-map', '0:a:0?',
    ...vf,
    ...videoArgs(probe.id, priority, mb, platform),
    '-pix_fmt', isHardware(probe.id) ? 'nv12' : 'yuv420p',
    ...audio,
    ...(isVp9 ? [] : ['-movflags', '+faststart']),
    '-sn', out,
  ], timeoutFor(probe.id, mb));

  const size = sizeOf(out);
  if (size === 0) throw new Error(`${probe.id} produced empty output`);
  return size;
}

export const compressionService = {
  decideCompression,
  detectContentFromPath,

  async compress(inputPath: string, opts: CompressOptions = {}): Promise<CompressResult> {
    const dir = path.dirname(inputPath);
    const stem = path.basename(inputPath, path.extname(inputPath));
    const mb = inputMb(inputPath);
    const originalSize = sizeOf(inputPath);
    const dims = await probeVideo(inputPath);
    const scale = scaleArgs(mb, dims, opts.maxWidth);

    const platform: Platform = opts.platform ?? 'web';
    const content: ContentType = opts.content ?? detectContentFromPath(inputPath);
    const decision = decideCompression({
      network: opts.network ?? 'fast',
      device: opts.device ?? 'strong',
      sizeMB: mb,
      content,
      isDemo: opts.tier === 'demo',
      platform,
    });

    const priority: Priority = opts.priority
      ?? (opts.tier === 'demo' || opts.forceVp9 ? 'speed' : 'balanced');

    const audio = [
      '-c:a', COMPRESS.audio.codec,
      '-b:a', COMPRESS.audio.bitrate,
      '-ac', COMPRESS.audio.channels,
      '-ar', COMPRESS.audio.rate,
    ];

    const notes: string[] = [];
    let probe: EncoderProbe;

    if (opts.forceVp9 || opts.tier === 'demo' || decision.codec === 'vp9') {
      const caps = await encoderCapabilityService.caps();
      const vp9 = caps.encoders['libvpx-vp9'];
      if (!vp9?.available) throw new Error('libvpx-vp9 unavailable');
      probe = vp9;
      notes.push('VP9 selected (demo tier, slow connection, or weak device).');
    } else {
      const picked = await encoderCapabilityService.pick(opts.forceSoftware ? 'quality' : priority);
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
        const size = await encodeWith(cand, inputPath, out, priority, mb, scale, audio, platform);
        if (size >= originalSize) {
          console.warn(`[compress] ${cand.id} ${size} >= original ${originalSize} — returning original`);
          try { fs.unlinkSync(out); } catch { /* ignore */ }
          return {
            outputPath: inputPath, codec: 'original', codecKind: encoderKind(cand.id),
            encoder: cand.id, hardware: isHardware(cand.id),
            compressedSize: originalSize, originalSize, savingsPercent: 0,
            priority, scenario: decision.scenario, decision,
            width: dims?.w ?? null, height: dims?.h ?? null,
            encoderNotes: [...notes, 'Re-encode was not smaller; original returned unchanged.'],
          };
        }
        if (cand.id !== probe.id) notes.push(`Fell back from ${probe.id} to ${cand.id}.`);
        if (isHardware(cand.id)) notes.push(`Hardware ${encoderKind(cand.id).toUpperCase()} encoder.`);
        return {
          outputPath: out, codec: cand.id, codecKind: encoderKind(cand.id),
          encoder: cand.id, hardware: isHardware(cand.id),
          compressedSize: size, originalSize, savingsPercent: savings(originalSize, size),
          priority, scenario: decision.scenario,
          decision: { ...decision, codec: encoderKind(cand.id) },
          width: dims?.w ?? null, height: dims?.h ?? null,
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
    return encoderCapabilityService.summary(await encoderCapabilityService.caps());
  },
};
