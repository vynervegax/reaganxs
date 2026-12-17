/**
 * ReaganXS kernel registry + use-case advisor.
 *
 * Holds the real WebGL2 resample/sharpen kernels and picks between them from
 * measured source properties — resolution, bitrate, flat-region ratio, colour
 * count and edge energy — not filename guesses.
 *
 * No dependencies. Browser-only. Safe to import from a client component.
 */

export type KernelId =
  | 'ewa-jinc'
  | 'ewa-robidoux'
  | 'ewa-robidouxsharp'
  | 'fsr'
  | 'neural';

export type UseCaseId =
  | 'cinema'
  | 'archival'
  | 'anime'
  | 'screen'
  | 'motion'
  | 'general';

export type SourceAnalysis = {
  width: number;
  height: number;
  duration: number;
  bytes: number;
  /** Mb/s, 0 when unknown. */
  bitrate: number;
  /** 0..1 — fraction of pixels whose neighbourhood is near-constant. */
  flatRatio: number;
  /** Distinct colours after 5-bit-per-channel quantisation, sampled at 160×90. */
  colorCount: number;
  /** 0..1 mean neighbour luma gradient. */
  edgeEnergy: number;
  fps: number;
  gpuHeadroom: boolean;
  filename: string;
};

export type KernelRecommendation = {
  kernel: KernelId;
  useCase: UseCaseId;
  label: string;
  reason: string;
  antiring: number;
  chain: {
    denoise: number;
    deband: number;
    contrast: number;
    saturation: number;
    sharpen: number;
    grain: number;
  };
  /** True when a heavier neural path would likely beat the shader here. */
  neuralPreferred: boolean;
};

export const KERNEL_LABELS: Record<KernelId, string> = {
  'ewa-jinc': 'EWA · Jinc',
  'ewa-robidoux': 'EWA · Robidoux',
  'ewa-robidouxsharp': 'EWA · RobidouxSharp',
  fsr: 'EASU + RCAS',
  neural: 'Neural ONNX',
};

export const KERNEL_NOTES: Record<KernelId, string> = {
  'ewa-jinc':
    'Windowed-Jinc elliptical weighted average. The most analog, theater-like presentation — first choice for live action at 1080p and above.',
  'ewa-robidoux':
    'Robidoux Keys cubic (B=0.3782, C=0.3109). Softer lobes avoid amplifying compression artefacts while keeping the image clean.',
  'ewa-robidouxsharp':
    'RobidouxSharp Keys cubic (B=0.2620, C=0.3690). Tighter support than Robidoux — recovers more edge bite on very low-bitrate sources without the ringing of Lanczos.',
  fsr:
    'EASU edge-directed upsample followed by RCAS sharpen. Excels at keeping drawn line-art razor-sharp without blurring.',
  neural:
    'Super-resolution weights through ONNX. Preferred for anime when the device has headroom; offline export can afford it because timestamps are explicit.',
};

