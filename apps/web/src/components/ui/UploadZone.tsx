//web 

'use client';

import { useCallback, useRef, useState } from 'react';
import { resilientFetch } from '@/lib/resilientFetch';
import ProcessingTicker from '@/components/ui/ProcessingTicker';
import {
  prepareWebJob,
  slowConnectionMessage,
  type UserTier,
  type WebJobPayload,
} from '@/lib/webUpload';

export type ProcessJobResult = {
  url: string;
  savingsPercent?: number;
  modelUsed?: string;
  didRestore?: boolean;
  restored?: boolean;
  shouldRestore?: boolean;
  restoreSkippedReason?: string | null;
  reason?: string;
  originalSize?: number;
  finalSize?: number;
  compressedSize?: number;
  codec?: string;
  tier?: string;
  isDemo?: boolean;
  vmafScore?: number | null;
  expiryHours?: number;
  stages?: string[];
  mediaKind?: string;
  previewFrames?: string[];
  // scenario + savings card
  scenario?: number | null;
  crf?: number | null;
  preset?: number | null;
  platform?: string | null;
  restoreMode?: string | null;
  createdAt?: string | null;
  completedAt?: string | null;
  expiresAt?: string | null;
  processingTimeMs?: number | null;
};

type Props = {
  onUploadComplete: (job: ProcessJobResult) => void;
  deviceProfile?: any;
  isLoggedIn?: boolean;
  tier?: string;
  selectedModel?: string;
};

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_BACKEND_URL ||
  'http://localhost:4000'
)
  .trim()
  .replace(/\/$/, '')
  .replace(/\s+/g, '');

const LARGE_UPLOAD_BYTES = 200 * 1024 * 1024;
const ACTIVE_JOB_KEY = 'reaganxs_active_job';

const ACCEPT =
  'video/*,image/png,image/jpeg,image/jpg,image/webp,image/avif,image/gif,.png,.jpg,.jpeg,.webp,.avif,.gif,.mp4,.mov,.webm,.mkv,.avi';

function detectMediaKind(file: File): 'video' | 'image' {
  if (file.type.startsWith('image/')) return 'image';
  const n = file.name.toLowerCase();
  if (/\.(png|jpe?g|webp|avif|gif|tiff?|bmp)$/.test(n)) return 'image';
  return 'video';
}

