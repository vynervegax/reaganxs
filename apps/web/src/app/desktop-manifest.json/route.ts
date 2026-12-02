// apps/web/src/app/desktop-manifest.json/route.ts
//
// The Studio's own manifest. `id` differs from the root manifest so the two
// PWAs install side by side. `scope` stays '/' so in-app links to /settings,
// /console and /process do not eject the user into a browser tab.
//
import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

const MANIFEST = {
  id: '/desktop',
  name: 'ReaganXS Studio',
  short_name: 'RX Studio',
  description:
    'Windowed restoration studio — scenario-driven encoding, a live filter chain and on-device inference. Nothing is uploaded.',
  lang: 'en',
  dir: 'ltr',
  start_url: '/desktop?source=pwa',
  scope: '/',
  display: 'standalone',
  orientation: 'any',
  background_color: '#120d0a',
  theme_color: '#120d0a',
  categories: ['photo', 'video', 'productivity', 'utilities'],
  prefer_related_applications: false,
  icons: [
    {
      src: '/desktop-icon/any',
      sizes: 'any',
      type: 'image/svg+xml',
      purpose: 'any',
    },
    {
      src: '/desktop-icon/maskable',
      sizes: 'any',
      type: 'image/svg+xml',
      purpose: 'maskable',
    },
  ],
  shortcuts: [
    {
      name: 'Scenario console',
      short_name: 'Console',
      description: 'Steer the ten routing scenarios and export the FFmpeg graph',
      url: '/console?source=shortcut',
    },
    {
      name: 'Process a video',
      short_name: 'Process',
      description: 'Compress first, restore selectively on the worker',
      url: '/process?source=shortcut',
    },
    {
      name: 'History',
      short_name: 'History',
      description: 'Past runs, savings cards and restore retries',
      url: '/history?source=shortcut',
    },
  ],
} as const;

export function GET() {
  return new NextResponse(JSON.stringify(MANIFEST, null, 2), {
    status: 200,
    headers: {
      'Content-Type': 'application/manifest+json; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, must-revalidate',
      'Access-Control-Allow-Origin': '*',
    },
  });
}