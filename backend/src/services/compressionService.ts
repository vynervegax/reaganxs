import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { COMPRESS } from '../config/constants';

const AV1_TIMEOUT_MS = 45 * 60 * 1000;       // < ~800 MB
const AV1_TIMEOUT_LARGE_MS = 75 * 60 * 1000; // ≥ ~800 MB
const VP9_TIMEOUT_MS = 20 * 60 * 1000;
const VP9_TIMEOUT_LARGE_MS = 35 * 60 * 1000;
const LARGE_MB = 800;

/* ------------------------------------------------------------------ */
/* Scenario types                                                      */
/* ------------------------------------------------------------------ */

export type DeviceTier = 'weak' | 'strong';
export type NetworkSpeed = 'slow' | 'fast';
export type ContentType = 'video' | 'screen' | 'image' | 'other';
export type Platform = 'web' | 'pwa' | 'tauri';
export type RestoreModelId = 'none' | 'real-web-photo-rgt-s' | 'bhi' | 'dat2';

export interface CompressionDecision {
  codec: 'av1' | 'vp9';
  crf: number;
  /** AV1: SVT preset (higher = faster). VP9: -cpu-used (higher = faster). */
  preset: number;
  shouldRestore: boolean;
  restoreModel: RestoreModelId;
  scenario: number;
}

export type CompressOptions = {
  /** Force VP9 only (slow free-web connection). Demo is always VP9 via scenario 10. */
  forceVp9?: boolean;
  /** 'demo' | 'free' | 'premium' | 'desktop' */
  tier?: string;
  network?: NetworkSpeed;
  device?: DeviceTier;
  content?: ContentType;
  platform?: Platform;
};

export type CompressResult = {
  outputPath: string;
  codec: string;
  compressedSize: number;
  savingsPercent: number;
  usedVp9BecauseSlow?: boolean;
  scenario: number;
  decision: CompressionDecision;
};

/* ------------------------------------------------------------------ */
/* The 10 hardcoded scenarios                                          */
/* ------------------------------------------------------------------ */

type ScenarioCtx = {
  network: NetworkSpeed;
  device: DeviceTier;
  sizeMB: number;
  content: ContentType;
  isDemo: boolean;
};

type Scenario = {
  id: number;
  match: (c: ScenarioCtx) => boolean;
  codec: 'av1' | 'vp9';
  crf: number;
  preset: number;
  shouldRestore: boolean;
  restoreModel: RestoreModelId;
};

const SCENARIOS: Scenario[] = [
  // 10 — demo always VP9, no restore
  {
    id: 10,
    match: (c) => c.isDemo,
    codec: 'vp9', crf: 40, preset: 8,
    shouldRestore: false, restoreModel: 'none',
  },
  // 9 — screen content: AV1 handles it well, never restore
  {
    id: 9,
    match: (c) => c.content === 'screen',
    codec: 'av1', crf: 30, preset: 6,
    shouldRestore: false, restoreModel: 'none',
  },
  // 1 — slow + weak, small
  {
    id: 1,
    match: (c) => c.network === 'slow' && c.device === 'weak' && c.sizeMB < 50,
    codec: 'vp9', crf: 40, preset: 8,
    shouldRestore: false, restoreModel: 'none',
  },
  // 2 — slow + weak, medium
  {
    id: 2,
    match: (c) =>
      c.network === 'slow' && c.device === 'weak' &&
      c.sizeMB >= 50 && c.sizeMB <= 200,
    codec: 'vp9', crf: 38, preset: 7,
    shouldRestore: false, restoreModel: 'none',
  },
  // 3 — slow + strong
  {
    id: 3,
    match: (c) => c.network === 'slow' && c.device === 'strong',
    codec: 'av1', crf: 36, preset: 6,
    shouldRestore: true, restoreModel: 'real-web-photo-rgt-s',
  },
  // 4 — fast + weak, ≤200 MB
  {
    id: 4,
    match: (c) =>
      c.network === 'fast' && c.device === 'weak' && c.sizeMB <= 200,
    codec: 'av1', crf: 34, preset: 6,
    shouldRestore: true, restoreModel: 'real-web-photo-rgt-s',
  },
  // 5 — fast + weak, >200 MB
  {
    id: 5,
    match: (c) =>
      c.network === 'fast' && c.device === 'weak' && c.sizeMB > 200,
    codec: 'vp9', crf: 36, preset: 6,
    shouldRestore: false, restoreModel: 'none',
  },
  // 6 — fast + strong, small → best quality
  {
    id: 6,
    match: (c) =>
      c.network === 'fast' && c.device === 'strong' && c.sizeMB < 50,
    codec: 'av1', crf: 32, preset: 4,
    shouldRestore: true, restoreModel: 'bhi',
  },
  // 7 — fast + strong, medium
  {
    id: 7,
    match: (c) =>
      c.network === 'fast' && c.device === 'strong' &&
      c.sizeMB >= 50 && c.sizeMB <= 200,
    codec: 'av1', crf: 34, preset: 5,
    shouldRestore: true, restoreModel: 'bhi',
  },
  // 8 — fast + strong, large
  {
    id: 8,
    match: (c) =>
      c.network === 'fast' && c.device === 'strong' && c.sizeMB > 200,
    codec: 'av1', crf: 36, preset: 6,
    shouldRestore: true, restoreModel: 'real-web-photo-rgt-s',
  },
];

