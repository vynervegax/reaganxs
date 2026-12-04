import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import './globals.css';
import { Toaster } from 'sonner';
import RegisterSW from '@/components/RegisterSW';
import InstallButton from '@/components/InstallButton';

const inter = Inter({ subsets: ['latin'] });

export const metadata: Metadata = {
  title: 'ReaganXS — Compress Aggressively, Restore Intelligently',
  description:
    'Hybrid edge–cloud video processing. Bandwidth-first. Power-aware. Royalty-free codecs only.',
  applicationName: 'ReaganXS Studio',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'ReaganXS',
    statusBarStyle: 'black-translucent',
  },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: '/favicon-32.png', sizes: '32x32', type: 'image/png' }],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  themeColor: '#120d0a',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'dark',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className={inter.className}>
        <RegisterSW />
        <div className="fixed right-4 top-4 z-50">
          <InstallButton />
        </div>
        {children}
        <Toaster position="top-center" richColors closeButton theme="dark" />
      </body>
    </html>
  );
}