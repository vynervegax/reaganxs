'use client';

/* ══════════════════════════════════════════════════════════════════════════
   ReaganXS Studio — parallel frame engine.

   Three independent sources of speed, in order of impact:

   1. FUSED GPU CHAIN. Denoise, resample, deband, grade, sharpen and grain all
      run as fragment shaders. No getImageData, no putImageData, no CPU pixel
      loops, no per-frame allocation. 1–3 draw calls per frame depending on
      which passes are enabled.

   2. DECODE POOL. Seeking is the dominant per-frame cost. N video elements
      share one object URL and seek round-robin, so element k+1 is already
      seeking while element k's frame is on the GPU. This is the parallelism
      that actually moves the needle.

   3. BAND WORKERS (CPU fallback only). When WebGL2 is absent the JS chain is
      genuinely serial, so it is split into horizontal bands with a one-row
      halo — bands rather than quadrants because a separable blur only needs
      row overlap, which keeps the halo cost minimal.

   An adaptive governor measures real ms/frame and sheds optional passes before
   it ever sheds resolution.
   ══════════════════════════════════════════════════════════════════════════ */

export type KernelId = 'robidouxsharp' | 'robidoux' | 'fsr';
export type EngineMode = 'gpu' | 'bands' | 'main';

export type ChainParams = {
  kernel: KernelId;
  restore: boolean;
  antiring: number;
  denoise: number;
  deband: number;
  contrast: number;
  saturation: number;
  sharpen: number;
  grain: number;
};

/** Tuned for speed on first load. Every value is still user-overridable. */
export const FAST_DEFAULTS = {
  kernel: 'fsr' as KernelId,
  restore: true,
  antiring: 70,
  denoise: 0,      // skips a whole source-resolution pass
  deband: 8,
  contrast: 2,
  saturation: 2,
  sharpen: 18,
  grain: 0,        // skips the grain loop
  resolution: 720 as const,
  fps: 30 as const,
  bitrate: 6,
  maxSide: 1920,
  decodeLanes: 3,
  bandLanes: 4,
  exportMode: 'offline' as const,
};

export type EngineStats = {
  mode: EngineMode;
  lanes: number;
  decodeLanes: number;
  msPerFrame: number;
  gpuMs: number;
  decodeMs: number;
  passes: number;
  frames: number;
};

/* ══ GLSL ═══════════════════════════════════════════════════════════════════ */

const VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const COMMON = `#version 300 es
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
`;

const KEYS_FN = `
float keys(float x, float B, float C){
  float ax = abs(x);
  if (ax < 1.0)
    return ((12.0-9.0*B-6.0*C)*ax*ax*ax + (-18.0+12.0*B+6.0*C)*ax*ax + (6.0-2.0*B)) / 6.0;
  if (ax < 2.0)
    return ((-B-6.0*C)*ax*ax*ax + (6.0*B+30.0*C)*ax*ax + (-12.0*B-48.0*C)*ax + (8.0*B+24.0*C)) / 6.0;
  return 0.0;
}
`;

/** Pass 0 — edge-preserving denoise at SOURCE resolution (cheap). */
const DENOISE_BODY = `
void main(){
  ivec2 p = ivec2(vUv * uSrc);
  vec3 c = tap(p);
  vec3 b = box3(p);
  vec3 a = uDenoise * max(vec3(0.0), vec3(1.0) - abs(c - b) / (26.0 / 255.0));
  fragColor = vec4(clamp(mix(c, b, a), 0.0, 1.0), 1.0);
}`;