/** Fallback when nothing matches (e.g. slow + weak + >200 MB). */
const DEFAULT_DECISION: CompressionDecision = {
  codec: 'vp9', crf: 38, preset: 7,
  shouldRestore: false, restoreModel: 'none', scenario: 0,
};

export function decideCompression(opts: {
  network: NetworkSpeed;
  device: DeviceTier;
  sizeMB: number;
  content: ContentType;
  isDemo: boolean;
  platform: Platform;
}): CompressionDecision {
  const ctx: ScenarioCtx = {
    network: opts.network,
    device: opts.device,
    sizeMB: opts.sizeMB,
    content: opts.content,
    isDemo: opts.isDemo,
  };

  const s = SCENARIOS.find((sc) => sc.match(ctx));
  if (!s) return { ...DEFAULT_DECISION };

  let restoreModel = s.restoreModel;

  // Desktop-class platforms with a strong device get the heavier models
  if (
    (opts.platform === 'pwa' || opts.platform === 'tauri') &&
    s.shouldRestore &&
    opts.device === 'strong'
  ) {
    if (s.id === 6) restoreModel = 'dat2';
    else if (s.id === 7) restoreModel = 'bhi';
  }

  return {
    codec: s.codec,
    crf: s.crf,
    preset: s.preset,
    shouldRestore: s.shouldRestore,
    restoreModel,
    scenario: s.id,
  };
}

/* ------------------------------------------------------------------ */
/* Safety guards layered on top of the scenario                        */
/* ------------------------------------------------------------------ */

/**
 * Scenario sets the intent; guards protect the clock and the size gate.
 *  - ≥800 MB → faster preset + higher CRF (never blow the timeout)
 *  - free tier → slightly more aggressive so the restore gate can open
 */
function applyGuards(
  d: CompressionDecision,
  mb: number,
  tier?: string
): CompressionDecision {
  let crf = d.crf;
  let preset = d.preset;

  if (mb >= LARGE_MB) {
    if (d.codec === 'av1') {
      preset = Math.max(preset, 10);
      crf = Math.min(42, crf + 4);
    } else {
      preset = Math.max(preset, 8);
      crf = Math.min(44, crf + 2);
    }
  }

  if (tier === 'free') {
    if (d.codec === 'av1') {
      crf = Math.min(42, crf + 2);
      if (mb < LARGE_MB) preset = Math.max(preset, 9);
    } else {
      crf = Math.min(44, crf + 2);
    }
  }

  return { ...d, crf, preset };
}

