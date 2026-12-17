import fs from 'fs';
import path from 'path';
import { spawn, execFile, type ChildProcess } from 'child_process';
import {
  joulesPerCoreSecond, whFromJoules, joulesPerVideoMinute, whPerGbSaved,
} from '../core/policy';
import type { EnergyReport } from '../models/ProcessingJob';

export type EnergySource = 'rapl+nvidia' | 'rapl' | 'nvidia' | 'estimated' | 'unavailable';
export type { EnergyReport };

type RaplZone = { file: string; name: string; max: number };

const POWERCAP = '/sys/class/powercap';
const HW_CLASS = '/sys/class/hwmon';

let cachedZones: RaplZone[] | null = null;
let nvidiaAvailable: boolean | null = null;

function readInt(p: string): number | null {
  try { const n = Number(fs.readFileSync(p, 'utf8').trim()); return Number.isFinite(n) ? n : null; }
  catch { return null; }
}
function readText(p: string): string | null {
  try { return fs.readFileSync(p, 'utf8').trim(); } catch { return null; }
}

function discoverRapl(): RaplZone[] {
  if (cachedZones) return cachedZones;
  const out: RaplZone[] = [];
  try {
    for (const entry of fs.readdirSync(POWERCAP)) {
      const dir = path.join(POWERCAP, entry);
      const name = readText(path.join(dir, 'name')) ?? '';
      if (!/^package-\d+$/.test(name) && name !== 'psys') continue;
      const max = readInt(path.join(dir, 'max_energy_range_uj'));
      if (max && readInt(path.join(dir, 'energy_uj')) !== null) {
        out.push({ file: path.join(dir, 'energy_uj'), name, max });
      }
    }
  } catch { /* powercap absent */ }

  if (out.length === 0) {
    try {
      for (const hw of fs.readdirSync(HW_CLASS)) {
        const dir = path.join(HW_CLASS, hw);
        if ((readText(path.join(dir, 'name')) ?? '') !== 'amd_energy') continue;
        for (const f of fs.readdirSync(dir)) {
          if (!/^energy\d+_input$/.test(f)) continue;
          const label = readText(path.join(dir, f.replace('_input', '_label'))) ?? '';
          if (label && !/package|socket/i.test(label)) continue;
          if (readInt(path.join(dir, f)) !== null) {
            out.push({ file: path.join(dir, f), name: label || f, max: 0 });
          }
        }
      }
    } catch { /* hwmon absent */ }
  }
  cachedZones = out;
  return out;
}

function raplRead(): number | null {
  const zones = discoverRapl();
  if (!zones.length) return null;
  let total = 0, any = false;
  for (const z of zones) {
    const v = readInt(z.file);
    if (v !== null) { total += v; any = true; }
  }
  return any ? total : null;
}

function raplDelta(start: number, end: number): number {
  const zones = discoverRapl();
  const max = zones.reduce((m, z) => Math.max(m, z.max), 0);
  let d = end - start;
  if (d < 0 && max > 0) d += max * zones.length;
  return Math.max(0, d) / 1e6;
}

async function probeNvidia(): Promise<boolean> {
  if (nvidiaAvailable !== null) return nvidiaAvailable;
  nvidiaAvailable = await new Promise<boolean>((resolve) => {
    execFile('nvidia-smi', ['--query-gpu=power.draw', '--format=csv,noheader,nounits'],
      { timeout: 4000 }, (err, stdout) => resolve(!err && /^\s*\d+(\.\d+)?\s*$/m.test(String(stdout))));
  });
  return nvidiaAvailable;
}

function procBusyJiffies(): number | null {
  const line = readText('/proc/stat')?.split('\n')[0];
  if (!line || !line.startsWith('cpu ')) return null;
  const n = line.trim().split(/\s+/).slice(1).map(Number);
  if (n.length < 5 || n.some((x) => !Number.isFinite(x))) return null;
  return n.reduce((a, b) => a + b, 0) - ((n[3] ?? 0) + (n[4] ?? 0));
}

export type EnergyMeter = {
  stop(videoSeconds?: number, bytesSaved?: number): Promise<EnergyReport>;
  cancel(): void;
};

class Meter implements EnergyMeter {
  private t0 = performance.now();
  private rapl0: number | null;
  private busy0: number | null;
  private gpu: ChildProcess | null = null;
  private gpuSamples: Array<{ t: number; w: number }> = [];
  private stopped = false;

