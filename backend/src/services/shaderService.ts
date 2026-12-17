import { encoderCapabilityService } from './encoderCapabilityService';
import type { ShaderMethod } from '../core/policy';

export type ShaderPlan = {
  method: ShaderMethod;
  vf: string;
  engine: 'libplacebo' | 'ffmpeg';
  exact: boolean;
  notes: string[];
};

export type ShaderOpts = {
  width: number; height: number;
  sharpen?: number; deband?: boolean; grain?: number;
};

const PLACEBO_UPSCALER: Record<ShaderMethod, string> = {
  'ewa-jinc': 'ewa_lanczos',
  'ewa-robidoux': 'ewa_robidoux',
  easu: 'ewa_lanczossharp',
  fsr: 'ewa_lanczossharp',
  rcas: 'ewa_lanczos',
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export const shaderService = {
  async capabilities() {
    const c = await encoderCapabilityService.caps();
    return { libplacebo: c.filters.libplacebo, cas: c.filters.cas, zscale: c.filters.zscale };
  },

  async plan(method: ShaderMethod, opts: ShaderOpts): Promise<ShaderPlan> {
    const caps = await this.capabilities();
    const w = Math.max(2, Math.round(opts.width));
    const h = Math.max(2, Math.round(opts.height));
    const sharpen = clamp01(opts.sharpen ?? 0.35);
    const notes: string[] = [];
    const parts: string[] = [];

    if (caps.libplacebo) {
      const pb = [
        `w=${w}`, `h=${h}`,
        `upscaler=${PLACEBO_UPSCALER[method]}`,
        'downscaler=mitchell',
        `antiringing=${(0.8).toFixed(2)}`,
      ];
      if (opts.deband !== false) pb.push('deband=true', 'deband_iterations=2', 'deband_threshold=4');
      const grain = opts.grain ?? 0;
      pb.push(`deband_grain=${Math.round(grain > 0 ? grain * 12 : 4)}`);
      parts.push(`libplacebo=${pb.join(':')}`);

      if (method === 'easu' || method === 'fsr') {
        notes.push('EASU has no FFmpeg equivalent; libplacebo ewa_lanczossharp is used server-side. The browser kernel is exact.');
      }
      if ((method === 'rcas' || method === 'fsr') && caps.cas && sharpen > 0) {
        parts.push(`cas=${(sharpen * 0.9).toFixed(3)}`);
        notes.push('RCAS requested; server-side uses FidelityFX CAS. Browser path runs true RCAS.');
      }
      return {
        method, vf: parts.join(','), engine: 'libplacebo',
        exact: method === 'ewa-jinc' || method === 'ewa-robidoux',
        notes,
      };
    }

    notes.push('FFmpeg built without libplacebo; separable resampler used instead of true EWA.');
    parts.push(`scale=${w}:${h}:flags=lanczos+accurate_rnd+full_chroma_int`);
    if (opts.deband !== false) parts.push('gradfun=1.2:8');
    if (caps.cas && sharpen > 0 && (method === 'rcas' || method === 'fsr' || method === 'easu')) {
      parts.push(`cas=${(sharpen * 0.8).toFixed(3)}`);
    } else if (sharpen > 0) {
      parts.push(`unsharp=5:5:${(sharpen * 1.1).toFixed(2)}:5:5:${(sharpen * 0.4).toFixed(2)}`);
    }
    if ((opts.grain ?? 0) > 0) parts.push(`noise=alls=${Math.round((opts.grain as number) * 14)}:allf=t`);
    return { method, vf: parts.join(','), engine: 'ffmpeg', exact: false, notes };
  },

  enhanceChain(opts: { maxWidth: number; strength: 'light' | 'normal' | 'strong' }): string {
    const s = opts.strength;
    const dn = s === 'light' ? '1.2:1.2:2.2:2.2' : s === 'strong' ? '1.6:1.6:3:3' : '1.3:1.3:2.5:2.5';
    const eq = s === 'light' ? '1.03:saturation=1.02' : s === 'strong' ? '1.05:saturation=1.04' : '1.04:saturation=1.03';
    const sh = s === 'light' ? '0.9:5:5:0.45' : s === 'strong' ? '1.15:5:5:0.55' : '0.95:5:5:0.5';
    return [
      `scale='min(${opts.maxWidth},iw)':-2:flags=lanczos+accurate_rnd`,
      `hqdn3d=${dn}`,
      `eq=contrast=${eq}`,
      `unsharp=5:5:${sh}`,
    ].join(',');
  },
};