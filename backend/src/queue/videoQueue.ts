import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import type { MediaKind } from '../config/mediaKinds';

const connection = new IORedis(
  process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  { maxRetriesPerRequest: null }
);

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

  /** Which surface submitted the job. Absent ⇒ 'web' ⇒ compression only. */
  platform?: Platform;
  /** Content hint used by the shader advisor. */
  content?: ContentType;
  /** Explicit Studio kernel choice: jinc | robidoux | fsr | esrgan | cugan. */
  restoreMethod?: string;
  network?: NetworkSpeed;
  device?: DeviceTier;
};

/** Unknown or absent platform is always the most restrictive one. */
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

export const videoQueue = new Queue<VideoJobData>('video-process', {
  connection,
  defaultJobOptions: {
    removeOnComplete: 100,
    removeOnFail: 50,
    attempts: 1,
  },
});

export async function removeQueuedBullJobs(
  processingJobId: string
): Promise<number> {
  let removed = 0;
  // 'prioritized' matters — jobs enqueued with a priority sit there on BullMQ v5+.
  const jobs = await videoQueue.getJobs(['waiting', 'delayed', 'prioritized']);
  for (const j of jobs) {
    const data = j.data as VideoJobData;
    if (data?.jobId === processingJobId) {
      try {
        await j.remove();
        removed += 1;
      } catch {
        /* ignore */
      }
    }
  }
  return removed;
}

export async function enqueueMediaJob(
  data: VideoJobData,
  opts?: { priority?: number }
) {
  return videoQueue.add('process', data, {
    priority: opts?.priority ?? 5,
  });
}