function ewaBody(sharp: boolean) {
  const w = sharp ? 'keys(dist, 0.26201440201440205, 0.36899279899279900)'
    : 'keys(dist, 0.37821575509399867, 0.31089212245300069)';
  return KEYS_FN + `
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

/** Pass 2 — RCAS sharpen + grain, fused. Used by the FSR kernel. */
const RCAS_BODY = `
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

/** Pass 2 — halo-clamped unsharp + grain, fused. Used by the EWA kernels. */
const UNSHARP_BODY = `
void main(){
  ivec2 p = ivec2(vUv * uSrc);
  vec3 c = tap(p);
  if (uSharp > 0.0){
    vec3 b = box3(p);
    vec3 delta = clamp((c - b) * (uSharp * 1.75), vec3(-36.0/255.0), vec3(36.0/255.0));
    c += delta;
  }
  fragColor = vec4(clamp(addGrain(c), 0.0, 1.0), 1.0);
}`;

/** Plain resample when restoration is bypassed. */
const COPY_BODY = `
void main(){
  vec2 scale = uSrc / uDst;
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 b = ivec2(floor(pos));
  vec2 f = pos - vec2(b);
  vec3 c00 = tap(b), c10 = tap(b + ivec2(1,0));
  vec3 c01 = tap(b + ivec2(0,1)), c11 = tap(b + ivec2(1,1));
  vec3 c = mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
  fragColor = vec4(clamp(grade(c), 0.0, 1.0), 1.0);
}`;

/* ══ GPU runtime ════════════════════════════════════════════════════════════ */

type Uni = Record<string, WebGLUniformLocation | null>;
type Prog = { program: WebGLProgram; u: Uni };

const UNI_NAMES = [
  'uTex', 'uSrc', 'uDst', 'uSharp', 'uRing',
  'uDenoise', 'uDeband', 'uContrast', 'uSat', 'uGrain', 'uSeed',
];

class GpuChain {
  private gl: WebGL2RenderingContext | null = null;
  private canvas: HTMLCanvasElement | OffscreenCanvas | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private progs = new Map<string, Prog>();
  private texA: WebGLTexture | null = null;
  private texB: WebGLTexture | null = null;
  private fboA: WebGLFramebuffer | null = null;
  private fboB: WebGLFramebuffer | null = null;
  private wA = 0; private hA = 0;
  private wB = 0; private hB = 0;
  private lost = false;
  passes = 0;

  get available() { return !this.lost && this.init(); }

  private init(): boolean {
    if (this.gl && this.canvas) return true;
    if (this.lost || typeof document === 'undefined') return false;
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', {
      alpha: false, antialias: false, depth: false, stencil: false,
      premultipliedAlpha: false, preserveDrawingBuffer: true,
      powerPreference: 'high-performance', desynchronized: true,
    });
    if (!gl) { this.lost = true; return false; }
    c.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.lost = true; this.gl = null; this.canvas = null;
      this.progs.clear();
      this.texA = this.texB = null; this.fboA = this.fboB = null;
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
    this.gl = gl; this.canvas = c; this.vao = vao;
    return true;
  }

  private prog(key: string, body: string): Prog | null {
    const hit = this.progs.get(key);
    if (hit) return hit;
    const gl = this.gl!;
    const mk = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('[engine] compile', key, gl.getShaderInfoLog(s));
        gl.deleteShader(s); return null;
      }
      return s;
    };
    const vs = mk(gl.VERTEX_SHADER, VERT);
    const fs = mk(gl.FRAGMENT_SHADER, COMMON + body);
    if (!vs || !fs) return null;
    const program = gl.createProgram();
    if (!program) return null;
    gl.attachShader(program, vs); gl.attachShader(program, fs);
    gl.bindAttribLocation(program, 0, 'aPos');
    gl.linkProgram(program);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.warn('[engine] link', key, gl.getProgramInfoLog(program));
      gl.deleteProgram(program); return null;
    }
    const u: Uni = {};
    for (const n of UNI_NAMES) u[n] = gl.getUniformLocation(program, n);
    const p = { program, u };
    this.progs.set(key, p);
    return p;
  }

  private alloc(tex: WebGLTexture | null, fbo: WebGLFramebuffer | null, w: number, h: number) {
    const gl = this.gl!;
    const t = tex ?? gl.createTexture();
    const f = fbo ?? gl.createFramebuffer();
    if (!t || !f) return null;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return ok ? { tex: t, fbo: f } : null;
  }

  private ensureA(w: number, h: number) {
    if (this.texA && this.fboA && this.wA === w && this.hA === h) return true;
    const r = this.alloc(this.texA, this.fboA, w, h);
    if (!r) return false;
    this.texA = r.tex; this.fboA = r.fbo; this.wA = w; this.hA = h;
    return true;
  }
  private ensureB(w: number, h: number) {
    if (this.texB && this.fboB && this.wB === w && this.hB === h) return true;
    const r = this.alloc(this.texB, this.fboB, w, h);
    if (!r) return false;
    this.texB = r.tex; this.fboB = r.fbo; this.wB = w; this.hB = h;
    return true;
  }

  private upload(src: TexImageSource, w: number, h: number) {
    const gl = this.gl!;
    const t = gl.createTexture();
    if (!t) return null;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    return t;
  }

  private draw(
    p: Prog, tex: WebGLTexture, sw: number, sh: number, dw: number, dh: number,
    fbo: WebGLFramebuffer | null, cp: ChainParams, seed: number
  ) {
    const gl = this.gl!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, dw, dh);
    gl.useProgram(p.program);
    gl.bindVertexArray(this.vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(p.u.uTex, 0);
    gl.uniform2f(p.u.uSrc, sw, sh);
    gl.uniform2f(p.u.uDst, dw, dh);
    gl.uniform1f(p.u.uSharp, cp.sharpen / 100);
    gl.uniform1f(p.u.uRing, cp.antiring / 100);
    gl.uniform1f(p.u.uDenoise, cp.denoise / 100);
    gl.uniform1f(p.u.uDeband, cp.deband / 100);
    gl.uniform1f(p.u.uContrast, 1 + cp.contrast / 100);
    gl.uniform1f(p.u.uSat, 1 + cp.saturation / 100);
    gl.uniform1f(p.u.uGrain, cp.grain / 100);
    gl.uniform1ui(p.u.uSeed, seed >>> 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** Returns the GL canvas holding the finished frame. Valid until next call. */
  run(
    src: TexImageSource, sw: number, sh: number, dw: number, dh: number,
    cp: ChainParams, seed: number
  ): HTMLCanvasElement | null {
    if (!this.init()) return null;
    const gl = this.gl!;
    const canvas = this.canvas as HTMLCanvasElement;
    if (canvas.width !== dw) canvas.width = dw;
    if (canvas.height !== dh) canvas.height = dh;

    let head = this.upload(src, sw, sh);
    if (!head) return null;
    let headW = sw, headH = sh;
    this.passes = 0;

    // Pass 0 — denoise at source resolution, only when asked for.
    if (cp.restore && cp.denoise > 0 && this.ensureA(sw, sh)) {
      const p = this.prog('denoise', DENOISE_BODY);
      if (p) {
        this.draw(p, head, sw, sh, sw, sh, this.fboA, cp, seed);
        gl.deleteTexture(head);
        head = this.texA;
        this.passes++;
      }
    }

    // Pass 1 — resample + deband + grade, fused.
    const kernelKey = !cp.restore ? 'copy'
      : cp.kernel === 'fsr' ? 'easu'
        : cp.kernel === 'robidouxsharp' ? 'ewa-sharp' : 'ewa';
    const kernelBody = !cp.restore ? COPY_BODY
      : cp.kernel === 'fsr' ? EASU_BODY
        : ewaBody(cp.kernel === 'robidouxsharp');

    const needsTail = cp.restore && (cp.sharpen > 0 || cp.grain > 0);
    const kp = this.prog(kernelKey, kernelBody);
    if (!kp) { gl.deleteTexture(head); return null; }

    if (!needsTail) {
      this.draw(kp, head, headW, headH, dw, dh, null, cp, seed);
      this.passes++;
      if (head !== this.texA) gl.deleteTexture(head);
      return canvas;
    }

    if (!this.ensureB(dw, dh)) {
      this.draw(kp, head, headW, headH, dw, dh, null, cp, seed);
      this.passes++;
      if (head !== this.texA) gl.deleteTexture(head);
      return canvas;
    }
    this.draw(kp, head, headW, headH, dw, dh, this.fboB, cp, seed);
    this.passes++;
    if (head !== this.texA) gl.deleteTexture(head);

    // Pass 2 — sharpen + grain, fused.
    const tailKey = cp.kernel === 'fsr' ? 'rcas' : 'unsharp';
    const tailBody = cp.kernel === 'fsr' ? RCAS_BODY : UNSHARP_BODY;
    const tp = this.prog(tailKey, tailBody);
    if (tp) {
      this.draw(tp, this.texB!, dw, dh, dw, dh, null, cp, seed);
      this.passes++;
    } else {
      const copy = this.prog('copy', COPY_BODY);
      if (copy) this.draw(copy, this.texB!, dw, dh, dw, dh, null, { ...cp, deband: 0, contrast: 0, saturation: 0 }, seed);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return canvas;
  }

  dispose() {
    const gl = this.gl;
    if (!gl) return;
    for (const p of this.progs.values()) { try { gl.deleteProgram(p.program); } catch { /* ignore */ } }
    this.progs.clear();
    for (const t of [this.texA, this.texB]) { try { if (t) gl.deleteTexture(t); } catch { /* ignore */ } }
    for (const f of [this.fboA, this.fboB]) { try { if (f) gl.deleteFramebuffer(f); } catch { /* ignore */ } }
    this.texA = this.texB = null; this.fboA = this.fboB = null;
    this.wA = this.hA = this.wB = this.hB = 0;
    try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* ignore */ }
    this.gl = null; this.canvas = null; this.vao = null;
  }
}

/* ══ Band workers — CPU fallback, horizontal split with one-row halo ════════ */

function bandWorkerFactory(post: (m: any, t?: any[]) => void) {
  function blur(src: any, tmp: any, out: any, w: number, h: number) {
    var stride = w * 4, lastX = (w - 1) * 4, lastY = (h - 1) * stride;
    var x, y, c, row, col, sum, xa, xb, ya, yb;
    for (y = 0; y < h; y++) {
      row = y * stride;
      for (c = 0; c < 3; c++) {
        sum = src[row + c] * 2 + src[row + (w > 1 ? 4 : 0) + c];
        for (x = 0; x < w; x++) {
          tmp[row + x * 4 + c] = sum / 3;
          xa = x > 0 ? (x - 1) * 4 : 0;
          xb = x + 2 < w ? (x + 2) * 4 : lastX;
          sum += src[row + xb + c] - src[row + xa + c];
        }
      }
    }
    for (x = 0; x < w; x++) {
      col = x * 4;
      for (c = 0; c < 3; c++) {
        sum = tmp[col + c] * 2 + tmp[(h > 1 ? stride : 0) + col + c];
        for (y = 0; y < h; y++) {
          out[y * stride + col + c] = sum / 3;
          ya = y > 0 ? (y - 1) * stride : 0;
          yb = y + 2 < h ? (y + 2) * stride : lastY;
          sum += tmp[yb + col + c] - tmp[ya + col + c];
        }
      }
    }
  }
  function hash(i: number) {
    var x = (i ^ 0x9e3779b9) >>> 0;
    x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
    return (((x ^ (x >>> 16)) >>> 0) / 4294967295) - 0.5;
  }

  var tmp: any = null, out: any = null, cap = 0;

  return {
    handle: function (m: any) {
      if (!m || m.t !== 'band') return;
      var w = m.w, h = m.h, lead = m.lead, trail = m.trail;
      var d = new Uint8ClampedArray(m.buf);
      var n = d.length;
      if (cap < n) { tmp = new Uint8ClampedArray(n); out = new Uint8ClampedArray(n); cap = n; }
      var p = m.p;
      var dn = p.denoise / 100, db = p.deband / 100, sh = p.sharpen / 100, gr = p.grain / 100;
      var ct = 1 + p.contrast / 100, sat = 1 + p.saturation / 100;
      var grade = p.contrast !== 0 || p.saturation !== 0;
      var i, px, c, v, bv, r, g, b, l, nd, ng, delta, amt;

      if (dn > 0) {
        blur(d, tmp, out, w, h);
        for (i = 0; i < n; i += 4) {
          for (c = 0; c < 3; c++) {
            v = d[i + c]; bv = out[i + c];
            d[i + c] = v + (bv - v) * (dn * Math.max(0, 1 - Math.abs(v - bv) / 26));
          }
        }
      }
      if (db > 0 || grade) {
        var ampD = db * 2.6;
        for (i = 0, px = 0; i < n; i += 4, px++) {
          r = d[i]; g = d[i + 1]; b = d[i + 2];
          if (db > 0) { nd = hash(px + m.seed + m.row0) * ampD; r += nd; g += nd; b += nd; }
          if (grade) {
            r = (r - 128) * ct + 128; g = (g - 128) * ct + 128; b = (b - 128) * ct + 128;
            l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            r = l + (r - l) * sat; g = l + (g - l) * sat; b = l + (b - l) * sat;
          }
          d[i] = r; d[i + 1] = g; d[i + 2] = b;
        }
      }
      if (sh > 0) {
        blur(d, tmp, out, w, h);
        amt = sh * 1.75;
        for (i = 0; i < n; i += 4) {
          for (c = 0; c < 3; c++) {
            v = d[i + c];
            delta = (v - out[i + c]) * amt;
            d[i + c] = v + (delta > 36 ? 36 : delta < -36 ? -36 : delta);
          }
        }
      }
      if (gr > 0) {
        var ampG = gr * 18;
        for (i = 0, px = 0; i < n; i += 4, px++) {
          ng = hash(px * 3 + 7717 + m.seed + m.row0) * ampG;
          d[i] += ng; d[i + 1] += ng; d[i + 2] += ng;
        }
      }
      // Trim halo rows, return only the owned band.
      var start = lead * w * 4;
      var owned = (h - lead - trail) * w * 4;
      var body = new Uint8ClampedArray(owned);
      body.set(d.subarray(start, start + owned));
      post({ t: 'done', id: m.id, buf: body.buffer, rows: owned / (w * 4) }, [body.buffer]);
    },
  };
}

type BandJob = { resolve: (r: { buf: ArrayBuffer; rows: number }) => void; reject: (e: Error) => void };

class BandPool {
  private workers: Worker[] = [];
  private urls: string[] = [];
  private pending = new Map<number, BandJob>();
  private seq = 0;
  private rr = 0;
  readonly lanes: number;

  constructor(lanes: number) {
    this.lanes = Math.max(1, lanes);
    const src =
      'var api=(' + bandWorkerFactory.toString() + ')(function(m,t){self.postMessage(m,t||[]);});' +
      'self.onmessage=function(e){api.handle(e.data);};';
    for (let i = 0; i < this.lanes; i++) {
      try {
        const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
        const w = new Worker(url);
        w.onmessage = (e) => {
          const m = e.data;
          const job = this.pending.get(m?.id);
          if (!job) return;
          this.pending.delete(m.id);
          if (m.t === 'done') job.resolve({ buf: m.buf, rows: m.rows });
          else job.reject(new Error(m.message || 'Band failed'));
        };
        w.onerror = () => {
          for (const [id, job] of this.pending) { this.pending.delete(id); job.reject(new Error('Band worker error')); }
        };
        this.workers.push(w); this.urls.push(url);
      } catch { /* leave lanes reduced */ }
    }
  }

  get ready() { return this.workers.length > 0; }

  run(data: Uint8ClampedArray, w: number, h: number, p: ChainParams, seed: number): Promise<Uint8ClampedArray> {
    const lanes = this.workers.length;
    if (!lanes) return Promise.reject(new Error('No band workers'));
    const bandH = Math.ceil(h / lanes);
    const jobs: Promise<{ buf: ArrayBuffer; rows: number }>[] = [];
    for (let k = 0; k < lanes; k++) {
      const y0 = k * bandH;
      if (y0 >= h) break;
      const y1 = Math.min(h, y0 + bandH);
      const lead = y0 > 0 ? 1 : 0;
      const trail = y1 < h ? 1 : 0;
      const from = y0 - lead, to = y1 + trail;
      const rows = to - from;
      const slice = new Uint8ClampedArray(rows * w * 4);
      slice.set(data.subarray(from * w * 4, to * w * 4));
      const id = ++this.seq;
      const worker = this.workers[this.rr++ % lanes];
      jobs.push(new Promise((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        worker.postMessage(
          { t: 'band', id, buf: slice.buffer, w, h: rows, lead, trail, row0: from, seed, p },
          [slice.buffer]
        );
      }));
    }
    return Promise.all(jobs).then((parts) => {
      const out = new Uint8ClampedArray(w * h * 4);
      let off = 0;
      for (const part of parts) {
        const body = new Uint8ClampedArray(part.buf);
        out.set(body, off);
        off += body.length;
      }
      return out;
    });
  }

  dispose() {
    for (const w of this.workers) { try { w.terminate(); } catch { /* ignore */ } }
    for (const u of this.urls) { try { URL.revokeObjectURL(u); } catch { /* ignore */ } }
    this.workers = []; this.urls = [];
    for (const [, j] of this.pending) j.reject(new Error('Pool disposed'));
    this.pending.clear();
  }
}

/* ══ Decode pool — overlapping seeks, the real parallelism ══════════════════ */

export class DecodePool {
  private els: HTMLVideoElement[] = [];
  private ready: Promise<void>[] = [];
  private rr = 0;
  readonly lanes: number;
  lastDecodeMs = 0;

  constructor(url: string, lanes: number, prototype?: HTMLVideoElement) {
    this.lanes = Math.max(1, lanes);
    for (let i = 0; i < this.lanes; i++) {
      const v = i === 0 && prototype ? prototype : document.createElement('video');
      v.playsInline = true;
      v.preload = 'auto';
      v.muted = i > 0;
      if (v.src !== url) v.src = url;
      this.els.push(v);
      this.ready.push(new Promise<void>((resolve) => {
        if (v.readyState >= 1) return resolve();
        const on = () => { v.removeEventListener('loadedmetadata', on); resolve(); };
        v.addEventListener('loadedmetadata', on);
        window.setTimeout(resolve, 12000);
      }));
    }
  }

  async warm() { await Promise.all(this.ready); }

  /** Round-robin: lane k+1 starts seeking before lane k's frame is consumed. */
  async grab(t: number): Promise<HTMLVideoElement> {
    const v = this.els[this.rr++ % this.els.length];
    const t0 = performance.now();
    await new Promise<void>((resolve) => {
      let done = false;
      const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); resolve(); };
      v.addEventListener('seeked', fin);
      try {
        if (Math.abs(v.currentTime - t) < 0.0005) { fin(); return; }
        v.currentTime = t;
      } catch { fin(); return; }
      window.setTimeout(fin, 1200);
    });
    this.lastDecodeMs = performance.now() - t0;
    return v;
  }

  /** Prefetch the next lane's seek without awaiting it. */
  prime(t: number) {
    const v = this.els[this.rr % this.els.length];
    try { if (Math.abs(v.currentTime - t) > 0.0005) v.currentTime = t; } catch { /* ignore */ }
  }

  dispose(keep?: HTMLVideoElement) {
    for (const v of this.els) {
      if (v === keep) continue;
      try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* ignore */ }
    }
    this.els = []; this.ready = [];
  }
}

