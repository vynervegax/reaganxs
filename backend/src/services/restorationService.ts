import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import * as ort from 'onnxruntime-node';
import { MODEL_FILES, MODELS_DIR, MODEL_DISPLAY } from '../config/constants';
import { shaderService, type ShaderPlan } from './shaderService';
import { encoderCapabilityService } from './encoderCapabilityService';
import {
  type RestoreMethod, type Priority, isShaderMethod, isNeuralMethod,
  neuralFrameBudget, isRoyaltyFreeAudio, hwCq, svtPreset,
} from '../core/policy';

const FULL_TIMEOUT_MS = 20 * 60 * 1000;
const FRAME_TIMEOUT_MS = 3 * 60 * 1000;
const EXTRACT_TIMEOUT_MS = 5 * 60 * 1000;

export type RestoreOptions = {
  maxWidth?: number;
  method?: RestoreMethod | string;
  priority?: Priority;
  tier?: string;
  savingsPercent?: number;
  sharpen?: number;
  deband?: boolean;
  grain?: number;
  /** Hard cap on neural frames; beyond it the shader path runs instead. */
  maxNeuralFrames?: number;
};

export type RestoreResult = {
  outputPath: string;
  method: RestoreMethod;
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

const ALIASES: Record<string, RestoreMethod> = {
  'rgt-s': 'real-web-photo-rgt-s',
  'rgt-webphoto': 'real-web-photo-rgt-s',
  '4x-bhi': 'bhi',
  'atd-webphoto': 'dat2',
  'atd-srx4': 'dat2',
  fsr: 'fsr',
  jinc: 'ewa-jinc',
  robidoux: 'ewa-robidoux',
  'fsr-easu-rcas': 'fsr',
  'ewa-jinc': 'ewa-jinc',
  'ewa-robidoux': 'ewa-robidoux',
};

function resolveMethod(m: string | undefined): RestoreMethod {
  if (!m) return 'none';
  const mapped = ALIASES[m] ?? m;
  if (isShaderMethod(mapped) || isNeuralMethod(mapped)) return mapped;
  return 'none';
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

async function videoInfo(file: string): Promise<{ w: number; h: number; fps: number; frames: number }> {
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

async function encodeChain(
  input: string, out: string, vf: string, priority: Priority, forceSw = false
): Promise<void> {
  const { probe: enc } = await encoderCapabilityService.pick(forceSw ? 'quality' : priority);
  const audio = await audioArgs(input);
  const av1 = out.replace(/(\.\w+)?$/, '_enc.mp4');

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
    ...enc.initArgs,
    '-i', input, ...upload,
    '-map', '0:v:0', '-map', '0:a:0?',
    ...vArgs,
    '-pix_fmt', enc.id.startsWith('av1_') ? 'nv12' : 'yuv420p',
    ...audio,
    ...(enc.id === 'libvpx-vp9' ? [] : ['-movflags', '+faststart']),
    '-sn', av1,
  ], FULL_TIMEOUT_MS);

  if (sizeOf(av1) === 0) throw new Error('Restore encode produced empty output');
  fs.renameSync(av1, out);
}

/* ── ONNX, int8 on CPU ─────────────────────────────────────────────────── */

const sessions = new Map<string, ort.InferenceSession>();

function weightPath(model: string): string {
  const id = resolveMethod(model);
  const base = MODEL_FILES[id] || MODEL_FILES['real-web-photo-rgt-s'] || '';
  if (!base) return '';
  const int8 = path.join(MODELS_DIR, base.replace(/\.onnx$/i, '.int8.onnx'));
  if (fs.existsSync(int8)) return int8;
  return path.join(MODELS_DIR, base);
}

async function session(model: string): Promise<ort.InferenceSession> {
  const file = weightPath(model);
  if (!file || !fs.existsSync(file)) throw new Error(`Weight missing: ${file}`);
  const hit = sessions.get(file);
  if (hit) return hit;
  const s = await ort.InferenceSession.create(file, {
    executionProviders: ['cpu'],
    graphOptimizationLevel: 'all',
    intraOpNumThreads: 2,
    interOpNumThreads: 1,
  });
  sessions.set(file, s);
  return s;
}

async function onnxFrame(model: string, src: string, dest: string): Promise<void> {
  const sharp = (await import('sharp')).default;
  const s = await session(model);
  const { data, info } = await sharp(src).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h, channels } = info;
  const plane = w * h;
  const input = new Float32Array(3 * plane);
  for (let i = 0; i < plane; i++) {
    input[i] = data[i * channels] / 255;
    input[plane + i] = data[i * channels + 1] / 255;
    input[2 * plane + i] = data[i * channels + 2] / 255;
  }
  const inName = s.inputNames[0];
  const out = await s.run({ [inName]: new ort.Tensor('float32', input, [1, 3, h, w]) });
  const t = out[s.outputNames[0]];
  const od = t.data as Float32Array;
  const oh = Number(t.dims[2]); const ow = Number(t.dims[3]);
  const op = oh * ow;
  const rgb = Buffer.alloc(op * 3);
  for (let i = 0; i < op; i++) {
    rgb[i * 3] = Math.min(255, Math.max(0, od[i] * 255));
    rgb[i * 3 + 1] = Math.min(255, Math.max(0, od[op + i] * 255));
    rgb[i * 3 + 2] = Math.min(255, Math.max(0, od[2 * op + i] * 255));
  }
  await sharp(rgb, { raw: { width: ow, height: oh, channels: 3 } }).png().toFile(dest);
}

