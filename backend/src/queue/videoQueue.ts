import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import type { MediaKind } from '../config/mediaKinds';
import type {
  NetworkSpeed,
  DeviceTier,
  ContentType,
  Platform,
} from '../services/compressionService';

const connection = new IORedis(
  process.env.REDIS_URL || 'redis://127.0.0.1:6379',
  { maxRetriesPerRequest: null }
);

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

  // ---- Scenario inputs (client-supplied, normalized before enqueue) ----
  /** 'slow' forces VP9 on free web; defaults to 'fast'. */
  network?: NetworkSpeed;
  /** Derived from deviceProfile.vram when absent. */
  device?: DeviceTier;
  /** 'screen' cannot be inferred server-side — client must send it. */
  content?: ContentType;
  /** 'pwa' | 'tauri' unlock BHI / DAT2; defaults to 'web'. */
  platform?: Platform;
};

/** Resolved scenario context — always valid enum values. */
export type ScenarioContext = {
  network: NetworkSpeed;
  device: DeviceTier;
  content?: ContentType;
  platform: Platform;
};

/**
 * Sanitize raw client input into valid scenario values.
 * Call this in the upload/process routes before enqueueing so the worker
 * never has to guess. Unknown values fall back to safe defaults.
 */
export function normalizeScenarioContext(raw: {
  network?: unknown;
  device?: unknown;
  content?: unknown;
  platform?: unknown;
  deviceProfile?: Record<string, unknown> | null;
  forceVp9?: boolean;
}): ScenarioContext {
  const network: NetworkSpeed =
    raw.network === 'slow' || raw.network === 'fast'
      ? raw.network
      : raw.forceVp9
      ? 'slow'
      : 'fast';

  // deviceProfile.vram is in MB (navigator.deviceMemory * 1024)
  const vram = Number(raw.deviceProfile?.vram ?? 4096);
  const device: DeviceTier =
    raw.device === 'weak' || raw.device === 'strong'
      ? raw.device
      : vram >= 4096
      ? 'strong'
      : 'weak';

  const content: ContentType | undefined =
    raw.content === 'video' ||
    raw.content === 'screen' ||
    raw.content === 'image' ||
    raw.content === 'other'
      ? raw.content
      : undefined;

  const platform: Platform =
    raw.platform === 'pwa' || raw.platform === 'tauri' ? raw.platform : 'web';

  return { network, device, content, platform };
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

  // 'prioritized' is required — jobs enqueued with a priority sit there,
  // not in 'waiting', on BullMQ v5+.
  const jobs = await videoQueue.getJobs([
    'waiting',
    'delayed',
    'prioritized',
  ]);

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