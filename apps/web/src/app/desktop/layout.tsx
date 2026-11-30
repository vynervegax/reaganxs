import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ReaganXS Desktop',
  description: 'Standalone desktop app',
  manifest: '/desktop-manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ReaganXS',
  },
};

export default function DesktopLayout({ children }: { children: React.ReactNode }) {
  return children;
}