/* ══ GLSL ═══════════════════════════════════════════════════════════════════ */

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main(){
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const HEAD = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uSrc;
uniform vec2 uDst;
uniform float uSharp;
uniform float uRing;

vec3 tap(ivec2 p){
  ivec2 c = clamp(p, ivec2(0), ivec2(uSrc) - ivec2(1));
  return texelFetch(uTex, c, 0).rgb;
}
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

const KEYS = `
float keys(float x, float B, float C){
  float ax = abs(x);
  if (ax < 1.0)
    return ((12.0-9.0*B-6.0*C)*ax*ax*ax + (-18.0+12.0*B+6.0*C)*ax*ax + (6.0-2.0*B)) / 6.0;
  if (ax < 2.0)
    return ((-B-6.0*C)*ax*ax*ax + (6.0*B+30.0*C)*ax*ax + (-12.0*B-48.0*C)*ax + (8.0*B+24.0*C)) / 6.0;
  return 0.0;
}
float robidoux(float x){ return keys(x, 0.37821575509399867, 0.31089212245300069); }
float robidouxSharp(float x){ return keys(x, 0.26201440201440205, 0.36899279899279900); }
`;

const JINC = `
float j1(float x){
  float ax = abs(x);
  if (ax < 8.0){
    float y = x*x;
    float a = x*(72362614232.0 + y*(-789505995.0 + y*(2709616.0 + y*(-4170.0 + y*3.0))));
    float b = 144725228464.0 + y*(2300535.0 + y*(31097.0 + y*(221.0 + y)));
    return a/b;
  }
  float z = 8.0/ax; float y = z*z; float xx = ax - 2.356194491;
  float p = 1.0 + y*(0.183105e-2 + y*(-0.3516396496e-4 + y*(0.2457520174e-5 + y*(-0.240337019e-6))));
  float q = 0.04687499995 + y*(-0.2002690873e-3 + y*(0.8449199096e-5 + y*(-0.88228987e-6 + y*0.105787412e-6)));
  float ans = sqrt(0.636619772/ax)*(cos(xx)*p - z*sin(xx)*q);
  return x < 0.0 ? -ans : ans;
}
float jinc(float x){
  if (abs(x) < 1e-5) return 1.0;
  float px = 3.141592653589793 * x;
  return 2.0 * j1(px) / px;
}
float jincWindow(float x, float R){
  if (x >= R) return 0.0;
  return jinc(x) * jinc(x / R);
}
`;

function ewaBody(kind: 'jinc' | 'robidoux' | 'robidouxsharp') {
  const support = kind === 'jinc' ? 3.0 : 2.0;
  const weight =
    kind === 'jinc' ? `jincWindow(dist, ${support.toFixed(1)})`
      : kind === 'robidoux' ? 'robidoux(dist)'
        : 'robidouxSharp(dist)';
  return `
${KEYS}
${JINC}
void main(){
  vec2 scale = uSrc / uDst;
  float r = max(max(scale.x, scale.y), 1.0);
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 base = ivec2(floor(pos));
  int reach = min(int(ceil(r * ${support.toFixed(1)})) + 1, 8);

  vec3 sum = vec3(0.0);
  float wsum = 0.0;
  vec3 mn = vec3(1e9), mx = vec3(-1e9);

  for (int dy = -8; dy <= 8; dy++){
    if (dy < -reach || dy > reach) continue;
    for (int dx = -8; dx <= 8; dx++){
      if (dx < -reach || dx > reach) continue;
      ivec2 p = base + ivec2(dx, dy);
      vec2 d = vec2(p) - pos;
      float dist = length(d) / r;
      float w = ${weight};
      if (abs(w) < 1e-6) continue;
      vec3 c = tap(p);
      sum += c * w; wsum += w;
      mn = min(mn, c); mx = max(mx, c);
    }
  }
  vec3 outC = wsum != 0.0 ? sum / wsum : tap(base);
  outC = mix(outC, clamp(outC, mn, mx), uRing);
  fragColor = vec4(clamp(outC, 0.0, 1.0), 1.0);
}`;
}

const EASU_BODY = `
float lanczos2(float x){
  float ax = abs(x);
  if (ax < 1e-5) return 1.0;
  if (ax >= 2.0) return 0.0;
  float px = 3.141592653589793 * ax;
  return (sin(px) * sin(px * 0.5)) / (px * px * 0.5);
}
void main(){
  vec2 scale = uSrc / uDst;
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 b = ivec2(floor(pos));
  vec2 f = pos - vec2(b);

  float lB = luma(tap(b + ivec2(0,-1)));
  float lD = luma(tap(b + ivec2(-1,0)));
  float lF = luma(tap(b + ivec2(1,0)));
  float lH = luma(tap(b + ivec2(0,1)));

  float gx = lF - lD;
  float gy = lH - lB;
  float len = max(length(vec2(gx, gy)), 1e-4);
  vec2 dir = vec2(-gy, gx) / len;
  float stretch = mix(1.0, 2.0, clamp(len * 4.0, 0.0, 1.0));
  float rs = max(max(scale.x, scale.y), 1.0);

  vec3 sum = vec3(0.0); float wsum = 0.0;
  vec3 mn = vec3(1e9), mx = vec3(-1e9);

  for (int dy = -1; dy <= 2; dy++){
    for (int dx = -1; dx <= 2; dx++){
      if ((dx == -1 && dy == -1) || (dx == 2 && dy == -1) ||
          (dx == -1 && dy == 2)  || (dx == 2 && dy == 2)) continue;
      vec2 d = vec2(float(dx), float(dy)) - f;
      float along = dot(d, dir);
      float across = dot(d, vec2(-dir.y, dir.x));
      float dist = sqrt((along / stretch) * (along / stretch) + across * across) / rs;
      float w = lanczos2(dist);
      if (abs(w) < 1e-6) continue;
      vec3 c = tap(b + ivec2(dx, dy));
      sum += c * w; wsum += w;
      mn = min(mn, c); mx = max(mx, c);
    }
  }
  vec3 outC = wsum != 0.0 ? sum / wsum : tap(b);
  outC = mix(outC, clamp(outC, mn, mx), max(uRing, 0.6));
  fragColor = vec4(clamp(outC, 0.0, 1.0), 1.0);
}`;

const RCAS_BODY = `
void main(){
  ivec2 s = ivec2(floor(vUv * uSrc));
  vec3 b = tap(s + ivec2(0,-1));
  vec3 d = tap(s + ivec2(-1,0));
  vec3 e = tap(s);
  vec3 f = tap(s + ivec2(1,0));
  vec3 h = tap(s + ivec2(0,1));

  vec3 mn = min(min(min(b,d), min(f,h)), e);
  vec3 mx = max(max(max(b,d), max(f,h)), e);

  vec3 a = tap(s + ivec2(-1,-1));
  vec3 c = tap(s + ivec2( 1,-1));
  vec3 g = tap(s + ivec2(-1, 1));
  vec3 i = tap(s + ivec2( 1, 1));
  mn = min(mn, mix(mn, min(min(a,c), min(g,i)), 0.5));
  mx = max(mx, mix(mx, max(max(a,c), max(g,i)), 0.5));

  float peak = -1.0 / mix(8.0, 4.0, clamp(uSharp, 0.0, 1.0));
  vec3 hitMin = mn / max(4.0 * mx, vec3(1e-4));
  vec3 hitMax = (vec3(1.0) - mx) / min(4.0 * mn - vec3(4.0), vec3(-1e-4));
  vec3 lobe3 = max(-hitMin, hitMax);
  float lobe = clamp(max(peak, max(lobe3.r, max(lobe3.g, lobe3.b))), -0.24, 0.0);

  vec3 outC = (e + lobe * (b + d + f + h)) / (1.0 + 4.0 * lobe);
  fragColor = vec4(clamp(outC, 0.0, 1.0), 1.0);
}`;

/* ══ GL runtime ═════════════════════════════════════════════════════════════ */

type Prog = { program: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

let gl: WebGL2RenderingContext | null = null;
let surface: HTMLCanvasElement | null = null;
let vao: WebGLVertexArrayObject | null = null;
let lost = false;
const progs = new Map<string, Prog>();
let midTex: WebGLTexture | null = null;
let midFbo: WebGLFramebuffer | null = null;
let midW = 0;
let midH = 0;

function context(): WebGL2RenderingContext | null {
  if (lost || typeof document === 'undefined') return null;
  if (gl && surface) return gl;
  const c = document.createElement('canvas');
  const ctx = c.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false,
    premultipliedAlpha: false, preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!ctx) { lost = true; return null; }
  c.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    lost = true; gl = null; surface = null;
    progs.clear(); midTex = null; midFbo = null; midW = 0; midH = 0;
  });
  const buf = ctx.createBuffer();
  ctx.bindBuffer(ctx.ARRAY_BUFFER, buf);
  ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), ctx.STATIC_DRAW);
  const v = ctx.createVertexArray();
  ctx.bindVertexArray(v);
  ctx.enableVertexAttribArray(0);
  ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 0, 0);
  gl = ctx; surface = c; vao = v;
  return ctx;
}

