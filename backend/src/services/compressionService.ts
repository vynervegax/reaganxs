import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { COMPRESS } from '../config/constants';
import type { Priority } from '../core/policy';

const AV1_TIMEOUT_MS = 60 * 60 * 1000;
const AV1_TIMEOUT_LARGE_MS = 100 * 60 * 1000;
const AV1_TIMEOUT_HUGE_MS = 150 * 60 * 1000;
const VP9_TIMEOUT_MS = 8 * 60 * 1000;
const VP9_TIMEOUT_LARGE_MS = 90 * 60 * 1000;
const VP9_TIMEOUT_HUGE_MS = 120 * 60 * 1000;

const LARGE_MB = 500;
const HUGE_MB = 1000;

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
  network?: NetworkSpeed;
  device?: DeviceTier;
  content?: ContentType;
  platform?: Platform;
};

export type CompressResult = {
  outputPath: string;
  codec: string;
  codecKind: 'av1' | 'vp9';
  encoder: string;
  hardware: boolean;
  encoderNotes: string[];
  compressedSize: number;
  savingsPercent: number;
  scenario: number;
  decision: CompressionDecision;
};

// Higher preset = faster encode (SVT-AV1: 0 slowest, 13 fastest)
function av1PresetFor(mb: number, priority: Priority = 'balanced'): number {
  if (priority === 'speed') {
    if (mb >= HUGE_MB) return 12;
    if (mb >= LARGE_MB) return 11;
    return 10;
  }
  if (priority === 'quality') {
    if (mb >= HUGE_MB) return 9;
    if (mb >= LARGE_MB) return 8;
    return 6;
  }
  // balanced / default — still biased toward speed
  if (mb >= HUGE_MB) return 11;
  if (mb >= LARGE_MB) return 10;
  return 9;
}

// Milder CRF (lower number = higher quality). Web gets an extra -2.
function av1CrfFor(mb: number, priority: Priority = 'balanced'): number {
  const base = priority === 'speed' ? 32 : priority === 'quality' ? 26 : 28;
  if (mb >= HUGE_MB) return Math.min(36, base + 2);
  if (mb >= LARGE_MB) return Math.min(34, base + 1);
  return base;
}

export function decideCompression(opts: {
  network: NetworkSpeed;
  device: DeviceTier;
  sizeMB: number;
  content: ContentType;
  isDemo: boolean;
  platform: Platform;
  priority?: Priority;
}): CompressionDecision {
  const priority = opts.priority ?? 'balanced';
  let crf = av1CrfFor(opts.sizeMB, priority);
  const preset = av1PresetFor(opts.sizeMB, priority);

  // Web has no restore → milder CRF
  if (opts.platform === 'web') {
    crf = Math.max(24, crf - 2);
  }

  const shouldRestore = opts.platform !== 'web';

  return {
    codec: 'av1',
    crf,
    preset,
    shouldRestore,
    restoreModel: shouldRestore ? 'real-web-photo-rgt-s' : 'none',
    scenario: opts.sizeMB >= HUGE_MB ? 8 : opts.sizeMB >= LARGE_MB ? 7 : 6,
  };
}

export function detectContentFromPath(p: string): ContentType {
  const ext = path.extname(p).toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.bmp', '.tif', '.tiff'].includes(ext)) return 'image';
  if (['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.ts'].includes(ext)) return 'video';
  return 'other';
}

function inputMb(p: string): number {
  try { return fs.statSync(p).size / (1024 * 1024); } catch { return 0; }
}

function sizeClass(mb: number): 'normal' | 'large' | 'huge' {
  if (mb >= HUGE_MB) return 'huge';
  if (mb >= LARGE_MB) return 'large';
  return 'normal';
}

function av1TimeoutFor(mb: number): number {
  const c = sizeClass(mb);
  return c === 'huge' ? AV1_TIMEOUT_HUGE_MS : c === 'large' ? AV1_TIMEOUT_LARGE_MS : AV1_TIMEOUT_MS;
}

function vp9TimeoutFor(mb: number): number {
  const c = sizeClass(mb);
  return c === 'huge' ? VP9_TIMEOUT_HUGE_MS : c === 'large' ? VP9_TIMEOUT_LARGE_MS : VP9_TIMEOUT_MS;
}

