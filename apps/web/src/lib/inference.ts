import * as ort from 'onnxruntime-web';
import {
  type ExecutionProvider, type Precision, precisionFor, modelFileName,
} from './inferencePolicy';

export type EpChoice = { ep: ExecutionProvider; precision: Precision; reason: string };

const R2 =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_R2_PUBLIC_URL) ||
  'https://pub-3e1cccdd28344fe2bf9883405d1f1e4f.r2.dev';

const ORT_WASM_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_ORT_WASM_BASE) ||
  'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist/';

let ready: Promise<void> | null = null;
let chosen: EpChoice | null = null;
const sessions = new Map<string, ort.InferenceSession>();

function ensureEnv(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      ort.env.wasm.wasmPaths = ORT_WASM_BASE.endsWith('/') ? ORT_WASM_BASE : `${ORT_WASM_BASE}/`;
      const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
      const mem = (navigator as unknown as { deviceMemory?: number })?.deviceMemory ?? 4;
      ort.env.wasm.numThreads = mem >= 4 ? Math.min(4, cores) : 1;
      ort.env.wasm.simd = true;
      ort.env.logLevel = 'error';
    })();
  }
  return ready;
}

async function hasWebNN(): Promise<boolean> {
  try {
    const ml = (navigator as unknown as { ml?: { createContext?: () => Promise<unknown> } }).ml;
    if (!ml?.createContext) return false;
    await ml.createContext();
    return true;
  } catch { return false; }
}

async function hasWebGPU(): Promise<boolean> {
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
    if (!gpu) return false;
    return !!(await gpu.requestAdapter());
  } catch { return false; }
}

/** WebNN → WebGPU → WASM. int8 rides WASM; fp16 rides the accelerators. */
export async function chooseEp(force?: ExecutionProvider): Promise<EpChoice> {
  if (chosen && !force) return chosen;
  await ensureEnv();

  const order: ExecutionProvider[] = force ? [force, 'wasm'] : ['webnn', 'webgpu', 'wasm'];
  for (const ep of order) {
    if (ep === 'webnn' && !(await hasWebNN())) continue;
    if (ep === 'webgpu' && !(await hasWebGPU())) continue;
    chosen = {
      ep,
      precision: precisionFor(ep),
      reason: ep === 'wasm'
        ? 'CPU/WASM with SIMD — int8 weights'
        : ep === 'webgpu' ? 'WebGPU adapter present — fp16 weights' : 'WebNN context created — fp16 weights',
    };
    return chosen;
  }
  chosen = { ep: 'wasm', precision: 'int8', reason: 'WASM fallback' };
  return chosen;
}

async function createSession(url: string, ep: ExecutionProvider): Promise<ort.InferenceSession> {
  const eps: string[] = ep === 'wasm' ? ['wasm'] : [ep, 'wasm'];
  try {
    return await ort.InferenceSession.create(url, {
      executionProviders: eps as ort.InferenceSession.ExecutionProviderConfig[],
      graphOptimizationLevel: 'all',
      enableCpuMemArena: true,
      enableMemPattern: true,
    });
  } catch (e) {
    if (ep === 'wasm') throw e;
    console.warn('[inference] accelerated EP failed, falling back to wasm', e);
    return ort.InferenceSession.create(url, {
      executionProviders: ['wasm'], graphOptimizationLevel: 'all',
    });
  }
}

/** Loads the precision variant that matches the chosen EP, falling back to fp32. */
export async function loadModel(baseFile: string, force?: ExecutionProvider): Promise<{
  session: ort.InferenceSession; choice: EpChoice; file: string;
}> {
  const choice = await chooseEp(force);
  const candidates = [
    modelFileName(baseFile, choice.precision),
    modelFileName(baseFile, 'fp32'),
  ];
  let lastErr: unknown = null;
  for (const file of candidates) {
    const key = `${choice.ep}:${file}`;
    const hit = sessions.get(key);
    if (hit) return { session: hit, choice, file };
    const url = `${R2}/models/${file}`;
    try {
      const s = await createSession(url, choice.ep);
      sessions.set(key, s);
      return { session: s, choice, file };
    } catch (e) { lastErr = e; }
  }
  throw lastErr instanceof Error ? lastErr : new Error(`Could not load ${baseFile}`);
}

export type TensorRun = { data: Float32Array; width: number; height: number };

