import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import * as ort from 'onnxruntime-web';
import {
  MODEL_FILES,
  MODELS_DIR,
  MODEL_DISPLAY,
} from '../config/constants';
import type {
  CompressionDecision,
  Platform,
  RestoreModelId,
} from './compressionService';

const FULL_RESTORE_TIMEOUT_MS = 10 * 60 * 1000;
const FRAME_TIMEOUT_MS = 3 * 60 * 1000;
const PARTIAL_EXTRACT_TIMEOUT_MS = 5 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Scenario-driven restoration plan                                    */
/* ------------------------------------------------------------------ */

export type RestorationModel = RestoreModelId;

export interface RestorationPlan {
  shouldRestore: boolean;
  model: RestorationModel;
  reason: string;
}

function shaderForContent(content: string): string {
  if (content === 'anime' || content === 'screen') return 'fsr-easu-rcas';
  if (content === 'noisy' || content === 'old') return 'ewa-robidoux';
  return 'ewa-jinc';
}

export function planRestoration(
  decision: CompressionDecision,
  actualSavingsPercent: number,
  platform: Platform,
  content: string = 'video',
  userMethod?: string
): RestorationPlan {
  if (!decision.shouldRestore) {
    return {
      shouldRestore: false,
      model: 'none',
      reason: `scenario-${decision.scenario}-no-restore`,
    };
  }

  const minSavings =
    decision.scenario === 3 || decision.scenario === 8 ? 40 : 35;

  if (actualSavingsPercent < minSavings) {
    return {
      shouldRestore: false,
      model: 'none',
      reason: `savings-too-low-${actualSavingsPercent.toFixed(0)}`,
    };
  }

  // Web: compression only — no restore
  if (platform === 'web') {
    return {
      shouldRestore: false,
      model: 'none',
      reason: 'web-compress-only',
    };
  }

  // Explicit user choice (Studio)
  if (userMethod === 'fsr') return { shouldRestore: true, model: 'fsr-easu-rcas' as any, reason: 'user-fsr' };
  if (userMethod === 'jinc') return { shouldRestore: true, model: 'ewa-jinc' as any, reason: 'user-jinc' };
  if (userMethod === 'robidoux') return { shouldRestore: true, model: 'ewa-robidoux' as any, reason: 'user-robidoux' };
  if (userMethod === 'esrgan') return { shouldRestore: true, model: 'real-esrgan' as any, reason: 'user-esrgan-placeholder' };
  if (userMethod === 'cugan') return { shouldRestore: true, model: 'cugan' as any, reason: 'user-cugan-placeholder' };

  // Default shader by content; existing neural models still available via decision.restoreModel
  const shader = shaderForContent(content);
  return {
    shouldRestore: true,
    model: (decision.restoreModel || shader) as any,
    reason: `scenario-${decision.scenario}-${platform}-${shader}`,
  };
}

const MODEL_ALIASES: Record<string, string> = {
  'real-web-photo-rgt-s': 'real-web-photo-rgt-s',
  'rgt-s': 'real-web-photo-rgt-s',
  'rgt-webphoto': 'real-web-photo-rgt-s',
  bhi: 'bhi',
  '4x-bhi': 'bhi',
  dat2: 'dat2',
  'atd-webphoto': 'dat2',
  'atd-srx4': 'dat2',
  'fsr-easu-rcas': 'fsr-easu-rcas',
  'ewa-jinc': 'ewa-jinc',
  'ewa-robidoux': 'ewa-robidoux',
  'real-esrgan': 'real-esrgan',
  cugan: 'cugan',
};

function resolveModelId(modelId: string): string {
  return MODEL_ALIASES[modelId] || modelId;
}

/* ------------------------------------------------------------------ */
/* ONNX helpers                                                        */
/* ------------------------------------------------------------------ */

const ONNX_IO: Record<string, { input: string; output: string }> = {
  'real-web-photo-rgt-s': { input: 'input', output: 'output' },
  bhi: { input: 'input', output: 'output' },
  dat2: { input: 'input', output: 'output' },
};