function run(args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    console.log('[compress]', args.join(' '));
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    const timer = setTimeout(() => {
      p.kill('SIGKILL');
      reject(new Error(`FFmpeg timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    p.stderr.on('data', (d) => (err += d.toString()));
    p.on('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0) return resolve();
      if (signal === 'SIGKILL') return reject(new Error('FFmpeg killed (likely OOM or timeout)'));
      reject(new Error(err.slice(-2000) || `FFmpeg exited with code ${code}`));
    });
    p.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

function savingsPercent(original: number, compressed: number): number {
  if (original <= 0) return 0;
  return Math.round(((original - compressed) / original) * 1000) / 10;
}

export const compressionService = {
  decideCompression,
  detectContentFromPath,

  async compress(inputPath: string, opts: CompressOptions = {}): Promise<CompressResult> {
    const dir = path.dirname(inputPath);
    const stem = path.basename(inputPath, path.extname(inputPath));
    const av1 = path.join(dir, `${stem}_av1.mp4`);
    const vp9 = path.join(dir, `${stem}_vp9.webm`);

    const mb = inputMb(inputPath);
    const originalSize = fs.statSync(inputPath).size;
    const priority = opts.priority ?? 'balanced';
    const decision = decideCompression({
      network: opts.network ?? 'fast',
      device: opts.device ?? 'strong',
      sizeMB: mb,
      content: opts.content ?? detectContentFromPath(inputPath),
      isDemo: opts.tier === 'demo',
      platform: opts.platform ?? 'web',
      priority,
    });

    console.log(
      `[compress] input=${mb.toFixed(1)}MB crf=${decision.crf} preset=${decision.preset} platform=${opts.platform ?? 'web'} priority=${priority} restore=${decision.shouldRestore}`
    );

    const audio = [
      '-c:a', COMPRESS.audio.codec,
      '-b:a', COMPRESS.audio.bitrate,
      '-ac', COMPRESS.audio.channels,
      '-ar', COMPRESS.audio.rate,
    ];

    const scale = mb >= 1500
      ? ['-vf', 'scale=min(1280\\,iw):-2']
      : mb >= HUGE_MB
        ? ['-vf', 'scale=min(1600\\,iw):-2']
        : [];

    const notes: string[] = [];

    try {
      await run(
        [
          '-hide_banner', '-y',
          '-i', inputPath,
          '-map', '0:v:0',
          '-map', '0:a:0?',
          '-c:v', COMPRESS.av1.codec,
          '-preset', String(decision.preset),
          '-crf', String(decision.crf),
          '-pix_fmt', 'yuv420p',
          '-svtav1-params', 'lp=1:tune=0:fast-decode=1',
          '-threads', '2',
          ...scale,
          ...audio,
          '-movflags', '+faststart',
          '-sn',
          av1,
        ],
        av1TimeoutFor(mb)
      );

      if (fs.existsSync(av1) && fs.statSync(av1).size > 0) {
        const size = fs.statSync(av1).size;
        return {
          outputPath: av1,
          codec: COMPRESS.av1.codec,
          codecKind: 'av1',
          encoder: COMPRESS.av1.codec,
          hardware: false,
          encoderNotes: notes,
          compressedSize: size,
          savingsPercent: savingsPercent(originalSize, size),
          scenario: decision.scenario,
          decision,
        };
      }
    } catch (e: any) {
      console.warn('[compress] AV1 → VP9', e?.message?.slice?.(0, 200));
      notes.push('AV1 failed, fell back to VP9');
    }

    const vp9Crf = mb >= HUGE_MB ? '34' : mb >= LARGE_MB ? '32' : '30';
    const cpuUsed = mb >= HUGE_MB ? '8' : '7';

    await run(
      [
        '-hide_banner', '-y',
        '-i', inputPath,
        '-map', '0:v:0',
        '-map', '0:a:0?',
        '-c:v', COMPRESS.vp9.codec,
        '-crf', vp9Crf,
        '-b:v', '0',
        '-cpu-used', cpuUsed,
        '-deadline', 'realtime',
        '-row-mt', '1',
        '-threads', '2',
        '-pix_fmt', 'yuv420p',
        ...scale,
        ...audio,
        '-sn',
        vp9,
      ],
      vp9TimeoutFor(mb)
    );

    if (!fs.existsSync(vp9) || fs.statSync(vp9).size === 0) {
      throw new Error('Compression failed (empty output)');
    }

    const size = fs.statSync(vp9).size;
    return {
      outputPath: vp9,
      codec: COMPRESS.vp9.codec,
      codecKind: 'vp9',
      encoder: COMPRESS.vp9.codec,
      hardware: false,
      encoderNotes: notes,
      compressedSize: size,
      savingsPercent: savingsPercent(originalSize, size),
      scenario: decision.scenario,
      decision: { ...decision, codec: 'vp9', crf: Number(vp9Crf) },
    };
  },
};