async function enhanceFramePng(src: string, dest: string, maxWidth: number): Promise<void> {
  const vf = shaderService.enhanceChain({ maxWidth, strength: 'normal' });
  try {
    await run(['-i', src, '-vf', vf, dest], FRAME_TIMEOUT_MS);
    if (sizeOf(dest) > 0) return;
  } catch { /* fall through */ }
  await run(['-i', src, '-vf', `scale='min(${maxWidth},iw)':-2:flags=lanczos`, dest], FRAME_TIMEOUT_MS);
}

/* ── service ───────────────────────────────────────────────────────────── */

export const restorationService = {
  weightPath,

  displayName(m: string) {
    const id = resolveMethod(m);
    return MODEL_DISPLAY[id] || id;
  },

  /**
   * Dispatches on the selected method.
   * Shaders → real filter graph (libplacebo when present).
   * Neural  → full-timeline ONNX at source fps with audio preserved,
   *           bounded by a frame budget; over budget it degrades to a shader
   *           and says so. It never returns a short silent slideshow.
   */
  async restore(inputPath: string, model: string, opts: RestoreOptions = {}): Promise<RestoreResult> {
    if (!fs.existsSync(inputPath)) throw new Error(`Restore input missing: ${inputPath}`);
    const method = resolveMethod(opts.method ?? model);
    const priority = opts.priority ?? 'balanced';
    const dir = path.dirname(inputPath);
    const stem = path.basename(inputPath, path.extname(inputPath));
    const outPath = path.join(dir, `${stem}_restored_${method}.mp4`);
    const info = await videoInfo(inputPath);
    const notes: string[] = [];

    if (method === 'none') {
      const vf = shaderService.enhanceChain({
        maxWidth: opts.maxWidth ?? 1920,
        strength: (opts.savingsPercent ?? 0) > 40 ? 'strong' : 'normal',
      });
      await encodeChain(inputPath, outPath, vf, priority);
      return { outputPath: outPath, method: 'none', engine: 'ffmpeg', exact: false, framesProcessed: info.frames, fps: info.fps, notes: ['No shader selected; grade/denoise chain applied.'] };
    }

    if (isShaderMethod(method)) {
      const plan: ShaderPlan = await shaderService.plan(method, {
        width: Math.min(opts.maxWidth ?? 1920, info.w || 1920),
        height: info.w
          ? Math.max(2, Math.round((info.h * Math.min(opts.maxWidth ?? 1920, info.w)) / info.w / 2) * 2)
          : 1080,
        sharpen: opts.sharpen,
        deband: opts.deband,
        grain: opts.grain,
      });
      await encodeChain(inputPath, outPath, plan.vf, priority, plan.engine === 'libplacebo');
      return {
        outputPath: outPath, method, engine: plan.engine, exact: plan.exact,
        framesProcessed: info.frames, fps: info.fps, notes: plan.notes,
      };
    }

    // Neural
    const budget = opts.maxNeuralFrames ?? neuralFrameBudget(opts.tier ?? 'free', info.fps);
    const target = info.frames > 0 ? info.frames : Math.round(info.fps * 10);
    if (target > budget) {
      notes.push(`Neural restore needs ${target} frames, budget is ${budget}. Shader path used instead — raise the tier or shorten the clip for full neural.`);
      const plan = await shaderService.plan('ewa-robidoux', {
        width: Math.min(opts.maxWidth ?? 1920, info.w || 1920),
        height: info.h || 1080,
        sharpen: opts.sharpen ?? 0.35,
      });
      await encodeChain(inputPath, outPath, plan.vf, priority, plan.engine === 'libplacebo');
      return { outputPath: outPath, method, engine: plan.engine, exact: false, framesProcessed: info.frames, fps: info.fps, notes };
    }

    const work = path.join(dir, `neural_${Date.now()}`);
    const fin = path.join(work, 'in'); const fout = path.join(work, 'out');
    fs.mkdirSync(fin, { recursive: true }); fs.mkdirSync(fout, { recursive: true });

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

      let done = 0;
      for (const name of frames) {
        const src = path.join(fin, name);
        const dst = path.join(fout, name);
        try { await onnxFrame(method, src, dst); done++; }
        catch (e: any) {
          notes.push(`Frame ${name} inference failed (${e?.message?.slice(0, 80)}); source frame kept.`);
          fs.copyFileSync(src, dst);
          done++;
        }
      }

      // Re-encode at SOURCE fps and mux the ORIGINAL audio. Duration is preserved.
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
        ...audio,
        '-shortest', '-movflags', '+faststart', '-sn',
        outPath,
      ], FULL_TIMEOUT_MS);

      if (sizeOf(outPath) === 0) throw new Error('Neural restore produced empty output');
      notes.push(`Neural ${method}: ${done} frames at ${info.fps.toFixed(3)} fps, audio preserved, duration unchanged.`);
      return { outputPath: outPath, method, engine: 'onnx', exact: true, framesProcessed: done, fps: info.fps, notes };
    } finally {
      try { fs.rmSync(work, { recursive: true, force: true }); } catch { /* ignore */ }
    }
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
    const fin = path.join(workDir, 'in'); const fout = path.join(workDir, 'out');
    fs.mkdirSync(fin, { recursive: true }); fs.mkdirSync(fout, { recursive: true });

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
      try {
        if (isNeuralMethod(method)) await onnxFrame(method, inputs[i], dest);
        else await enhanceFramePng(inputs[i], dest, maxWidth);
      } catch {
        try { fs.copyFileSync(inputs[i], dest); } catch { continue; }
      }
      if (sizeOf(dest) > 0) framePaths.push(dest);
    }
    if (!framePaths.length) throw new Error('Partial restore produced no frames');
    return { mode: 'partial-frames', framePaths, frameCount: framePaths.length, workDir, model: method };
  },

  async releaseSessions() {
    for (const s of sessions.values()) { try { await s.release(); } catch { /* ignore */ } }
    sessions.clear();
  },
};