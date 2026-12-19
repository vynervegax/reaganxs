'use client';

/* ══════════════════════════════════════════════════════════════════════════
   ReaganXS Studio — frame pipeline. Desktop PWA only.

   Three sources of speed, in order of impact:

   1. FUSED GPU CHAIN. Denoise, resample, deband, grade, sharpen and grain all
      run as fragment shaders. No getImageData, no putImageData, no JS pixel
      loops, no per-frame allocation. 1–3 draw calls depending on which passes
      are enabled.

   2. DECODE POOL. Per-frame seeking is the dominant cost. N video elements
      share one object URL and seek round-robin, so lane k+1 is already seeking
      while lane k's frame is on the GPU.

   3. BAND WORKERS (CPU fallback only). Without WebGL2 the JS chain is genuinely
      serial, so it splits into horizontal bands with a one-row halo — bands
      rather than quadrants because a separable blur only needs row overlap.

   One processor implementation, two hosts. `processorFactory` is serialised
   into a Worker driving an OffscreenCanvas; if that is unavailable the same
   factory runs on the main thread against a normal canvas. Everything it needs
   lives inside one function scope so toString() stays correct after
   minification. No async/await inside, so the transpiler cannot inject
   external helpers that would be missing in the worker.
   ══════════════════════════════════════════════════════════════════════════ */

export type ShaderId = 'robidouxsharp' | 'robidoux' | 'fsr';
export type PipelineMode = 'gpu' | 'bands' | 'main';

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

/** Tuned for speed on first load. Every value stays user-overridable. */
export const FAST_DEFAULTS = {
  shader: 'fsr' as ShaderId,
  doRestore: true,
  antiring: 70,
  denoise: 0,        // skips an entire source-resolution pass
  deband: 8,
  contrast: 2,
  saturation: 2,
  sharpen: 18,
  grain: 0,          // skips the grain loop
  resolution: 720 as const,
  fps: 30 as const,
  bitrate: 6,
  maxSide: 1920,
  decodeLanes: 3,
  bandLanes: 4,
  exportMode: 'offline' as const,
  qualityMode: 'balanced' as const,
};

export type PipelineStats = {
  mode: PipelineMode;
  lanes: number;
  passes: number;
  msPerFrame: number;
  shed: number;
  frames: number;
};

/* ══ the processor — one closure, serialisable ══════════════════════════════ */