async function runOnnxOnImage(
  modelPath: string,
  imagePath: string,
  outPath: string,
  modelId: string
): Promise<void> {
  const io = ONNX_IO[modelId] || ONNX_IO['real-web-photo-rgt-s'];
  const session = await ort.InferenceSession.create(modelPath, {
    executionProviders: ['wasm'],
  });

  const sharp = (await import('sharp')).default;
  const img = sharp(imagePath);
  const meta = await img.metadata();
  const w = meta.width || 0;
  const h = meta.height || 0;
  if (!w || !h) throw new Error('Bad image dimensions');

  const { data } = await img.raw().toBuffer({ resolveWithObject: true });
  const float = new Float32Array(1 * 3 * h * w);
  for (let i = 0; i < h * w; i++) {
    float[i] = data[i * 3] / 255;
    float[h * w + i] = data[i * 3 + 1] / 255;
    float[2 * h * w + i] = data[i * 3 + 2] / 255;
  }

  const input = new ort.Tensor('float32', float, [1, 3, h, w]);
  const results = await session.run({ [io.input]: input });
  const outTensor = results[io.output];
  if (!outTensor) throw new Error('No output tensor');

  const outData = outTensor.data as Float32Array;
  const outH = outTensor.dims[2] as number;
  const outW = outTensor.dims[3] as number;
  const rgba = Buffer.alloc(outH * outW * 3);

  for (let i = 0; i < outH * outW; i++) {
    rgba[i * 3] = Math.min(255, Math.max(0, outData[i] * 255));
    rgba[i * 3 + 1] = Math.min(255, Math.max(0, outData[outH * outW + i] * 255));
    rgba[i * 3 + 2] = Math.min(255, Math.max(0, outData[2 * outH * outW + i] * 255));
  }

  await sharp(rgba, { raw: { width: outW, height: outH, channels: 3 } })
    .png()
    .toFile(outPath);

  await session.release();
}

/* ------------------------------------------------------------------ */
/* Process helpers                                                     */
/* ------------------------------------------------------------------ */