/** Slow-connection override: swap to VP9 at a fast cpu-used. */
function forceVp9Decision(d: CompressionDecision): CompressionDecision {
  return {
    ...d,
    codec: 'vp9',
    crf: d.codec === 'av1' ? Math.min(44, d.crf + 2) : d.crf,
    preset: 8,
  };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const IMAGE_EXT = ['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif', '.bmp', '.tif', '.tiff'];
const VIDEO_EXT = ['.mp4', '.mov', '.mkv', '.webm', '.avi', '.m4v', '.ts'];

/**
 * Extension-based fallback only. Screen content cannot be inferred from a
 * filename — the client should pass `content: 'screen'` explicitly.
 */
export function detectContentFromPath(p: string): ContentType {
  const ext = path.extname(p).toLowerCase();
  if (IMAGE_EXT.includes(ext)) return 'image';
  if (VIDEO_EXT.includes(ext)) return 'video';
  return 'other';
}

function inputMb(inputPath: string): number {
  try {
    return fs.statSync(inputPath).size / (1024 * 1024);
  } catch {
    return 0;
  }
}

function av1TimeoutFor(mb: number): number {
  return mb >= LARGE_MB ? AV1_TIMEOUT_LARGE_MS : AV1_TIMEOUT_MS;
}

function vp9TimeoutFor(mb: number): number {
  return mb >= LARGE_MB ? VP9_TIMEOUT_LARGE_MS : VP9_TIMEOUT_MS;
}

function run(args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    console.log('[compress]', args.join(' '));
    const p = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });

    let err = '';
    const timer = setTimeout(() => {
      p.kill('SIGKILL');
      reject(new Error(`FFmpeg timed out after ${Math.round(timeoutMs / 1000)}s`));
    }, timeoutMs);

    p.stderr.on('data', (d) => (err += d.toString()));

    p.on('close', (code, signal) => {
      clearTimeout(timer);
      if (code === 0) return resolve();
      if (signal === 'SIGKILL') {
        return reject(new Error('FFmpeg killed (likely OOM or timeout)'));
      }
      reject(new Error(err.slice(-2000) || `FFmpeg exited with code ${code}`));
    });

    p.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
  });
}

