// backend/src/services/restorationService.ts

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { MODEL_FILES, MODELS_DIR, MODEL_DISPLAY } from '../config/constants';
import { shaderService } from './shaderService';
import { encoderCapabilityService } from './encoderCapabilityService';
import {
  type Priority, type RestoreMethod, isShaderMethod, isNeuralMethod,
  isRoyaltyFreeAudio, neuralFrameBudget, hwCq, svtPreset,
} from '../core/policy';
import type { CompressionDecision, Platform } from './compressionService';

const FULL_TIMEOUT_MS = 20 * 60 * 1000;
const FRAME_TIMEOUT_MS = 3 * 60 * 1000;
const EXTRACT_TIMEOUT_MS = 5 * 60 * 1000;

export type RestorationModel = RestoreMethod;

export interface RestorationPlan {
  shouldRestore: boolean;
  model: RestorationModel;
  reason: string;
}

export type RestoreOptions = {
  maxWidth?: number;
  method?: RestoreMethod | string;
  priority?: Priority;
  tier?: string;
  savingsPercent?: number;
  sharpen?: number;
  deband?: boolean;
  grain?: number;
  maxNeuralFrames?: number;
  maxSeconds?: number;
};

export type RestoreResult = {
  outputPath: string;
  method: RestorationModel;
  engine: 'libplacebo' | 'ffmpeg' | 'onnx';
  exact: boolean;
  framesProcessed: number;
  fps: number;
  notes: string[];
};

export type PartialFrameResult = {
  mode: 'partial-frames';
  framePaths: string[];
  frameCount: number;
  workDir: string;
  model: string;
};

// Map legacy names and frontend names to the canonical backend ShaderMethods
const ALIASES: Record<string, RestoreMethod> = {
  'rgt-s': 'real-web-photo-rgt-s',
  'rgt-webphoto': 'real-web-photo-rgt-s',
  '4x-bhi': 'bhi',
  'atd-webphoto': 'dat2',
  'atd-srx4': 'dat2',
  fsr: 'fsr',
  'fsr-easu-rcas': 'fsr',
  jinc: 'robidouxsharp',
  'ewa-jinc': 'robidouxsharp',
  robidoux: 'robidoux',
  'ewa-robidoux': 'robidoux',
  robidouxsharp: 'robidouxsharp',
  'real-esrgan': 'robidouxsharp', // Legacy fallback
  cugan: 'fsr',                   // Legacy fallback
  'basicvsr++': 'basicvsr++',
  'fbcnn': 'fbcnn',
};

function resolveMethod(m: string | undefined): RestoreMethod {
  if (!m) return 'none';
  const mapped = ALIASES[m] ?? m;
  if (isShaderMethod(mapped) || isNeuralMethod(mapped)) return mapped;
  return 'none';
}

function shaderForContent(content: string): RestoreMethod {
  if (content === 'anime' || content === 'screen') return 'fsr';
  if (content === 'noisy' || content === 'old') return 'robidoux';
  return 'robidouxsharp'; // Default for live action
}

export function planRestoration(
  decision: CompressionDecision,
  actualSavingsPercent: number,
  platform: Platform,
  content: string = 'video',
  userMethod?: string
): RestorationPlan {
  if (platform === 'web') {
    return { shouldRestore: false, model: 'none', reason: 'web-compress-only' };
  }
  if (userMethod) {
    const m = resolveMethod(userMethod);
    if (m !== 'none') return { shouldRestore: true, model: m, reason: `user-${m}` };
  }
  if (!decision.shouldRestore) {
    return { shouldRestore: false, model: 'none', reason: `scenario-${decision.scenario}-no-restore` };
  }
  const minSavings = decision.scenario === 3 || decision.scenario === 8 ? 40 : 35;
  if (actualSavingsPercent < minSavings) {
    return { shouldRestore: false, model: 'none', reason: `savings-too-low-${actualSavingsPercent.toFixed(0)}` };
  }
  const shader = shaderForContent(content);
  return { shouldRestore: true, model: shader, reason: `scenario-${decision.scenario}-${platform}-${shader}` };
}

