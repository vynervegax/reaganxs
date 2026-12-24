/**
Portable decision core — no Node imports, no I/O.
Delete any stale src/core/policy.js: TypeScript must resolve this .ts file.
*/
export type Priority = 'speed' | 'balanced' | 'quality';
export type VideoCodecKind = 'av1' | 'vp9';
export type EncoderId = 'av1_nvenc' | 'av1_qsv' | 'av1_vaapi' | 'libsvtav1' | 'libvpx-vp9';

// Aligned with Desktop Studio UI (page.tsx)
export type ShaderMethod = 'robidouxsharp' | 'robidoux' | 'fsr';

export type NeuralMethod = 'basicvsr++' | 'fbcnn' | 'bhi' | 'real-web-photo-rgt-s' | 'dat2';
export type RestoreMethod = ShaderMethod | NeuralMethod | 'none';
export type Precision = 'int8' | 'fp16' | 'fp32';
export type ExecutionProvider = 'webnn' | 'webgpu' | 'wasm';

export const ROYALTY_FREE_VIDEO: ReadonlySet<string> = new Set(['av1', 'vp9', 'vp8']);
export const ROYALTY_FREE_AUDIO: ReadonlySet<string> = new Set(['opus', 'vorbis', 'flac']);

const SPEED_ORDER: readonly EncoderId[] = ['av1_nvenc', 'av1_qsv', 'av1_vaapi', 'libsvtav1', 'libvpx-vp9'];
const QUALITY_ORDER: readonly EncoderId[] = ['libsvtav1', 'av1_nvenc', 'av1_qsv', 'av1_vaapi', 'libvpx-vp9'];
const BALANCED_ORDER: readonly EncoderId[] = ['av1_nvenc', 'av1_qsv', 'libsvtav1', 'av1_vaapi', 'libvpx-vp9'];

export function encoderPreference(p: Priority): readonly EncoderId[] {
  if (p === 'speed') return SPEED_ORDER;
  if (p === 'quality') return QUALITY_ORDER;
  return BALANCED_ORDER;
}

export function encoderKind(id: EncoderId): VideoCodecKind {
  return id === 'libvpx-vp9' ? 'vp9' : 'av1';
}

export function isHardware(id: EncoderId): boolean {
  return id === 'av1_nvenc' || id === 'av1_qsv' || id === 'av1_vaapi';
}

export function svtPreset(p: Priority, sizeMB: number): number {
  if (sizeMB >= 1000) return p === 'quality' ? 9 : 11;
  if (sizeMB >= 500) return p === 'quality' ? 8 : 10;
  return p === 'speed' ? 11 : p === 'balanced' ? 8 : 5;
}

export function av1Crf(p: Priority, sizeMB: number): number {
  const base = p === 'speed' ? 34 : p === 'balanced' ? 30 : 26;
  if (sizeMB >= 1000) return Math.min(40, base + 4);
  if (sizeMB >= 500) return Math.min(38, base + 2);
  return base;
}

export function vp9Crf(p: Priority, sizeMB: number): number {
  const base = p === 'speed' ? 36 : p === 'balanced' ? 32 : 28;
  return sizeMB >= 500 ? Math.min(42, base + 2) : base;
}

export function vp9CpuUsed(p: Priority): number {
  return p === 'speed' ? 8 : p === 'balanced' ? 5 : 2;
}

export function hwCq(p: Priority): number {
  return p === 'speed' ? 38 : p === 'balanced' ? 32 : 26;
}

export function hwPreset(id: EncoderId, p: Priority): string {
  if (id === 'av1_nvenc') return p === 'speed' ? 'p1' : p === 'balanced' ? 'p4' : 'p7';
  if (id === 'av1_qsv') return p === 'speed' ? 'veryfast' : p === 'balanced' ? 'medium' : 'veryslow';
  return p === 'speed' ? 'fast' : p === 'balanced' ? 'medium' : 'slow';
}

export function vmafFloor(tier: string): number {
  if (tier === 'desktop') return 90;
  if (tier === 'premium') return 88;
  if (tier === 'free') return 82;
  return 78;
}

export function neuralFrameBudget(tier: string, fps: number, method?: NeuralMethod): number {
  const baseSeconds = tier === 'desktop' ? 30 : tier === 'premium' ? 15 : 6;
  // BasicVSR++ holds multiple frames in VRAM; cut budget by 50% to prevent OOM.
  const multiplier = method === 'basicvsr++' ? 0.5 : 1.0;
  const seconds = baseSeconds * multiplier;
  return Math.max(1, Math.round(seconds * Math.max(1, fps)));
}

export function vmafSubsample(tier: string): number {
  return tier === 'premium' || tier === 'desktop' ? 1 : 5;
}

export const ESTIMATED_WATTS_PER_CORE = 6;
export function joulesPerCoreSecond(watts: number = ESTIMATED_WATTS_PER_CORE): number {
  return watts;
}
export function whFromJoules(j: number): number { return j / 3600; }
export function joulesPerVideoMinute(j: number, seconds: number): number | null {
  if (!isFinite(seconds) || seconds <= 0) return null;
  return j / (seconds / 60);
}
export function whPerGbSaved(j: number, bytesSaved: number): number | null {
  if (bytesSaved <= 0) return null;
  return whFromJoules(j) / (bytesSaved / 1e9);
}

export function isRoyaltyFreeVideo(codec: string): boolean {
  return ROYALTY_FREE_VIDEO.has(codec.toLowerCase());
}
export function isRoyaltyFreeAudio(codec: string): boolean {
  return ROYALTY_FREE_AUDIO.has(codec.toLowerCase());
}

export function isShaderMethod(m: string): m is ShaderMethod {
  return m === 'robidouxsharp' || m === 'robidoux' || m === 'fsr';
}

export function isNeuralMethod(m: string): m is NeuralMethod {
  return m === 'basicvsr++' || m === 'fbcnn' || m === 'bhi' || m === 'real-web-photo-rgt-s' || m === 'dat2';
}

export function precisionFor(ep: ExecutionProvider): Precision {
  return ep === 'wasm' ? 'int8' : 'fp16';
}

export function modelFileName(base: string, precision: Precision): string {
  const stem = base.replace(/\.onnx$/i, '');
  if (precision === 'int8') return `${stem}.int8.onnx`;
  if (precision === 'fp16') return `${stem}.fp16.onnx`;
  return `${stem}.onnx`;
}