function savingsPercent(original: number, compressed: number): number {
  if (original <= 0) return 0;
  return ((original - compressed) / original) * 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

async function encodeVp9(
  inputPath: string,
  vp9: string,
  audio: string[],
  timeoutMs: number,
  crf: string,
  cpuUsed: string
): Promise<number> {
  await run(
    [
      '-hide_banner', '-y',
      '-i', inputPath,
      '-map', '0:v:0',
      '-map', '0:a:0?',
      '-c:v', COMPRESS.vp9.codec,
      '-crf', crf,
      '-b:v', '0',
      '-cpu-used', cpuUsed,
      '-deadline', 'realtime',
      '-row-mt', '1',
      '-threads', '2',
      '-pix_fmt', 'yuv420p',
      ...audio,
      '-sn',
      vp9,
    ],
    timeoutMs
  );

  if (!fs.existsSync(vp9) || fs.statSync(vp9).size === 0) {
    throw new Error('Compression failed (empty output)');
  }
  return fs.statSync(vp9).size;
}

async function encodeAv1(
  inputPath: string,
  out: string,
  audio: string[],
  timeoutMs: number,
  crf: string,
  preset: string
): Promise<number> {
  await run(
    [
      '-hide_banner', '-y',
      '-i', inputPath,
      '-map', '0:v:0',
      '-map', '0:a:0?',
      '-c:v', COMPRESS.av1.codec,
      '-preset', preset,
      '-crf', crf,
      '-pix_fmt', 'yuv420p',
      '-svtav1-params', 'lp=1:tune=0',
      '-threads', '2',
      ...audio,
      '-movflags', '+faststart',
      '-sn',
      out,
    ],
    timeoutMs
  );

  if (!fs.existsSync(out) || fs.statSync(out).size === 0) {
    throw new Error('AV1 produced empty output');
  }
  return fs.statSync(out).size;
}

/** Never return a larger file than the original. */
function preferSmaller(
  originalSize: number,
  candidatePath: string,
  candidateSize: number,
  originalPath: string,
  codec: string
): { outputPath: string; codec: string; compressedSize: number; savingsPercent: number } {
  if (candidateSize > 0 && candidateSize < originalSize) {
    return {
      outputPath: candidatePath,
      codec,
      compressedSize: candidateSize,
      savingsPercent: round1(savingsPercent(originalSize, candidateSize)),
    };
  }

  try {
    if (candidatePath !== originalPath && fs.existsSync(candidatePath)) {
      fs.unlinkSync(candidatePath);
    }
  } catch {}

  console.warn(
    `[compress] candidate ${candidateSize} >= original ${originalSize} — returning original`
  );
  return {
    outputPath: originalPath,
    codec: 'original',
    compressedSize: originalSize,
    savingsPercent: 0,
  };
}

/* ------------------------------------------------------------------ */
/* Service                                                             */
/* ------------------------------------------------------------------ */

export const compressionService = {
  decideCompression,
  detectContentFromPath,

  async compress(
    inputPath: string,
    opts: CompressOptions = {}
  ): Promise<CompressResult> {
    const dir = path.dirname(inputPath);
    const stem = path.basename(inputPath, path.extname(inputPath));
    const av1 = path.join(dir, `${stem}_av1.mp4`);
    const vp9 = path.join(dir, `${stem}_vp9.webm`);

    const mb = inputMb(inputPath);
    const originalSize = fs.statSync(inputPath).size;
    const av1Timeout = av1TimeoutFor(mb);
    const vp9Timeout = vp9TimeoutFor(mb);

    const platform: Platform = opts.platform ?? 'web';
    const isDemo = opts.tier === 'demo';

    // ---- 1. Scenario decision ----
    const base = decideCompression({
      network: opts.network ?? 'fast',
      device: opts.device ?? 'strong',
      sizeMB: mb,
      content: opts.content ?? detectContentFromPath(inputPath),
      isDemo,
      platform,
    });

    // ---- 2. Slow-connection override, then safety guards ----
    const forced = !!opts.forceVp9 && !isDemo;
    const decision = applyGuards(
      forced ? forceVp9Decision(base) : base,
      mb,
      opts.tier
    );

    console.log(
      `[compress] input=${mb.toFixed(1)}MB scenario=${decision.scenario} ` +
      `codec=${decision.codec} crf=${decision.crf} preset=${decision.preset} ` +
      `tier=${opts.tier ?? '-'} platform=${platform} forcedVp9=${forced} ` +
      `restore=${decision.shouldRestore ? decision.restoreModel : 'none'}`
    );

    // Original upload may carry AAC → always encode audio to Opus here.
    const audio = [
      '-c:a', COMPRESS.audio.codec,
      '-b:a', COMPRESS.audio.bitrate,
      '-ac', COMPRESS.audio.channels,
      '-ar', COMPRESS.audio.rate,
    ];

    const meta = { scenario: decision.scenario, decision };

    // ---- 3. VP9 path ----
    if (decision.codec === 'vp9') {
      const vp9Size = await encodeVp9(
        inputPath, vp9, audio, vp9Timeout,
        String(decision.crf), String(decision.preset)
      );
      const chosen = preferSmaller(originalSize, vp9, vp9Size, inputPath, COMPRESS.vp9.codec);
      return { ...chosen, usedVp9BecauseSlow: forced, ...meta };
    }

    // ---- 4. AV1 path ----
    try {
      const size = await encodeAv1(
        inputPath, av1, audio, av1Timeout,
        String(decision.crf), String(decision.preset)
      );
      const savings = savingsPercent(originalSize, size);

      // Early exit: first pass not smaller — return original immediately
      if (size >= originalSize) {
        console.warn('[compress] first pass not smaller — returning original');
        try { fs.unlinkSync(av1); } catch {}
        return {
          outputPath: inputPath,
          codec: 'original',
          compressedSize: originalSize,
          savingsPercent: 0,
          ...meta,
        };
      }

      // Stronger second pass only on smaller free files when savings still weak
      if (mb < LARGE_MB && savings < 40 && opts.tier === 'free') {
        const stronger = path.join(dir, `${stem}_av1_stronger.mp4`);
        try {
          const sSize = await encodeAv1(
            inputPath, stronger, audio,
            Math.min(av1Timeout, 20 * 60 * 1000),
            String(Math.min(42, decision.crf + 3)),
            String(Math.max(decision.preset, 9))
          );
          const sSavings = savingsPercent(originalSize, sSize);

          if (sSavings > savings + 5 && sSize < originalSize) {
            try { fs.unlinkSync(av1); } catch {}
            return {
              outputPath: stronger,
              codec: COMPRESS.av1.codec,
              compressedSize: sSize,
              savingsPercent: round1(sSavings),
              ...meta,
            };
          }
          try { fs.unlinkSync(stronger); } catch {}
        } catch {
          try { fs.unlinkSync(stronger); } catch {}
        }
      }

      return {
        ...preferSmaller(originalSize, av1, size, inputPath, COMPRESS.av1.codec),
        ...meta,
      };
    } catch (e: any) {
      console.warn('[compress] AV1 → VP9', e?.message?.slice?.(0, 200));
    }

    // ---- 5. VP9 fallback ----
    const fallbackCrf = String(Math.min(44, decision.crf + 2));
    const vp9Size = await encodeVp9(
      inputPath, vp9, audio, vp9Timeout, fallbackCrf, '8'
    );
    return {
      ...preferSmaller(originalSize, vp9, vp9Size, inputPath, COMPRESS.vp9.codec),
      ...meta,
    };
  },
};