function run(args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    console.log('[restore]', args.join(' '));
    const p = spawn('ffmpeg', ['-hide_banner', '-y', ...args], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let err = '';
    const timer = setTimeout(() => {
      p.kill('SIGKILL');
      reject(new Error(`FFmpeg restore timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    p.stderr.on('data', (d) => (err += d.toString()));

    p.on('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0) return resolve();
      if (signal === 'SIGKILL') return reject(new Error('FFmpeg restore killed (OOM or timeout)'));
      reject(new Error(err.slice(-2500) || `FFmpeg exited ${code}`));
    });

    p.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

function fileSize(p: string): number {
  try { return fs.statSync(p).size; } catch { return 0; }
}

function probeAudioCodec(inputPath: string): Promise<string | null> {
  return new Promise((resolve) => {
    const p = spawn('ffprobe', [
      '-v', 'error',
      '-select_streams', 'a:0',
      '-show_entries', 'stream=codec_name',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      inputPath,
    ]);
    let out = '';
    const timer = setTimeout(() => { p.kill('SIGKILL'); resolve(null); }, 10_000);
    p.stdout.on('data', (d) => (out += d.toString()));
    p.on('close', () => { clearTimeout(timer); resolve(out.trim() || null); });
    p.on('error', () => { clearTimeout(timer); resolve(null); });
  });
}

async function audioArgs(inputPath: string): Promise<string[]> {
  const codec = await probeAudioCodec(inputPath);
  if (codec === 'opus') return ['-c:a', 'copy'];
  return ['-c:a', 'libopus', '-b:a', '96k', '-ac', '2', '-ar', '48000'];
}

async function encodeAv1OrVp9(
  inputPath: string,
  outPath: string,
  vf?: string
): Promise<'libsvtav1'> {
  const videoFilter = vf ? ['-vf', vf] : [];
  const av1 = outPath.replace(/(\.\w+)?$/, '_av1.mp4');
  const audio = await audioArgs(inputPath);

  await run(
    [
      '-i', inputPath,
      ...videoFilter,
      '-map', '0:v:0',
      '-map', '0:a:0?',
      '-c:v', 'libsvtav1',
      '-preset', '8',
      '-crf', '28',
      '-pix_fmt', 'yuv420p',
      '-svtav1-params', 'lp=1:tune=0',
      '-threads', '2',
      ...audio,
      '-movflags', '+faststart',
      '-sn',
      av1,
    ],
    FULL_RESTORE_TIMEOUT_MS
  );

  if (fileSize(av1) > 0) {
    fs.renameSync(av1, outPath);
    return 'libsvtav1';
  }
  throw new Error('Full restore AV1 produced empty output');
}

async function enhanceFramePng(src: string, dest: string, maxWidth: number): Promise<void> {
  const vfA = [
    `scale='min(${maxWidth},iw)':-2:flags=lanczos+accurate_rnd`,
    'hqdn3d=1.4:1.4:2.6:2.6',
    'eq=contrast=1.04:saturation=1.03',
    'unsharp=5:5:1.05:5:5:0.5',
  ].join(',');

  try {
    await run(['-i', src, '-vf', vfA, dest], FRAME_TIMEOUT_MS);
    if (fileSize(dest) > 0) return;
  } catch { /* fall through */ }

  const vfB = [
    `scale='min(${maxWidth},iw)':-2:flags=lanczos+accurate_rnd`,
    'hqdn3d=1.1:1.1:2:2',
    'unsharp=5:5:0.85:5:5:0.4',
  ].join(',');
  await run(['-i', src, '-vf', vfB, dest], FRAME_TIMEOUT_MS);
}

export type RestoreOptions = {
  maxWidth?: number;
  maxSeconds?: number;
  savingsPercent?: number;
  tier?: string;
};

export type PartialFrameResult = {
  mode: 'partial-frames';
  framePaths: string[];
  frameCount: number;
  workDir: string;
  model: string;
};

/* ------------------------------------------------------------------ */
/* Service                                                             */
/* ------------------------------------------------------------------ */

export const restorationService = {
  planRestoration,

  weightPath(modelId: string) {
    const id = resolveModelId(modelId);
    return path.join(MODELS_DIR, MODEL_FILES[id] || MODEL_FILES['real-web-photo-rgt-s'] || '');
  },

  displayName(modelId: string) {
    const id = resolveModelId(modelId);
    return MODEL_DISPLAY[id] || modelId;
  },

  async restore(inputPath: string, model: string, opts: RestoreOptions = {}): Promise<string> {
    if (!fs.existsSync(inputPath)) throw new Error(`Restore input missing: ${inputPath}`);

    const dir = path.dirname(inputPath);
    const stem = path.basename(inputPath, path.extname(inputPath));
    const outPath = path.join(dir, `${stem}_restored_${model.replace(/[^\w.-]+/g, '_')}.mp4`);

    const shaderOrPlaceholder = [
      'fsr-easu-rcas', 'ewa-jinc', 'ewa-robidoux', 'real-esrgan', 'cugan', 'none'
    ].includes(model);

    try {
      if (shaderOrPlaceholder) {
        // Shaders run client-side; backend uses the existing ffmpeg enhance path
        await this.ffmpegEnhance(inputPath, outPath, opts);
      } else {
        await this.runModelWorker(inputPath, outPath, model, opts);
      }
    } catch (e: any) {
      console.warn('[restore] worker failed → ffmpeg enhance:', e?.message);
      await this.ffmpegEnhance(inputPath, outPath, opts);
    }

    if (fileSize(outPath) === 0) throw new Error('Restoration produced empty output');
    return outPath;
  },

  async runModelWorker(
    inputPath: string,
    outPath: string,
    model: string,
    opts: RestoreOptions
  ): Promise<void> {
    const weights = this.weightPath(model);
    if (!weights || !fs.existsSync(weights)) {
      throw new Error(`Weight missing: ${weights}`);
    }

    const modelId = resolveModelId(model);
    const workDir = path.join(path.dirname(outPath), `onnx_${Date.now()}`);
    const framesIn = path.join(workDir, 'in');
    const framesOut = path.join(workDir, 'out');
    fs.mkdirSync(framesIn, { recursive: true });
    fs.mkdirSync(framesOut, { recursive: true });

    const maxFrames = opts.maxSeconds ? Math.min(60, opts.maxSeconds * 2) : 6;
    const pattern = path.join(framesIn, 'frame_%04d.png');

    await run(
      [
        '-i', inputPath,
        '-vf', `fps=1,scale='min(720,iw)':-2`,
        '-frames:v', String(maxFrames),
        pattern,
      ],
      60_000
    );

    const inputs = fs.readdirSync(framesIn).filter((f) => f.endsWith('.png')).sort();
    if (inputs.length === 0) throw new Error('No frames extracted');

    for (const name of inputs) {
      const src = path.join(framesIn, name);
      const dest = path.join(framesOut, name);
      try {
        await runOnnxOnImage(weights, src, dest, modelId);
      } catch (e) {
        console.warn('[onnx] frame failed', name, e);
        fs.copyFileSync(src, dest);
      }
    }

    const listFile = path.join(workDir, 'list.txt');
    const list = fs
      .readdirSync(framesOut)
      .filter((f) => f.endsWith('.png'))
      .sort()
      .map((f) => `file '${path.join(framesOut, f)}'`)
      .join('\n');
    fs.writeFileSync(listFile, list);

    await run(
      [
        '-f', 'concat', '-safe', '0',
        '-r', '2',
        '-i', listFile,
        '-c:v', 'libsvtav1',
        '-preset', '8',
        '-crf', '28',
        '-pix_fmt', 'yuv420p',
        '-an',
        outPath,
      ],
      FULL_RESTORE_TIMEOUT_MS
    );

    try { fs.rmSync(workDir, { recursive: true, force: true }); } catch {}
  },

  async ffmpegEnhance(inputPath: string, outPath: string, opts: RestoreOptions = {}): Promise<void> {
    let source = inputPath;
    const workDir = path.dirname(outPath);

    if (opts.maxSeconds && opts.maxSeconds > 0) {
      const slice = path.join(workDir, `slice_${Date.now()}.mp4`);
      await run(['-t', String(opts.maxSeconds), '-i', inputPath, '-c', 'copy', slice], FRAME_TIMEOUT_MS);
      source = slice;
    }

    const maxWidth = opts.maxWidth ?? 1920;
    const isDemo = opts.tier === 'demo';
    const strong = !isDemo && (opts.savingsPercent ?? 0) > 40;

    const vf = isDemo
      ? [`scale='min(${maxWidth},iw)':-2:flags=lanczos+accurate_rnd`, 'hqdn3d=1.2:1.2:2.2:2.2', 'eq=contrast=1.03:saturation=1.02', 'unsharp=5:5:0.9:5:5:0.45'].join(',')
      : strong
      ? [`scale='min(${maxWidth},iw)':-2:flags=lanczos+accurate_rnd`, 'hqdn3d=1.6:1.6:3:3', 'eq=contrast=1.05:saturation=1.04', 'unsharp=5:5:1.15:5:5:0.55'].join(',')
      : [`scale='min(${maxWidth},iw)':-2:flags=lanczos+accurate_rnd`, 'hqdn3d=1.3:1.3:2.5:2.5', 'eq=contrast=1.04:saturation=1.03', 'unsharp=5:5:0.95:5:5:0.5'].join(',');

    console.log(`[restore] enhance variant=${isDemo ? 'demo' : strong ? 'strong' : 'normal'} savings=${(opts.savingsPercent ?? 0).toFixed(1)}%`);
    await encodeAv1OrVp9(source, outPath, vf);
  },

  async restorePartialFrames(
    compressedPath: string,
    model: string,
    opts: { frameCount?: number; maxWidth?: number; savingsPercent?: number; tier?: string } = {}
  ): Promise<PartialFrameResult> {
    if (!fs.existsSync(compressedPath)) throw new Error(`Partial restore input missing: ${compressedPath}`);

    const frameCount = opts.frameCount ?? 2;
    const maxWidth = opts.maxWidth ?? 720;
    const dir = path.dirname(compressedPath);
    const stem = path.basename(compressedPath, path.extname(compressedPath));
    const workDir = path.join(dir, `${stem}_partial_${Date.now()}`);
    const framesIn = path.join(workDir, 'in');
    const framesOut = path.join(workDir, 'out');
    fs.mkdirSync(framesIn, { recursive: true });
    fs.mkdirSync(framesOut, { recursive: true });

    const patternIn = path.join(framesIn, 'frame_%03d.png');
    const extractArgs = (seek?: string): string[] => [
      ...(seek ? ['-ss', seek] : []),
      '-i', compressedPath,
      '-vf', `fps=1,scale='min(${maxWidth},iw)':-2:flags=lanczos+accurate_rnd`,
      '-frames:v', String(frameCount),
      patternIn,
    ];

    const readFrames = (): string[] =>
      fs.readdirSync(framesIn).filter((f) => f.endsWith('.png')).sort().map((f) => path.join(framesIn, f));

    try { await run(extractArgs('1'), PARTIAL_EXTRACT_TIMEOUT_MS); } catch {}
    let inputs = readFrames();
    if (inputs.length === 0) {
      await run(extractArgs(), PARTIAL_EXTRACT_TIMEOUT_MS);
      inputs = readFrames();
    }
    if (inputs.length === 0) throw new Error('No frames extracted for partial restore');

    const framePaths: string[] = [];
    for (let i = 0; i < inputs.length; i++) {
      const src = inputs[i];
      const dest = path.join(framesOut, `restored_${String(i).padStart(3, '0')}.png`);
      try { await enhanceFramePng(src, dest, maxWidth); } catch { try { fs.copyFileSync(src, dest); } catch { continue; } }
      if (fs.existsSync(dest) && fileSize(dest) > 0) framePaths.push(dest);
    }
    if (framePaths.length === 0) throw new Error('Partial restore produced no frames');

    return { mode: 'partial-frames', framePaths, frameCount: framePaths.length, workDir, model };
  },

  async framesToPreviewClip(framePaths: string[], outPath: string, fps = 2): Promise<string> {
    if (framePaths.length === 0) throw new Error('No frames for preview clip');

    const listFile = path.join(path.dirname(outPath), `concat_${Date.now()}.txt`);
    const body = framePaths.map((p) => `file '${p.replace(/'/g, `'\\''`)}'`).join('\n');
    fs.writeFileSync(listFile, body);

    const raw = outPath.replace(/(\.\w+)?$/, '_raw.mp4');
    try {
      await run(
        ['-f', 'concat', '-safe', '0', '-r', String(fps), '-i', listFile, '-c:v', 'libsvtav1', '-preset', '10', '-crf', '28', '-svtav1-params', 'lp=1:tune=0', '-threads', '2', '-an', raw],
        PARTIAL_EXTRACT_TIMEOUT_MS
      );
    } catch {
      await run(
        ['-f', 'concat', '-safe', '0', '-r', String(fps), '-i', listFile, '-c:v', 'libvpx-vp9', '-crf', '28', '-b:v', '0', '-cpu-used', '5', '-an', raw],
        PARTIAL_EXTRACT_TIMEOUT_MS
      );
    }

    if (fileSize(raw) === 0) throw new Error('Preview clip empty');
    fs.renameSync(raw, outPath);
    try { fs.unlinkSync(listFile); } catch {}
    return outPath;
  },
};
