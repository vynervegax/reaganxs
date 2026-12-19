'use client';

/* ══════════════════════════════════════════════════════════════════════════
   ReaganXS Studio — rendering engine.

   FrameSource is the intersection of CanvasImageSource and TexImageSource:
   every member can be both drawn with drawImage and uploaded with
   texImage2D. SVGImageElement (canvas-only) and ImageData (texture-only)
   are deliberately excluded.

   The whole restoration chain runs as fragment shaders: denoise at source
   resolution, resample + deband + grade fused into one pass, then sharpen +
   grain fused into a second. No getImageData on the GPU path. 1–3 draw
   calls per frame. A buffer-reused CPU chain covers devices without WebGL2.
   ══════════════════════════════════════════════════════════════════════════ */

export type FrameSource =
  | HTMLImageElement
  | HTMLVideoElement
  | HTMLCanvasElement
  | ImageBitmap
  | OffscreenCanvas;

export type ShaderId = 'robidouxsharp' | 'robidoux' | 'fsr';

export type ChainParams = {
  shader: ShaderId;
  doRestore: boolean;
  antiring: number;
  denoise: number;
  deband: number;
  contrast: number;
  saturation: number;
  sharpen: number;
  grain: number;
};

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);

export function formatBytes(n: number): string {
  if (!n || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(2)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}

export function formatClock(ms: number): string {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function formatTime(sec: number): string {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  const cs = Math.floor((sec % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

/* ── GLSL ────────────────────────────────────────────────────────────────── */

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
uniform float uDenoise;
uniform float uDeband;
uniform float uContrast;
uniform float uSat;
uniform float uGrain;
uniform uint uSeed;

vec3 tap(ivec2 p){
  ivec2 c = clamp(p, ivec2(0), ivec2(uSrc) - ivec2(1));
  return texelFetch(uTex, c, 0).rgb;
}
vec3 box3(ivec2 p){
  vec3 s = vec3(0.0);
  for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++)
      s += tap(p + ivec2(x, y));
  return s / 9.0;
}
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash1(uvec2 p, uint seed){
  uint x = p.x * 1664525u + p.y * 1013904223u + seed * 2654435761u;
  x ^= x >> 15; x *= 2246822519u;
  x ^= x >> 13; x *= 3266489917u;
  x ^= x >> 16;
  return float(x) / 4294967295.0 - 0.5;
}
vec3 grade(vec3 c){
  if (uDeband > 0.0) c += hash1(uvec2(gl_FragCoord.xy), uSeed) * (uDeband * 2.6 / 255.0);
  if (uContrast != 1.0 || uSat != 1.0){
    c = (c - 128.0 / 255.0) * uContrast + 128.0 / 255.0;
    float l = luma(c);
    c = mix(vec3(l), c, uSat);
  }
  return c;
}
vec3 addGrain(vec3 c){
  if (uGrain <= 0.0) return c;
  return c + hash1(uvec2(gl_FragCoord.yx) + uvec2(7717u), uSeed) * (uGrain * 18.0 / 255.0);
}
float keys(float x, float B, float C){
  float ax = abs(x);
  if (ax < 1.0)
    return ((12.0 - 9.0*B - 6.0*C)*ax*ax*ax + (-18.0 + 12.0*B + 6.0*C)*ax*ax + (6.0 - 2.0*B)) / 6.0;
  if (ax < 2.0)
    return ((-B - 6.0*C)*ax*ax*ax + (6.0*B + 30.0*C)*ax*ax + (-12.0*B - 48.0*C)*ax + (8.0*B + 24.0*C)) / 6.0;
  return 0.0;
}
float lanczos2(float x){
  float ax = abs(x);
  if (ax < 1e-5) return 1.0;
  if (ax >= 2.0) return 0.0;
  float px = 3.141592653589793 * ax;
  return (sin(px) * sin(px * 0.5)) / (px * px * 0.5);
}
`;

const DENOISE = `
void main(){
  ivec2 p = ivec2(vUv * uSrc);
  vec3 c = tap(p);
  vec3 b = box3(p);
  vec3 a = uDenoise * max(vec3(0.0), vec3(1.0) - abs(c - b) / (26.0 / 255.0));
  fragColor = vec4(clamp(mix(c, b, a), 0.0, 1.0), 1.0);
}`;

function ewaBody(sharp: boolean): string {
  const w = sharp
    ? 'keys(dist, 0.26201440201440205, 0.36899279899279900)'
    : 'keys(dist, 0.37821575509399867, 0.31089212245300069)';
  return `
void main(){
  vec2 scale = uSrc / uDst;
  float r = max(max(scale.x, scale.y), 1.0);
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 base = ivec2(floor(pos));
  int reach = min(int(ceil(r * 2.0)) + 1, 8);
  vec3 sum = vec3(0.0);
  float wsum = 0.0;
  vec3 mn = vec3(1e9), mx = vec3(-1e9);
  for (int dy = -8; dy <= 8; dy++){
    if (dy < -reach || dy > reach) continue;
    for (int dx = -8; dx <= 8; dx++){
      if (dx < -reach || dx > reach) continue;
      ivec2 p = base + ivec2(dx, dy);
      float dist = length(vec2(p) - pos) / r;
      float w = ${w};
      if (abs(w) < 1e-6) continue;
      vec3 c = tap(p);
      sum += c * w; wsum += w;
      mn = min(mn, c); mx = max(mx, c);
    }
  }
  vec3 c = wsum != 0.0 ? sum / wsum : tap(base);
  c = mix(c, clamp(c, mn, mx), uRing);
  fragColor = vec4(clamp(grade(c), 0.0, 1.0), 1.0);
}`;
}

const EASU = `
void main(){
  vec2 scale = uSrc / uDst;
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 b = ivec2(floor(pos));
  vec2 f = pos - vec2(b);
  float gx = luma(tap(b + ivec2(1,0))) - luma(tap(b + ivec2(-1,0)));
  float gy = luma(tap(b + ivec2(0,1))) - luma(tap(b + ivec2(0,-1)));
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
      float dist = sqrt((along/stretch)*(along/stretch) + across*across) / rs;
      float w = lanczos2(dist);
      if (abs(w) < 1e-6) continue;
      vec3 c = tap(b + ivec2(dx, dy));
      sum += c * w; wsum += w;
      mn = min(mn, c); mx = max(mx, c);
    }
  }
  vec3 c = wsum != 0.0 ? sum / wsum : tap(b);
  c = mix(c, clamp(c, mn, mx), max(uRing, 0.6));
  fragColor = vec4(clamp(grade(c), 0.0, 1.0), 1.0);
}`;

const RCAS = `
void main(){
  ivec2 s = ivec2(vUv * uSrc);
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
  fragColor = vec4(clamp(addGrain(outC), 0.0, 1.0), 1.0);
}`;

const UNSHARP = `
void main(){
  ivec2 p = ivec2(vUv * uSrc);
  vec3 c = tap(p);
  if (uSharp > 0.0){
    vec3 b = box3(p);
    c += clamp((c - b) * (uSharp * 1.75), vec3(-36.0/255.0), vec3(36.0/255.0));
  }
  fragColor = vec4(clamp(addGrain(c), 0.0, 1.0), 1.0);
}`;

const COPY = `
void main(){
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 b = ivec2(floor(pos));
  vec2 f = pos - vec2(b);
  vec3 c = mix(mix(tap(b), tap(b + ivec2(1,0)), f.x),
               mix(tap(b + ivec2(0,1)), tap(b + ivec2(1,1)), f.x), f.y);
  fragColor = vec4(clamp(grade(c), 0.0, 1.0), 1.0);
}`;

const UNI = [
  'uTex', 'uSrc', 'uDst', 'uSharp', 'uRing',
  'uDenoise', 'uDeband', 'uContrast', 'uSat', 'uGrain', 'uSeed',
];

type Prog = { program: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };

/* ── CPU fallback chain ──────────────────────────────────────────────────── */

type Scratch = { tmp: Uint8ClampedArray; out: Uint8ClampedArray; n: number };
let cpuScratch: Scratch | null = null;

function scratchFor(n: number): Scratch {
  if (cpuScratch && cpuScratch.n === n) return cpuScratch;
  cpuScratch = { tmp: new Uint8ClampedArray(n), out: new Uint8ClampedArray(n), n };
  return cpuScratch;
}

function blurInto(src: Uint8ClampedArray, s: Scratch, w: number, h: number) {
  const tmp = s.tmp;
  const out = s.out;
  const stride = w * 4;
  const lastX = (w - 1) * 4;
  const lastY = (h - 1) * stride;
  for (let y = 0; y < h; y++) {
    const row = y * stride;
    for (let c = 0; c < 3; c++) {
      let sum = src[row + c] * 2 + src[row + (w > 1 ? 4 : 0) + c];
      for (let x = 0; x < w; x++) {
        tmp[row + x * 4 + c] = sum / 3;
        const xa = x > 0 ? (x - 1) * 4 : 0;
        const xb = x + 2 < w ? (x + 2) * 4 : lastX;
        sum += src[row + xb + c] - src[row + xa + c];
      }
    }
  }
  for (let x = 0; x < w; x++) {
    const col = x * 4;
    for (let c = 0; c < 3; c++) {
      let sum = tmp[col + c] * 2 + tmp[(h > 1 ? stride : 0) + col + c];
      for (let y = 0; y < h; y++) {
        out[y * stride + col + c] = sum / 3;
        const ya = y > 0 ? (y - 1) * stride : 0;
        const yb = y + 2 < h ? (y + 2) * stride : lastY;
        sum += tmp[yb + col + c] - tmp[ya + col + c];
      }
    }
  }
}

export function hashNoise(i: number): number {
  let x = (i ^ 0x9e3779b9) >>> 0;
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return (((x ^ (x >>> 16)) >>> 0) / 4294967295) - 0.5;
}

function cpuChain(img: ImageData, p: ChainParams, seed: number) {
  const w = img.width;
  const h = img.height;
  const d = img.data;
  const n = d.length;
  const s = scratchFor(n);
  const dn = p.denoise / 100;
  const db = p.deband / 100;
  const sh = p.sharpen / 100;
  const gr = p.grain / 100;
  const ct = 1 + p.contrast / 100;
  const sat = 1 + p.saturation / 100;
  const doGrade = p.contrast !== 0 || p.saturation !== 0;

  if (dn > 0) {
    blurInto(d, s, w, h);
    const b = s.out;
    for (let i = 0; i < n; i += 4) {
      for (let c = 0; c < 3; c++) {
        const v = d[i + c];
        const bv = b[i + c];
        d[i + c] = v + (bv - v) * (dn * Math.max(0, 1 - Math.abs(v - bv) / 26));
      }
    }
  }
  if (db > 0 || doGrade) {
    const amp = db * 2.6;
    for (let i = 0, px = 0; i < n; i += 4, px++) {
      let r = d[i];
      let g = d[i + 1];
      let bl = d[i + 2];
      if (db > 0) {
        const nd = hashNoise(px + seed) * amp;
        r += nd; g += nd; bl += nd;
      }
      if (doGrade) {
        r = (r - 128) * ct + 128;
        g = (g - 128) * ct + 128;
        bl = (bl - 128) * ct + 128;
        const l = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
        r = l + (r - l) * sat;
        g = l + (g - l) * sat;
        bl = l + (bl - l) * sat;
      }
      d[i] = r; d[i + 1] = g; d[i + 2] = bl;
    }
  }
  if (sh > 0) {
    blurInto(d, s, w, h);
    const b = s.out;
    const amt = sh * 1.75;
    for (let i = 0; i < n; i += 4) {
      for (let c = 0; c < 3; c++) {
        const v = d[i + c];
        const delta = (v - b[i + c]) * amt;
        d[i + c] = v + (delta > 36 ? 36 : delta < -36 ? -36 : delta);
      }
    }
  }
  if (gr > 0) {
    const amp = gr * 18;
    for (let i = 0, px = 0; i < n; i += 4, px++) {
      const ng = hashNoise(px * 3 + 7717 + seed) * amp;
      d[i] += ng; d[i + 1] += ng; d[i + 2] += ng;
    }
  }
  return img;
}

/* ── engine ──────────────────────────────────────────────────────────────── */

export class StudioEngine {
  private gl: WebGL2RenderingContext | null = null;
  private surface: HTMLCanvasElement | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private progs = new Map<string, Prog>();
  private texA: WebGLTexture | null = null;
  private fboA: WebGLFramebuffer | null = null;
  private wA = 0;
  private hA = 0;
  private texB: WebGLTexture | null = null;
  private fboB: WebGLFramebuffer | null = null;
  private wB = 0;
  private hB = 0;
  private work: HTMLCanvasElement | null = null;
  private workCtx: CanvasRenderingContext2D | null = null;
  private lost = false;
  passes = 0;

  get accelerated(): boolean { return this.init(); }

  private init(): boolean {
    if (this.lost || typeof document === 'undefined') return false;
    if (this.gl && this.surface) return true;
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: true,
      powerPreference: 'high-performance', desynchronized: true,
    });
    if (!gl) { this.lost = true; return false; }
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true;
      this.gl = null;
      this.surface = null;
      this.progs.clear();
      this.texA = this.fboA = this.texB = this.fboB = null;
      this.wA = this.hA = this.wB = this.hB = 0;
    });
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    this.gl = gl;
    this.surface = c;
    this.vao = vao;
    return true;
  }

  private prog(key: string, body: string): Prog | null {
    const hit = this.progs.get(key);
    if (hit) return hit;
    const gl = this.gl;
    if (!gl) return null;
    const mk = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('[studio] compile', key, gl.getShaderInfoLog(s));
        gl.deleteShader(s);
        return null;
      }
      return s;
    };
    const vs = mk(gl.VERTEX_SHADER, VERT);
    const fs = mk(gl.FRAGMENT_SHADER, HEAD + body);
    if (!vs || !fs) return null;
    const program = gl.createProgram();
    if (!program) return null;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'aPos');
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('[studio] link', key, gl.getProgramInfoLog(program));
      gl.deleteProgram(program);
      return null;
    }
    const u: Record<string, WebGLUniformLocation | null> = {};
    for (const n of UNI) u[n] = gl.getUniformLocation(program, n);
    const p = { program, u };
    this.progs.set(key, p);
    return p;
  }

  private target(which: 'A' | 'B', w: number, h: number) {
    const gl = this.gl;
    if (!gl) return null;
    const cur = which === 'A'
      ? { t: this.texA, f: this.fboA, w: this.wA, h: this.hA }
      : { t: this.texB, f: this.fboB, w: this.wB, h: this.hB };
    if (cur.t && cur.f && cur.w === w && cur.h === h) return { tex: cur.t, fbo: cur.f };
    if (cur.t) gl.deleteTexture(cur.t);
    if (cur.f) gl.deleteFramebuffer(cur.f);
    const tex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    if (!tex || !fbo) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); return null; }
    if (which === 'A') { this.texA = tex; this.fboA = fbo; this.wA = w; this.hA = h; }
    else { this.texB = tex; this.fboB = fbo; this.wB = w; this.hB = h; }
    return { tex, fbo };
  }

  private draw(
    p: Prog, tex: WebGLTexture, sw: number, sh: number, dw: number, dh: number,
    fbo: WebGLFramebuffer | null, cp: ChainParams, seed: number
  ) {
    const gl = this.gl;
    if (!gl) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, dw, dh);
    gl.useProgram(p.program);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.u.uTex, 0);
    gl.uniform2f(p.u.uSrc, sw, sh);
    gl.uniform2f(p.u.uDst, dw, dh);
    gl.uniform1f(p.u.uSharp, clamp(cp.sharpen / 100, 0, 1));
    gl.uniform1f(p.u.uRing, clamp(cp.antiring / 100, 0, 1));
    gl.uniform1f(p.u.uDenoise, cp.denoise / 100);
    gl.uniform1f(p.u.uDeband, cp.deband / 100);
    gl.uniform1f(p.u.uContrast, 1 + cp.contrast / 100);
    gl.uniform1f(p.u.uSat, 1 + cp.saturation / 100);
    gl.uniform1f(p.u.uGrain, cp.grain / 100);
    gl.uniform1ui(p.u.uSeed, seed >>> 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private gpuRun(
    src: FrameSource, sw: number, sh: number, dw: number, dh: number,
    cp: ChainParams, seed: number
  ): HTMLCanvasElement | null {
    const gl = this.gl;
    const surface = this.surface;
    if (!gl || !surface) return null;
    if (surface.width !== dw) surface.width = dw;
    if (surface.height !== dh) surface.height = dh;

    const up = gl.createTexture();
    if (!up) return null;
    gl.bindTexture(gl.TEXTURE_2D, up);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);

    let head: WebGLTexture = up;
    let hw = sw;
    let hh = sh;
    this.passes = 0;

    if (cp.doRestore && cp.denoise > 0) {
      const t = this.target('A', sw, sh);
      const p = this.prog('denoise', DENOISE);
      if (t && p) {
        this.draw(p, head, sw, sh, sw, sh, t.fbo, cp, seed);
        gl.deleteTexture(up);
        head = t.tex; hw = sw; hh = sh;
        this.passes++;
      }
    }

    const kid = !cp.doRestore ? 'copy' : cp.shader === 'fsr' ? 'easu' : cp.shader;
    const body = kid === 'copy' ? COPY : kid === 'easu' ? EASU : ewaBody(kid === 'robidouxsharp');
    const kp = this.prog(kid, body);
    if (!kp) { if (head === up) gl.deleteTexture(up); return null; }

    const tail = cp.doRestore && (cp.sharpen > 0 || cp.grain > 0);
    const b = tail ? this.target('B', dw, dh) : null;

    if (!b) {
      this.draw(kp, head, hw, hh, dw, dh, null, cp, seed);
      this.passes++;
      if (head === up) gl.deleteTexture(up);
      return surface;
    }

    this.draw(kp, head, hw, hh, dw, dh, b.fbo, cp, seed);
    this.passes++;
    if (head === up) gl.deleteTexture(up);

    const tid = cp.shader === 'fsr' ? 'rcas' : 'unsharp';
    const tp = this.prog(tid, tid === 'rcas' ? RCAS : UNSHARP);
    if (tp) {
      this.draw(tp, b.tex, dw, dh, dw, dh, null, cp, seed);
      this.passes++;
    } else {
      const cp2 = this.prog('copy', COPY);
      if (cp2) {
        this.draw(cp2, b.tex, dw, dh, dw, dh, null,
          { ...cp, deband: 0, contrast: 0, saturation: 0 }, seed);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return surface;
  }

  private ensureWork(w: number, h: number) {
    if (!this.work) {
      this.work = document.createElement('canvas');
      this.workCtx = this.work.getContext('2d', { willReadFrequently: true, alpha: false });
    }
    if (this.work.width !== w) this.work.width = w;
    if (this.work.height !== h) this.work.height = h;
    return this.workCtx;
  }

  /** Returns a canvas holding the finished frame. Valid until the next call. */
  run(
    src: FrameSource, sw: number, sh: number, dw: number, dh: number,
    cp: ChainParams, seed: number
  ): { canvas: HTMLCanvasElement; exact: boolean } | null {
    const w = Math.max(2, Math.round(dw));
    const h = Math.max(2, Math.round(dh));
    if (this.init()) {
      try {
        const out = this.gpuRun(src, sw, sh, w, h, cp, seed);
        if (out) return { canvas: out, exact: true };
      } catch (e) {
        console.warn('[studio] gpu pass failed, using CPU chain', e);
      }
    }
    const ctx = this.ensureWork(w, h);
    if (!ctx || !this.work) return null;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(src, 0, 0, w, h);
    const needs = cp.denoise > 0 || cp.deband > 0 || cp.sharpen > 0 || cp.grain > 0
      || cp.contrast !== 0 || cp.saturation !== 0;
    if (needs) {
      const img = ctx.getImageData(0, 0, w, h);
      cpuChain(img, cp, seed);
      ctx.putImageData(img, 0, 0);
    }
    this.passes = 1;
    return { canvas: this.work, exact: false };
  }

  dispose() {
    const gl = this.gl;
    if (gl) {
      for (const p of this.progs.values()) {
        try { gl.deleteProgram(p.program); } catch { /* ignore */ }
      }
      for (const t of [this.texA, this.texB]) {
        try { if (t) gl.deleteTexture(t); } catch { /* ignore */ }
      }
      for (const f of [this.fboA, this.fboB]) {
        try { if (f) gl.deleteFramebuffer(f); } catch { /* ignore */ }
      }
      try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ }
    }
    this.progs.clear();
    this.gl = null;
    this.surface = null;
    this.vao = null;
    this.texA = this.fboA = this.texB = this.fboB = null;
    this.wA = this.hA = this.wB = this.hB = 0;
    this.work = null;
    this.workCtx = null;
    cpuScratch = null;
    this.lost = false;
  }
}

/* ── EBML / WebM muxer ───────────────────────────────────────────────────── */

class Bytes {
  buf: Uint8Array;
  len = 0;
  constructor(cap = 4096) { this.buf = new Uint8Array(cap); }
  private need(n: number) {
    if (this.len + n <= this.buf.length) return;
    let cap = this.buf.length * 2;
    while (cap < this.len + n) cap *= 2;
    const nb = new Uint8Array(cap);
    nb.set(this.buf.subarray(0, this.len));
    this.buf = nb;
  }
  u8(v: number) { this.need(1); this.buf[this.len++] = v & 0xff; }
  raw(a: Uint8Array) { this.need(a.length); this.buf.set(a, this.len); this.len += a.length; }
  str(s: string) { for (let i = 0; i < s.length; i++) this.u8(s.charCodeAt(i)); }
  id(a: number[]) { for (const v of a) this.u8(v); }
  uintBE(v: number, n: number) {
    for (let i = n - 1; i >= 0; i--) this.u8(Math.floor(v / 2 ** (8 * i)));
  }
  int16(v: number) {
    const x = v < 0 ? v + 65536 : v;
    this.u8((x >> 8) & 0xff);
    this.u8(x & 0xff);
  }
  f64(v: number) {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setFloat64(0, v);
    this.raw(b);
  }
  vint(v: number) {
    let len = 1;
    while (len < 8 && v >= 2 ** (7 * len) - 1) len++;
    for (let i = len - 1; i >= 0; i--) this.u8(Math.floor(v / 2 ** (8 * i)));
    this.buf[this.len - len] |= 1 << (8 - len);
  }
  el(id: number[], p: Bytes) { this.id(id); this.vint(p.len); this.raw(p.view()); }
  elU(id: number[], v: number) {
    let n = 1;
    while (n < 8 && v >= 2 ** (8 * n)) n++;
    const p = new Bytes(n);
    p.uintBE(v, n);
    this.el(id, p);
  }
  elF(id: number[], v: number) { const p = new Bytes(8); p.f64(v); this.el(id, p); }
  elS(id: number[], s: string) { const p = new Bytes(s.length || 1); p.str(s); this.el(id, p); }
  elB(id: number[], b: Uint8Array) { const p = new Bytes(b.length || 1); p.raw(b); this.el(id, p); }
  view() { return this.buf.subarray(0, this.len); }
  take(): ArrayBuffer {
    const c = new Uint8Array(this.len);
    c.set(this.view());
    return c.buffer;
  }
}

export function opusHead(channels: number, preSkip: number, rate: number): Uint8Array {
  const b = new Uint8Array(19);
  const dv = new DataView(b.buffer);
  const tag = 'OpusHead';
  for (let i = 0; i < 8; i++) b[i] = tag.charCodeAt(i);
  b[8] = 1;
  b[9] = channels;
  dv.setUint16(10, preSkip, true);
  dv.setUint32(12, rate, true);
  dv.setInt16(16, 0, true);
  b[18] = 0;
  return b;
}

export type MuxCfg = {
  videoCodecId: 'V_AV1' | 'V_VP9';
  videoPrivate?: Uint8Array | null;
  width: number;
  height: number;
  fps: number;
  durationMs: number;
  audio?: { head: Uint8Array; codecDelayNs: number } | null;
};

export class WebMMuxer {
  private parts: ArrayBuffer[] = [];
  private cluster: Bytes | null = null;
  private clusterMs = 0;

  constructor(cfg: MuxCfg) {
    const head = new Bytes(512);
    const ebml = new Bytes(64);
    ebml.elU([0x42, 0x86], 1);
    ebml.elU([0x42, 0xF7], 1);
    ebml.elU([0x42, 0xF2], 4);
    ebml.elU([0x42, 0xF3], 8);
    ebml.elS([0x42, 0x82], 'webm');
    ebml.elU([0x42, 0x87], 2);
    ebml.elU([0x42, 0x85], 2);
    head.el([0x1A, 0x45, 0xDF, 0xA3], ebml);

    head.id([0x18, 0x53, 0x80, 0x67]);
    head.raw(new Uint8Array([0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF]));

    const info = new Bytes(96);
    info.elU([0x2A, 0xD7, 0xB1], 1000000);
    info.elF([0x44, 0x89], Math.max(1, cfg.durationMs));
    info.elS([0x4D, 0x80], 'ReaganXS Studio');
    info.elS([0x57, 0x41], 'ReaganXS Studio');
    head.el([0x15, 0x49, 0xA9, 0x66], info);

    const tracks = new Bytes(320);
    const v = new Bytes(128);
    v.elU([0xD7], 1);
    v.elU([0x73, 0xC5], 1);
    v.elU([0x83], 1);
    v.elS([0x86], cfg.videoCodecId);
    v.elU([0x23, 0xE3, 0x83], Math.round(1e9 / cfg.fps));
    if (cfg.videoPrivate && cfg.videoPrivate.length) v.elB([0x63, 0xA2], cfg.videoPrivate);
    const vid = new Bytes(24);
    vid.elU([0xB0], cfg.width);
    vid.elU([0xBA], cfg.height);
    v.el([0xE0], vid);
    tracks.el([0xAE], v);

    if (cfg.audio) {
      const a = new Bytes(160);
      a.elU([0xD7], 2);
      a.elU([0x73, 0xC5], 2);
      a.elU([0x83], 2);
      a.elS([0x86], 'A_OPUS');
      a.elB([0x63, 0xA2], cfg.audio.head);
      a.elU([0x56, 0xAA], cfg.audio.codecDelayNs);
      a.elU([0x56, 0xBB], 80000000);
      const aud = new Bytes(24);
      aud.elF([0xB5], 48000);
      aud.elU([0x9F], 2);
      a.el([0xE1], aud);
      tracks.el([0xAE], a);
    }
    head.el([0x16, 0x54, 0xAE, 0x6B], tracks);
    this.parts.push(head.take());
  }

  private flush() {
    if (!this.cluster) return;
    const wrapped = new Bytes(this.cluster.len + 12);
    wrapped.el([0x1F, 0x43, 0xB6, 0x75], this.cluster);
    this.parts.push(wrapped.take());
    this.cluster = null;
  }

  private open(ms: number) {
    this.flush();
    this.cluster = new Bytes(1 << 18);
    this.clusterMs = Math.max(0, Math.round(ms));
    this.cluster.elU([0xE7], this.clusterMs);
  }

  add(track: number, data: Uint8Array, us: number, key: boolean) {
    const ms = Math.round(us / 1000);
    if (!this.cluster || (track === 1 && key) || ms - this.clusterMs > 1000) this.open(ms);
    let rel = ms - this.clusterMs;
    if (rel < -32000 || rel > 32000) { this.open(ms); rel = 0; }
    const b = new Bytes(data.length + 8);
    b.vint(track);
    b.int16(rel);
    b.u8(key ? 0x80 : 0x00);
    b.raw(data);
    if (this.cluster) this.cluster.el([0xA3], b);
  }

  finish(): Blob {
    this.flush();
    return new Blob(this.parts, { type: 'video/webm' });
  }
}

export function descBytes(d: unknown): Uint8Array | null {
  if (!d) return null;
  if (d instanceof ArrayBuffer) return new Uint8Array(d);
  if (ArrayBuffer.isView(d)) {
    const v = d as ArrayBufferView;
    return new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
  }
  return null;
}

export async function validateWebM(blob: Blob, w: number, expectDur: number): Promise<boolean> {
  if (blob.size < 4096) return false;
  const url = URL.createObjectURL(blob);
  const v = document.createElement('video');
  v.preload = 'metadata';
  v.muted = true;
  const ok = await new Promise<boolean>((res) => {
    const t = window.setTimeout(() => res(false), 9000);
    v.onloadedmetadata = () => {
      window.clearTimeout(t);
      const d = v.duration;
      const durOk = !isFinite(d) || (d > expectDur * 0.6 && d < expectDur * 1.6);
      res(v.videoWidth === w && durOk);
    };
    v.onerror = () => { window.clearTimeout(t); res(false); };
    v.src = url;
  });
  v.removeAttribute('src');
  v.load();
  URL.revokeObjectURL(url);
  return ok;
}

/* ── codec probes ────────────────────────────────────────────────────────── */

export type VideoCodec = 'av1' | 'vp9';

const AV1_MR = ['av01.0.09M.08', 'av01.0.08M.08', 'av01.0.05M.08', 'av01.0.04M.08', 'av01'];
const AV1_WC = ['av01.0.09M.08', 'av01.0.08M.08', 'av01.0.05M.08', 'av01.0.04M.08'];
const VP9_WC = ['vp09.00.51.08', 'vp09.00.41.08', 'vp09.00.40.08', 'vp09.00.31.08'];

export function probeRecorder(pref: VideoCodec, audio: boolean) {
  if (typeof MediaRecorder === 'undefined') return null;
  const order: VideoCodec[] = pref === 'av1' ? ['av1', 'vp9'] : ['vp9', 'av1'];
  for (const c of order) {
    for (const id of c === 'av1' ? AV1_MR : ['vp9']) {
      const m = `video/webm;codecs=${id}${audio ? ',opus' : ''}`;
      if (MediaRecorder.isTypeSupported(m)) return { mime: m, codec: c };
    }
  }
  return null;
}

export function recorderCaps() {
  if (typeof MediaRecorder === 'undefined') {
    return { av1: null as string | null, vp9: null as string | null };
  }
  let av1: string | null = null;
  for (const id of AV1_MR) {
    if (MediaRecorder.isTypeSupported(`video/webm;codecs=${id},opus`)) { av1 = id; break; }
  }
  return {
    av1,
    vp9: MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'vp9' : null,
  };
}

export async function probeWebCodecs(
  pref: VideoCodec, w: number, h: number, fps: number, bitrate: number
): Promise<{ codec: string; codecKind: VideoCodec } | null> {
  if (typeof window === 'undefined' || !('VideoEncoder' in window)) return null;
  const VE = (window as unknown as {
    VideoEncoder: { isConfigSupported: (c: unknown) => Promise<{ supported?: boolean }> };
  }).VideoEncoder;
  const order: VideoCodec[] = pref === 'av1' ? ['av1', 'vp9'] : ['vp9', 'av1'];
  for (const kind of order) {
    for (const codec of kind === 'av1' ? AV1_WC : VP9_WC) {
      try {
        const r = await VE.isConfigSupported({
          codec, width: w, height: h, bitrate, framerate: fps,
          latencyMode: 'quality', hardwareAcceleration: 'no-preference',
        });
        if (r && r.supported) return { codec, codecKind: kind };
      } catch { /* next */ }
    }
  }
  return null;
}

export function canvasToBlob(c: HTMLCanvasElement, type: string, q: number): Promise<Blob> {
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('Encode failed'))), type, q));
}

/* ── test chart ──────────────────────────────────────────────────────────── */

export async function makeTestChart(): Promise<Blob> {
  const S = 620;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const x = c.getContext('2d');
  if (!x) throw new Error('Canvas unavailable');

  const bg = x.createLinearGradient(0, 0, S, S);
  bg.addColorStop(0, '#1b1410');
  bg.addColorStop(1, '#0e0b09');
  x.fillStyle = bg;
  x.fillRect(0, 0, S, S);

  const ramp = x.createLinearGradient(24, 0, S - 24, 0);
  ramp.addColorStop(0, '#120d0a');
  ramp.addColorStop(0.5, '#6b5a4d');
  ramp.addColorStop(1, '#f7ece4');
  x.fillStyle = ramp;
  x.fillRect(24, 24, S - 48, 62);

  const hue = x.createLinearGradient(24, 0, S - 24, 0);
  ['#f97316', '#fbbf24', '#a3e635', '#22d3ee', '#c084fc', '#e879f9', '#fb7185']
    .forEach((h, i, a) => hue.addColorStop(i / (a.length - 1), h));
  x.fillStyle = hue;
  x.fillRect(24, 96, S - 48, 34);

  x.save();
  x.translate(24, 152);
  for (let g = 0; g < 6; g++) {
    const bw = (S - 48) / 6;
    for (let i = 0; i < 22; i++) {
      const lw = 1 + g * 0.55;
      x.fillStyle = i % 2 ? '#f7ece4' : '#17110d';
      x.fillRect(g * bw + i * lw * 2, 0, lw, 86);
    }
  }
  x.restore();

  x.strokeStyle = '#c084fc';
  x.lineWidth = 1.4;
  for (let r = 12; r < 96; r += 9) {
    x.beginPath();
    x.arc(120, 350, r, 0, Math.PI * 2);
    x.stroke();
  }
  x.strokeStyle = '#22d3ee';
  for (let a = 0; a < 36; a++) {
    x.beginPath();
    x.moveTo(320, 350);
    x.lineTo(320 + Math.cos((a / 36) * Math.PI * 2) * 92, 350 + Math.sin((a / 36) * Math.PI * 2) * 92);
    x.stroke();
  }
  ['#fb7185', '#f97316', '#fbbf24', '#a3e635', '#22d3ee', '#c084fc'].forEach((p, i) => {
    x.fillStyle = p;
    x.fillRect(438 + (i % 3) * 54, 268 + Math.floor(i / 3) * 54, 46, 46);
  });

  x.fillStyle = '#f7ece4';
  x.font = '600 26px ui-sans-serif, system-ui, sans-serif';
  x.fillText('ReaganXS', 24, 486);
  x.font = '400 15px ui-monospace, monospace';
  x.fillStyle = '#c9b3a3';
  x.fillText('RESOLUTION · GRADIENT · CHROMA', 24, 512);
  x.font = '400 12px ui-monospace, monospace';
  x.fillStyle = '#8d7566';
  x.fillText('the quick brown fox jumps over 0123456789', 24, 536);

  const nz = x.getImageData(0, 0, S, S);
  for (let i = 0, px = 0; i < nz.data.length; i += 4, px++) {
    const n = hashNoise(px * 5 + 31) * 26;
    nz.data[i] += n;
    nz.data[i + 1] += n;
    nz.data[i + 2] += n;
  }
  x.putImageData(nz, 0, 0);
  x.strokeStyle = 'rgba(249,115,22,.55)';
  x.lineWidth = 2;
  x.strokeRect(1, 1, S - 2, S - 2);
  return canvasToBlob(c, 'image/png', 1);
}