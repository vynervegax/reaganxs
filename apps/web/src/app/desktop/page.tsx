//desktop PWA

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { restoreImage } from '@/lib/restore';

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
    if (f) {
      setFile(f);
      setResult(null);
    }
  };

  const handleProcess = async () => {
    if (!file || !isPremium) return;
    setProcessing(true);
    setResult(null);

    try {
      const isImage = file.type.startsWith('image/');

      if (isImage) {
        const restored = await restoreImage(file, selectedModel as any);
        setResult(URL.createObjectURL(restored));
      } else {
        alert('Video processing uses the cloud pipeline. Drop an image for on-device BHI / DAT2.');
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
      <div className="h-screen bg-[#1c140f] text-white flex items-center justify-center">
        <p className="text-white/50 text-sm">Loading Desktop…</p>
      </div>
    );
  }

  if (!isStandalone) return null;

  // Premium gate — non-premium never sees the workspace
  if (!isPremium) {
    return (
      <div className="h-screen bg-[#1c140f] text-white flex flex-col items-center justify-center gap-4">
        <p className="text-sm">Premium required for the Desktop app.</p>
        <button
          onClick={() => router.push('/login')}
          className="rounded-xl bg-white px-4 py-2 text-sm font-medium text-black"
        >
          Log in
        </button>
        <button
          onClick={() => router.push('/settings')}
          className="rounded-xl border border-white/20 px-4 py-2 text-sm"
        >
          Upgrade
        </button>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-[#1c140f] text-white overflow-hidden">
      <header className="h-10 shrink-0 flex items-center justify-between px-4 border-b border-white/10 text-xs">
        <span className="font-medium tracking-tight">
          Reagan<span className="text-[#c084fc]">XS</span>
        </span>
        <div className="flex items-center gap-3">
          <span className="text-white/40">Desktop</span>
          <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-900/50 text-emerald-300">
            PREMIUM
          </span>
        </div>
      </header>

      <main className="flex-1 flex flex-col p-6 gap-5 max-w-xl mx-auto w-full">
        {deferredPrompt && (
          <button
            onClick={handleInstall}
            className="w-full rounded-xl border border-white/15 py-2 text-xs hover:bg-white/5"
          >
            Install as Desktop App
          </button>
        )}

        <div>
          <label className="mb-1.5 block text-xs font-medium text-white/70">
            Model
          </label>
          <select
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value as ModelOption)}
            className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm"
          >
            <option value="real-web-photo-rgt-s">RGT-S · Fast</option>
            <option value="bhi">BHI · Higher quality</option>
            <option value="dat2">DAT2 · Maximum</option>
          </select>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-white/70">
            Image
          </label>
          <label className="flex flex-col items-center justify-center h-32 rounded-2xl border border-dashed border-white/15 bg-white/[0.03] hover:bg-white/[0.06] cursor-pointer transition">
            <span className="text-sm text-white/60">
              {file ? file.name : 'Drop image or click to choose'}
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleFile}
              className="hidden"
            />
          </label>
        </div>

        <button
          onClick={handleProcess}
          disabled={!file || processing}
          className="w-full rounded-xl bg-gradient-to-r from-[#f97316] to-[#c084fc] py-2.5 text-sm font-semibold text-black disabled:opacity-40"
        >
          {processing ? 'Processing…' : 'Process'}
        </button>

        {result && (
          <div className="mt-2 flex flex-col gap-2">
            <p className="text-xs text-emerald-400">Ready</p>
            <a
              href={result}
              download
              className="inline-flex justify-center rounded-xl bg-white/10 hover:bg-white/15 py-2 text-sm"
            >
              Download
            </a>
          </div>
        )}
      </main>
    </div>
  );
}