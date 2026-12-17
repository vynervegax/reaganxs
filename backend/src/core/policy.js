/**
 * Portable decision core — no Node imports, no I/O.
 * This module is the SDK footprint: every function is pure and can be lifted
 * into Rust/C later without touching the service layer that calls it.
 */

export type Priority = 'speed' | 'balanced' | 'quality';
export type VideoCodecKind = 'av1' | 'vp9';
export type EncoderId =
  | 'av1_nvenc' | 'av1_qsv' | 'av1_vaapi'
  | 'libsvtav1' | 'libvpx-vp9';

export type ShaderMethod =
  | 'ewa-jinc' | 'ewa-robidoux' | 'easu' | 'rcas' | 'fsr';

export type NeuralMethod = 'real-esrgan' | 'cugan';

export type RestoreMethod = ShaderMethod | NeuralMethod | 'none';

export type Platform = 'web' | 'pwa' | 'tauri';
export type DeviceTier = 'weak' | 'strong';
export type NetworkSpeed = 'slow' | 'fast';
export type RouteTarget = 'edge' | 'cloud';

export const ROYALTY_FREE_VIDEO: ReadonlySet<string> = new Set([
  'av1', 'vp9', 'vp8',
]);
export const ROYALTY_FREE_AUDIO: ReadonlySet<string> = new Set([
  'opus', 'vorbis', 'flac',
]);

/** Hardware AV1 first on speed; software AV1 wins rate-distortion on quality. */
const SPEED_ORDER: readonly EncoderId[] = [
  'av1_nvenc', 'av1_qsv', 'av1_vaapi', 'libsvtav1', 'libvpx-vp9',
];
const QUALITY_ORDER: readonly EncoderId[] = [
  'libsvtav1', 'av1_nvenc', 'av1_qsv', 'av1_vaapi', 'libvpx-vp9',
];
const BALANCED_ORDER: readonly EncoderId[] = [
  'av1_nvenc', 'av1_qsv', 'libsvtav1', 'av1_vaapi', 'libvpx-vp9',
];

export function encoderPreference(p: Priority): readonly EncoderId[] {
  return p === 'speed' ? SPEED_ORDER : p === 'quality' ? QUALITY_ORDER : BALANCED_ORDER;
}

export function encoderKind(id: EncoderId): VideoCodecKind {
  return id === 'libvpx-vp9' ? 'vp9' : 'av1';
}

export function isHardware(id: EncoderId): boolean {
  return id === 'av1_nvenc' || id === 'av1_qsv' || id === 'av1_vaapi';
}

/** SVT-AV1 preset per priority and size. Higher = faster. */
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

/** NVENC/QSV/AMF quality target. cq is 0..63, lower is better. */
export function hwCq(p: Priority): number {
  return p === 'speed' ? 38 : p === 'balanced' ? 32 : 26;
}

export function hwPreset(id: EncoderId, p: Priority): string {
  if (id === 'av1_nvenc') return p === 'speed' ? 'p1' : p === 'balanced' ? 'p4' : 'p7';
  if (id === 'av1_qsv') return p === 'speed' ? 'veryfast' : p === 'balanced' ? 'medium' : 'veryslow';
  return p === 'speed' ? 'fast' : p === 'balanced' ? 'medium' : 'slow';
}

/** VMAF floor a restore must clear before it may replace the compressed file. */
export function vmafFloor(tier: string): number {
  if (tier === 'desktop') return 90;
  if (tier === 'premium') return 88;
  if (tier === 'free') return 82;
  return 78;
}

/** Frame budget for full-timeline neural restore. Beyond this, shaders run. */
export function neuralFrameBudget(tier: string, fps: number): number {
  const seconds = tier === 'desktop' ? 30 : tier === 'premium' ? 15 : 6;
  return Math.max(1, Math.round(seconds * fps));
}

export function vmafSubsample(tier: string): number {
  return tier === 'premium' || tier === 'desktop' ? 1 : 5;
}

/** Assumed watts per busy vCPU when no hardware counter is readable. */
export const ESTIMATED_WATTS_PER_CORE = 6;

export function joulesPerCoreSecond(watts = ESTIMATED_WATTS_PER_CORE): number {
  return watts;
}

export function whFromJoules(j: number): number {
  return j / 3600;
}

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
  return m === 'ewa-jinc' || m === 'ewa-robidoux' || m === 'easu' || m === 'rcas' || m === 'fsr';
}

export function isNeuralMethod(m: string): m is NeuralMethod {
  return m === 'real-esrgan' || m === 'cugan';
}

/** int8 helps WASM (SIMD/VNNI). WebGPU/WebNN prefer fp16. Never conflate them. */
export type Precision = 'int8' | 'fp16' | 'fp32';
export type ExecutionProvider = 'webnn' | 'webgpu' | 'wasm';

export function precisionFor(ep: ExecutionProvider): Precision {
  return ep === 'wasm' ? 'int8' : 'fp16';
}

export function modelFileName(base: string, precision: Precision): string {
  const stem = base.replace(/\.onnx$/i, '');
  if (precision === 'int8') return `${stem}.int8.onnx`;
  if (precision === 'fp16') return `${stem}.fp16.onnx`;
  return `${stem}.onnx`;
}

/* ------------------------------------------------------------------ */
/* Closed-loop decisions                                                */
/* ------------------------------------------------------------------ */

export type RouteInput = {
  platform: Platform;
  device: DeviceTier;
  network: NetworkSpeed;
  batteryLevel?: number;       // 0–100
  isLowPower?: boolean;
  fileSizeMB: number;
  serverLoad?: number;         // 0–1
};

/**
 * Decides whether the job should stay on the device or move to the server.
 * Web is always cloud. Low battery, weak+large, or busy server can override
 * a Studio/Tauri request.
 */
export function routeJob(input: RouteInput): RouteTarget {
  if (input.platform === 'web') return 'cloud';

  if (input.isLowPower || (input.batteryLevel ?? 100) < 20) return 'cloud';

  if (input.device === 'weak' && input.fileSizeMB > 500) return 'cloud';

  if (input.network === 'slow' && input.device === 'strong') return 'edge';

  if ((input.serverLoad ?? 0) > 0.8 && input.device === 'strong') return 'edge';

  return 'edge';
}

export type PriorityInput = {
  requested: Priority;
  batteryLevel?: number;
  isLowPower?: boolean;
  recentJoulesPerMinute?: number;
  thermalPressure?: boolean;
};

/**
 * Lowers priority when the device is constrained or recent jobs were energy-heavy.
 * Does not raise priority above what the user asked for.
 */
export function adjustPriority(input: PriorityInput): Priority {
  if (input.isLowPower || input.thermalPressure) return 'speed';
  if ((input.batteryLevel ?? 100) < 30) return 'speed';
  if ((input.recentJoulesPerMinute ?? 0) > 800) return 'speed';
  return input.requested;
}

/**
 * Content → default shader. Neural methods are never chosen automatically.
 */
export function shaderForContent(content: string): ShaderMethod {
  if (content === 'anime' || content === 'screen') return 'fsr';
  if (content === 'noisy' || content === 'old') return 'ewa-robidoux';
  return 'ewa-jinc';
}
