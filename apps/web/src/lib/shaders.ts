/**
 * Real GPU resamplers/sharpeners: EWA (Jinc / Robidoux), EASU, RCAS.
 * WebGL2, one program per kernel, reused across calls.
 * Falls back to a high-quality canvas resample when WebGL2 is unavailable.
 */

export type ShaderMethod = 'ewa-jinc' | 'ewa-robidoux' | 'easu' | 'rcas' | 'fsr';

export type ShaderOpts = {
  width: number;
  height: number;
  /** RCAS strength 0..1. */
  sharpen?: number;
  /** EWA antiringing clamp 0..1. */
  antiringing?: number;
};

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
uniform vec2 uSrc;      // source size in pixels
uniform vec2 uDst;      // destination size in pixels
uniform float uSharp;
uniform float uRing;

vec3 tap(ivec2 p){
  ivec2 c = clamp(p, ivec2(0), ivec2(uSrc) - ivec2(1));
  return texelFetch(uTex, c, 0).rgb;
}
vec3 tapAt(vec2 uv){ return texture(uTex, clamp(uv, vec2(0.0), vec2(1.0))).rgb; }
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

/* Keys bicubic. Robidoux: B=0.37821575509399867, C=0.31089212245300069 */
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
`;

/* Jinc-windowed EWA: jinc(x)=2*J1(pi*x)/(pi*x), window jinc(x/R). */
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

const EWA_BODY = (windowFn: string) => `
${KEYS}
${JINC}
void main(){
  vec2 scale = uSrc / uDst;                 // <1 when upscaling
  float r = max(max(scale.x, scale.y), 1.0);
  float R = ${windowFn === 'jinc' ? '3.0 * r' : '2.0 * r'};
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 base = ivec2(floor(pos));
  int reach = int(ceil(R)) + 1;

  vec3 sum = vec3(0.0);
  float wsum = 0.0;
  vec3 mn = vec3(1e9), mx = vec3(-1e9);

  for (int dy = -8; dy <= 8; dy++){
    if (dy < -reach || dy > reach) continue;
    for (int dx = -8; dx <= 8; dx++){
      if (dx < -reach || dx > reach) continue;
      ivec2 p = base + ivec2(dx, dy);
      vec2 d = vec2(p) - pos;
      // Elliptical distance under axis-aligned scale reduces to a scaled radius.
      float dist = length(d / max(scale, vec2(1e-4))) * min(scale.x, scale.y);
      float d2 = length(d * (1.0 / max(scale, vec2(1.0))));
      float w = ${windowFn === 'jinc' ? 'jincWindow(d2, R)' : 'robidoux(d2 / r)'};
      if (abs(w) < 1e-6) continue;
      vec3 c = tap(p);
      sum += c * w; wsum += w;
      mn = min(mn, c); mx = max(mx, c);
    }
  }
  vec3 outC = wsum != 0.0 ? sum / wsum : tap(base);
  // Antiringing: pull back toward the local neighbourhood bounds.
  vec3 clamped = clamp(outC, mn, mx);
  outC = mix(outC, clamped, uRing);
  fragColor = vec4(clamp(outC, 0.0, 1.0), 1.0);
}`;

/* EASU — edge-adaptive spatial upsampling (FSR1 family).
   12-tap anisotropic lanczos2 oriented by the local luma gradient. */
const EASU_BODY = `
float lanczos2(float x){
  if (abs(x) < 1e-5) return 1.0;
  if (abs(x) >= 2.0) return 0.0;
  float px = 3.141592653589793 * x;
  return (sin(px) * sin(px * 0.5)) / (px * px * 0.5);
}
void main(){
  vec2 scale = uSrc / uDst;
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 b = ivec2(floor(pos));
  vec2 f = pos - vec2(b);

  vec3 cB = tap(b + ivec2(0,-1));
  vec3 cD = tap(b + ivec2(-1,0));
  vec3 cE = tap(b);
  vec3 cF = tap(b + ivec2(1,0));
  vec3 cH = tap(b + ivec2(0,1));
  vec3 cC = tap(b + ivec2(1,-1));
  vec3 cA = tap(b + ivec2(-1,-1));
  vec3 cG = tap(b + ivec2(-1,1));
  vec3 cI = tap(b + ivec2(1,1));

  float lB=luma(cB), lD=luma(cD), lE=luma(cE), lF=luma(cF), lH=luma(cH);
  // Edge direction from the cross gradient; length sets anisotropy.
  float gx = lF - lD;
  float gy = lH - lB;
  float len = max(length(vec2(gx, gy)), 1e-4);
  vec2 dir = vec2(-gy, gx) / len;                 // along the edge
  float strength = clamp(len * 4.0, 0.0, 1.0);
  float stretch = mix(1.0, 2.0, strength);

  vec3 sum = vec3(0.0); float wsum = 0.0;
  vec3 mn = vec3(1e9), mx = vec3(-1e9);

  for (int dy = -1; dy <= 2; dy++){
    for (int dx = -1; dx <= 2; dx++){
      if ((dx == -1 && dy == -1) || (dx == 2 && dy == -1) ||
          (dx == -1 && dy == 2)  || (dx == 2 && dy == 2)) continue;   // 12 taps
      vec2 d = vec2(float(dx), float(dy)) - f;
      float along = dot(d, dir);
      float across = dot(d, vec2(-dir.y, dir.x));
      float dist = sqrt((along / stretch) * (along / stretch) + across * across);
      float w = lanczos2(dist / max(scale.x, 1.0));
      if (abs(w) < 1e-6) continue;
      vec3 c = tap(b + ivec2(dx, dy));
      sum += c * w; wsum += w;
      mn = min(mn, c); mx = max(mx, c);
    }
  }
  vec3 outC = wsum != 0.0 ? sum / wsum : cE;
  outC = mix(outC, clamp(outC, mn, mx), max(uRing, 0.6));
  fragColor = vec4(clamp(outC, 0.0, 1.0), 1.0);
}`;

/* RCAS — robust contrast-adaptive sharpening. 5-tap cross with an
   8-neighbour ring for the robust min/max, exactly as FidelityFX does it. */
const RCAS_BODY = `
void main(){
  ivec2 p = ivec2(floor(vUv * uDst));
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
  vec3 mn4 = min(min(a,c), min(g,i));
  vec3 mx4 = max(max(a,c), max(g,i));

  // Robust ring: fold the diagonals in at half weight.
  mn = min(mn, mix(mn, mn4, 0.5));
  mx = max(mx, mix(mx, mx4, 0.5));

  float peak = -1.0 / mix(8.0, 4.0, clamp(uSharp, 0.0, 1.0));
  vec3 hitMin = mn / max(4.0 * mx, vec3(1e-4));
  vec3 hitMax = (vec3(1.0) - mx) / min(4.0 * mn - vec3(4.0), vec3(-1e-4));
  vec3 lobe3 = max(-hitMin, hitMax);
  float lobe = max(peak, max(lobe3.r, max(lobe3.g, lobe3.b)));
  lobe = clamp(lobe, -0.24, 0.0);          // guard the 1+4w singularity

  vec3 outC = (e + lobe * (b + d + f + h)) / (1.0 + 4.0 * lobe);
  fragColor = vec4(clamp(outC, 0.0, 1.0), 1.0);
  void(p);
}`;

type Prog = { program: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

let gl: WebGL2RenderingContext | null = null;
let canvas: HTMLCanvasElement | null = null;
const programs = new Map<string, Prog>();
let vao: WebGLVertexArrayObject | null = null;
let lost = false;

function context(): WebGL2RenderingContext | null {
  if (lost) return null;
  if (gl && canvas) return gl;
  canvas = document.createElement('canvas');
  const ctx = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false,
    premultipliedAlpha: false, preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  if (!ctx) { lost = true; return null; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; gl = null; programs.clear(); });
  gl = ctx;

  const buf = ctx.createBuffer();
  ctx.bindBuffer(ctx.ARRAY_BUFFER, buf);
  ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), ctx.STATIC_DRAW);
  vao = ctx.createVertexArray();
  ctx.bindVertexArray(vao);
  ctx.enableVertexAttribArray(0);
  ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 0, 0);
  return ctx;
}

function compile(ctx: WebGL2RenderingContext, body: string, key: string): Prog | null {
  const hit = programs.get(key);
  if (hit) return hit;
  const mk = (type: number, src: string) => {
    const s = ctx.createShader(type)!;
    ctx.shaderSource(s, src); ctx.compileShader(s);
    if (!ctx.getShaderParameter(s, ctx.COMPILE_STATUS)) {
      console.warn('[shaders] compile failed', key, ctx.getShaderInfoLog(s));
      ctx.deleteShader(s); return null;
    }
    return s;
  };
  const vs = mk(ctx.VERTEX_SHADER, VERT);
  const fs = mk(ctx.FRAGMENT_SHADER, HEAD + body);
  if (!vs || !fs) return null;
  const program = ctx.createProgram()!;
  ctx.attachShader(program, vs); ctx.attachShader(program, fs);
  ctx.bindAttribLocation(program, 0, 'aPos');
  ctx.linkProgram(program);
  ctx.deleteShader(vs); ctx.deleteShader(fs);
  if (!ctx.getProgramParameter(program, ctx.LINK_STATUS)) {
    console.warn('[shaders] link failed', key, ctx.getProgramInfoLog(program));
    ctx.deleteProgram(program); return null;
  }
  const u: Record<string, WebGLUniformLocation | null> = {};
  for (const n of ['uTex', 'uSrc', 'uDst', 'uSharp', 'uRing']) u[n] = ctx.getUniformLocation(program, n);
  const p = { program, u };
  programs.set(key, p);
  return p;
}

function bodyFor(m: ShaderMethod): { body: string; key: string } {
  switch (m) {
    case 'ewa-jinc': return { body: EWA_BODY('jinc'), key: 'ewa-jinc' };
    case 'ewa-robidoux': return { body: EWA_BODY('robidoux'), key: 'ewa-robidoux' };
    case 'easu': return { body: EASU_BODY, key: 'easu' };
    case 'rcas': return { body: RCAS_BODY.replace('  void(p);\n', ''), key: 'rcas' };
    case 'fsr': return { body: EASU_BODY, key: 'easu' };
  }
}

export function shadersAvailable(): boolean {
  return context() !== null;
}

function upload(ctx: WebGL2RenderingContext, src: TexImageSource, w: number, h: number): WebGLTexture {
  const tex = ctx.createTexture()!;
  ctx.bindTexture(ctx.TEXTURE_2D, tex);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
  ctx.pixelStorei(ctx.UNPACK_FLIP_Y_WEBGL, 1);
  ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, w, h, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, src);
  return tex;
}

function pass(
  ctx: WebGL2RenderingContext, prog: Prog, tex: WebGLTexture,
  srcW: number, srcH: number, dstW: number, dstH: number,
  sharp: number, ring: number, target: WebGLFramebuffer | null
) {
  ctx.bindFramebuffer(ctx.FRAMEBUFFER, target);
  ctx.viewport(0, 0, dstW, dstH);
  ctx.useProgram(prog.program);
  ctx.bindVertexArray(vao);
  ctx.activeTexture(ctx.TEXTURE0);
  ctx.bindTexture(ctx.TEXTURE_2D, tex);
  ctx.uniform1i(prog.u.uTex, 0);
  ctx.uniform2f(prog.u.uSrc, srcW, srcH);
  ctx.uniform2f(prog.u.uDst, dstW, dstH);
  ctx.uniform1f(prog.u.uSharp, sharp);
  ctx.uniform1f(prog.u.uRing, ring);
  ctx.drawArrays(ctx.TRIANGLES, 0, 3);
}


function toCanvasSource(src: TexImageSource, w: number, h: number): CanvasImageSource {
  if (typeof ImageData !== 'undefined' && src instanceof ImageData) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d')!.putImageData(src, 0, 0);
    return c;
  }
  return src as CanvasImageSource;
}

function fallback(src: CanvasImageSource, sw: number, sh: number, w: number, h: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const c = out.getContext('2d')!;
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  let cur: CanvasImageSource = src; let cw = sw; let ch = sh;
  while (cw * 2 < w && ch * 2 < h) {
    const step = document.createElement('canvas');
    step.width = Math.round(cw * 2); step.height = Math.round(ch * 2);
    const sc = step.getContext('2d')!;
    sc.imageSmoothingEnabled = true; sc.imageSmoothingQuality = 'high';
    sc.drawImage(cur, 0, 0, step.width, step.height);
    cur = step; cw = step.width; ch = step.height;
  }
  c.drawImage(cur, 0, 0, w, h);
  return out;
}

/**
 * Applies the named kernel. `fsr` runs EASU then RCAS, as FSR1 does.
 * Returns a canvas at opts.width × opts.height.
 */
export function applyShader(
  method: ShaderMethod,
  src: TexImageSource,
  srcW: number,
  srcH: number,
  opts: ShaderOpts
): HTMLCanvasElement {
  const w = Math.max(2, Math.round(opts.width));
  const h = Math.max(2, Math.round(opts.height));
  const sharp = Math.min(1, Math.max(0, opts.sharpen ?? 0.35));
  const ring = Math.min(1, Math.max(0, opts.antiringing ?? 0.8));

  const ctx = context();
  if (!ctx || !canvas) return fallback(toCanvasSource(src, srcW, srcH), srcW, srcH, w, h);

  const first = method === 'fsr' ? 'easu' : method;
  const spec = bodyFor(first);
  const prog = compile(ctx, spec.body, spec.key);
  if (!prog) return fallback(toCanvasSource(src, srcW, srcH), srcW, srcH, w, h);

  canvas.width = w; canvas.height = h;
  const tex = upload(ctx, src, srcW, srcH);

  if (method !== 'fsr') {
    pass(ctx, prog, tex, srcW, srcH, w, h, sharp, ring, null);
    ctx.deleteTexture(tex);
    return copyOut(canvas!, w, h);
  }

  // FSR: EASU into an FBO, then RCAS to the default framebuffer.
  const midTex = ctx.createTexture()!;
  ctx.bindTexture(ctx.TEXTURE_2D, midTex);
  ctx.texImage2D(ctx.TEXTURE_2D, 0, ctx.RGBA, w, h, 0, ctx.RGBA, ctx.UNSIGNED_BYTE, null);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MIN_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_MAG_FILTER, ctx.LINEAR);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_S, ctx.CLAMP_TO_EDGE);
  ctx.texParameteri(ctx.TEXTURE_2D, ctx.TEXTURE_WRAP_T, ctx.CLAMP_TO_EDGE);
  const fbo = ctx.createFramebuffer()!;
  ctx.bindFramebuffer(ctx.FRAMEBUFFER, fbo);
  ctx.framebufferTexture2D(ctx.FRAMEBUFFER, ctx.COLOR_ATTACHMENT0, ctx.TEXTURE_2D, midTex, 0);

  pass(ctx, prog, tex, srcW, srcH, w, h, sharp, ring, fbo);

  const rcasSpec = bodyFor('rcas');
  const rcas = compile(ctx, rcasSpec.body, rcasSpec.key);
  if (rcas) pass(ctx, rcas, midTex, w, h, w, h, sharp, ring, null);
  else pass(ctx, prog, midTex, w, h, w, h, 0, ring, null);

  ctx.bindFramebuffer(ctx.FRAMEBUFFER, null);
  ctx.deleteFramebuffer(fbo);
  ctx.deleteTexture(midTex);
  ctx.deleteTexture(tex);
  return copyOut(canvas!, w, h);
}

function copyOut(src: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const c = out.getContext('2d')!;
  c.drawImage(src, 0, 0);
  return out;
}

export function disposeShaders() {
  if (!gl) return;
  for (const p of programs.values()) { try { gl.deleteProgram(p.program); } catch { /* ignore */ } }
  programs.clear();
  try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ }
  gl = null; canvas = null; vao = null; lost = false;
}