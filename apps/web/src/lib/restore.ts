'use client';

import { MODELS, type ModelId, isModelId } from '@/lib/models';
import { applyShader, shadersAvailable, type ShaderMethod } from '@/lib/shaders';
import {
  loadModel, runSuperResolution, tensorToImageData, inferenceCaps, type EpChoice,
} from '@/lib/inference';

export type RestoreMethod = ModelId | ShaderMethod;
export type { ModelId };

export type RestoreOpts = {
  maxWidth?: number;
  sharpen?: number;
  antiringing?: number;
  tile?: number;
  onProgress?: (fraction: number, stage: string) => void;
};

export type RestoreOutcome = {
  blob: Blob;
  width: number;
  height: number;
  method: RestoreMethod;
  engine: 'webgpu' | 'webnn' | 'wasm' | 'webgl2' | 'canvas';
  exact: boolean;
  notes: string[];
};

const WEIGHTS: Record<ModelId, string> = {
  bhi: '4xBHI_realplksr_dysample_real.onnx',
  'real-web-photo-rgt-s': '4xRealWebPhoto_v2_rtg_s.onnx',
  dat2: 'DAT2_x4.onnx',
};

function isShader(m: string): m is ShaderMethod {
  return m === 'ewa-jinc' || m === 'ewa-robidoux' || m === 'easu' || m === 'rcas' || m === 'fsr';
}

function ctx2d(c: HTMLCanvasElement, frequent = false) {
  const g = c.getContext('2d', frequent ? { willReadFrequently: true } : undefined);
  if (!g) throw new Error('Canvas 2D unavailable');
  return g;
}

async function decode(file: File, cap: number) {
  const bmp = await createImageBitmap(file);
  const s = Math.min(1, cap / Math.max(bmp.width, bmp.height));
  const w = Math.max(2, Math.round(bmp.width * s));
  const h = Math.max(2, Math.round(bmp.height * s));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  ctx2d(c, true).drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return { canvas: c, width: w, height: h };
}

function toBlob(c: HTMLCanvasElement, type = 'image/png', q = 1): Promise<Blob> {
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('Encode failed'))), type, q));
}

/**
 * Single entry point. Dispatches on the selected method:
 *   shader ids → real EWA / EASU / RCAS kernels on WebGL2
 *   model ids  → ONNX with WebNN → WebGPU → WASM, int8 on WASM / fp16 elsewhere
 */
export async function restore(
  file: File,
  method: RestoreMethod,
  opts: RestoreOpts = {}
): Promise<RestoreOutcome> {
  const notes: string[] = [];
  const cap = opts.maxWidth ?? (isShader(method) ? 2048 : 512);
  const src = await decode(file, cap);

  if (isShader(method)) {
    opts.onProgress?.(0.15, 'shader');
    const scale = Math.min(4, Math.max(1, Math.round(2)));
    const out = applyShader(method, src.canvas, src.width, src.height, {
      width: src.width * scale,
      height: src.height * scale,
      sharpen: opts.sharpen ?? 0.35,
      antiringing: opts.antiringing ?? 0.8,
    });
    opts.onProgress?.(0.9, 'encode');
    const exact = shadersAvailable();
    if (!exact) notes.push('WebGL2 unavailable — high-quality canvas resample used instead of the GPU kernel.');
    if (method === 'fsr') notes.push('FSR: EASU upsample followed by RCAS sharpen, both on GPU.');
    return {
      blob: await toBlob(out), width: out.width, height: out.height,
      method, engine: exact ? 'webgl2' : 'canvas', exact, notes,
    };
  }

  if (!isModelId(method)) throw new Error(`Unknown restore method: ${method}`);
  const base = WEIGHTS[method];
  opts.onProgress?.(0.05, 'load');

  let session: Awaited<ReturnType<typeof loadModel>>;
  try {
    session = await loadModel(base);
  } catch (e) {
    notes.push(`Weights unavailable (${e instanceof Error ? e.message : 'load failed'}) — EWA-Robidoux shader used instead.`);
    const out = applyShader('ewa-robidoux', src.canvas, src.width, src.height, {
      width: src.width * 2, height: src.height * 2, sharpen: opts.sharpen ?? 0.3,
    });
    return {
      blob: await toBlob(out), width: out.width, height: out.height,
      method, engine: shadersAvailable() ? 'webgl2' : 'canvas', exact: false, notes,
    };
  }

  const choice: EpChoice = session.choice;
  notes.push(`${choice.ep.toUpperCase()} · ${choice.precision} — ${choice.reason}`);
  notes.push(`Weights: ${session.file}`);

  const g = ctx2d(src.canvas, true);
  const rgba = g.getImageData(0, 0, src.width, src.height).data;

  const t = await runSuperResolution(session.session, rgba, src.width, src.height, {
    tile: opts.tile ?? (choice.ep === 'wasm' ? 192 : 256),
    overlap: 16,
    scale: 4,
    onProgress: (f) => opts.onProgress?.(0.1 + f * 0.8, 'inference'),
  });

  const out = document.createElement('canvas');
  out.width = t.width; out.height = t.height;
  ctx2d(out).putImageData(tensorToImageData(t, ctx2d(out)), 0, 0);
  opts.onProgress?.(0.95, 'encode');

  return {
    blob: await toBlob(out), width: out.width, height: out.height,
    method, engine: choice.ep, exact: true, notes,
  };
}

/** Back-compatible signature used by the Studio and model picker. */
export async function restoreImage(
  file: File,
  method: RestoreMethod = MODELS[0].id,
  opts: RestoreOpts = {}
): Promise<Blob> {
  const r = await restore(file, method, opts);
  return r.blob;
}

export async function restoreWithReport(file: File, method: RestoreMethod, opts: RestoreOpts = {}) {
  return restore(file, method, opts);
}

export async function capabilities() {
  return { shaders: shadersAvailable(), inference: await inferenceCaps() };
}