import { Worker } from 'bullmq';
import IORedis from 'ioredis';
import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { ProcessingJob, findJobLean } from '../models/ProcessingJob';
import { compressionService } from '../services/compressionService';
import { restorationService, planRestoration } from '../services/restorationService';
import { imageCompressionService } from '../services/imageCompressionService';
import { imageRestorationService } from '../services/imageRestorationService';
import { routingService } from '../services/routingService';
import { r2Service } from '../services/r2Service';
import { savingsService } from '../services/savingsService';
import { qualityMetricsService } from '../services/qualityMetricsService';
import { energyService } from '../services/energyService';
import { COMPRESSION_ONLY, UPLOAD_TEMP_DIR } from '../config/constants';
import { MEDIA_KINDS } from '../config/mediaKinds';
import { PROGRESSIVE_OFFERINGS, modelAllowed, type UserTier } from '../config/tiers';
import { type Priority, isRoyaltyFreeVideo, isRoyaltyFreeAudio, vmafSubsample } from '../core/policy';
import {
  normalizePlatform, normalizeDevice, normalizeNetwork, normalizeContent,
  type VideoJobData, type Platform,
} from '../queue/videoQueue';

const connection = new IORedis(process.env.REDIS_URL || 'redis://127.0.0.1:6379', {
  maxRetriesPerRequest: null,
});

const STAGE_EXPIRY_HOURS = 9;
const sizeOf = (p: string) => { try { return fs.statSync(p).size; } catch { return 0; } };
const unlink = (p?: string) => { try { if (p && fs.existsSync(p)) fs.unlinkSync(p); } catch { /* ignore */ } };

function expiryFor(tier: UserTier): number {
  const h = PROGRESSIVE_OFFERINGS[tier]?.expiryHours;
  if (h === 0) return 0;
  return typeof h === 'number' && h > 0 ? h : 24;
}
function calcSavings(a: number, b: number): number {
  if (savingsService.calculate) return savingsService.calculate(a, b);
  return a > 0 ? Math.max(0, Math.round((1 - b / a) * 1000) / 10) : 0;
}

function probeCodecs(file: string): Promise<string[]> {
  return new Promise((resolve) => {
    const p = spawn('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_name', '-of', 'json', file]);
    let out = '';
    const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* ignore */ } resolve([]); }, 15_000);
    p.stdout.on('data', (d) => (out += d.toString()));
    p.on('close', () => {
      clearTimeout(t);
      try { resolve((JSON.parse(out)?.streams ?? []).map((s: any) => String(s.codec_name)).filter(Boolean)); }
      catch { resolve([]); }
    });
    p.on('error', () => { clearTimeout(t); resolve([]); });
  });
}

const STILL_OK = new Set(['png', 'mjpeg', 'webp', 'avif', 'gif', 'bmp']);

async function assertRoyaltyFree(file: string, allowOriginal: boolean): Promise<string[]> {
  const codecs = await probeCodecs(file);
  if (!codecs.length) return [];
  const bad = codecs.filter((c) => !isRoyaltyFreeVideo(c) && !isRoyaltyFreeAudio(c) && !STILL_OK.has(c));
  if (!bad.length) return codecs;
  if (allowOriginal) {
    console.warn(`[worker] original passthrough carries ${bad.join(',')} — user content`);
    return codecs;
  }
  throw new Error(`Blocked non-royalty-free codec in produced output: ${bad.join(', ')}`);
}

function probeDuration(file: string): Promise<number> {
  return new Promise((resolve) => {
    const p = spawn('ffprobe', ['-v', 'error', '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1', file]);
    let out = '';
    const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* ignore */ } resolve(0); }, 10_000);
    p.stdout.on('data', (d) => (out += d.toString()));
    p.on('close', () => { clearTimeout(t); const n = Number(out.trim()); resolve(Number.isFinite(n) ? n : 0); });
    p.on('error', () => { clearTimeout(t); resolve(0); });
  });
}

