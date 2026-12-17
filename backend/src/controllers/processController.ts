import { Request, Response } from 'express';
import { ProcessingJob } from '../models/ProcessingJob';
import {
  videoQueue,
  removeQueuedBullJobs,
  normalizePlatform,
  normalizeDevice,
  normalizeNetwork,
  normalizeContent,
} from '../queue/videoQueue';
import { sanitizeFilename } from '../utils/sanitizer';
import type { UserTier } from '../config/tiers';
import { resolveMediaKind, type MediaKind } from '../config/mediaKinds';

const DEFAULT_DEVICE_PROFILE = { vram: 4, batteryLevel: 100, isLowPower: false };

function readDeviceProfile(req: Request): any {
  const raw = (req.body as any)?.deviceProfile;
  if (typeof raw === 'string') {
    try { return JSON.parse(raw); } catch { return { ...DEFAULT_DEVICE_PROFILE }; }
  }
  if (raw && typeof raw === 'object') return raw;
  return { ...DEFAULT_DEVICE_PROFILE };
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

    const deviceProfile = readDeviceProfile(req);
    if (req.body?.model) deviceProfile.preferredModel = String(req.body.model);

    const tier = ((user?.tier as UserTier) || 'demo') as UserTier;
    const userId = user?.id || user?._id || null;
    const forceVp9 = req.body?.forceVp9 === 'true' || req.body?.forceVp9 === true;

    // Absent platform ⇒ 'web' ⇒ compression only.
    const platform = normalizePlatform(req.body?.platform);
    const content = normalizeContent(req.body?.content);
    const device = normalizeDevice(req.body?.device, deviceProfile);
    const network = normalizeNetwork(req.body?.network, forceVp9);
    const restoreMethod = req.body?.restoreMethod
      ? String(req.body.restoreMethod)
      : undefined;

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
      platform,
      content: content ?? null,
      restoreMethod: restoreMethod ?? null,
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
        platform,
        content,
        device,
        network,
        restoreMethod,
      },
      { removeOnComplete: 100, removeOnFail: 50, priority: 5 }
    );

    await ProcessingJob.findByIdAndUpdate(job._id, { bullJobId: String(bullJob.id) });

    return res.json({
      success: true,
      jobId: job._id,
      status: 'queued',
      mediaKind,
      platform,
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

        // Surfaced so the UI can explain why nothing was restored.
        platform: j.platform ?? 'web',
        scenario: j.scenario ?? null,
        crf: j.crf ?? null,
        preset: j.preset ?? null,
        restoreMethod: j.restoreMethod ?? null,
        restorePlanReason: j.restorePlanReason ?? null,
        restoreSkippedReason: j.restoreSkippedReason ?? null,
        verifiedCodecs: j.verifiedCodecs ?? [],
        completedAt: j.completedAt ?? null,
        createdAt: j.createdAt ?? null,
        expiresAt: j.expiresAt ?? null,
        tier: j.tier ?? null,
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
          if (state === 'waiting' || state === 'delayed' || state === 'prioritized') {
            await bj.remove();
            removed = 1;
          }
        }
      }
      if (removed === 0) removed = await removeQueuedBullJobs(String(job._id));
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
        message: 'No compressed artifact — full re-upload required (failed before compress finished)',
      });
    }

    try { await removeQueuedBullJobs(String(job._id)); } catch { /* ignore */ }

    const promote = req.body?.promote === true || req.body?.promote === 'true';
    const priority = promote ? 1 : 8;
    const j = job as any;
    const mediaKind = j.mediaKind || 'video';
    const deviceProfile = req.body?.deviceProfile || { ...DEFAULT_DEVICE_PROFILE };

    // Carry the original surface forward — a web retry must stay compress-only.
    const platform = normalizePlatform(req.body?.platform ?? j.platform);
    const content = normalizeContent(req.body?.content ?? j.content);
    const device = normalizeDevice(req.body?.device, deviceProfile);
    const network = normalizeNetwork(req.body?.network, Boolean(j.forceVp9));
    const restoreMethod = req.body?.restoreMethod
      ? String(req.body.restoreMethod)
      : j.restoreMethod ?? undefined;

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
        platform,
        content,
        device,
        network,
        restoreMethod,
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
      platform,
      priority,
      message: promote
        ? 'Restore retry queued at front'
        : 'Restore retry queued (after new uploads unless promoted)',
    });
  },
};