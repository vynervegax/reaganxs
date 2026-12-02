import { Request, Response } from 'express';
import { ProcessingJob } from '../models/ProcessingJob';
import {
  videoQueue,
  removeQueuedBullJobs,
  normalizeScenarioContext,
} from '../queue/videoQueue';
import { sanitizeFilename } from '../utils/sanitizer';
import type { UserTier } from '../config/tiers';
import { resolveMediaKind, type MediaKind } from '../config/mediaKinds';

function parseDeviceProfile(req: Request): any {
  const fromMiddleware = (req as any).deviceProfile;
  if (fromMiddleware && typeof fromMiddleware === 'object') return fromMiddleware;

  const fallback = { vram: 4096, batteryLevel: 100, isLowPower: false };
  try {
    const raw = req.body?.deviceProfile;
    if (typeof raw === 'string') return JSON.parse(raw);
    if (raw && typeof raw === 'object') return raw;
  } catch {
    /* defaults */
  }
  return fallback;
}

export const processController = {
  async processVideo(req: Request, res: Response) {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }

    const user = (req as any).user as
      | { id?: string; _id?: string; tier?: UserTier; preferredModel?: string }
      | undefined;

    const deviceProfile = parseDeviceProfile(req);
    if (req.body?.model) {
      deviceProfile.preferredModel = String(req.body.model);
    }

    const tier = ((user?.tier as UserTier) || 'demo') as UserTier;
    const userId = user?.id || user?._id || null;

    const forceVp9 =
      typeof (req as any).forceVp9 === 'boolean'
        ? (req as any).forceVp9
        : req.body?.forceVp9 === 'true' || req.body?.forceVp9 === true;

    // attachScenario middleware normally provides this; normalize here as a fallback
    const scenario =
      (req as any).scenario ??
      normalizeScenarioContext({
        network: req.body?.network,
        device: req.body?.device,
        content: req.body?.content,
        platform: req.body?.platform,
        deviceProfile,
        forceVp9,
      });

    const mediaKind: MediaKind =
      ((req as any).mediaKind as MediaKind) ||
      resolveMediaKind(file.mimetype, file.originalname);

    const job = await ProcessingJob.create({
      userId,
      originalFilename: sanitizeFilename(file.originalname),
      originalSize: file.size,
      mediaKind,
      mimeType: file.mimetype,
      status: 'queued',
      progress: 0,
      tier,
      forceVp9,
      network: scenario.network,
      device: scenario.device,
      content: scenario.content ?? null,
      platform: scenario.platform,
    });

    const bullJob = await videoQueue.add(
      'process',
      {
        jobId: String(job._id),
        filePath: file.path,
        originalFilename: file.originalname,
        originalSize: file.size,
        userId: userId ? String(userId) : null,
        tier,
        preferredModel: req.body?.model ? String(req.body.model) : undefined,
        deviceProfile,
        mediaKind,
        mimeType: file.mimetype,
        forceVp9,
        ...scenario,
      },
      { removeOnComplete: 100, removeOnFail: 50, priority: 5 }
    );

    await ProcessingJob.findByIdAndUpdate(job._id, {
      bullJobId: String(bullJob.id),
    });

    return res.json({
      success: true,
      jobId: job._id,
      status: 'queued',
      mediaKind,
    });
  },

  async getJobStatus(req: Request, res: Response) {
    const job = await ProcessingJob.findById(req.params.id).lean();
    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    const j = job as any;

    return res.json({
      success: true,
      job: {
        id: job._id,
        status: job.status,
        progress: job.progress || 0,
        finalUrl: job.finalUrl || null,
        modelUsed: job.modelUsed || null,
        savingsPercent: job.savingsPercent || 0,
        vmafScore: job.vmafScore ?? null,
        restored: job.restored ?? false,
        didRestore: job.restored ?? false,
        restoreMode: job.restoreMode || null,
        codec: job.codec || null,
        originalSize: job.originalSize,
        finalSize: job.compressedSize || null,
        compressedKey: j.compressedKey || null,
        mediaKind: j.mediaKind || 'video',
        canRetryRestore: Boolean(
          (job.status === 'failed' || job.status === 'cancelled') && j.compressedKey
        ),
        error: job.error || null,
        previewFrames: job.previewFrameUrls || [],
        previewClipUrl: job.previewClipUrl || null,

        // ---- scenario + savings-card fields ----
        scenario: j.scenario ?? null,
        crf: j.crf ?? null,
        preset: j.preset ?? null,
        platform: j.platform ?? null,
        tier: job.tier ?? null,
        restoreSkippedReason: j.restoreSkippedReason ?? null,
        restorePlanReason: j.restorePlanReason ?? null,
        verifiedCodecs: j.verifiedCodecs ?? [],
        createdAt: j.createdAt ?? null,
        completedAt: j.completedAt ?? null,
        expiresAt: j.expiresAt ?? null,
        processingTimeMs:
          j.createdAt && j.completedAt
            ? new Date(j.completedAt).getTime() - new Date(j.createdAt).getTime()
            : null,
      },
    });
  },

  async cancelJob(req: Request, res: Response) {
    const job = await ProcessingJob.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    const user = (req as any).user as { id?: string; _id?: string } | undefined;
    const uid = user?.id || user?._id;
    if (job.userId && uid && String(job.userId) !== String(uid)) {
      return res.status(403).json({ success: false, message: 'Not your job' });
    }

    const status = job.status;
    if (status === 'completed' || status === 'cancelled') {
      return res.json({ success: true, status, message: 'Already finished' });
    }

    let removed = 0;
    try {
      if (job.bullJobId) {
        const bj = await videoQueue.getJob(String(job.bullJobId));
        if (bj) {
          const state = String(await bj.getState());
          // 'prioritized' matters — jobs enqueued with a priority sit there on BullMQ v5+
          if (state === 'waiting' || state === 'delayed' || state === 'prioritized') {
            await bj.remove();
            removed = 1;
          }
        }
      }
      if (removed === 0) {
        removed = await removeQueuedBullJobs(String(job._id));
      }
    } catch (e: any) {
      console.warn('[cancel] queue remove', e?.message);
    }

    job.status = 'cancelled';
    job.error = 'Cancelled by user';
    job.progress = 0;
    await job.save();

    return res.json({
      success: true,
      status: 'cancelled',
      removedFromQueue: removed,
      message:
        status === 'queued' || status === 'pending'
          ? 'Removed from queue'
          : 'Marked cancelled (active encode may finish current step)',
    });
  },

  async retryJob(req: Request, res: Response) {
    const job = await ProcessingJob.findById(req.params.id);
    if (!job) {
      return res.status(404).json({ success: false, message: 'Job not found' });
    }

    const user = (req as any).user as { id?: string; _id?: string } | undefined;
    const uid = user?.id || user?._id;
    if (job.userId && uid && String(job.userId) !== String(uid)) {
      return res.status(403).json({ success: false, message: 'Not your job' });
    }

    if (job.status === 'completed') {
      return res.status(400).json({ success: false, message: 'Already completed' });
    }

    if (!job.compressedKey) {
      return res.status(400).json({
        success: false,
        message:
          'No compressed artifact — full re-upload required (failed before compress finished)',
      });
    }

    try {
      await removeQueuedBullJobs(String(job._id));
    } catch {
      /* ignore */
    }

    const promote = req.body?.promote === true || req.body?.promote === 'true';
    const priority = promote ? 1 : 8;
    const mediaKind = (job as any).mediaKind || 'video';
    const j = job as any;

    const deviceProfile = req.body?.deviceProfile || {
      vram: 4096,
      batteryLevel: 100,
      isLowPower: false,
    };

    // Reuse the stored scenario so the rebuilt decision matches the original run
    const scenario = normalizeScenarioContext({
      network: req.body?.network ?? j.network,
      device: req.body?.device ?? j.device,
      content: req.body?.content ?? j.content,
      platform: req.body?.platform ?? j.platform,
      deviceProfile,
      forceVp9: Boolean(j.forceVp9),
    });

    job.status = 'queued';
    job.progress = 35;
    job.error = undefined;
    await job.save();

    const bullJob = await videoQueue.add(
      'process',
      {
        jobId: String(job._id),
        originalFilename: job.originalFilename,
        originalSize: job.originalSize,
        userId: job.userId ? String(job.userId) : null,
        tier: job.tier || 'demo',
        preferredModel: req.body?.model,
        deviceProfile,
        resumeFrom: 'restore',
        compressedKey: job.compressedKey ?? undefined,
        compressedSize: job.compressedSize ?? undefined,
        codec: job.codec ?? undefined,
        skipCompress: true,
        mediaKind,
        forceVp9: Boolean(j.forceVp9),
        ...scenario,
      },
      { removeOnComplete: 100, removeOnFail: 50, priority }
    );

    job.bullJobId = String(bullJob.id);
    await job.save();

    return res.json({
      success: true,
      jobId: job._id,
      status: 'queued',
      resumeFrom: 'restore',
      mediaKind,
      priority,
      message: promote
        ? 'Restore retry queued at front'
        : 'Restore retry queued (after new uploads unless promoted)',
    });
  },
};