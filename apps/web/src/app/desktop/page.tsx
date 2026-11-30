//desktop PWA

'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { restoreImage } from '@/lib/restore';

type ModelOption = 'real-web-photo-rgt-s' | 'bhi' | 'dat2';

export default function DesktopApp() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [isPremium, setIsPremium] = useState(false);
  const [model, setModel] = useState<ModelOption>('real-web-photo-rgt-s');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (navigator as any).standalone === true;

    if (!standalone) {
      router.replace('/process');
      return;
    }

    const check = async () => {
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
        setReady(true);
      }
    };
    check();
  }, [router]);

  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    setFile(f || null);
    setResultUrl(null);
    setError(null);
  };

  const process = async () => {
    if (!file || !isPremium) return;
    setBusy(true);
    setError(null);
    setResultUrl(null);

    try {
      const isImage = file.type.startsWith('image/');
      if (!isImage) {
        setError('Desktop PWA currently supports images for on-device models. Use the web Process page for video.');
        return;
      }

      const blob = await restoreImage(file, model as any);
      setResultUrl(URL.createObjectURL(blob));
    } catch (err: any) {
      setError(err?.message || 'Processing failed');
    } finally {
      setBusy(false);
    }
  };

  if (!ready) {
    return (
      <div className="h-screen w-screen bg-[#0f0d0c] text-white flex items-center justify-center text-sm">
        Loading ReaganXS Desktop…
      </div>
    );
  }

  return (
    <div className="h-screen w-screen bg-[#0f0d0c] text-white flex flex-col select-none">
      {/* Title bar */}
      <header className="h-11 flex items-center px-4 border-b border-white/10 bg-[#161311] shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-[#c084fc]" />
          <span className="text-sm font-medium tracking-tight">ReaganXS Desktop</span>
        </div>
        <div className="ml-auto text-xs text-white/40">
          {isPremium ? 'Premium' : 'Free'}
        </div>
      </header>

      {/* Main one-pager */}
      <main className="flex-1 flex items-center justify-center p-8">
        <div className="w-full max-w-md">
          {!isPremium ? (
            <div className="text-center space-y-4">
              <p className="text-sm text-white/60">Premium required for on-device models</p>
              <button
                onClick={() => router.push('/settings')}
                className="px-5 py-2.5 rounded-lg bg-white text-black text-sm font-medium"
              >
                Upgrade
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <label className="block text-xs text-white/50 mb-1.5">Model</label>
                <select
                  value={model}
                  onChange={(e) => setModel(e.target.value as ModelOption)}
                  className="w-full bg-[#1c1816] border border-white/10 rounded-lg px-3 py-2.5 text-sm outline-none focus:border-[#c084fc]/50"
                >
                  <option value="real-web-photo-rgt-s">RGT-S — Fast</option>
                  <option value="bhi">BHI — Higher Quality</option>
                  <option value="dat2">DAT2 — Maximum</option>
                </select>
              </div>

              <div>
                <label className="block text-xs text-white/50 mb-1.5">Image</label>
                <label className="flex flex-col items-center justify-center w-full h-32 border border-dashed border-white/15 rounded-xl bg-[#1c1816]/50 hover:bg-[#1c1816] cursor-pointer transition">
                  <span className="text-sm text-white/60">
                    {file ? file.name : 'Drop or click to choose'}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={onFile}
                    className="hidden"
                  />
                </label>
              </div>

              <button
                onClick={process}
                disabled={!file || busy}
                className="w-full py-3 rounded-lg bg-gradient-to-r from-[#f97316] to-[#c084fc] text-black text-sm font-semibold disabled:opacity-40"
              >
                {busy ? 'Processing…' : 'Process'}
              </button>

              {error && (
                <p className="text-xs text-red-400 text-center">{error}</p>
              )}

              {resultUrl && (
                <div className="pt-2 text-center">
                  <a
                    href={resultUrl}
                    download
                    className="inline-flex px-4 py-2 rounded-lg border border-white/15 text-sm hover:bg-white/5"
                  >
                    Download result
                  </a>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      <footer className="h-8 flex items-center justify-center text-[10px] text-white/25 border-t border-white/5">
        compress first · restore selectively
      </footer>
    </div>
  );
}