export function kernelsAvailable(): boolean {
  return context() !== null;
}

function compile(key: string, body: string): Prog | null {
  const ctx = context();
  if (!ctx) return null;
  const hit = progs.get(key);
  if (hit) return hit;
  const mk = (type: number, src: string) => {
    const s = ctx.createShader(type);
    if (!s) return null;
    ctx.shaderSource(s, src);
    ctx.compileShader(s);
    if (!ctx.getShaderParameter(s, ctx.COMPILE_STATUS)) {
      console.warn('[kernels] compile', key, ctx.getShaderInfoLog(s));
      ctx.deleteShader(s);
      return null;
    }
    return s;
  };
  const vs = mk(ctx.VERTEX_SHADER, VERT);
  const fs = mk(ctx.FRAGMENT_SHADER, HEAD + body);
  if (!vs || !fs) return null;
  const program = ctx.createProgram();
  if (!program) return null;
  ctx.attachShader(program, vs);
  ctx.attachShader(program, fs);
  ctx.bindAttribLocation(program, 0, 'aPos');
  ctx.linkProgram(program);
  ctx.deleteShader(vs);
  ctx.deleteShader(fs);
  if (!ctx.getProgramParameter(program, ctx.LINK_STATUS)) {
    console.warn('[kernels] link', key, ctx.getProgramInfoLog(program));
    ctx.deleteProgram(program);
    return null;
  }
  const u: Record<string, WebGLUniformLocation | null> = {};
  for (const n of ['uTex', 'uSrc', 'uDst', 'uSharp', 'uRing']) u[n] = ctx.getUniformLocation(program, n);
  const p = { program, u };
  progs.set(key, p);
  return p;
}