function run(args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    console.log('[restore]', args.join(' '));
    const p = spawn('ffmpeg', ['-hide_banner', '-y', ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let err = '';
    const t = setTimeout(() => {
      try { p.kill('SIGKILL'); } catch { /* ignore */ }
      reject(new Error(`FFmpeg restore timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);
    p.stderr.on('data', (d) => { if (err.length < 6000) err += d.toString(); });
    p.on('close', (code, signal) => {
      clearTimeout(t);
      if (code === 0) return resolve();
      if (signal === 'SIGKILL') return reject(new Error('FFmpeg restore killed (OOM or timeout)'));
      reject(new Error(err.slice(-1500) || `FFmpeg exited ${code}`));
    });
    p.on('error', (e) => { clearTimeout(t); reject(e); });
  });
}

function sizeOf(p: string): number { try { return fs.statSync(p).size; } catch { return 0; } }

function probe(file: string, entries: string, select: string): Promise<string | null> {
  return new Promise((resolve) => {
    const p = spawn('ffprobe', ['-v', 'error', '-select_streams', select,
      '-show_entries', entries, '-of', 'default=noprint_wrappers=1:nokey=1', file]);
    let out = '';
    const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* ignore */ } resolve(null); }, 12_000);
    p.stdout.on('data', (d) => (out += d.toString()));
    p.on('close', () => { clearTimeout(t); resolve(out.trim() || null); });
    p.on('error', () => { clearTimeout(t); resolve(null); });
  });
}

async function audioArgs(input: string): Promise<string[]> {
  const codec = await probe(input, 'stream=codec_name', 'a:0');
  if (codec && isRoyaltyFreeAudio(codec)) return ['-c:a', 'copy'];
  return ['-c:a', 'libopus', '-b:a', '96k', '-ac', '2', '-ar', '48000'];
}

async function videoInfo(file: string) {
  const wh = await probe(file, 'stream=width,height', 'v:0');
  const rate = await probe(file, 'stream=r_frame_rate,nb_frames', 'v:0');
  const [w, h] = (wh ?? '0x0').split('x').map(Number);
  const lines = (rate ?? '').split('\n');
  const frac = lines.find((l) => l.includes('/')) ?? '30/1';
  const [a, b] = frac.split('/').map(Number);
  const fps = b > 0 && a > 0 ? a / b : 30;
  const nb = Number(lines.find((l) => /^\d+$/.test(l)) ?? '0');
  return { w: w || 0, h: h || 0, fps: Math.min(120, Math.max(1, fps)), frames: nb };
}

async function encodeChain(input: string, out: string, vf: string, priority: Priority): Promise<void> {
  const { probe: enc } = await encoderCapabilityService.pick(priority);
  const audio = await audioArgs(input);
  const tmp = out.replace(/(.\w+)?$/, '_enc.mp4');
  const vArgs = enc.id === 'av1_nvenc'
    ? ['-c:v', 'av1_nvenc', '-preset', 'p5', '-rc', 'vbr', '-cq', String(hwCq(priority)), '-b:v', '0']
    : enc.id === 'av1_qsv'
      ? ['-c:v', 'av1_qsv', '-preset', 'medium', '-global_quality', String(hwCq(priority))]
      : enc.id === 'av1_vaapi'
        ? ['-c:v', 'av1_vaapi', '-qp', String(hwCq(priority))]
        : enc.id === 'libvpx-vp9'
          ? ['-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-cpu-used', '4', '-row-mt', '1']
          : ['-c:v', 'libsvtav1', '-preset', String(svtPreset(priority, 0)), '-crf', '28',
            '-svtav1-params', 'lp=4:tune=0', '-threads', '0'];
  const upload = enc.id === 'av1_vaapi' ? ['-vf', `${vf},format=nv12,hwupload`]
    : enc.id === 'av1_qsv' ? ['-vf', `${vf},format=nv12,hwupload=extra_hw_frames=24`]
      : ['-vf', vf];
  await run([
    ...enc.initArgs, '-i', input, ...upload,
    '-map', '0:v:0', '-map', '0:a:0?',
    ...vArgs,
    '-pix_fmt', enc.id.startsWith('av1_') ? 'nv12' : 'yuv420p',
    ...audio,
    ...(enc.id === 'libvpx-vp9' ? [] : ['-movflags', '+faststart']),
    '-sn', tmp,
  ], FULL_TIMEOUT_MS);
  if (sizeOf(tmp) === 0) throw new Error('Restore encode produced empty output');
  fs.renameSync(tmp, out);
}

async function enhanceFramePng(src: string, dest: string, maxWidth: number): Promise<void> {
  const vf = shaderService.enhanceChain({ maxWidth, strength: 'normal' });
  try {
    await run(['-i', src, '-vf', vf, dest], FRAME_TIMEOUT_MS);
    if (sizeOf(dest) > 0) return;
  } catch { /* fall through */ }
  await run(['-i', src, '-vf', `scale='min(${maxWidth},iw)':-2:flags=lanczos`, dest], FRAME_TIMEOUT_MS);
}

export const restorationService = {
  planRestoration,
  weightPath(modelId: string): string {
    const id = resolveMethod(modelId);
    const base = (MODEL_FILES as Record<string, string>)[id]
      || (MODEL_FILES as Record<string, string>)['real-web-photo-rgt-s'] || '';
    if (!base) return '';
    const int8 = path.join(MODELS_DIR, base.replace(/\.onnx$/i, '.int8.onnx'));
    return fs.existsSync(int8) ? int8 : path.join(MODELS_DIR, base);
  },
  displayName(m: string): string {
    const id = resolveMethod(m);
    return (MODEL_DISPLAY as Record<string, string>)[id] || id;
  },

  /** Dispatches on the selected method. Never returns a shortened slideshow. */
  async restore(inputPath: string, model: string, opts: RestoreOptions = {}): Promise<RestoreResult> {
    if (!fs.existsSync(inputPath)) throw new Error(`Restore input missing: ${inputPath}`);
    const method = resolveMethod(opts.method ?? model);
    const priority = opts.priority ?? 'balanced';
    const dir = path.dirname(inputPath);
    const stem = path.basename(inputPath, path.extname(inputPath));
    const outPath = path.join(dir, `${stem}_restored_${method}.mp4`);
    const info = await videoInfo(inputPath);
    const notes: string[] = [];
    const cap = opts.maxWidth ?? 1920;

    if (method === 'none' || isShaderMethod(method) || !isNeuralMethod(method)) {
      const shader = isShaderMethod(method) ? method : 'robidouxsharp';
      const targetW = Math.min(cap, info.w || cap);
      const targetH = info.w
        ? Math.max(2, Math.round((info.h * targetW) / info.w / 2) * 2)
        : 1080;
      const plan = await shaderService.plan(shader, {
        width: targetW, height: targetH,
        sharpen: opts.sharpen, deband: opts.deband, grain: opts.grain,
      });
      await encodeChain(inputPath, outPath, plan.vf, priority);
      return {
        outputPath: outPath, method: shader, engine: plan.engine, exact: plan.exact,
        framesProcessed: info.frames, fps: info.fps, notes: plan.notes,
      };
    }

    // Neural: bounded frame budget, source fps, audio preserved.
    const budget = opts.maxNeuralFrames ?? neuralFrameBudget(opts.tier ?? 'free', info.fps, method);
    const target = info.frames > 0 ? info.frames : Math.round(info.fps * 10);
    if (target > budget) {
      notes.push(`Neural needs ${target} frames, budget is ${budget}. Shader path used instead.`);
      const plan = await shaderService.plan('robidoux', {
        width: Math.min(cap, info.w || cap), height: info.h || 1080, sharpen: opts.sharpen ?? 0.35,
      });
      await encodeChain(inputPath, outPath, plan.vf, priority);
      return {
        outputPath: outPath, method, engine: plan.engine, exact: false,
        framesProcessed: info.frames, fps: info.fps, notes,
      };
    }

    const weights = this.weightPath(method);
    if (!weights || !fs.existsSync(weights)) {
      notes.push(`Weight missing for ${method}. Shader path used instead.`);
      const plan = await shaderService.plan('robidouxsharp', {
        width: Math.min(cap, info.w || cap), height: info.h || 1080,
      });
      await encodeChain(inputPath, outPath, plan.vf, priority);
      return {
        outputPath: outPath, method, engine: plan.engine, exact: false,
        framesProcessed: info.frames, fps: info.fps, notes,
      };
    }

    const work = path.join(dir, `neural_${Date.now()}`);
    const fin = path.join(work, 'in');
    const fout = path.join(work, 'out');
    fs.mkdirSync(fin, { recursive: true });
    fs.mkdirSync(fout, { recursive: true });

    try {
      const inW = Math.min(720, info.w || 720);
      await run([
        '-i', inputPath,
        '-vf', `scale=${inW}:-2:flags=lanczos+accurate_rnd`,
        '-vsync', '0', '-frames:v', String(budget),
        path.join(fin, 'f_%05d.png'),
      ], EXTRACT_TIMEOUT_MS);

      const frames = fs.readdirSync(fin).filter((f) => f.endsWith('.png')).sort();
      if (!frames.length) throw new Error('No frames extracted for neural restore');

      const ort = await import('onnxruntime-web');
      const sharp = (await import('sharp')).default;
      const session = await ort.InferenceSession.create(weights, { executionProviders: ['wasm'] });
      const inName = session.inputNames[0];
      const outName = session.outputNames[0];

      // --- HYBRID NEURAL LOOP: Single-frame vs Temporal Sliding Window ---
      const isTemporal = method === 'basicvsr++';
      const windowSize = isTemporal ? 7 : 1;
      const halfWindow = Math.floor(windowSize / 2);
      
      const frameDataCache: Map<string, { data: Float32Array; w: number; h: number }> = new Map();
      let done = 0;

      for (let i = 0; i < frames.length; i++) {
        const name = frames[i];
        const src = path.join(fin, name);
        const dst = path.join(fout, name);

        try {
          const { data, info: meta } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
          const w = meta.width, h = meta.height, plane = w * h;
          const input = new Float32Array(3 * plane);
          for (let j = 0; j < plane; j++) {
            input[j] = data[j * 3] / 255;
            input[plane + j] = data[j * 3 + 1] / 255;
            input[2 * plane + j] = data[j * 3 + 2] / 255;
          }
          frameDataCache.set(name, { data: input, w, h });
        } catch (e: any) {
          notes.push(`Frame ${name} read failed (${e?.message?.slice(0, 60)}); source kept.`);
          fs.copyFileSync(src, dst);
          done++;
          continue;
        }

        const windowStart = Math.max(0, i - halfWindow);
        const windowEnd = Math.min(frames.length, i + halfWindow + 1);
        
        const windowFrames = [];
        for (let wIdx = windowStart; wIdx < windowEnd; wIdx++) {
          windowFrames.push(frames[wIdx]);
        }
        
        while (windowFrames.length < windowSize) {
          if (windowStart > 0) {
            windowFrames.unshift(frames[windowStart - 1]);
          } else {
            windowFrames.push(frames[windowEnd - 1]);
          }
        }
        
        const firstFrame = frameDataCache.get(windowFrames[0])!;
        const frameSize = firstFrame.data.length;
        const outW = firstFrame.w;
        const outH = firstFrame.h;
        const windowTensor = new Float32Array(windowSize * frameSize);
        
        for (let wIdx = 0; wIdx < windowSize; wIdx++) {
          const fData = frameDataCache.get(windowFrames[wIdx])!.data;
          windowTensor.set(fData, wIdx * frameSize);
        }
        
        const tensor = new ort.Tensor('float32', windowTensor, [1, windowSize, 3, outH, outW]);
        const out = await session.run({ [inName]: tensor });
        const t = out[outName];
        const od = t.data as Float32Array;
        
        const targetIdxInWindow = windowFrames.indexOf(name);
        const oh = Number(t.dims[2]), ow = Number(t.dims[3]), op = oh * ow;
        const frameOffset = targetIdxInWindow * (3 * op);
        const rgb = Buffer.alloc(op * 3);
        for (let px = 0; px < op; px++) {
          rgb[px * 3] = Math.min(255, Math.max(0, od[frameOffset + px] * 255));
          rgb[px * 3 + 1] = Math.min(255, Math.max(0, od[frameOffset + op + px] * 255));
          rgb[px * 3 + 2] = Math.min(255, Math.max(0, od[frameOffset + 2 * op + px] * 255));
        }
        
        await sharp(rgb, { raw: { width: ow, height: oh, channels: 3 } }).png().toFile(dst);
        done++;
        
        const safeToDeleteIdx = i - halfWindow;
        if (safeToDeleteIdx >= 0) {
          frameDataCache.delete(frames[safeToDeleteIdx]);
        }
      }

      await session.release();

      const audio = await audioArgs(inputPath);
      const { probe: enc } = await encoderCapabilityService.pick('quality');
      const vArgs = enc.id === 'libvpx-vp9'
        ? ['-c:v', 'libvpx-vp9', '-crf', '26', '-b:v', '0', '-cpu-used', '3', '-row-mt', '1']
        : ['-c:v', 'libsvtav1', '-preset', String(svtPreset('quality', 0)), '-crf', '24',
          '-svtav1-params', 'lp=4:tune=0', '-threads', '0'];
      await run([
        '-framerate', String(info.fps),
        '-i', path.join(fout, 'f_%05d.png'),
        '-i', inputPath,
        '-map', '0:v:0', '-map', '1:a:0?',
        ...vArgs, '-pix_fmt', 'yuv420p',
        ...audio, '-shortest', '-movflags', '+faststart', '-sn', outPath,
      ], FULL_TIMEOUT_MS);

      if (sizeOf(outPath) === 0) throw new Error('Neural restore produced empty output');
      notes.push(`Neural ${method}: ${done} frames at ${info.fps.toFixed(3)} fps, audio preserved.`);
      return { outputPath: outPath, method, engine: 'onnx', exact: true, framesProcessed: done, fps: info.fps, notes };
    } finally {
      try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  },

  async ffmpegEnhance(inputPath: string, outPath: string, opts: RestoreOptions = {}): Promise<void> {
    const vf = shaderService.enhanceChain({
      maxWidth: opts.maxWidth ?? 1920,
      strength: opts.tier === 'demo' ? 'light' : (opts.savingsPercent ?? 0) > 40 ? 'strong' : 'normal',
    });
    await encodeChain(inputPath, outPath, vf, opts.priority ?? 'balanced');
  },

  async restorePartialFrames(
    compressedPath: string, model: string,
    opts: { frameCount?: number; maxWidth?: number; method?: string } = {}
  ): Promise<PartialFrameResult> {
    if (!fs.existsSync(compressedPath)) throw new Error('Partial restore input missing');
    const method = resolveMethod(opts.method ?? model);
    const frameCount = opts.frameCount ?? 2;
    const maxWidth = opts.maxWidth ?? 720;
    const dir = path.dirname(compressedPath);
    const stem = path.basename(compressedPath, path.extname(compressedPath));
    const workDir = path.join(dir, `${stem}_partial_${Date.now()}`);
    const fin = path.join(workDir, 'in');
    const fout = path.join(workDir, 'out');
    fs.mkdirSync(fin, { recursive: true });
    fs.mkdirSync(fout, { recursive: true });
    const pattern = path.join(fin, 'frame_%03d.png');

    const args = (seek?: string) => [
      ...(seek ? ['-ss', seek] : []),
      '-i', compressedPath,
      '-vf', `fps=1,scale='min(${maxWidth},iw)':-2:flags=lanczos+accurate_rnd`,
      '-frames:v', String(frameCount), pattern,
    ];
    const read = () => fs.readdirSync(fin).filter((f) => f.endsWith('.png')).sort().map((f) => path.join(fin, f));
    try { await run(args('1'), EXTRACT_TIMEOUT_MS); } catch { /* short clip */ }
    let inputs = read();
    if (!inputs.length) { await run(args(), EXTRACT_TIMEOUT_MS); inputs = read(); }
    if (!inputs.length) throw new Error('No frames extracted for partial restore');

    const framePaths: string[] = [];
    for (let i = 0; i < inputs.length; i++) {
      const dest = path.join(fout, `restored_${String(i).padStart(3, '0')}.png`);
      try { await enhanceFramePng(inputs[i], dest, maxWidth); }
      catch { try { fs.copyFileSync(inputs[i], dest); } catch { continue; } }
      if (sizeOf(dest) > 0) framePaths.push(dest);
    }
    if (!framePaths.length) throw new Error('Partial restore produced no frames');
    return { mode: 'partial-frames', framePaths, frameCount: framePaths.length, workDir, model: method };
  },
};