// apps/web/src/app/desktop-icon/[variant]/route.ts
//
// Real, prerendered install icons for the Studio manifest. Vector so a single
// asset satisfies every density; `maskable` keeps the mark inside the 80% safe
// zone with a full-bleed field so Android can crop it to any shape.
//
import { NextResponse } from 'next/server';

export const dynamic = 'force-static';

export function generateStaticParams() {
  return [{ variant: 'any' }, { variant: 'maskable' }];
}

function icon(maskable: boolean): string {
  const radius = maskable ? 0 : 108;
  const scale = maskable ? 11 : 15;
  const tx = maskable ? 124 : 76;
  const ty = maskable ? 124 : 76;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="ReaganXS Studio">
  <defs>
    <linearGradient id="field" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#2a1d15"/>
      <stop offset="0.55" stop-color="#18110c"/>
      <stop offset="1" stop-color="#0d0908"/>
    </linearGradient>
    <linearGradient id="bolt" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#fbbf24"/>
      <stop offset="0.34" stop-color="#f97316"/>
      <stop offset="0.68" stop-color="#e879f9"/>
      <stop offset="1" stop-color="#c084fc"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.42" r="0.62">
      <stop offset="0" stop-color="#f97316" stop-opacity="0.34"/>
      <stop offset="0.55" stop-color="#c084fc" stop-opacity="0.12"/>
      <stop offset="1" stop-color="#22d3ee" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse">
      <path d="M64 0H0v64" fill="none" stroke="#f97316" stroke-width="1" opacity="0.07"/>
    </pattern>
    <clipPath id="frame"><rect width="512" height="512" rx="${radius}" ry="${radius}"/></clipPath>
  </defs>

  <g clip-path="url(#frame)">
    <rect width="512" height="512" fill="url(#field)"/>
    <rect width="512" height="512" fill="url(#grid)"/>
    <rect width="512" height="512" fill="url(#glow)"/>

    <circle cx="256" cy="256" r="196" fill="none" stroke="#22d3ee" stroke-opacity="0.20" stroke-width="2" stroke-dasharray="5 11"/>
    <circle cx="256" cy="256" r="168" fill="none" stroke="#c084fc" stroke-opacity="0.16" stroke-width="1.5" stroke-dasharray="2 9"/>

    <path d="M40 404h60l26-58 34 118 30-86 22 44h52" fill="none" stroke="#a3e635" stroke-opacity="0.30" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>

    <g transform="translate(${tx} ${ty}) scale(${scale})">
      <path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" fill="url(#bolt)"/>
      <path d="M13 2 4.5 13.5H11l-1 8.5 8.5-11.5H12l1-8.5Z" fill="none" stroke="#fff5ea" stroke-opacity="0.34" stroke-width="0.34" stroke-linejoin="round"/>
    </g>

    <circle cx="382" cy="132" r="7" fill="#a3e635"/>
    <circle cx="382" cy="132" r="15" fill="none" stroke="#a3e635" stroke-opacity="0.34" stroke-width="2"/>
  </g>

  ${maskable ? '' : '<rect x="2" y="2" width="508" height="508" rx="106" ry="106" fill="none" stroke="#f97316" stroke-opacity="0.30" stroke-width="3"/>'}
</svg>`;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ variant: string }> }
) {
  const { variant } = await params;
  const maskable = variant === 'maskable';

  return new NextResponse(icon(maskable), {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Access-Control-Allow-Origin': '*',
    },
  });
}