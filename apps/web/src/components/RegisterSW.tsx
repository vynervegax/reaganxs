'use client';

import { useEffect } from 'react';

/**
 * Registers the app-shell worker and, when the browser grants a
 * window-controls-overlay, tags <html> so the Studio title bar can
 * reserve space for the native window buttons.
 */
export default function RegisterSW() {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let cancelled = false;

    if ('serviceWorker' in navigator) {
      const register = () => {
        if (cancelled) return;
        navigator.serviceWorker
          .register('/sw.js', { scope: '/' })
          .then((reg) => {
            const ping = () => {
              if (document.visibilityState === 'visible') reg.update().catch(() => {});
            };
            document.addEventListener('visibilitychange', ping);
          })
          .catch(() => {
            /* registration is best-effort */
          });
      };

      if (document.readyState === 'complete') register();
      else window.addEventListener('load', register, { once: true });
    }

    const overlay = (
      navigator as unknown as {
        windowControlsOverlay?: {
          visible: boolean;
          addEventListener: (t: string, cb: () => void) => void;
          removeEventListener: (t: string, cb: () => void) => void;
        };
      }
    ).windowControlsOverlay;

    const syncOverlay = () => {
      document.documentElement.classList.toggle('rx-wco', !!overlay?.visible);
    };

    if (overlay) {
      syncOverlay();
      overlay.addEventListener('geometrychange', syncOverlay);
    }

    const mq = window.matchMedia('(display-mode: standalone)');
    const syncStandalone = () => {
      document.documentElement.classList.toggle(
        'rx-standalone',
        mq.matches ||
          (navigator as unknown as { standalone?: boolean }).standalone === true
      );
    };
    syncStandalone();
    mq.addEventListener?.('change', syncStandalone);

    return () => {
      cancelled = true;
      overlay?.removeEventListener('geometrychange', syncOverlay);
      mq.removeEventListener?.('change', syncStandalone);
    };
  }, []);

  return null;
}