function processorFactory(
  post: (msg: any, transfer?: any[]) => void,
  makeCanvas: (w: number, h: number) => any
) {
  var VERT = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

  var HEAD = `#version 300 es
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

  var KEYS_FN = `
float keys(float x, float B, float C){
  float ax = abs(x);
  if (ax < 1.0)
    return ((12.0-9.0*B-6.0*C)*ax*ax*ax + (-18.0+12.0*B+6.0*C)*ax*ax + (6.0-2.0*B)) / 6.0;
  if (ax < 2.0)
    return ((-B-6.0*C)*ax*ax*ax + (6.0*B+30.0*C)*ax*ax + (-12.0*B-48.0*C)*ax + (8.0*B+24.0*C)) / 6.0;
  return 0.0;
}
`;

  var DENOISE_BODY = `
void main(){
  ivec2 p = ivec2(vUv * uSrc);
  vec3 c = tap(p);
  vec3 b = box3(p);
  vec3 a = uDenoise * max(vec3(0.0), vec3(1.0) - abs(c - b) / (26.0 / 255.0));
  fragColor = vec4(clamp(mix(c, b, a), 0.0, 1.0), 1.0);
}`;

  function ewaBody(sharp: boolean) {
    var w = sharp
      ? 'keys(dist, 0.26201440201440205, 0.36899279899279900)'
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
      float w = ` + w + `;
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

  var EASU_BODY = `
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

  var RCAS_BODY = `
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

  var UNSHARP_BODY = `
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

  var COPY_BODY = `
void main(){
  vec2 pos = vUv * uSrc - 0.5;
  ivec2 b = ivec2(floor(pos));
  vec2 f = pos - vec2(b);
  vec3 c00 = tap(b), c10 = tap(b + ivec2(1,0));
  vec3 c01 = tap(b + ivec2(0,1)), c11 = tap(b + ivec2(1,1));
  vec3 c = mix(mix(c00, c10, f.x), mix(c01, c11, f.x), f.y);
  fragColor = vec4(clamp(grade(c), 0.0, 1.0), 1.0);
}`;

  /* ── CPU chain, used only when GL is absent ───────────────────────────── */

  function blurInto(src: any, s: any, w: number, h: number) {
    var tmp = s.tmp, out = s.out;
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

  function hashNoise(i: number) {
    var x = (i ^ 0x9e3779b9) >>> 0;
    x = Math.imul(x ^ (x >>> 15), 0x85ebca6b) >>> 0;
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
    return (((x ^ (x >>> 16)) >>> 0) / 4294967295) - 0.5;
  }

  function cpuChain(img: any, p: any, s: any, seed: number) {
    var w = img.width, h = img.height, d = img.data, n = d.length;
    var dn = p.denoise / 100, db = p.deband / 100, sh = p.sharpen / 100, gr = p.grain / 100;
    var ct = 1 + p.contrast / 100, sat = 1 + p.saturation / 100;
    var doGrade = p.contrast !== 0 || p.saturation !== 0;
    var i, px, c, v, bv, r, g, bl, l, nd, ng, delta, b, amt;
    if (dn > 0) {
      blurInto(d, s, w, h);
      b = s.out;
      for (i = 0; i < n; i += 4) {
        for (c = 0; c < 3; c++) {
          v = d[i + c]; bv = b[i + c];
          d[i + c] = v + (bv - v) * (dn * Math.max(0, 1 - Math.abs(v - bv) / 26));
        }
      }
    }
    if (db > 0 || doGrade) {
      var ampD = db * 2.6;
      for (i = 0, px = 0; i < n; i += 4, px++) {
        r = d[i]; g = d[i + 1]; bl = d[i + 2];
        if (db > 0) { nd = hashNoise(px + seed) * ampD; r += nd; g += nd; bl += nd; }
        if (doGrade) {
          r = (r - 128) * ct + 128; g = (g - 128) * ct + 128; bl = (bl - 128) * ct + 128;
          l = 0.2126 * r + 0.7152 * g + 0.0722 * bl;
          r = l + (r - l) * sat; g = l + (g - l) * sat; bl = l + (bl - l) * sat;
        }
        d[i] = r; d[i + 1] = g; d[i + 2] = bl;
      }
    }
    if (sh > 0) {
      blurInto(d, s, w, h);
      b = s.out; amt = sh * 1.75;
      for (i = 0; i < n; i += 4) {
        for (c = 0; c < 3; c++) {
          v = d[i + c];
          delta = (v - b[i + c]) * amt;
          d[i + c] = v + (delta > 36 ? 36 : delta < -36 ? -36 : delta);
        }
      }
    }
    if (gr > 0) {
      var ampG = gr * 18;
      for (i = 0, px = 0; i < n; i += 4, px++) {
        ng = hashNoise(px * 3 + 7717 + seed) * ampG;
        d[i] += ng; d[i + 1] += ng; d[i + 2] += ng;
      }
    }
    return img;
  }

  function needsChain(p: any) {
    return p.denoise > 0 || p.deband > 0 || p.sharpen > 0 || p.grain > 0 ||
      p.contrast !== 0 || p.saturation !== 0;
  }

  /* ── GL state ─────────────────────────────────────────────────────────── */

  var gl: any = null;
  var glCanvas: any = null;
  var vao: any = null;
  var progs: any = {};
  var texA: any = null, fboA: any = null, wA = 0, hA = 0;
  var texB: any = null, fboB: any = null, wB = 0, hB = 0;
  var lost = false;
  var workCanvas: any = null, workCtx: any = null;
  var scratch: any = null;
  var lastPasses = 0;

  var params: any = {
    shader: 'fsr', doRestore: true, antiring: 70,
    denoise: 0, deband: 8, contrast: 2, saturation: 2, sharpen: 18, grain: 0,
  };

  function initGL(w: number, h: number) {
    if (lost) return false;
    if (gl && glCanvas) return true;
    glCanvas = makeCanvas(w, h);
    var ctx = null;
    try {
      ctx = glCanvas.getContext('webgl2', {
        alpha: false, antialias: false, depth: false, stencil: false,
        premultipliedAlpha: false, preserveDrawingBuffer: true,
        powerPreference: 'high-performance', desynchronized: true,
      });
    } catch (e) { ctx = null; }
    if (!ctx) { lost = true; gl = null; glCanvas = null; return false; }
    if (glCanvas.addEventListener) {
      glCanvas.addEventListener('webglcontextlost', function (e: any) {
        if (e && e.preventDefault) e.preventDefault();
        lost = true; gl = null; glCanvas = null; progs = {};
        texA = fboA = texB = fboB = null; wA = hA = wB = hB = 0;
      });
    }
    var buf = ctx.createBuffer();
    ctx.bindBuffer(ctx.ARRAY_BUFFER, buf);
    ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), ctx.STATIC_DRAW);
    vao = ctx.createVertexArray();
    ctx.bindVertexArray(vao);
    ctx.enableVertexAttribArray(0);
    ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 0, 0);
    ctx.disable(ctx.DEPTH_TEST);
    ctx.disable(ctx.BLEND);
    gl = ctx;
    return true;
  }

  function bodyFor(id: string) {
    if (id === 'robidouxsharp') return { key: 'rs', body: ewaBody(true) };
    if (id === 'robidoux') return { key: 'rb', body: ewaBody(false) };
    if (id === 'rcas') return { key: 'rcas', body: RCAS_BODY };
    if (id === 'unsharp') return { key: 'unsharp', body: UNSHARP_BODY };
    if (id === 'denoise') return { key: 'dn', body: DENOISE_BODY };
    if (id === 'copy') return { key: 'copy', body: COPY_BODY };
    return { key: 'easu', body: EASU_BODY };
  }

  function compile(key: string, body: string) {
    if (progs[key]) return progs[key];
    function mk(type: number, src: string) {
      var s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { gl.deleteShader(s); return null; }
      return s;
    }
    var vs = mk(gl.VERTEX_SHADER, VERT);
    var fs = mk(gl.FRAGMENT_SHADER, HEAD + body);
    if (!vs || !fs) return null;
    var pr = gl.createProgram();
    if (!pr) return null;
    gl.attachShader(pr, vs); gl.attachShader(pr, fs);
    gl.bindAttribLocation(pr, 0, 'aPos');
    gl.linkProgram(pr);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { gl.deleteProgram(pr); return null; }
    var u: any = {};
    var names = ['uTex', 'uSrc', 'uDst', 'uSharp', 'uRing', 'uDenoise', 'uDeband', 'uContrast', 'uSat', 'uGrain', 'uSeed'];
    for (var i = 0; i < names.length; i++) u[names[i]] = gl.getUniformLocation(pr, names[i]);
    progs[key] = { program: pr, u: u };
    return progs[key];
  }

  function alloc(tex: any, fbo: any, w: number, h: number) {
    var t = tex || gl.createTexture();
    var f = fbo || gl.createFramebuffer();
    if (!t || !f) return null;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) { gl.deleteTexture(t); gl.deleteFramebuffer(f); return null; }
    return { tex: t, fbo: f };
  }

  function ensureA(w: number, h: number) {
    if (texA && fboA && wA === w && hA === h) return true;
    var r = alloc(texA, fboA, w, h);
    if (!r) return false;
    texA = r.tex; fboA = r.fbo; wA = w; hA = h;
    return true;
  }
  function ensureB(w: number, h: number) {
    if (texB && fboB && wB === w && hB === h) return true;
    var r = alloc(texB, fboB, w, h);
    if (!r) return false;
    texB = r.tex; fboB = r.fbo; wB = w; hB = h;
    return true;
  }

  function upload(src: any, w: number, h: number) {
    var t = gl.createTexture();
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

  function draw(pr: any, tex: any, sw: number, sh: number, dw: number, dh: number, fbo: any, p: any, seed: number) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, dw, dh);
    gl.useProgram(pr.program);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(pr.u.uTex, 0);
    gl.uniform2f(pr.u.uSrc, sw, sh);
    gl.uniform2f(pr.u.uDst, dw, dh);
    gl.uniform1f(pr.u.uSharp, p.sharpen / 100);
    gl.uniform1f(pr.u.uRing, p.antiring / 100);
    gl.uniform1f(pr.u.uDenoise, p.denoise / 100);
    gl.uniform1f(pr.u.uDeband, p.deband / 100);
    gl.uniform1f(pr.u.uContrast, 1 + p.contrast / 100);
    gl.uniform1f(pr.u.uSat, 1 + p.saturation / 100);
    gl.uniform1f(pr.u.uGrain, p.grain / 100);
    gl.uniform1ui(pr.u.uSeed, seed >>> 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function ensureWork(w: number, h: number) {
    if (!workCanvas) {
      workCanvas = makeCanvas(w, h);
      workCtx = workCanvas.getContext('2d', { willReadFrequently: true, alpha: false });
    }
    if (workCanvas.width !== w) workCanvas.width = w;
    if (workCanvas.height !== h) workCanvas.height = h;
    return workCtx;
  }

  function ensureScratch(n: number) {
    if (scratch && scratch.n === n) return scratch;
    scratch = { tmp: new Uint8ClampedArray(n), out: new Uint8ClampedArray(n), n: n };
    return scratch;
  }

  /* ── frame handling ───────────────────────────────────────────────────── */

  var queue: any[] = [];
  var busy = false;

  function finish(job: any, bmp: any) {
    if (job.bmp && job.bmp.close) job.bmp.close();
    post({ t: 'done', id: job.id, bmp: bmp, passes: lastPasses }, [bmp]);
    busy = false;
    drain();
  }

  function fail(job: any, message: string) {
    if (job.bmp && job.bmp.close) job.bmp.close();
    post({ t: 'error', id: job.id, message: message });
    busy = false;
    drain();
  }

  function gpuFrame(job: any) {
    var p = params, w = job.w, h = job.h;
    var sw = job.bmp.width, sh = job.bmp.height;
    if (glCanvas.width !== w) glCanvas.width = w;
    if (glCanvas.height !== h) glCanvas.height = h;

    var head = upload(job.bmp, sw, sh);
    if (!head) return false;
    var headW = sw, headH = sh;
    lastPasses = 0;

    // Pass 0 — denoise at source resolution, only when asked for.
    if (p.doRestore && p.denoise > 0 && ensureA(sw, sh)) {
      var dp = compile('dn', DENOISE_BODY);
      if (dp) {
        draw(dp, head, sw, sh, sw, sh, fboA, p, job.seed);
        gl.deleteTexture(head);
        head = texA;
        lastPasses++;
      }
    }

    // Pass 1 — resample + deband + grade, fused.
    var kernelId = !p.doRestore ? 'copy' : p.shader === 'fsr' ? 'easu' : p.shader;
    var spec = bodyFor(kernelId);
    var kp = compile(spec.key, spec.body);
    if (!kp) { if (head !== texA) gl.deleteTexture(head); return false; }

    var needsTail = p.doRestore && (p.sharpen > 0 || p.grain > 0);
    if (!needsTail || !ensureB(w, h)) {
      draw(kp, head, headW, headH, w, h, null, p, job.seed);
      lastPasses++;
      if (head !== texA) gl.deleteTexture(head);
      return true;
    }

    draw(kp, head, headW, headH, w, h, fboB, p, job.seed);
    lastPasses++;
    if (head !== texA) gl.deleteTexture(head);

    // Pass 2 — sharpen + grain, fused.
    var tailId = p.shader === 'fsr' ? 'rcas' : 'unsharp';
    var tspec = bodyFor(tailId);
    var tp = compile(tspec.key, tspec.body);
    if (tp) {
      draw(tp, texB, w, h, w, h, null, p, job.seed);
      lastPasses++;
    } else {
      var cp = compile('copy', COPY_BODY);
      if (cp) draw(cp, texB, w, h, w, h, null, { shader: p.shader, doRestore: false, antiring: 0, denoise: 0, deband: 0, contrast: 0, saturation: 0, sharpen: 0, grain: 0 }, job.seed);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return true;
  }

  function cpuFrame(job: any) {
    var w = job.w, h = job.h, p = params;
    var ctx = ensureWork(w, h);
    if (!ctx) return false;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(job.bmp, 0, 0, w, h);
    if (p.doRestore && needsChain(p)) {
      var img = ctx.getImageData(0, 0, w, h);
      cpuChain(img, p, ensureScratch(w * h * 4), job.seed);
      ctx.putImageData(img, 0, 0);
    }
    lastPasses = 1;
    return true;
  }

  function exec(job: any) {
    var usedGpu = false;
    if (initGL(job.w, job.h)) {
      try { usedGpu = gpuFrame(job); } catch (e) { usedGpu = false; }
    }
    var source = usedGpu ? glCanvas : null;
    if (!usedGpu) {
      if (!cpuFrame(job)) { fail(job, 'No rendering path available'); return; }
      source = workCanvas;
    }
    createImageBitmap(source).then(function (bmp: any) {
      finish(job, bmp);
    }).catch(function () {
      fail(job, 'Bitmap creation failed');
    });
  }

  function drain() {
    if (busy) return;
    var job = queue.shift();
    if (!job) return;
    busy = true;
    try { exec(job); }
    catch (e: any) { fail(job, (e && e.message) || 'Processing failed'); }
  }

  post({ t: 'ready', webgl: initGL(64, 64) });

  return {
    handle: function (msg: any) {
      if (!msg) return;
      if (msg.t === 'params') { params = msg.p; return; }
      if (msg.t === 'frame') { queue.push(msg); drain(); return; }
      if (msg.t === 'dispose') {
        queue.length = 0;
        if (gl) {
          for (var k in progs) { try { gl.deleteProgram(progs[k].program); } catch (e) {} }
          progs = {};
          try { if (texA) gl.deleteTexture(texA); } catch (e) {}
          try { if (texB) gl.deleteTexture(texB); } catch (e) {}
          try { if (fboA) gl.deleteFramebuffer(fboA); } catch (e) {}
          try { if (fboB) gl.deleteFramebuffer(fboB); } catch (e) {}
          try {
            var ext = gl.getExtension('WEBGL_lose_context');
            if (ext) ext.loseContext();
          } catch (e) {}
        }
        gl = null; glCanvas = null; workCanvas = null; workCtx = null;
        texA = fboA = texB = fboB = null; scratch = null; lost = false;
      }
    },
  };
}

/* ══ band worker — CPU chain on a horizontal slice ══════════════════════════ */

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
      var doGrade = p.contrast !== 0 || p.saturation !== 0;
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
      if (db > 0 || doGrade) {
        var ampD = db * 2.6;
        for (i = 0, px = 0; i < n; i += 4, px++) {
          r = d[i]; g = d[i + 1]; b = d[i + 2];
          if (db > 0) { nd = hash(px + m.seed + m.row0 * w) * ampD; r += nd; g += nd; b += nd; }
          if (doGrade) {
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
          ng = hash(px * 3 + 7717 + m.seed + m.row0 * w) * ampG;
          d[i] += ng; d[i + 1] += ng; d[i + 2] += ng;
        }
      }
      var start = lead * w * 4;
      var owned = (h - lead - trail) * w * 4;
      var body = new Uint8ClampedArray(owned);
      body.set(d.subarray(start, start + owned));
      post({ t: 'done', id: m.id, buf: body.buffer }, [body.buffer]);
    },
  };
}

