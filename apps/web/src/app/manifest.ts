import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/desktop',
    name: 'ReaganXS Studio',
    short_name: 'ReaganXS',
    description:
      'On-device restoration studio. Compress aggressively, restore selectively — nothing leaves your machine.',
    start_url: '/desktop',
    scope: '/',
    display: 'standalone',
    display_override: ['window-controls-overlay', 'standalone', 'minimal-ui'],
    orientation: 'any',
    background_color: '#120d0a',
    theme_color: '#120d0a',
    lang: 'en',
    dir: 'ltr',
    categories: ['photo', 'video', 'productivity', 'utilities'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'Open Studio',
        short_name: 'Studio',
        description: 'Launch the on-device restoration workspace',
        url: '/desktop',
        icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'Process a video',
        short_name: 'Process',
        description: 'Cloud compress-first pipeline',
        url: '/process',
        icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
      {
        name: 'History',
        short_name: 'History',
        description: 'Recent jobs and savings cards',
        url: '/history',
        icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}