/** Tiled 4× inference. Tile size keeps peak memory bounded on mobile. */
export async function runSuperResolution(
  session: ort.InferenceSession,
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  opts: { tile?: number; overlap?: number; scale?: number; onProgress?: (f: number) => void } = {}
): Promise<TensorRun> {
  const scale = opts.scale ?? 4;
  const tile = opts.tile ?? 256;
  const ov = opts.overlap ?? 16;
  const outW = width * scale;
  const outH = height * scale;
  const out = new Float32Array(3 * outW * outH);
  const weight = new Float32Array(outW * outH);

  const inName = session.inputNames[0];
  const outName = session.outputNames[0];

  const cols = Math.ceil(width / tile);
  const rows = Math.ceil(height / tile);
  const total = cols * rows;
  let done = 0;

  for (let ry = 0; ry < rows; ry++) {
    for (let cx = 0; cx < cols; cx++) {
      const x0 = Math.max(0, cx * tile - ov);
      const y0 = Math.max(0, ry * tile - ov);
      const x1 = Math.min(width, (cx + 1) * tile + ov);
      const y1 = Math.min(height, (ry + 1) * tile + ov);
      const tw = x1 - x0; const th = y1 - y0;
      const plane = tw * th;
      const input = new Float32Array(3 * plane);

      for (let y = 0; y < th; y++) {
        for (let x = 0; x < tw; x++) {
          const si = ((y0 + y) * width + (x0 + x)) * 4;
          const di = y * tw + x;
          input[di] = rgba[si] / 255;
          input[plane + di] = rgba[si + 1] / 255;
          input[2 * plane + di] = rgba[si + 2] / 255;
        }
      }

      const res = await session.run({ [inName]: new ort.Tensor('float32', input, [1, 3, th, tw]) });
      const t = res[outName];
      const od = t.data as Float32Array;
      const oh = Number(t.dims[2]); const ow = Number(t.dims[3]);
      const op = oh * ow;
      const sx = ow / tw; const sy = oh / th;

      for (let y = 0; y < oh; y++) {
        const srcY = y / sy + y0;
        const dy = Math.round(srcY * scale);
        if (dy < 0 || dy >= outH) continue;
        for (let x = 0; x < ow; x++) {
          const srcX = x / sx + x0;
          const dx = Math.round(srcX * scale);
          if (dx < 0 || dx >= outW) continue;
          // Feather the overlap so tile seams do not show.
          const fx = Math.min(1, Math.min(srcX - x0, x1 - srcX) / Math.max(1, ov));
          const fy = Math.min(1, Math.min(srcY - y0, y1 - srcY) / Math.max(1, ov));
          const w = Math.max(0.02, Math.min(fx, fy));
          const di = dy * outW + dx;
          out[di] += od[y * ow + x] * w;
          out[op + di] += od[op + y * ow + x] * w;
          out[2 * op + di] += od[2 * op + y * ow + x] * w;
          weight[di] += w;
        }
      }

      done++;
      opts.onProgress?.(done / total);
      await new Promise<void>((r) => setTimeout(r, 0));
    }
  }

  for (let i = 0; i < weight.length; i++) {
    const w = weight[i] || 1;
    out[i] /= w; out[weight.length + i] /= w; out[2 * weight.length + i] /= w;
  }
  return { data: out, width: outW, height: outH };
}

export function tensorToImageData(t: TensorRun, ctx: CanvasRenderingContext2D): ImageData {
  const { width: w, height: h, data } = t;
  const img = ctx.createImageData(w, h);
  const plane = w * h;
  for (let i = 0; i < plane; i++) {
    img.data[i * 4] = Math.min(255, Math.max(0, data[i] * 255));
    img.data[i * 4 + 1] = Math.min(255, Math.max(0, data[plane + i] * 255));
    img.data[i * 4 + 2] = Math.min(255, Math.max(0, data[2 * plane + i] * 255));
    img.data[i * 4 + 3] = 255;
  }
  return img;
}

export async function releaseInference() {
  for (const s of sessions.values()) { try { await s.release(); } catch { /* ignore */ } }
  sessions.clear();
  chosen = null;
}

export async function inferenceCaps() {
  const c = await chooseEp();
  return { ...c, webnn: await hasWebNN(), webgpu: await hasWebGPU() };
}