type BandJob = { resolve: (b: ArrayBuffer) => void; reject: (e: Error) => void };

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
          if (m.t === 'done') job.resolve(m.buf);
          else job.reject(new Error(m.message || 'Band failed'));
        };
        w.onerror = () => {
          for (const [id, j] of this.pending) { this.pending.delete(id); j.reject(new Error('Band worker error')); }
        };
        this.workers.push(w); this.urls.push(url);
      } catch { /* fewer lanes */ }
    }
  }

  get ready() { return this.workers.length > 0; }

  run(data: Uint8ClampedArray, w: number, h: number, p: ChainParams, seed: number): Promise<Uint8ClampedArray> {
    const lanes = this.workers.length;
    if (!lanes) return Promise.reject(new Error('No band workers'));
    const bandH = Math.ceil(h / lanes);
    const jobs: Promise<ArrayBuffer>[] = [];
    for (let k = 0; k < lanes; k++) {
      const y0 = k * bandH;
      if (y0 >= h) break;
      const y1 = Math.min(h, y0 + bandH);
      const lead = y0 > 0 ? 1 : 0;
      const trail = y1 < h ? 1 : 0;
      const from = y0 - lead, to = y1 + trail;
      const slice = new Uint8ClampedArray((to - from) * w * 4);
      slice.set(data.subarray(from * w * 4, to * w * 4));
      const id = ++this.seq;
      const worker = this.workers[this.rr++ % lanes];
      jobs.push(new Promise((resolve, reject) => {
        this.pending.set(id, { resolve, reject });
        worker.postMessage(
          { t: 'band', id, buf: slice.buffer, w, h: to - from, lead, trail, row0: from, seed, p },
          [slice.buffer]
        );
      }));
    }
    return Promise.all(jobs).then((parts) => {
      const out = new Uint8ClampedArray(w * h * 4);
      let off = 0;
      for (const buf of parts) { const b = new Uint8ClampedArray(buf); out.set(b, off); off += b.length; }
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

/* ══ decode pool — overlapping seeks ════════════════════════════════════════ */

export class DecodePool {
  private els: HTMLVideoElement[] = [];
  private ready: Promise<void>[] = [];
  private rr = 0;
  readonly lanes: number;
  lastSeekMs = 0;

  constructor(url: string, lanes: number, primary?: HTMLVideoElement | null) {
    this.lanes = Math.max(1, lanes);
    for (let i = 0; i < this.lanes; i++) {
      const v = i === 0 && primary ? primary : document.createElement('video');
      v.playsInline = true;
      v.preload = 'auto';
      if (i > 0) v.muted = true;
      if (v.src !== url) { v.src = url; v.load(); }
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

  /** Awaits the lane previously primed, so its seek latency was already paid. */
  async grab(t: number): Promise<HTMLVideoElement> {
    const v = this.els[this.rr++ % this.els.length];
    const t0 = performance.now();
    await new Promise<void>((resolve) => {
      let done = false;
      const fin = () => { if (done) return; done = true; v.removeEventListener('seeked', fin); resolve(); };
      v.addEventListener('seeked', fin);
      try {
        if (Math.abs(v.currentTime - t) < 0.0005 && v.readyState >= 2) { fin(); return; }
        v.currentTime = t;
      } catch { fin(); return; }
      window.setTimeout(fin, 1500);
    });
    this.lastSeekMs = performance.now() - t0;
    return v;
  }

  /** Starts the next lane's seek without awaiting it. */
  prime(t: number) {
    const v = this.els[this.rr % this.els.length];
    try { if (Math.abs(v.currentTime - t) > 0.0005) v.currentTime = t; } catch { /* ignore */ }
  }

  dispose(keep?: HTMLVideoElement | null) {
    for (const v of this.els) {
      if (v === keep) continue;
      try { v.pause(); v.removeAttribute('src'); v.load(); } catch { /* ignore */ }
    }
    this.els = []; this.ready = [];
  }
}

/* ══ governor — sheds passes before it sheds resolution ═════════════════════ */

class Governor {
  private ema = 0;
  private n = 0;
  shed = 0;
  constructor(private budgetMs: number) {}
  sample(ms: number) {
    this.n++;
    this.ema = this.n === 1 ? ms : this.ema * 0.82 + ms * 0.18;
    if (this.ema > this.budgetMs * 1.4 && this.shed < 3) this.shed++;
    else if (this.ema < this.budgetMs * 0.6 && this.shed > 0) this.shed--;
  }
  apply(p: ChainParams): ChainParams {
    if (this.shed === 0) return p;
    if (this.shed === 1) return { ...p, grain: 0 };
    if (this.shed === 2) return { ...p, grain: 0, denoise: 0 };
    return { ...p, grain: 0, denoise: 0, deband: Math.min(p.deband, 6) };
  }
  get msPerFrame() { return this.ema; }
  reset(budgetMs: number) { this.budgetMs = budgetMs; this.ema = 0; this.n = 0; this.shed = 0; }
}

/* ══ pipeline ═══════════════════════════════════════════════════════════════ */

export type StudioPipeline = {
  readonly mode: PipelineMode;
  readonly lanes: number;
  readonly stats: PipelineStats;
  setParams(p: ChainParams): void;
  setBudget(fps: number): void;
  /** Takes ownership of `src`. Caller must close the returned bitmap. */
  process(src: ImageBitmap, w: number, h: number, seed: number): Promise<ImageBitmap>;
  dispose(): void;
};

type Pending = { resolve: (b: ImageBitmap) => void; reject: (e: Error) => void; bmp: ImageBitmap };

export function createStudioPipeline(
  initial: ChainParams,
  opts: { bandLanes?: number; budgetFps?: number; onMode?: (m: PipelineMode, lanes: number) => void } = {}
): StudioPipeline {
  let mode: PipelineMode = 'main';
  let lanes = 1;
  let disposed = false;
  let seq = 0;
  let params = initial;
  let passes = 0;
  let frames = 0;

  const pending = new Map<number, Pending>();
  const gov = new Governor(1000 / (opts.budgetFps ?? FAST_DEFAULTS.fps));

  let worker: Worker | null = null;
  let blobUrl: string | null = null;
  let mainApi: { handle: (m: any) => void } | null = null;
  let bands: BandPool | null = null;
  let work: HTMLCanvasElement | null = null;
  let workCtx: CanvasRenderingContext2D | null = null;

  const announce = () => opts.onMode?.(mode, lanes);

  const settle = (m: any) => {
    const job = pending.get(m.id);
    if (!job) { if (m.bmp?.close) m.bmp.close(); return; }
    pending.delete(m.id);
    if (m.t === 'done' && m.bmp) { passes = m.passes ?? passes; job.resolve(m.bmp); }
    else job.reject(new Error(m.message || 'Frame failed'));
  };

  const startMain = () => {
    if (disposed) return;
    if (worker) { try { worker.terminate(); } catch { /* ignore */ } worker = null; }
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
    mainApi = processorFactory(
      (m: any) => {
        if (m.t === 'ready') return;
        queueMicrotask(() => settle(m));
      },
      (w: number, h: number) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        return c;
      }
    );
    mainApi.handle({ t: 'params', p: params });
    mode = 'main'; lanes = 1;
    announce();
  };

  const startBands = () => {
    if (disposed) return;
    bands = new BandPool(opts.bandLanes ?? FAST_DEFAULTS.bandLanes);
    if (!bands.ready) { bands.dispose(); bands = null; startMain(); return; }
    mode = 'bands'; lanes = bands.lanes;
    announce();
  };

  // Probe WebGL2 once on the main thread to choose the host.
  let hasGL = false;
  try {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl2');
    hasGL = !!g;
    if (g) g.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { hasGL = false; }

  const canWorker =
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof URL !== 'undefined' && !!URL.createObjectURL;

  if (hasGL && canWorker) {
    try {
      const src =
        'var api=(' + processorFactory.toString() + ')' +
        '(function(m,t){self.postMessage(m,t||[]);},' +
        'function(w,h){return new OffscreenCanvas(w,h);});' +
        'self.onmessage=function(e){api.handle(e.data);};';
      blobUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      worker = new Worker(blobUrl);
      mode = 'gpu'; lanes = 1;
      let handshook = false;
      const guard = window.setTimeout(() => { if (!handshook && !disposed) startMain(); }, 4000);
      worker.onmessage = (e: MessageEvent) => {
        const m = e.data;
        if (!m) return;
        if (m.t === 'ready') {
          handshook = true;
          window.clearTimeout(guard);
          if (!m.webgl) { startBands(); return; }
          announce();
          return;
        }
        settle(m);
      };
      worker.onerror = () => { window.clearTimeout(guard); if (!disposed) startBands(); };
      worker.postMessage({ t: 'params', p: params });
      announce();
    } catch { startBands(); }
  } else if (hasGL) {
    startMain();
  } else {
    startBands();
  }

  const ensureWork = (w: number, h: number) => {
    if (!work) {
      work = document.createElement('canvas');
      workCtx = work.getContext('2d', { willReadFrequently: true, alpha: false });
    }
    if (work.width !== w) work.width = w;
    if (work.height !== h) work.height = h;
    return workCtx!;
  };

  return {
    get mode() { return mode; },
    get lanes() { return lanes; },
    get stats(): PipelineStats {
      return { mode, lanes, passes, msPerFrame: gov.msPerFrame, shed: gov.shed, frames };
    },

    setParams(p) {
      params = p;
      if (worker) worker.postMessage({ t: 'params', p });
      else if (mainApi) mainApi.handle({ t: 'params', p });
    },

    setBudget(fps) { gov.reset(1000 / Math.max(1, fps)); },

    process(src, w, h, seed) {
      if (disposed) { src.close(); return Promise.reject(new Error('Pipeline disposed')); }
      const t0 = performance.now();
      const effective = gov.apply(params);

      const done = (bmp: ImageBitmap) => {
        gov.sample(performance.now() - t0);
        frames++;
        return bmp;
      };

      if (worker || mainApi) {
        const id = ++seq;
        return new Promise<ImageBitmap>((resolve, reject) => {
          pending.set(id, { resolve, reject, bmp: src });
          try {
            if (worker) worker.postMessage({ t: 'frame', id, bmp: src, w, h, seed }, [src]);
            else mainApi!.handle({ t: 'frame', id, bmp: src, w, h, seed });
          } catch (e: any) {
            pending.delete(id);
            try { src.close(); } catch { /* ignore */ }
            reject(new Error(e?.message || 'Dispatch failed'));
          }
        }).then(done);
      }

      // bands / main fallback
      const ctx = ensureWork(w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(src, 0, 0, w, h);
      src.close();
      const img = ctx.getImageData(0, 0, w, h);
      passes = 1;

      const finishLocal = async () => {
        ctx.putImageData(img, 0, 0);
        const bmp = await createImageBitmap(work!);
        return done(bmp);
      };

      if (mode === 'bands' && bands?.ready) {
        return bands.run(img.data, w, h, effective, seed)
          .then((body) => { img.data.set(body); return finishLocal(); })
          .catch(() => finishLocal());
      }
      return finishLocal();
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      for (const j of pending.values()) {
        try { j.bmp.close(); } catch { /* ignore */ }
        j.reject(new Error('Pipeline disposed'));
      }
      pending.clear();
      if (worker) {
        try { worker.postMessage({ t: 'dispose' }); } catch { /* ignore */ }
        try { worker.terminate(); } catch { /* ignore */ }
        worker = null;
      }
      if (mainApi) { try { mainApi.handle({ t: 'dispose' }); } catch { /* ignore */ } mainApi = null; }
      if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
      bands?.dispose(); bands = null;
      work = null; workCtx = null;
    },
  };
}