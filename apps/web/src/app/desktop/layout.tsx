import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'ReaganXS Desktop',
  description: 'On-device restoration',
  manifest: '/desktop-manifest.json',
  themeColor: '#0f0d0c',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'ReaganXS',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
};

export default function DesktopLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <body className="h-full bg-[#0f0d0c] overflow-hidden antialiased">
        {children}
      </body>
    </html>
  );
}