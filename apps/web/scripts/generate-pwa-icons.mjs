// Generates every PWA icon from the ReaganXS mark. Uses sharp (already a dependency).
//   node scripts/generate-pwa-icons.mjs
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, '../public');

function mark(size, { maskable = false } = {}) {
  // Maskable safe zone is a centred circle at 40% radius — shrink the glyph.
  const glyphScale = maskable ? 10.4 : 15;
  const radius = maskable ? 0 : 112;
  const inset = maskable ? 0 : 6;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2a1c13"/>
      <stop offset="0.52" stop-color="#160f0b"/>
      <stop offset="1" stop-color="#0b0807"/>
    </linearGradient>
    <linearGradient id="bolt" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#f97316"/>
      <stop offset="0.42" stop-color="#fb923c"/>
      <stop offset="0.72" stop-color="#e879f9"/>
      <stop offset="1" stop-color="#22d3ee"/>
    </linearGradient>
    <radialGradient id="warm" cx="0.34" cy="0.28" r="0.72">
      <stop offset="0" stop-color="#f97316" stop-opacity="0.42"/>
      <stop offset="1" stop-color="#f97316" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="cool" cx="0.78" cy="0.82" r="0.66">
      <stop offset="0" stop-color="#c084fc" stop-opacity="0.34"/>
      <stop offset="1" stop-color="#c084fc" stop-opacity="0"/>
    </radialGradient>
    <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="9"/>
    </filter>
  </defs>

  <rect width="512" height="512" rx="${radius}" fill="url(#bg)"/>
  <rect width="512" height="512" rx="${radius}" fill="url(#warm)"/>
  <rect width="512" height="512" rx="${radius}" fill="url(#cool)"/>

  ${
    inset
      ? `<rect x="${inset}" y="${inset}" width="${512 - inset * 2}" height="${
          512 - inset * 2
        }" rx="${radius - inset}" fill="none" stroke="#f97316" stroke-opacity="0.34" stroke-width="4"/>`
      : ''
  }

  <g transform="translate(256 256) scale(${glyphScale}) translate(-12 -12)">
    <path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z"
          fill="#f97316" opacity="0.55" filter="url(#soft)"/>
    <path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" fill="url(#bolt)"/>
    <path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z"
          fill="none" stroke="#fff7ed" stroke-opacity="0.5" stroke-width="0.35"
          stroke-linejoin="round"/>
  </g>
</svg>`;
}

const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'icon-maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: false },
  { file: 'favicon-32.png', size: 32, maskable: false },
];

await mkdir(outDir, { recursive: true });

for (const t of targets) {
  const buf = Buffer.from(mark(t.size, { maskable: t.maskable }));
  await sharp(buf).resize(t.size, t.size).png({ compressionLevel: 9 }).toFile(
    path.join(outDir, t.file)
  );
  console.log(`✓ ${t.file} (${t.size}×${t.size}${t.maskable ? ', maskable' : ''})`);
}

console.log('\nAll PWA icons written to apps/web/public');