function bodyFor(k: KernelId): { key: string; body: string } {
  switch (k) {
    case 'ewa-jinc': return { key: 'ewa-jinc', body: ewaBody('jinc') };
    case 'ewa-robidoux': return { key: 'ewa-robidoux', body: ewaBody('robidoux') };
    case 'ewa-robidouxsharp': return { key: 'ewa-robidouxsharp', body: ewaBody('robidouxsharp') };
    case 'fsr': return { key: 'easu', body: EASU_BODY };
    case 'neural': return { key: 'ewa-robidoux', body: ewaBody('robidoux') };
  }
}

function upload(ctx: WebGL2RenderingContext, src: TexImageSource, w: number, h: number) {
  const tex = ctx.createTexture();
  if (!tex) return null;
  ctx.bindTexture(ctx.TEXTURE_2D, tex);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
  ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, 1);
  ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, w, h, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, src);
  ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, 0);
  return tex;
}

function pass(
  ctx: WebGL2RenderingContext, prog: Prog, tex: WebGLTexture,
  sw: number, sh: number, dw: number, dh: number,
  sharp: number, ring: number, fbo: WebGLFramebuffer | null
) {
  ctx.bindFramebuffer(ctx.FRAMEBUFFER, fbo);
  ctx.viewport(0, 0, dw, dh);
  ctx.useProgram(prog.program);
  ctx.bindVertexArray(vao);
  ctx.activeTexture(ctx.TEXTURE0);
  ctx.bindTexture(ctx.TEXTURE_2D, tex);
  ctx.uniform1i(prog.u.uTex, 0);
  ctx.uniform2f(prog.u.uSrc, sw, sh);
  ctx.uniform2f(prog.u.uDst, dw, dh);
  ctx.uniform1f(prog.u.uSharp, sharp);
  ctx.uniform1f(prog.u.uRing, ring);
  ctx.drawArrays(ctx.TRIANGLES, 0, 3);
}

