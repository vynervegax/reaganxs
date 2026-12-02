// apps/web/src/lib/models.ts
//
// Single source of truth for the three shipped restoration models.
// `ModelId` matches the parameter type of restoreImage() in @/lib/restore,
// so passing `model.id` straight through is type-safe — no casts, no alias map.

export type ModelId = 'real-web-photo-rgt-s' | 'bhi' | 'dat2';

export type ModelSpec = {
  /** Canonical id — also the key accepted by restoreImage(). */
  id: ModelId;
  name: string;
  family: string;
  note: string;
  /** Relative throughput / detail, 0–100, for the UI meters. */
  speed: number;
  quality: number;
  /** Weight file expected on R2 / in the desktop bundle. */
  weight: string;
};

export const MODELS: readonly ModelSpec[] = [
  {
    id: 'bhi',
    name: 'BHI RealPLKSR',
    family: 'CNN · 4×',
    note: 'Fastest real weights. Clean edges, low memory. Best default for the web.',
    speed: 92,
    quality: 78,
    weight: '4xBHI_realplksr_dysample_real.onnx',
  },
  {
    id: 'real-web-photo-rgt-s',
    name: 'Real Web Photo RGT-S',
    family: 'Transformer · 4×',
    note: 'Balanced detail recovery for photographic web media.',
    speed: 54,
    quality: 88,
    weight: '4xRealWebPhoto_v2_rtg_s.onnx',
  },
  {
    id: 'dat2',
    name: 'DAT2 x4',
    family: 'Dual-attention · 4×',
    note: 'Maximum fidelity. Longest runtime, highest memory. Desktop-class devices.',
    speed: 20,
    quality: 97,
    weight: 'DAT2_x4.onnx',
  },
] as const;

export const DEFAULT_MODEL: ModelId = 'bhi';

export function isModelId(v: unknown): v is ModelId {
  return typeof v === 'string' && MODELS.some((m) => m.id === v);
}

export function modelSpec(id: ModelId): ModelSpec {
  return MODELS.find((m) => m.id === id) ?? MODELS[0];
}

export function modelLabel(id: string): string {
  return isModelId(id) ? modelSpec(id).name : id;
}