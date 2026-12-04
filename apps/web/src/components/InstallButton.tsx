'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

type PromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
};

export default function InstallButton() {
  const pathname = usePathname();
  const [deferred, setDeferred] = useState<PromptEvent | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(display-mode: standalone)');
    const sync = () =>
      setStandalone(
        mq.matches ||
          (navigator as unknown as { standalone?: boolean }).standalone === true
      );
    sync();
    mq.addEventListener?.('change', sync);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as PromptEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      setStandalone(true);
    };

    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);

    return () => {
      mq.removeEventListener?.('change', sync);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  // The Studio carries its own chrome — never float over it.
  if (standalone || pathname?.startsWith('/desktop') || !deferred) return null;

  const install = async () => {
    if (!deferred || busy) return;
    setBusy(true);
    try {
      await deferred.prompt();
      await deferred.userChoice;
    } catch {
      /* dismissed */
    } finally {
      setDeferred(null);
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={install}
      disabled={busy}
      className="group flex items-center gap-2 rounded-xl border border-[#c084fc]/45 bg-[#1a120d]/85 px-3.5 py-2 text-[12px] font-medium text-[#d8b4fe] shadow-lg shadow-black/40 backdrop-blur-xl transition hover:border-[#f97316]/55 hover:bg-[#241a13]/90 hover:text-[#fdba74] disabled:opacity-50"
    >
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
        <path d="M12 7.5v7M9 11.5l3 3 3-3" />
      </svg>
      {busy ? 'Installing…' : 'Install Studio'}
    </button>
  );
}