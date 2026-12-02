// apps/web/src/lib/webUpload.ts

export type NetworkSpeed = 'slow' | 'fast';
export type DeviceTier = 'weak' | 'strong';
export type ContentType = 'video' | 'screen' | 'image' | 'other';
export type Platform = 'web' | 'pwa' | 'tauri';
export type UserTier = 'demo' | 'free' | 'premium' | 'desktop';

export type SpeedResult = {
  mbps: number;
  slow: boolean;
  effectiveType?: string;
};

export async function estimateUploadSpeed(): Promise<SpeedResult> {
  const conn = (navigator as any).connection;
  if (conn) {
    const effectiveType = conn.effectiveType as string | undefined;
    const downlink = conn.downlink as number | undefined;
    if (effectiveType && ['slow-2g', '2g', '3g'].includes(effectiveType)) {
      return { mbps: downlink ?? 1, slow: true, effectiveType };
    }
    if (downlink && downlink < 5) {
      return { mbps: downlink, slow: true, effectiveType };
    }
  }

  try {
    const blob = new Blob([new Uint8Array(256 * 1024)]);
    const start = performance.now();
    await fetch('/api/probe', { method: 'POST', body: blob }).catch(() => {});
    const elapsed = (performance.now() - start) / 1000;
    const mbps = (0.256 * 8) / Math.max(elapsed, 0.1);
    return { mbps, slow: mbps < 5 };
  } catch {
    return { mbps: 0, slow: false };
  }
}

export function slowConnectionMessage(): string {
  return 'Your connection looks slow. We’re prioritising speed so your video finishes sooner. For better quality (AV1), try a faster network or Wi-Fi.';
}

/** Tauri shell → 'tauri'; installed PWA (standalone) → 'pwa'; else 'web'. */
export function detectPlatform(): Platform {
  if (typeof window !== 'undefined') {
    if ('__TAURI__' in window || '__TAURI_INTERNALS__' in window) return 'tauri';
    const standalone =
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
      (navigator as any).standalone === true;
    if (standalone) return 'pwa';
  }
  return 'web';
}

/** Matches backend rule: ≥4 GB device memory → strong. Safari/Firefox lack
 *  deviceMemory → defaults to 4 GB → strong (same as server fallback). */
export function detectDevice(): DeviceTier {
  if (typeof navigator === 'undefined') return 'strong';
  const nav = navigator as any;
  const memoryGB = Number(nav.deviceMemory ?? 4);
  const cores = Number(nav.hardwareConcurrency ?? 4);
  return memoryGB >= 4 && cores >= 4 ? 'strong' : 'weak';
}

const SCREEN_HINTS =
  /(screen[ _-]?record|screen[ _-]?shot|screenshot|screencast|\bobs\b|captura|bandicam|camtasia|\bloom\b|\bzoom\b|\bmeet\b|\bteams\b)/i;

/**
 * Filename/type heuristic. 'screen' is a best guess — for reliability let the
 * user tick "Screen recording" in the UI and pass `content` explicitly.
 */
export function detectContent(file: File): ContentType {
  if (file.type.startsWith('image/')) return 'image';
  const n = file.name.toLowerCase();
  if (/\.(png|jpe?g|webp|avif|gif|bmp|tiff?)$/.test(n)) return 'image';
  if (
    file.type.startsWith('video/') ||
    /\.(mp4|mov|webm|mkv|avi|m4v|ts)$/.test(n)
  ) {
    return SCREEN_HINTS.test(file.name) ? 'screen' : 'video';
  }
  return 'other';
}

export type WebJobPayload = {
  tier: UserTier;
  forceVp9: boolean;
  network: NetworkSpeed;
  device: DeviceTier;
  content: ContentType;
  platform: Platform;
  [key: string]: unknown;
};

/**
 * Demo: always VP9 (scenario 10).
 * Free: VP9 only when connection is slow.
 * Premium/Desktop: never forced — scenarios 1–3 handle slow networks.
 * All tiers now carry network/device/content/platform for the scenario table.
 */
export async function prepareWebJob(
  tier: UserTier,
  basePayload: Record<string, unknown>,
  opts: { file?: File; content?: ContentType; platform?: Platform } = {}
): Promise<WebJobPayload> {
  const platform = opts.platform ?? detectPlatform();
  const device = detectDevice();
  const content =
    opts.content ?? (opts.file ? detectContent(opts.file) : 'video');

  const scenario = { device, content, platform };

  if (tier === 'demo') {
    // Scenario 10 matches on isDemo alone — skip the speed probe.
    return {
      ...basePayload,
      ...scenario,
      tier: 'demo',
      forceVp9: true,
      network: 'fast',
    };
  }

  const speed = await estimateUploadSpeed();
  const network: NetworkSpeed = speed.slow ? 'slow' : 'fast';
  const forceVp9 = tier === 'free' && speed.slow;

  if (forceVp9) {
    console.info(slowConnectionMessage());
    // Caller should surface this message in the UI
  }

  return {
    ...basePayload,
    ...scenario,
    tier,
    forceVp9,
    network,
    speedMbps: speed.mbps,
  };
}