export default function UploadZone({
  onUploadComplete,
  deviceProfile,
  isLoggedIn = false,
  tier = 'demo',
  selectedModel,
}: Props) {
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [speedNotice, setSpeedNotice] = useState<string | null>(null);
  const [isScreenRecording, setIsScreenRecording] = useState(false);

  const abortRef = useRef<AbortController | XMLHttpRequest | null>(null);
  const cancelledRef = useRef(false);

  const authHeaders = useCallback((): Record<string, string> => {
    const token =
      typeof window !== 'undefined' ? localStorage.getItem('token') : null;
    const h: Record<string, string> = {};
    if (token) h.Authorization = `Bearer ${token}`;
    return h;
  }, []);

  const clearActiveJob = useCallback(() => {
    try {
      sessionStorage.removeItem(ACTIVE_JOB_KEY);
    } catch {
      /* ignore */
    }
    setActiveJobId(null);
  }, []);

  const rememberJob = useCallback((jobId: string) => {
    setActiveJobId(jobId);
    try {
      sessionStorage.setItem(ACTIVE_JOB_KEY, jobId);
    } catch {
      /* ignore */
    }
  }, []);

  const cancelJob = useCallback(async () => {
    cancelledRef.current = true;
    const id = activeJobId;

    if (id) {
      try {
        await fetch(`${API_BASE}/api/process/${id}/cancel`, {
          method: 'POST',
          headers: authHeaders(),
        });
      } catch {
        /* ignore */
      }
    }

    try {
      if (abortRef.current instanceof AbortController) {
        abortRef.current.abort();
      } else if (abortRef.current && 'abort' in abortRef.current) {
        (abortRef.current as XMLHttpRequest).abort();
      }
    } catch {
      /* ignore */
    }

    clearActiveJob();
    setUploading(false);
    setProgress(0);
    setStatus('');
    setError(null);
    setSpeedNotice(null);
    abortRef.current = null;
  }, [activeJobId, authHeaders, clearActiveJob]);

  const pollUntilDone = useCallback(
    async (jobId: string, file: File): Promise<void> => {
      rememberJob(jobId);

      const poll = async (): Promise<void> => {
        if (cancelledRef.current) throw new Error('Cancelled');

        const r = await fetch(`${API_BASE}/api/process/${jobId}`);
        if (r.status === 429) {
          setStatus('Checking status…');
          await new Promise((res) => setTimeout(res, 5000));
          return poll();
        }

        const d = await r.json().catch(() => ({} as any));
        if (!r.ok || !d.job) {
          if (r.status >= 500) {
            await new Promise((res) => setTimeout(res, 4000));
            return poll();
          }
          throw new Error(d.message || 'Status check failed');
        }

        const j = d.job;
        setProgress(Math.min(99, Math.max(10, j.progress || 10)));
        setStatus(j.status || 'Processing…');

        if (j.status === 'completed') {
          setProgress(100);
          setStatus('Done');
          clearActiveJob();
          onUploadComplete({
            url: j.finalUrl,
            savingsPercent: j.savingsPercent ?? 0,
            modelUsed: j.modelUsed,
            didRestore: Boolean(j.didRestore ?? j.restored),
            restored: Boolean(j.restored ?? j.didRestore),
            originalSize: j.originalSize ?? file.size,
            finalSize: j.finalSize,
            codec: j.codec,
            tier,
            isDemo: !isLoggedIn,
            vmafScore: j.vmafScore,
            mediaKind: j.mediaKind,
            previewFrames: j.previewFrames || j.previewFrameUrls || [],
            restoreSkippedReason: j.restoreSkippedReason ?? null,
            scenario: j.scenario ?? null,
            crf: j.crf ?? null,
            preset: j.preset ?? null,
            platform: j.platform ?? null,
            restoreMode: j.restoreMode ?? null,
            createdAt: j.createdAt ?? null,
            completedAt: j.completedAt ?? null,
            expiresAt: j.expiresAt ?? null,
            processingTimeMs: j.processingTimeMs ?? null,
          });
          return;
        }

        if (j.status === 'failed') {
          clearActiveJob();
          throw new Error(j.error || 'Processing failed');
        }
        if (j.status === 'cancelled') {
          clearActiveJob();
          throw new Error('Cancelled');
        }

        await new Promise((res) => setTimeout(res, 4000));
        return poll();
      };

      await poll();
    },
    [onUploadComplete, tier, isLoggedIn, rememberJob, clearActiveJob]
  );

  const uploadClassic = useCallback(
    async (file: File, payload: WebJobPayload) => {
      setStatus('Uploading…');
      setProgress(5);

      const ac = new AbortController();
      abortRef.current = ac;

      const kind = detectMediaKind(file);
      const form = new FormData();
      form.append('video', file);
      form.append('mediaKind', kind);
      if (deviceProfile) {
        form.append('deviceProfile', JSON.stringify(deviceProfile));
      }
      if (selectedModel) form.append('model', selectedModel);

      // ---- scenario payload ----
      form.append('tier', payload.tier);
      form.append('forceVp9', String(payload.forceVp9));
      form.append('network', payload.network);
      form.append('device', payload.device);
      form.append('content', payload.content);
      form.append('platform', payload.platform);

      const res = await resilientFetch(`${API_BASE}/api/process`, {
        method: 'POST',
        headers: authHeaders(),
        body: form,
        signal: ac.signal,
        retries: 1,
        baseDelayMs: 2000,
        maxDelayMs: 4000,
        onRetry: () => setStatus('Upload interrupted — retrying once…'),
      });

      const data = await res.json().catch(() => ({} as any));
      if (!res.ok || data.success === false) {
        throw new Error(data.message || `Upload failed (${res.status})`);
      }

      setStatus('queued');
      setProgress(20);
      await pollUntilDone(String(data.jobId), file);
    },
    [authHeaders, deviceProfile, selectedModel, pollUntilDone]
  );

  const uploadLargeViaR2 = useCallback(
    async (file: File, payload: WebJobPayload) => {
      setStatus('Large file — preparing direct upload…');
      setProgress(3);

      const kind = detectMediaKind(file);
      const headers = { ...authHeaders(), 'Content-Type': 'application/json' };

      const presignRes = await fetch(`${API_BASE}/api/upload/presign`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type || 'application/octet-stream',
        }),
      });

      const presignData = await presignRes.json().catch(() => ({} as any));
      if (!presignRes.ok || !presignData.uploadUrl) {
        throw new Error(
          presignData.message ||
            'Direct upload not available. Try a smaller file or check API routes.'
        );
      }

      const { uploadUrl, key } = presignData;

      setStatus('Uploading directly to storage…');
      setProgress(5);

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        abortRef.current = xhr;
        xhr.open('PUT', uploadUrl);
        xhr.setRequestHeader(
          'Content-Type',
          file.type || 'application/octet-stream'
        );

        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) {
            const pct = Math.round((e.loaded / e.total) * 100);
            setProgress(5 + Math.round((e.loaded / e.total) * 50));
            setStatus(`Uploading… ${pct}%`);
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Storage upload failed (${xhr.status})`));
        };
        xhr.onerror = () =>
          reject(
            new Error('Network error during direct upload (check R2 CORS for your site origin)')
          );
        xhr.onabort = () => reject(new Error('Upload cancelled'));
        xhr.send(file);
      });

      setStatus('Starting processing…');
      setProgress(58);

      const completeRes = await fetch(`${API_BASE}/api/upload/complete`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          key,
          originalFilename: file.name,
          originalSize: file.size,
          mimeType: file.type,
          mediaKind: kind,
          skipCompress: false,
          model: selectedModel,
          deviceProfile,
          // ---- scenario payload ----
          tier: payload.tier,
          forceVp9: payload.forceVp9,
          network: payload.network,
          device: payload.device,
          content: payload.content,
          platform: payload.platform,
        }),
      });

      const completeData = await completeRes.json().catch(() => ({} as any));
      if (!completeRes.ok || !completeData.success) {
        throw new Error(
          completeData.message || 'Failed to start processing after upload'
        );
      }

      setStatus('queued');
      setProgress(65);
      await pollUntilDone(String(completeData.jobId), file);
    },
    [authHeaders, deviceProfile, selectedModel, pollUntilDone]
  );

  const upload = useCallback(
    async (file: File) => {
      setError(null);
      setSpeedNotice(null);
      setUploading(true);
      setProgress(1);
      cancelledRef.current = false;

      try {
        const payload = await prepareWebJob(tier as UserTier, {}, {
          file,
          content: isScreenRecording ? 'screen' : undefined,
        });

        if (payload.forceVp9 && tier === 'free') {
          setSpeedNotice(slowConnectionMessage());
        }

        if (file.size >= LARGE_UPLOAD_BYTES) {
          await uploadLargeViaR2(file, payload);
        } else {
          await uploadClassic(file, payload);
        }
      } catch (err: any) {
        if (
          err?.name === 'AbortError' ||
          err?.message === 'Cancelled' ||
          err?.message === 'Upload cancelled'
        ) {
          setError(null);
        } else {
          console.error(err);
          setError(err?.message || 'Processing failed');
        }
      } finally {
        setUploading(false);
        abortRef.current = null;
      }
    },
    [uploadClassic, uploadLargeViaR2, tier, isScreenRecording]
  );

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const f = e.dataTransfer.files?.[0];
    if (f) upload(f);
  };

  const showCancel =
    uploading &&
    (status === 'queued' ||
      status === 'pending' ||
      status === 'Queued…' ||
      status.toLowerCase().includes('queue'));

  return (
    <div className="space-y-4">
      {speedNotice && (
        <div className="text-sm text-amber-200 bg-amber-900/40 border border-amber-600/40 rounded-2xl p-4">
          {speedNotice}
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`rounded-3xl border-2 border-dashed p-10 text-center transition ${
          dragging
            ? 'border-[#f97316] bg-[#f97316]/10'
            : 'border-white/15 bg-white/5 hover:border-[#c084fc]/40'
        }`}
      >
        <p className="text-lg font-medium text-white mb-2">
          Drop a video or image here
        </p>
        <p className="text-sm text-white/50 mb-4">
          Video · PNG · JPEG · WebP · AVIF · compress first, restore selectively
        </p>

        <label className="flex items-center justify-center gap-2 mb-6 text-xs text-white/60 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isScreenRecording}
            disabled={uploading}
            onChange={(e) => setIsScreenRecording(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-white/20 bg-white/5 accent-[#c084fc]"
          />
          Screen recording / screencast
          <span className="text-white/30">(text-sharp encode, no restoration)</span>
        </label>

        <label className="inline-flex cursor-pointer px-6 py-3 rounded-2xl font-semibold text-black bg-gradient-to-r from-[#f97316] to-[#c084fc]">
          {uploading ? 'Processing…' : 'Choose file'}
          <input
            type="file"
            accept={ACCEPT}
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) upload(f);
            }}
          />
        </label>

        {uploading && (
          <div className="mt-6 space-y-3">
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#f97316] to-[#c084fc] transition-all"
                style={{ width: `${progress}%` }}
              />
            </div>
            {status && <p className="text-xs text-white/50">{status}</p>}
            <ProcessingTicker />
            {showCancel && (
              <button
                type="button"
                onClick={cancelJob}
                className="px-4 py-2 rounded-xl text-sm border border-red-500/40 text-red-300 hover:bg-red-900/30 transition"
              >
                Cancel (remove from queue)
              </button>
            )}
          </div>
        )}
      </div>

      {error && (
        <div className="text-sm text-red-300 bg-red-900/30 border border-red-700/40 rounded-2xl p-4">
          {error}
        </div>
      )}

      <p className="text-[11px] text-white/30 text-center">
        Restorative Encoder Applying Generative AI for Near-Lossless Sequences
        (REAGANXS)
      </p>
    </div>
  );
}