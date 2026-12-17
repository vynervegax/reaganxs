import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import type { MediaKind } from '../config/mediaKinds';

const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
  maxRetriesPerRequest: null,
});

export type Platform = 'web' | 'pwa' | 'tauri';
export type DeviceTier = 'weak' | 'strong';
export type NetworkSpeed = 'slow' | 'fast';
export type ContentType = 'video' | 'screen' | 'image' | 'other';

export type VideoJobData = {
  jobId: string;
  filePath?: string;
  originalFilename?: string;
  originalSize: number;
  userId?: string | null;
  tier?: string;
  preferredModel?: string;
  deviceProfile?: Record<string, unknown>;
  skipCompress?: boolean;
  compressedSize?: number;
  codec?: string;
  r2Key?: string;
  resumeFrom?: 'restore' | string;
  compressedKey?: string;
  mediaKind?: MediaKind;
  mimeType?: string;
  forceVp9?: boolean;
  platform?: Platform;
  content?: ContentType;
  restoreMethod?: string;
  network?: NetworkSpeed;
  device?: DeviceTier;
};

export function normalizePlatform(v: unknown): Platform {
  return v === 'pwa' || v === 'tauri' ? v : 'web';
}

export function normalizeDevice(
  explicit: unknown,
  deviceProfile?: Record<string, unknown> | null
): DeviceTier {
  if (explicit === 'weak' || explicit === 'strong') return explicit;
  const vram = Number(deviceProfile?.vram ?? 4096);
  return vram >= 4096 ? 'strong' : 'weak';
}

export function normalizeNetwork(explicit: unknown, forceVp9?: boolean): NetworkSpeed {
  if (explicit === 'slow' || explicit === 'fast') return explicit;
  return forceVp9 ? 'slow' : 'fast';
}

export function normalizeContent(v: unknown): ContentType | undefined {
  return v === 'video' || v === 'screen' || v === 'image' || v === 'other' ? v : undefined;
}

/** One call that normalises every routing input. Absent platform ⇒ web ⇒ compress-only. */
export function normalizeScenarioContext(input: {
  platform?: unknown;
  content?: unknown;
  network?: unknown;
  device?: unknown;
  deviceProfile?: Record<string, unknown> | null;
  forceVp9?: boolean;
}): { platform: Platform; content?: ContentType; network: NetworkSpeed; device: DeviceTier } {
  return {
    platform: normalizePlatform(input.platform),
    content: normalizeContent(input.content),
    network: normalizeNetwork(input.network, input.forceVp9),
    device: normalizeDevice(input.device, input.deviceProfile),
  };
}

export const videoQueue = new Queue<VideoJobData>('video-process', {
  connection,
  defaultJobOptions: { removeOnComplete: 100, removeOnFail: 50, attempts: 1 },
});

export async function removeQueuedBullJobs(processingJobId: string): Promise<number> {
  let removed = 0;
  const jobs = await videoQueue.getJobs(['waiting', 'delayed', 'prioritized']);
  for (const j of jobs) {
    if ((j.data as VideoJobData)?.jobId === processingJobId) {
      try { await j.remove(); removed += 1; } catch { /* ignore */ }
    }
  }
  return removed;
}

export async function enqueueMediaJob(data: VideoJobData, opts?: { priority?: number }) {
  return videoQueue.add('process', data, { priority: opts?.priority ?? 5 });
}