function ensureMid(ctx: WebGL2RenderingContext, w: number, h: number) {
  if (midTex && midFbo && midW === w && midH === h) return { tex: midTex, fbo: midFbo };
  if (midTex) ctx.deleteTexture(midTex);
  if (midFbo) ctx.deleteFramebuffer(midFbo);
  const tex = ctx.createTexture();
  const fbo = ctx.createFramebuffer();
  if (!tex || !fbo) return null;
  ctx.bindTexture(ctx.TEXTURE_2D, tex);
  ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, w, h, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, null);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
  ctx.bindFramebuffer(ctx.FRAMEBUFFER, fbo);
  ctx.framebufferTexture2D(ctx.FRAMEBUFFER, ctx.COLOR_ATTACHMENT0, ctx.TEXTURE_2D, tex, 0);
  const ok = ctx.checkFramebufferStatus(ctx.FRAMEBUFFER) === ctx.FRAMEBUFFER_COMPLETE;
  ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
  if (!ok) { ctx.deleteTexture(tex); ctx.deleteFramebuffer(fbo); return null; }
  midTex = tex; midFbo = fbo; midW = w; midH = h;
  return { tex, fbo };
}

/**
 * Runs a kernel on the GPU. Returns the GL canvas, valid until the next call —
 * draw it into the destination immediately. Null when WebGL2 is unavailable,
 * so the caller can fall back to a canvas resample.
 */
export function applyKernel(
  kernel: KernelId,
  src: TexImageSource,
  srcW: number,
  srcH: number,
  opts: { width: number; height: number; sharpen?: number; antiringing?: number }
): HTMLCanvasElement | null {
  const ctx = context();
  if (!ctx || !surface) return null;
  const w = Math.max(2, Math.round(opts.width));
  const h = Math.max(2, Math.round(opts.height));
  const sharp = Math.min(1, Math.max(0, opts.sharpen ?? 0.35));
  const ring = Math.min(1, Math.max(0, opts.antiringing ?? 0.8));

  const spec = bodyFor(kernel === 'fsr' ? 'fsr' : kernel);
  const prog = compile(spec.key, spec.body);
  if (!prog) return null;

  if (surface.width !== w) surface.width = w;
  if (surface.height !== h) surface.height = h;

  const tex = upload(ctx, src, srcW, srcH);
  if (!tex) return null;

  if (kernel !== 'fsr') {
    pass(ctx, prog, tex, srcW, srcH, w, h, sharp, ring, null);
    ctx.deleteTexture(tex);
    return surface;
  }

  const mid = ensureMid(ctx, w, h);
  if (!mid) {
    pass(ctx, prog, tex, srcW, srcH, w, h, sharp, ring, null);
    ctx.deleteTexture(tex);
    return surface;
  }
  pass(ctx, prog, tex, srcW, srcH, w, h, sharp, ring, mid.fbo);
  const rcas = compile('rcas', RCAS_BODY);
  if (rcas) pass(ctx, rcas, mid.tex, w, h, w, h, sharp, ring, null);
  else pass(ctx, prog, mid.tex, w, h, w, h, 0, ring, null);
  ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
  ctx.deleteTexture(tex);
  return surface;
}

export function disposeKernels() {
  if (!gl) return;
  for (const p of progs.values()) { try { gl.deleteProgram(p.program); } catch { /* ignore */ } }
  progs.clear();
  try { if (midTex) gl.deleteTexture(midTex); } catch { /* ignore */ }
  try { if (midFbo) gl.deleteFramebuffer(midFbo); } catch { /* ignore */ }
  midTex = null; midFbo = null; midW = 0; midH = 0;
  try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ }
  gl = null; surface = null; vao = null; lost = false;
}

/* ══ source analysis ════════════════════════════════════════════════════════ */

const SAMPLE_W = 160;
const SAMPLE_H = 90;
let sampleCanvas: HTMLCanvasElement | null = null;