  constructor(useNvidia: boolean) {
    this.rapl0 = raplRead();
    this.busy0 = procBusyJiffies();
    if (useNvidia) this.startGpu();
  }

  private startGpu() {
    try {
      const p = spawn('nvidia-smi',
        ['--query-gpu=power.draw', '--format=csv,noheader,nounits', '-lms', '250'],
        { stdio: ['ignore', 'pipe', 'ignore'] });
      let buf = '';
      p.stdout.on('data', (d) => {
        buf += d.toString();
        const lines = buf.split('\n');
        buf = lines.pop() ?? '';
        const now = performance.now();
        for (const l of lines) {
          const w = l.split(',').map((x) => Number(x.trim()))
            .filter((x) => Number.isFinite(x)).reduce((a, b) => a + b, 0);
          if (w > 0) this.gpuSamples.push({ t: now, w });
        }
      });
      p.on('error', () => { this.gpu = null; });
      this.gpu = p;
    } catch { this.gpu = null; }
  }

  private gpuJoules(): number | null {
    const s = this.gpuSamples;
    if (s.length < 2) return null;
    let j = 0;
    for (let i = 1; i < s.length; i++) j += ((s[i].w + s[i - 1].w) / 2) * ((s[i].t - s[i - 1].t) / 1000);
    return j;
  }

  private empty(durationMs = 0): EnergyReport {
    return {
      joules: 0, source: 'unavailable', cpuJoules: null, gpuJoules: null, wattsAvg: null,
      durationMs: Math.round(durationMs), joulesPerMinute: null, whPerGbSaved: null, wh: 0,
      estimateBasis: 'No power counter available in this container.',
    };
  }

  cancel() {
    if (this.stopped) return;
    this.stopped = true;
    try { this.gpu?.kill('SIGTERM'); } catch { /* ignore */ }
    this.gpu = null;
  }

  async stop(videoSeconds = 0, bytesSaved = 0): Promise<EnergyReport> {
    if (this.stopped) return this.empty();
    this.stopped = true;
    const durationMs = performance.now() - this.t0;

    const rapl1 = raplRead();
    const cpuJ = this.rapl0 !== null && rapl1 !== null ? raplDelta(this.rapl0, rapl1) : null;

    try { this.gpu?.kill('SIGTERM'); } catch { /* ignore */ }
    await new Promise((r) => setTimeout(r, 60));
    const gpuJ = this.gpuJoules();
    this.gpu = null;

    let joules = 0;
    let source: EnergySource;
    let estimateBasis: string | undefined;

    if (cpuJ !== null && gpuJ !== null) { joules = cpuJ + gpuJ; source = 'rapl+nvidia'; }
    else if (cpuJ !== null) { joules = cpuJ; source = 'rapl'; }
    else if (gpuJ !== null) { joules = gpuJ; source = 'nvidia'; }
    else {
      const busy1 = procBusyJiffies();
      if (this.busy0 === null || busy1 === null) return this.empty(durationMs);
      const coreSeconds = Math.max(0, busy1 - this.busy0) / 100;
      joules = coreSeconds * joulesPerCoreSecond();
      source = 'estimated';
      estimateBasis = `${coreSeconds.toFixed(2)} busy core-seconds × 6 W (no RAPL/GPU counter readable)`;
    }

    return {
      joules: Math.round(joules * 1000) / 1000,
      source,
      cpuJoules: cpuJ !== null ? Math.round(cpuJ * 1000) / 1000 : null,
      gpuJoules: gpuJ !== null ? Math.round(gpuJ * 1000) / 1000 : null,
      wattsAvg: durationMs > 0 ? Math.round((joules / (durationMs / 1000)) * 100) / 100 : null,
      durationMs: Math.round(durationMs),
      estimateBasis: estimateBasis ?? null,
      joulesPerMinute: joulesPerVideoMinute(joules, videoSeconds),
      whPerGbSaved: whPerGbSaved(joules, bytesSaved),
      wh: whFromJoules(joules),
    };
  }
}

export const energyService = {
  async capabilities() {
    const zones = discoverRapl();
    return {
      rapl: zones.length > 0,
      raplZones: zones.map((z) => z.name),
      nvidia: await probeNvidia(),
      procStat: procBusyJiffies() !== null,
    };
  },
  async start(): Promise<EnergyMeter> { return new Meter(await probeNvidia()); },
  startSync(): EnergyMeter { return new Meter(nvidiaAvailable === true); },
};