//desktop PWA

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { restoreImage } from '@/lib/restore';
import { processVideo } from '@/lib/api';

type ModelOption = 'real-web-photo-rgt-s' | 'bhi' | 'dat2';

export default function DesktopPWAPage() {
  const router = useRouter();
  const [isStandalone, setIsStandalone] = useState<boolean | null>(null);
  const [isPremium, setIsPremium] = useState(false);
  const [checking, setChecking] = useState(true);
  const [selectedModel, setSelectedModel] = useState<ModelOption>('real-web-photo-rgt-s');
  const [file, setFile] = useState<File | null>(null);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as any).standalone === true;

    setIsStandalone(standalone);

    if (!standalone) {
      router.replace('/process');
      return;
    }

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);

    const checkPremium = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token) {
          setIsPremium(false);
          return;
        }
        const res = await fetch('/api/auth/me', {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        const tier = data?.user?.tier;
        setIsPremium(tier === 'premium' || tier === 'desktop');
      } catch {
        setIsPremium(false);
      } finally {
        setChecking(false);
      }
    };
    checkPremium();

    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, [router]);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    setDeferredPrompt(null);
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setFile(f);
  };

  const handleProcess = async () => {
    if (!file || !isPremium) return;
    setProcessing(true);
    setResult(null);

    try {
      const isImage = file.type.startsWith('image/');
      const useOnDevice = isImage && selectedModel !== 'real-web-photo-rgt-s';

      if (useOnDevice) {
        const restored = await restoreImage(file, selectedModel as any);
        setResult(URL.createObjectURL(restored));
      } else {
        const job = await processVideo(file, { forceVp9: false });
        setResult(job.downloadUrl || job.url);
      }
    } catch (err) {
      console.error(err);
      alert('Processing failed');
    } finally {
      setProcessing(false);
    }
  };

  if (isStandalone === null || checking) {
    return (
      <div className="min-h-screen bg-[#1c140f] text-white flex items-center justify-center">
        <p className="text-white/50">Loading Desktop…</p>
      </div>
    );
  }

  if (!isStandalone) return null;

  return (
    <div className="min-h-screen bg-[#1c140f] text-white p-6">
      <header className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">
            Reagan<span className="text-[#c084fc]">XS</span> Desktop
          </h1>
          <p className="text-sm text-white/40">Standalone PWA</p>
        </div>
        <span className="rounded-full bg-emerald-900/50 px-3 py-1 text-xs">
          {isPremium ? 'PREMIUM' : 'FREE'}
        </span>
      </header>

      {deferredPrompt && (
        <button
          onClick={handleInstall}
          className="mb-6 w-full rounded-2xl border border-white/20 py-2.5 text-sm hover:bg-white/5"
        >
          Install as Desktop App
        </button>
      )}

      {!isPremium ? (
        <div className="rounded-2xl border border-amber-800/50 bg-amber-950/30 p-6 text-center">
          <p className="mb-4 text-sm">Premium required for BHI and DAT2 models.</p>
          <Link
            href="/settings"
            className="inline-flex rounded-2xl bg-white px-5 py-2.5 text-sm font-medium text-black"
          >
            Upgrade to Premium
          </Link>
        </div>
      ) : (
        <div className="space-y-6 max-w-lg">
          <div>
            <label className="mb-2 block text-sm font-medium">Restoration Model</label>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value as ModelOption)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm"
            >
              <option value="real-web-photo-rgt-s">RGT-S (Fast, Balanced)</option>
              <option value="bhi">BHI (Higher Quality)</option>
              <option value="dat2">DAT2 (Maximum Quality)</option>
            </select>
            <p className="mt-1.5 text-xs text-white/40">
              Available only in this standalone desktop window
            </p>
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">Video / Image</label>
            <input
              type="file"
              accept="video/*,image/*"
              onChange={handleFile}
              className="block w-full text-sm text-white/70"
            />
          </div>

          <button
            onClick={handleProcess}
            disabled={!file || processing}
            className="w-full rounded-2xl bg-gradient-to-r from-[#f97316] to-[#c084fc] py-3 text-sm font-semibold text-black disabled:opacity-50"
          >
            {processing ? 'Processing…' : 'Process'}
          </button>

          {result && (
            <div className="mt-4">
              <a href={result} download className="text-sm text-emerald-400 underline">
                Download processed file
              </a>
            </div>
          )}
        </div>
      )}
    </div>
  );
}