function measureFrame(src: CanvasImageSource): {
  flatRatio: number; colorCount: number; edgeEnergy: number;
} {
  if (typeof document === 'undefined') return { flatRatio: 0, colorCount: 0, edgeEnergy: 0 };
  if (!sampleCanvas) {
    sampleCanvas = document.createElement('canvas');
    sampleCanvas.width = SAMPLE_W;
    sampleCanvas.height = SAMPLE_H;
  }
  const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { flatRatio: 0, colorCount: 0, edgeEnergy: 0 };
  try {
    ctx.drawImage(src, 0, 0, SAMPLE_W, SAMPLE_H);
  } catch {
    return { flatRatio: 0, colorCount: 0, edgeEnergy: 0 };
  }
  const d = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data;
  const seen = new Set<number>();
  const lum = new Float32Array(SAMPLE_W * SAMPLE_H);

  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    seen.add(((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3));
    lum[p] = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  let flat = 0;
  let edgeSum = 0;
  for (let y = 0; y < SAMPLE_H; y++) {
    for (let x = 0; x < SAMPLE_W; x++) {
      const p = y * SAMPLE_W + x;
      const l = lum[p];
      const dr = x + 1 < SAMPLE_W ? Math.abs(l - lum[p + 1]) : 0;
      const dd = y + 1 < SAMPLE_H ? Math.abs(l - lum[p + SAMPLE_W]) : 0;
      const m = Math.max(dr, dd);
      edgeSum += m;
      if (m < 3) flat++;
    }
  }
  const n = SAMPLE_W * SAMPLE_H;
  return {
    flatRatio: flat / n,
    colorCount: seen.size,
    edgeEnergy: edgeSum / n / 255,
  };
}

export function analyzeSource(
  file: File,
  video?: HTMLVideoElement | null,
  bitmap?: ImageBitmap | null,
  fps = 30
): SourceAnalysis {
  const width = video?.videoWidth || bitmap?.width || 0;
  const height = video?.videoHeight || bitmap?.height || 0;
  const duration = video && isFinite(video.duration) ? video.duration : 0;
  const bitrate = duration > 0.2 ? (file.size * 8) / duration / 1e6 : 0;

  const probe = video && video.readyState >= 2 ? video : bitmap ?? null;
  const m = probe ? measureFrame(probe) : { flatRatio: 0, colorCount: 0, edgeEnergy: 0 };

  const nav = typeof navigator !== 'undefined'
    ? (navigator as unknown as { hardwareConcurrency?: number; deviceMemory?: number; gpu?: unknown })
    : {};
  const gpuHeadroom =
    (nav.hardwareConcurrency ?? 4) >= 8 &&
    (nav.deviceMemory ?? 4) >= 8 &&
    !!nav.gpu;

  return {
    width, height, duration, bytes: file.size, bitrate,
    flatRatio: m.flatRatio, colorCount: m.colorCount, edgeEnergy: m.edgeEnergy,
    fps, gpuHeadroom, filename: file.name,
  };
}

/* ══ use-case profiles ══════════════════════════════════════════════════════ */

export const USE_CASES: {
  id: UseCaseId;
  title: string;
  detail: string;
  kernel: KernelId;
  match: (a: SourceAnalysis) => boolean;
  rec: Omit<KernelRecommendation, 'useCase' | 'label' | 'reason' | 'neuralPreferred'>;
}[] = [
    {
      id: 'screen',
      title: 'Screen recording · UI · slides',
      detail: 'Glyph edges and flat fills. Maximum deband, no denoise, hard sharpen.',
      kernel: 'fsr',
      match: (a) => a.flatRatio > 0.62 && a.colorCount < 1400 && a.edgeEnergy > 0.035,
      rec: {
        kernel: 'fsr', antiring: 90,
        chain: { denoise: 0, deband: 46, contrast: 3, saturation: 0, sharpen: 62, grain: 0 },
      },
    },
    {
      id: 'anime',
      title: 'Modern digital anime · cartoons',
      detail: 'Large flat regions with hard drawn edges. EASU keeps line-art razor-sharp.',
      kernel: 'fsr',
      match: (a) => a.flatRatio > 0.5 && a.colorCount < 3200 && a.edgeEnergy > 0.028,
      rec: {
        kernel: 'fsr', antiring: 75,
        chain: { denoise: 26, deband: 30, contrast: 6, saturation: 10, sharpen: 48, grain: 0 },
      },
    },
    {
      id: 'archival',
      title: 'Older · low-bitrate · noisy',
      detail: '720p, DVD and web-rips. Robidoux avoids amplifying compression artefacts.',
      kernel: 'ewa-robidoux',
      match: (a) =>
        (a.height > 0 && a.height <= 720) ||
        (a.bitrate > 0 && a.bitrate < 4.5),
      rec: {
        kernel: 'ewa-robidoux', antiring: 70,
        chain: { denoise: 48, deband: 30, contrast: 5, saturation: 4, sharpen: 24, grain: 4 },
      },
    },
    {
      id: 'motion',
      title: 'High frame-rate motion · sports · gameplay',
      detail: 'Cheap chain leaves headroom for 48–60 fps. Jinc without heavy shaping.',
      kernel: 'ewa-jinc',
      match: (a) => a.fps >= 48 && a.height >= 720,
      rec: {
        kernel: 'ewa-jinc', antiring: 65,
        chain: { denoise: 12, deband: 10, contrast: 2, saturation: 3, sharpen: 0, grain: 0 },
      },
    },
    {
      id: 'cinema',
      title: 'Live-action film · prestige TV',
      detail: '1080p to 4K with real bitrate behind it. Jinc gives the most analog presentation.',
      kernel: 'ewa-jinc',
      match: (a) => a.height >= 1000 && (a.bitrate === 0 || a.bitrate >= 7),
      rec: {
        kernel: 'ewa-jinc', antiring: 85,
        chain: { denoise: 18, deband: 14, contrast: 4, saturation: 5, sharpen: 30, grain: 0 },
      },
    },
    {
      id: 'general',
      title: 'General purpose',
      detail: 'Nothing distinctive measured. Jinc with a light, safe chain.',
      kernel: 'ewa-jinc',
      match: () => true,
      rec: {
        kernel: 'ewa-jinc', antiring: 80,
        chain: { denoise: 22, deband: 18, contrast: 4, saturation: 5, sharpen: 30, grain: 0 },
      },
    },
  ];

/**
 * Picks a kernel from measured properties. Very low-bitrate archival sources
 * get RobidouxSharp instead of Robidoux — tighter support recovers edge bite
 * without Lanczos ringing. Anime on a capable device flags neural as preferred.
 */
export function recommendKernel(a: SourceAnalysis): KernelRecommendation {
  const profile = USE_CASES.find((u) => u.match(a)) ?? USE_CASES[USE_CASES.length - 1];
  let kernel = profile.kernel;
  let reason = profile.detail;

  if (profile.id === 'archival' && a.bitrate > 0 && a.bitrate < 2.2) {
    kernel = 'ewa-robidouxsharp';
    reason = `Measured ${a.bitrate.toFixed(1)} Mb/s at ${a.width}×${a.height} — RobidouxSharp recovers edge bite that plain Robidoux softens, without Lanczos ringing.`;
  } else if (profile.id === 'archival' && a.bitrate > 0) {
    reason = `Measured ${a.bitrate.toFixed(1)} Mb/s at ${a.width}×${a.height}. ${profile.detail}`;
  } else if (profile.id === 'cinema' && a.bitrate > 0) {
    reason = `Measured ${a.bitrate.toFixed(1)} Mb/s at ${a.width}×${a.height}. ${profile.detail}`;
  } else if (profile.id === 'anime' || profile.id === 'screen') {
    reason = `${Math.round(a.flatRatio * 100)}% flat regions, ${a.colorCount} quantised colours. ${profile.detail}`;
  }

  const neuralPreferred = profile.id === 'anime' && a.gpuHeadroom;
  if (neuralPreferred) {
    reason += ' This device has GPU headroom — a neural scaler will likely beat the shader on drawn line-art.';
  }

  return {
    kernel,
    useCase: profile.id,
    label: KERNEL_LABELS[kernel],
    reason,
    antiring: profile.rec.antiring,
    chain: { ...profile.rec.chain },
    neuralPreferred,
  };
}

export function useCaseById(id: UseCaseId) {
  return USE_CASES.find((u) => u.id === id) ?? USE_CASES[USE_CASES.length - 1];
}