/* ══ Adaptive governor ══════════════════════════════════════════════════════ */

export class Governor {
  private ema = 0;
  private n = 0;
  shed = 0;

  constructor(private budgetMs: number) {}

  sample(ms: number) {
    this.n++;
    this.ema = this.n === 1 ? ms : this.ema * 0.82 + ms * 0.18;
    if (this.ema > this.budgetMs * 1.35 && this.shed < 3) this.shed++;
    else if (this.ema < this.budgetMs * 0.6 && this.shed > 0) this.shed--;
  }

  /** Sheds optional passes before it ever sheds resolution. */
  apply(p: ChainParams): ChainParams {
    if (this.shed === 0) return p;
    if (this.shed === 1) return { ...p, grain: 0 };
    if (this.shed === 2) return { ...p, grain: 0, denoise: 0 };
    return { ...p, grain: 0, denoise: 0, deband: Math.min(p.deband, 6) };
  }

  get msPerFrame() { return this.ema; }
  reset(budgetMs: number) { this.budgetMs = budgetMs; this.ema = 0; this.n = 0; this.shed = 0; }
}

/* ══ Engine ═════════════════════════════════════════════════════════════════ */

export type StudioEngine = {
  readonly mode: EngineMode;
  readonly lanes: number;
  readonly stats: EngineStats;
  setParams(p: ChainParams): void;
  setBudget(fps: number): void;
  /** Consumes nothing. Caller keeps ownership of `src`. */
  process(src: TexImageSource, sw: number, sh: number, dw: number, dh: number, seed: number): Promise<ImageBitmap>;
  dispose(): void;
};

