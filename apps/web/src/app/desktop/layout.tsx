// apps/web/src/app/desktop/layout.tsx
//
// REQUIRED — do not delete. This segment layout is the only place the /desktop
// surface gets its own installable identity:
//
//   1. `manifest: '/desktop-manifest.json'` overrides the root manifest
//      (src/app/manifest.ts → /manifest.webmanifest). Without it, installing
//      from /desktop installs the MAIN web app (start_url '/'), not the Studio.
//   2. `id: '/desktop'` in that manifest is what lets Chrome/Edge keep two
//      separate installs on one origin.
//   3. appleWebApp + viewport.viewportFit drive iOS standalone launch, status
//      bar style and safe-area insets.
//   4. The shell below establishes the viewport-height chain the Studio page's
//      `h-full` depends on, and paints above the root layout's fixed
//      InstallButton/Toaster so they cannot overlap the Studio title bar.
//
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  applicationName: 'ReaganXS Studio',
  title: {
    default: 'ReaganXS Studio — On-device restoration',
    template: '%s · ReaganXS Studio',
  },
  description:
    'Windowed, single-surface restoration studio. Scenario-driven encoding, live filter chain, on-device inference. Nothing is uploaded.',
  manifest: '/desktop-manifest.json',
  appleWebApp: {
    capable: true,
    title: 'RX Studio',
    statusBarStyle: 'black-translucent',
  },
  formatDetection: { telephone: false, email: false, address: false },
  icons: {
    icon: [{ url: '/desktop-icon/any', type: 'image/svg+xml', sizes: 'any' }],
    apple: [{ url: '/desktop-icon/any', type: 'image/svg+xml', sizes: 'any' }],
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: '#120d0a',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  viewportFit: 'cover',
};

/**
 * Runs before paint. Sets a real pixel viewport height (iOS standalone reports
 * an unreliable 100vh) and registers the shared service worker so the Studio is
 * installable regardless of when entitlement resolution finishes. Access is
 * still enforced by the page — the worker only serves cached shell assets.
 */
const RUNTIME = `(function(){
  var root=document.documentElement;
  var set=function(){root.style.setProperty('--rx-vh',window.innerHeight+'px');};
  set();
  window.addEventListener('resize',set,{passive:true});
  window.addEventListener('orientationchange',set);
  if(window.visualViewport){window.visualViewport.addEventListener('resize',set,{passive:true});}
  if('serviceWorker' in navigator){
    var reg=function(){navigator.serviceWorker.register('/sw.js').catch(function(){});};
    if(document.readyState==='complete'){reg();}
    else{window.addEventListener('load',reg,{once:true});}
  }
})();`;

const SHELL_CSS = `
.rx-desktop-shell{
  position:relative;
  z-index:60;
  isolation:isolate;
  box-sizing:border-box;
  width:100%;
  height:100vh;
  height:var(--rx-vh,100dvh);
  overflow:hidden;
  background:#120d0a;
  color:#f7ece4;
  overscroll-behavior:none;
  -webkit-tap-highlight-color:transparent;
  padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
}
.rx-desktop-shell > *{height:100%;min-height:0!important;}
.rx-desktop-shell script,.rx-desktop-shell style{display:none;}
.rx-desktop-shell ::selection{background:rgba(249,115,22,.32);color:#fff;}
`;

export default function DesktopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: RUNTIME }} />
      <style dangerouslySetInnerHTML={{ __html: SHELL_CSS }} />
      <div className="rx-desktop-shell">{children}</div>
    </>
  );
}