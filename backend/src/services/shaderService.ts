import { encoderCapabilityService } from './encoderCapabilityService';
import type { ShaderMethod } from '../core/policy';

export type ShaderPlan = {
  method: ShaderMethod;
  /** FFmpeg -vf value. */
  vf: string;
  engine: 'libplacebo' | 'ffmpeg';
  /** true only when the named algorithm is genuinely executed. */
  exact: boolean;
  notes: string[];
};

export type ShaderOpts = {
  width: number;
  height: number;
  /** RCAS / CAS strength, 0..1. */
  sharpen?: number;
  deband?: boolean;
  grain?: number;
};

const PLACERBO_UPSCALER: Record<string, string> = {
  'ewa-jinc': 'ewa_lanczos',
  'ewa-robidoux': 'ewa_robidoux',
  easu: 'ewa_lanczossharp',
  fsr: 'ewa_lanczossharp',
  rcas: 'ewa_lanczos',
};

function clamp01(v: number) { return Math.min(1, Math.max(0, v)); }

export const shaderService = {
  async capabilities() {
    const c = await encoderCapabilityService.caps();
    return { libplacebo: c.filters.libplacebo, cas: c.filters.cas, zscale: c.filters.zscale };
  },

  /**
   * Builds the filter graph for a named shader.
   *
   * libplacebo executes true EWA (elliptical weighted average) resamplers.
   * EASU and RCAS are AMD FidelityFX algorithms with no FFmpeg equivalent;
   * when libplacebo is absent, or when EASU/RCAS is requested, the graph is
   * an approximation and `exact` is false so the report never overclaims.
   * The browser shader path in apps/web/src/lib/shaders.ts runs the real
   * EASU/RCAS kernels.
   */
  async plan(method: ShaderMethod, opts: ShaderOpts): Promise<ShaderPlan> {
    const caps = await this.capabilities();
    const { width: w, height: h } = opts;
    const sharpen = clamp01(opts.sharpen ?? 0.35);
    const notes: string[] = [];
    const parts: string[] = [];

    if (caps.libplacebo) {
      const up = PLACERBO_UPSCALER[method] ?? 'ewa_lanczos';
      const pb: string[] = [`w=${w}`, `h=${h}`, `upscaler=${up}`, 'downscaler=mitchell', 'antiringing=0.8'];
      if (opts.deband !== false) {
        pb.push('deband=true', 'deband_iterations=2', 'deband_threshold=4', 'deband_grain=4');
      }
      if (typeof opts.grain === 'number' && opts.grain > 0) {
        pb.push(`deband_grain=${Math.round(opts.grain * 12)}`);
      }
      parts.push(`format=yuv420p,hwupload,libplacebo=${pb.join(':')},hwdownload,format=yuv420p`);

      const exact = method === 'ewa-jinc' || method === 'ewa-robidoux';
      if (method === 'easu' || method === 'fsr') {
        notes.push('EASU has no FFmpeg equivalent; libplacebo ewa_lanczossharp is used server-side. The browser shader path runs the true EASU kernel.');
      }
      if (method === 'rcas' || method === 'fsr') {
        if (caps.cas && sharpen > 0) {
          parts.push(`cas=${(sharpen * 0.9).toFixed(3)}`);
          notes.push('RCAS requested; server-side uses FidelityFX CAS (the predecessor). Browser path runs true RCAS.');
        }
      }
      if (method === 'ewa-jinc') {
        notes.push('Jinc-windowed EWA maps to libplacebo ewa_lanczos, the windowed-sinc member of the EWA family.');
      }
      return {
        method, vf: parts.join(','), engine: 'libplacebo',
        exact: exact && !(method === 'fsr'),
        notes,
      };
    }

    // No libplacebo — separable approximation, honestly labelled.
    notes.push('FFmpeg built without libplacebo; separable resampler used instead of true EWA. Browser shader path is exact.');
    parts.push(`scale=${w}:${h}:flags=lanczos+accurate_rnd+full_chroma_int`);
    if (opts.deband !== false) parts.push('gradfun=1.2:8');
    if (caps.cas && sharpen > 0 && (method === 'rcas' || method === 'fsr' || method === 'easu')) {
      parts.push(`cas=${(sharpen * 0.8).toFixed(3)}`);
    } else if (sharpen > 0) {
      parts.push(`unsharp=5:5:${(sharpen * 1.1).toFixed(2)}:5:5:${(sharpen * 0.4).toFixed(2)}`);
    }
    if (typeof opts.grain === 'number' && opts.grain > 0) {
      parts.push(`noise=alls=${Math.round(opts.grain * 14)}:allf=t`);
    }
    return { method, vf: parts.join(','), engine: 'ffmpeg', exact: false, notes };
  },

  /** Plain grade/denoise chain used when no shader is selected. */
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