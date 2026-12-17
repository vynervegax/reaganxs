import fs from 'fs';
import { spawn } from 'child_process';
import {
  type EncoderId, type Priority, encoderPreference, encoderKind, isHardware,
} from '../core/policy';

export type EncoderProbe = {
  id: EncoderId;
  available: boolean;
  reason?: string;
  initArgs: string[];
  preArgs: string[];
};

export type EncoderCaps = {
  probedAt: number;
  encoders: Record<EncoderId, EncoderProbe>;
  vaapiDevice: string | null;
  filters: { libplacebo: boolean; cas: boolean; libvmaf: boolean; zscale: boolean };
};

const IDS: EncoderId[] = ['av1_nvenc', 'av1_qsv', 'av1_vaapi', 'libsvtav1', 'libvpx-vp9'];
const PROBE_TTL_MS = 10 * 60 * 1000;

let cache: EncoderCaps | null = null;
let inflight: Promise<EncoderCaps> | null = null;

function run(args: string[], timeoutMs: number): Promise<{ ok: boolean; err: string }> {
  return new Promise((resolve) => {
    let p;
    try { p = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] }); }
    catch { return resolve({ ok: false, err: 'spawn failed' }); }
    let err = '';
    const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { /* ignore */ } }, timeoutMs);
    p.stderr.on('data', (d) => { if (err.length < 4000) err += d.toString(); });
    p.on('close', (code) => { clearTimeout(t); resolve({ ok: code === 0, err }); });
    p.on('error', (e) => { clearTimeout(t); resolve({ ok: false, err: e.message }); });
  });
}

function findVaapiDevice(): string | null {
  try {
    const dri = '/dev/dri';
    const nodes = fs.readdirSync(dri).filter((n) => /^renderD\d+$/.test(n)).sort();
    for (const n of nodes) {
      const p = `${dri}/${n}`;
      try { fs.accessSync(p, fs.constants.R_OK | fs.constants.W_OK); return p; } catch { /* next */ }
    }
  } catch { /* no dri */ }
  return null;
}

const LAVFI = ['-f', 'lavfi', '-i', 'color=c=black:s=320x240:r=30', '-frames:v', '1'];

function probeArgs(id: EncoderId, vaapi: string | null): { init: string[]; pre: string[]; test: string[] } {
  switch (id) {
    case 'av1_nvenc': {
      const init: string[] = [];
      const pre = ['-c:v', 'av1_nvenc', '-preset', 'p1', '-cq', '40'];
      return { init, pre, test: [...LAVFI, ...pre, '-f', 'null', '-'] };
    }
    case 'av1_qsv': {
      const init = ['-init_hw_device', 'qsv=q:hw', '-filter_hw_device', 'q'];
      const pre = ['-c:v', 'av1_qsv', '-preset', 'veryfast', '-global_quality', '40'];
      return {
        init, pre,
        test: [...init, ...LAVFI, '-vf', 'format=nv12,hwupload=extra_hw_frames=8', ...pre, '-f', 'null', '-'],
      };
    }
    case 'av1_vaapi': {
      if (!vaapi) return { init: [], pre: [], test: [] };
      const init = ['-init_hw_device', `vaapi=v:${vaapi}`, '-filter_hw_device', 'v'];
      const pre = ['-c:v', 'av1_vaapi', '-qp', '40'];
      return {
        init, pre,
        test: [...init, ...LAVFI, '-vf', 'format=nv12,hwupload', ...pre, '-f', 'null', '-'],
      };
    }
    case 'libsvtav1': {
      const pre = ['-c:v', 'libsvtav1', '-preset', '12', '-crf', '40'];
      return { init: [], pre, test: [...LAVFI, ...pre, '-f', 'null', '-'] };
    }
    case 'libvpx-vp9': {
      const pre = ['-c:v', 'libvpx-vp9', '-cpu-used', '8', '-deadline', 'realtime', '-crf', '40', '-b:v', '0'];
      return { init: [], pre, test: [...LAVFI, ...pre, '-f', 'null', '-'] };
    }
  }
}

async function probeFilters(): Promise<EncoderCaps['filters']> {
  const { err } = await run(['-hide_banner', '-filters'], 15_000);
  const has = (n: string) => new RegExp(`^\\s*[A-Z.]+\\s+${n}\\s`, 'm').test(err);
  return {
    libplacebo: has('libplacebo'),
    cas: has('cas'),
    libvmaf: has('libvmaf'),
    zscale: has('zscale'),
  };
}

async function build(): Promise<EncoderCaps> {
  const vaapi = findVaapiDevice();
  const encoders = {} as Record<EncoderId, EncoderProbe>;

  for (const id of IDS) {
    const { init, pre, test } = probeArgs(id, vaapi);
    if (test.length === 0) {
      encoders[id] = { id, available: false, reason: 'no usable /dev/dri render node', initArgs: [], preArgs: [] };
      continue;
    }
    const r = await run(['-hide_banner', '-loglevel', 'error', ...test], 25_000);
    encoders[id] = {
      id,
      available: r.ok,
      reason: r.ok ? undefined : r.err.slice(-300).replace(/\s+/g, ' ').trim() || 'probe encode failed',
      initArgs: init,
      preArgs: pre,
    };
    if (r.ok) console.log(`[encoder] ${id} available`);
    else console.log(`[encoder] ${id} unavailable — ${encoders[id].reason}`);
  }

  return { probedAt: Date.now(), encoders, vaapiDevice: vaapi, filters: await probeFilters() };
}

export const encoderCapabilityService = {
  async caps(force = false): Promise<EncoderCaps> {
    if (!force && cache && Date.now() - cache.probedAt < PROBE_TTL_MS) return cache;
    if (!force && inflight) return inflight;
    inflight = build().finally(() => { inflight = null; });
    cache = await inflight;
    return cache;
  },

  /** First available encoder in the priority order. Always resolves — VP9 is the floor. */
  async pick(priority: Priority, force = false): Promise<{ probe: EncoderProbe; caps: EncoderCaps }> {
    const caps = await this.caps(force);
    for (const id of encoderPreference(priority)) {
      const p = caps.encoders[id];
      if (p?.available) return { probe: p, caps };
    }
    const vp9 = caps.encoders['libvpx-vp9'];
    if (vp9?.available) return { probe: vp9, caps };
    throw new Error('No royalty-free video encoder available (need libsvtav1 or libvpx-vp9).');
  },

  async fallbackAfter(id: EncoderId, priority: Priority): Promise<EncoderProbe | null> {
    const caps = await this.caps();
    const order = encoderPreference(priority);
    const from = order.indexOf(id);
    for (let i = from + 1; i < order.length; i++) {
      const p = caps.encoders[order[i]];
      if (p?.available) return p;
    }
    return null;
  },

  summary(caps: EncoderCaps) {
    return {
      hardware: IDS.filter((i) => isHardware(i) && caps.encoders[i]?.available),
      software: IDS.filter((i) => !isHardware(i) && caps.encoders[i]?.available),
      vaapiDevice: caps.vaapiDevice,
      filters: caps.filters,
      kinds: Object.fromEntries(IDS.map((i) => [i, encoderKind(i)])),
    };
  },
};