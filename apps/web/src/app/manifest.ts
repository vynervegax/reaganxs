import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ReaganXS',
    short_name: 'ReaganXS',
    description: 'Compress aggressively. Restore intelligently.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#1c140f',
    theme_color: '#1c140f',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: '/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}