export function createStudioEngine(
  initial: ChainParams,
  opts: { bandLanes?: number; budgetFps?: number; onMode?: (m: EngineMode, lanes: number) => void } = {}
): StudioEngine {
  let params = initial;
  let disposed = false;
  const gpu = new GpuChain();
  let pool: BandPool | null = null;
  let mode: EngineMode = 'main';
  let lanes = 1;

  const gpuOk = gpu.available;
  if (gpuOk) { mode = 'gpu'; lanes = 1; }
  else if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined') {
    pool = new BandPool(opts.bandLanes ?? FAST_DEFAULTS.bandLanes);
    if (pool.ready) { mode = 'bands'; lanes = pool.lanes; }
    else { pool.dispose(); pool = null; }
  }
  opts.onMode?.(mode, lanes);

  const gov = new Governor(1000 / (opts.budgetFps ?? FAST_DEFAULTS.fps));

  let work: HTMLCanvasElement | null = null;
  let workCtx: CanvasRenderingContext2D | null = null;
  const ensureWork = (w: number, h: number) => {
    if (!work) {
      work = document.createElement('canvas');
      workCtx = work.getContext('2d', { willReadFrequently: true, alpha: false });
    }
    if (work.width !== w) work.width = w;
    if (work.height !== h) work.height = h;
    return workCtx!;
  };

  let gpuMs = 0;
  let frames = 0;
  let passes = 0;

  return {
    get mode() { return mode; },
    get lanes() { return lanes; },
    get stats(): EngineStats {
      return {
        mode, lanes, decodeLanes: 0,
        msPerFrame: gov.msPerFrame, gpuMs, decodeMs: 0, passes, frames,
      };
    },

    setParams(p) { params = p; },
    setBudget(fps) { gov.reset(1000 / Math.max(1, fps)); },

    async process(src, sw, sh, dw, dh, seed) {
      if (disposed) throw new Error('Engine disposed');
      const t0 = performance.now();
      const cp = gov.apply(params);

      if (mode === 'gpu') {
        const out = gpu.run(src, sw, sh, dw, dh, cp, seed);
        if (out) {
          passes = gpu.passes;
          const bmp = await createImageBitmap(out);
          gpuMs = performance.now() - t0;
          gov.sample(gpuMs);
          frames++;
          return bmp;
        }
        // Context lost mid-session — fall through to CPU once.
        mode = pool?.ready ? 'bands' : 'main';
        lanes = pool?.lanes ?? 1;
        opts.onMode?.(mode, lanes);
      }

      const ctx = ensureWork(dw, dh);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, dw, dh);
      ctx.drawImage(src, 0, 0, dw, dh);
      const img = ctx.getImageData(0, 0, dw, dh);

      if (mode === 'bands' && pool?.ready) {
        try {
          const body = await pool.run(img.data, dw, dh, cp, seed);
          img.data.set(body);
          passes = 1;
        } catch {
          mode = 'main'; lanes = 1;
          opts.onMode?.(mode, lanes);
        }
      }

      ctx.putImageData(img, 0, 0);
      const bmp = await createImageBitmap(work!);
      gpuMs = performance.now() - t0;
      gov.sample(gpuMs);
      frames++;
      return bmp;
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      gpu.dispose();
      pool?.dispose();
      pool = null;
      work = null; workCtx = null;
    },
  };
}