export const videoWorker = new Worker<VideoJobData>(
  'video-process',
  async (job) => {
    const d = job.data as any;
    const {
      jobId, filePath, originalSize, userId, tier: tierRaw, preferredModel,
      deviceProfile, skipCompress, compressedSize: clientSize, codec: clientCodec,
      r2Key, resumeFrom, compressedKey: dataKey, mediaKind: dataKind, forceVp9,
      priority: priorityRaw, restoreMethod,
    } = d;

    const existing = await findJobLean(jobId);
    if (!existing || existing.status === 'cancelled') {
      if (r2Key) { try { await r2Service.deleteObject(r2Key); } catch { /* ignore */ } }
      return;
    }

    const tier = (tierRaw as UserTier) || 'demo';
    const offering = PROGRESSIVE_OFFERINGS[tier] || PROGRESSIVE_OFFERINGS.demo;
    const tierExpiry = expiryFor(tier);
    const priority: Priority = (priorityRaw as Priority) || (tier === 'demo' ? 'speed' : 'balanced');
    const mediaKind = dataKind || existing.mediaKind || 'video';
    const kindCfg = MEDIA_KINDS[mediaKind as keyof typeof MEDIA_KINDS];
    if (kindCfg && !kindCfg.enabled) throw new Error(`Media kind "${mediaKind}" is not enabled`);

    const platform: Platform = normalizePlatform(d.platform ?? existing.platform);
    const content = normalizeContent(d.content ?? existing.content);
    const device = normalizeDevice(d.device, deviceProfile);
    const network = normalizeNetwork(d.network, Boolean(forceVp9));

    const meter = await energyService.start();

    let originalPath = filePath || '';
    let processedPath = '';
    let compressedPath = '';
    let didRestore = false;
    let restoreMode: 'none' | 'full' = 'none';
    let codec = '';
    let codecKind: string | null = null;
    let encoder: string | null = null;
    let hardware = false;
    let encoderNotes: string[] = [];
    let scenario: number | null = null;
    let crf: number | null = null;
    let preset: number | null = null;
    let restoreInfo: { method: string; engine: string; exact: boolean; notes: string[] } | null = null;
    let restorePlanReason: string | null = null;
    let quality = await qualityMetricsService.runVMAF('', '').catch(() => null) as any;
    quality = { vmaf: null, vmafScore: null, harmonicMean: null, min: null, max: null,
      model: null, subsample: null, frames: null, measured: false, reason: 'not run', durationMs: 0 };
    let qualityGate: string | null = null;
    let verifiedCodecs: string[] = [];

    const temps: string[] = [];
    if (originalPath) temps.push(originalPath);
    const failKeys: string[] = [];
    if (r2Key) failKeys.push(r2Key);
    let persistedKey: string | null = dataKey || existing.compressedKey || null;

    try {
      /* ── IMAGE ── */
      if (kindCfg?.processor === 'image') {
        if (!filePath || !fs.existsSync(filePath)) throw new Error('Missing input for image compress');
        await ProcessingJob.findByIdAndUpdate(jobId, { status: 'compressing', progress: 15 });
        const c = await imageCompressionService.compress(filePath, { maxWidth: tier === 'demo' ? 1600 : 2560 });
        temps.push(c.outputPath);
        processedPath = c.outputPath;
        codec = c.codec || 'avif';

        const user = userId ? { id: userId, tier, preferredModel } : preferredModel ? { preferredModel } : null;
        const decision = await routingService.decide({ originalSize, size: c.compressedSize }, deviceProfile, user);
        let modelUsed = COMPRESSION_ONLY;
        let skipped: string | null = platform === 'web' ? 'web-compress-only' : null;

        if (platform !== 'web' && decision.model && modelAllowed(tier, decision.model)
            && c.compressedSize < originalSize * 0.98) {
          try {
            await ProcessingJob.findByIdAndUpdate(jobId, { status: 'restoring', progress: 55 });
            const enhanced = await imageRestorationService.enhance(c.outputPath, decision.model,
              { maxWidth: tier === 'demo' ? 1280 : 2048 });
            temps.push(enhanced);
            const again = await imageCompressionService.compress(enhanced, { maxWidth: tier === 'demo' ? 1600 : 2560 });
            temps.push(again.outputPath);
            if (again.compressedSize > 0 && again.compressedSize <= originalSize) {
              processedPath = again.outputPath;
              modelUsed = decision.model;
              didRestore = true; restoreMode = 'full'; skipped = null;
            }
          } catch (e: any) { skipped = e?.message || 'image enhance skipped'; }
        }

        const finalSize = sizeOf(processedPath);
        const expiry = tierExpiry > 0 ? tierExpiry : 24;
        verifiedCodecs = await assertRoyaltyFree(processedPath, processedPath === originalPath);
        await ProcessingJob.findByIdAndUpdate(jobId, { status: 'uploading', progress: 80 });
        const up = await r2Service.uploadWithKey(processedPath, { prefix: 'processed/', expiryHours: expiry });
        const energy = await meter.stop(0, Math.max(0, originalSize - finalSize));

        await ProcessingJob.findByIdAndUpdate(jobId, {
          mediaKind: 'image', compressedSize: finalSize, finalUrl: up.url, modelUsed, codec,
          route: decision.route, savingsPercent: calcSavings(originalSize, finalSize),
          status: 'completed', progress: 100, completedAt: new Date(),
          expiresAt: new Date(Date.now() + expiry * 3600_000),
          restored: didRestore, restoreMode, restoreSkippedReason: skipped,
          platform, energy, verifiedCodecs, previewFrameUrls: [], previewClipUrl: null, error: null,
        });
        for (const t of temps) unlink(t);
        if (r2Key) { try { await r2Service.deleteObject(r2Key); } catch { /* ignore */ } }
        return;
      }

      /* ── VIDEO ── */
      let compressedSize = 0;
      let decision: ReturnType<typeof compressionService.decideCompression>;
      const canResume = (resumeFrom === 'restore' || skipCompress) && Boolean(persistedKey);

      const rebuild = () => compressionService.decideCompression({
        network, device,
        sizeMB: originalSize / (1024 * 1024),
        content: content ?? compressionService.detectContentFromPath(compressedPath || originalPath),
        isDemo: tier === 'demo',
        platform,
      });

      if (canResume && persistedKey) {
        if (!(await r2Service.exists(persistedKey))) throw new Error('Compressed checkpoint expired — full re-upload required');
        await ProcessingJob.findByIdAndUpdate(jobId, { status: 'restoring', progress: 40, error: null });
        fs.mkdirSync(UPLOAD_TEMP_DIR, { recursive: true });
        compressedPath = path.join(UPLOAD_TEMP_DIR, `${jobId}_resume${path.extname(persistedKey) || '.mp4'}`);
        await r2Service.downloadToLocal(persistedKey, compressedPath);
        temps.push(compressedPath);
        processedPath = compressedPath;
        codec = clientCodec || existing.codec || 'libsvtav1';
        encoder = existing.encoder || null;
        hardware = Boolean(existing.hardwareEncoder);
        compressedSize = clientSize || existing.compressedSize || sizeOf(compressedPath);
        decision = rebuild();
      } else if (skipCompress && filePath) {
        await ProcessingJob.findByIdAndUpdate(jobId, { status: 'routing', progress: 35 });
        compressedPath = filePath; processedPath = filePath;
        codec = clientCodec || 'libvpx-vp9';
        compressedSize = clientSize ?? sizeOf(filePath);
        decision = rebuild();
      } else {
        if (!filePath || !fs.existsSync(filePath)) throw new Error('Missing input for compress');
        await ProcessingJob.findByIdAndUpdate(jobId, { status: 'compressing', progress: 15 });
        const r = await compressionService.compress(filePath, {
          tier, priority, forceVp9: Boolean(forceVp9) || tier === 'demo',
          platform, network, device, content,
        });
        compressedPath = r.outputPath; processedPath = r.outputPath;
        codec = r.codec; codecKind = r.codecKind; encoder = r.encoder;
        hardware = r.hardware; encoderNotes = r.encoderNotes;
        compressedSize = r.compressedSize;
        decision = r.decision;
        scenario = r.scenario; crf = r.decision.crf; preset = r.decision.preset;
        if (compressedPath !== filePath) temps.push(compressedPath);

        try {
          const up = await r2Service.uploadWithKey(compressedPath, { prefix: 'compressed/', expiryHours: STAGE_EXPIRY_HOURS });
          persistedKey = up.key;
          await ProcessingJob.findByIdAndUpdate(jobId, {
            status: 'compressed', progress: 35, compressedSize, codec, codecKind,
            encoder, hardwareEncoder: hardware, encoderNotes, compressedKey: up.key,
            priority, platform, scenario, crf, preset,
          });
        } catch (e: any) {
          console.warn('[worker] checkpoint upload', e?.message);
          await ProcessingJob.findByIdAndUpdate(jobId, {
            status: 'routing', progress: 35, compressedSize, codec, platform, scenario, crf, preset,
          });
        }
      }

      const mid = await findJobLean(jobId);
      if (mid?.status === 'cancelled') {
        for (const t of temps) unlink(t);
        await r2Service.deleteMany(failKeys);
        meter.cancel();
        return;
      }

      const user = userId ? { id: userId, tier, preferredModel } : preferredModel ? { preferredModel } : null;
      const routeInfo = await routingService.decide({ originalSize, size: compressedSize }, deviceProfile, user);
      const savingsForGate = calcSavings(originalSize, compressedSize);

      const plan = planRestoration(decision, savingsForGate, platform, content ?? 'video', restoreMethod);
      restorePlanReason = plan.reason;

      let model: string | null = plan.shouldRestore ? String(plan.model) : null;
      const isShaderId = model ? ['fsr', 'ewa-jinc', 'ewa-robidoux', 'easu', 'rcas'].includes(model) : false;
      if (model && model !== 'none' && !isShaderId && !modelAllowed(tier, model)) {
        model = offering.defaultModel;
      }
      if (!model || model === 'none') model = null;
      if (model && !isShaderId && !modelAllowed(tier, model)) model = null;

      let modelUsed = COMPRESSION_ONLY;
      let skipped: string | null = model ? null : plan.reason || routeInfo.reason || null;

      if (model) {
        await ProcessingJob.findByIdAndUpdate(jobId, { status: 'restoring', progress: 55 });
        try {
          const res = await restorationService.restore(compressedPath, model, {
            maxWidth: offering.maxWidth,
            method: restoreMethod || model,
            priority, tier,
            savingsPercent: savingsForGate,
          });
          const full = res.outputPath;
          if (full !== compressedPath) temps.push(full);
          const fullSize = sizeOf(full);
          restoreInfo = { method: res.method, engine: res.engine, exact: res.exact, notes: res.notes };

          const srcDur = await probeDuration(compressedPath);
          const outDur = await probeDuration(full);
          const durationOk = srcDur <= 0 || outDur <= 0 || outDur >= srcDur * 0.9;

          if (!durationOk) {
            skipped = `Restore shortened the clip (${outDur.toFixed(1)}s vs ${srcDur.toFixed(1)}s) — kept compressed`;
            if (full !== compressedPath) unlink(full);
            processedPath = compressedPath;
          } else if (fullSize > 0 && fullSize <= originalSize) {
            if (originalPath && fs.existsSync(originalPath)) {
              quality = await qualityMetricsService.runVMAF(originalPath, full,
                { tier, subsample: vmafSubsample(tier) });
              const gate = qualityMetricsService.qualityGate(quality, tier);
              qualityGate = gate.reason;
              if (!gate.pass) {
                unlink(full);
                processedPath = compressedPath;
                skipped = gate.reason;
              } else {
                processedPath = full; modelUsed = res.method;
                didRestore = true; restoreMode = 'full'; skipped = null;
              }
            } else {
              processedPath = full; modelUsed = res.method;
              didRestore = true; restoreMode = 'full'; skipped = null;
              qualityGate = 'VMAF skipped — reference unavailable';
            }
          } else {
            skipped = `Restore ${fullSize}B > original ${originalSize}B — kept compressed`;
            if (full !== compressedPath) unlink(full);
            processedPath = compressedPath;
          }
        } catch (e: any) {
          skipped = e?.message || 'Restore failed — kept compressed';
          console.warn('[worker] restore failed:', skipped);
          processedPath = compressedPath;
        }
      }

      let finalSize = sizeOf(processedPath);
      if (offering.enforceSizeGate && finalSize > originalSize) {
        const cSize = sizeOf(compressedPath);
        if (cSize > 0 && cSize <= originalSize) {
          processedPath = compressedPath; finalSize = cSize;
          modelUsed = COMPRESSION_ONLY; didRestore = false; restoreMode = 'none';
          skipped = `${skipped ?? ''} | size gate: kept compressed`.trim();
        } else {
          processedPath = originalPath; finalSize = originalSize;
          modelUsed = 'original'; didRestore = false; restoreMode = 'none';
          skipped = 'Size gate: re-encode grew the file — original returned';
        }
      }

      verifiedCodecs = await assertRoyaltyFree(processedPath, processedPath === originalPath);

      if (!quality?.measured && originalPath && fs.existsSync(originalPath) && processedPath !== originalPath) {
        quality = await qualityMetricsService.runVMAF(originalPath, processedPath,
          { tier, subsample: vmafSubsample(tier) });
      }

      await ProcessingJob.findByIdAndUpdate(jobId, { status: 'uploading', progress: 80 });
      const expiry = tierExpiry > 0 ? tierExpiry : 24;
      const up = await r2Service.uploadWithKey(processedPath, { prefix: 'processed/', expiryHours: expiry > 0 ? expiry : 168 });
      failKeys.push(up.key);

      const saved = Math.max(0, originalSize - finalSize);
      const seconds = await probeDuration(processedPath);
      const energy = await meter.stop(seconds, saved);
      const savingsPercent = calcSavings(originalSize, finalSize);

      console.log(
        `[worker] done job=${jobId} platform=${platform} enc=${encoder ?? codec} hw=${hardware} ` +
        `saved=${savingsPercent}% J=${energy.joules}(${energy.source}) ` +
        `VMAF=${quality?.measured ? quality.vmaf : 'n/a'} mode=${restoreMode}`
      );

      const latest = await findJobLean(jobId);
      if (latest?.status === 'cancelled') {
        for (const t of temps) unlink(t);
        await r2Service.deleteMany(failKeys);
        return;
      }

      await ProcessingJob.findByIdAndUpdate(jobId, {
        mediaKind: 'video', compressedSize: finalSize, compressedKey: persistedKey,
        finalUrl: up.url, modelUsed, route: routeInfo.route, savingsPercent,
        codec, codecKind, encoder, hardwareEncoder: hardware, encoderNotes,
        restoreMethod: restoreInfo?.method ?? restoreMethod ?? null,
        restoreEngine: restoreInfo?.engine ?? null,
        restoreExact: restoreInfo?.exact ?? false,
        restoreNotes: restoreInfo?.notes ?? [],
        restorePlanReason, quality, qualityGate,
        vmafScore: quality?.measured ? quality.vmaf : null,
        energy, scenario, crf, preset, priority, platform,
        status: 'completed', progress: 100, completedAt: new Date(),
        expiresAt: expiry > 0 ? new Date(Date.now() + expiry * 3600_000) : null,
        restored: didRestore, restoreMode, restoreSkippedReason: skipped,
        verifiedCodecs, previewFrameUrls: [], previewClipUrl: null, error: null,
      });

      for (const t of temps) unlink(t);
      if (r2Key) { try { await r2Service.deleteObject(r2Key); } catch { /* ignore */ } }
    } catch (error: any) {
      meter.cancel();
      console.error('[worker]', error);
      const latest = await findJobLean(jobId);
      if (latest?.status !== 'cancelled') {
        await ProcessingJob.findByIdAndUpdate(jobId, {
          status: 'failed', error: error?.message || 'Processing failed',
          ...(persistedKey ? { compressedKey: persistedKey } : {}),
        });
      }
      for (const t of temps) unlink(t);
      try { await r2Service.deleteMany(failKeys.filter((k) => k && k !== persistedKey)); } catch { /* ignore */ }
      throw error;
    }
  },
  { connection, concurrency: 1 }
);

videoWorker.on('failed', (job, err) => {
  console.error(`[worker] job ${job?.id} failed:`, err.message);
});