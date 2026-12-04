// apps/web/src/app/desktop/layout.tsx
//
import type { Viewport } from 'next';

export const viewport: Viewport = {
  themeColor: '#120d0a',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark',
};

export default function DesktopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <style>{`
        html, body { height: 100%; }
        body {
          margin: 0;
          overflow: hidden;
          overscroll-behavior: none;
          background: #120d0a;
        }
        #__next, body > div:first-child { height: 100%; }

        /* Installed shell: respect notches / rounded display corners */
        html.rx-standalone body {
          padding: env(safe-area-inset-top) env(safe-area-inset-right)
                   env(safe-area-inset-bottom) env(safe-area-inset-left);
        }

        /* Window Controls Overlay — hand the title bar to the Studio chrome */
        html.rx-wco .rx-root > header:first-of-type {
          min-height: env(titlebar-area-height, 44px);
          padding-left: max(12px, env(titlebar-area-x, 12px));
          padding-right: calc(
            100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, 100vw) + 12px
          );
          -webkit-app-region: drag;
          app-region: drag;
        }
        html.rx-wco .rx-root > header:first-of-type button,
        html.rx-wco .rx-root > header:first-of-type a,
        html.rx-wco .rx-root > header:first-of-type input,
        html.rx-wco .rx-root > header:first-of-type [role="button"] {
          -webkit-app-region: no-drag;
          app-region: no-drag;
        }

        /* Scrollbars in the Studio's own language, everywhere on this route */
        * { scrollbar-width: thin; scrollbar-color: #8a4f28 #150f0b; }
        *::-webkit-scrollbar { width: 9px; height: 9px; }
        *::-webkit-scrollbar-track { background: #150f0b; border-radius: 8px; }
        *::-webkit-scrollbar-thumb {
          background: linear-gradient(180deg, #8a4f28, #6b3f6d);
          border-radius: 8px;
          border: 2px solid #150f0b;
        }
        *::-webkit-scrollbar-thumb:hover {
          background: linear-gradient(180deg, #f97316, #c084fc);
        }
        *::-webkit-scrollbar-corner { background: #150f0b; }
      `}</style>
      <div className="h-full w-full">{children}</div>
    </>
  );
}