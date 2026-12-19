'use client';

/* ══════════════════════════════════════════════════════════════════════════
   ReaganXS Studio — frame pipeline.

   One processor implementation, two hosts. `processorFactory` is serialised
   into a Worker where it drives an OffscreenCanvas + WebGL2 context; if the
   worker, OffscreenCanvas or worker-side WebGL2 is unavailable the very same
   factory runs on the main thread against a normal canvas. Preview, offline
   export, live capture and the still path all call `run()`, so the kernel you
   compare is the kernel that exports.

   `run()` enqueues and returns a promise. Submitting frame i+1 before awaiting
   frame i lets the worker prepare the next frame while the main thread encodes
   the current one.
   ══════════════════════════════════════════════════════════════════════════ */

export type PipelineShader = 'robidouxsharp' | 'robidoux' | 'fsr';
export type PipelineMode = 'worker' | 'main';

export type PipelineParams = {
  shader: PipelineShader;
  doRestore: boolean;
  antiring: number;
  denoise: number;
  deband: number;
  contrast: number;
  saturation: number;
  sharpen: number;
  grain: number;
};

export type StudioPipeline = {
  readonly mode: PipelineMode;
  readonly accelerated: boolean;
  setParams(p: PipelineParams): void;
  /** Consumes `src` (closes it). Caller must close the returned bitmap. */
  run(src: ImageBitmap, w: number, h: number, seed: number): Promise<ImageBitmap>;
  dispose(): void;
};

/**
 * Everything the processor needs lives inside this one function scope so that
 * serialising it with toString() stays correct after minification — internal
 * names are renamed consistently because they never escape the closure.
 * No async/await and no array destructuring inside, so the transpiler cannot
 * inject external helpers that would be missing in the worker.
 */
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
vec3 tap(ivec2 p){
  ivec2 c = clamp(p, ivec2(0), ivec2(uSrc) - ivec2(1));
  return texelFetch(uTex, c, 0).rgb;
}
float luma(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

  var KEYS = `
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

  function ewaBody(kind: string) {
    var weight = kind === 'robidouxsharp' ? 'robidouxSharp(dist)' : 'robidoux(dist)';
    return KEYS + `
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
      vec2 d = vec2(p) - pos;
      float dist = length(d) / r;
      float w = ` + weight + `;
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

  var EASU = `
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

  var RCAS = `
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

  /* ── pixel chain ─────────────────────────────────────────────────────── */

  function blurInto(src: any, s: any, w: number, h: number) {
    var tmp = s.tmp, out = s.out;
    var stride = w * 4, lastX = (w - 1) * 4;
    var x, y, c, row, col, sum, o, xa, xb, ya, yb;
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
    var lastY = (h - 1) * stride;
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

  function applyChain(img: any, p: any, s: any, seed: number) {
    var w = img.width, h = img.height, d = img.data, n = d.length;
    var dn = p.denoise / 100, db = p.deband / 100, sh = p.sharpen / 100, gr = p.grain / 100;
    var ct = 1 + p.contrast / 100, sat = 1 + p.saturation / 100;
    var grade = p.contrast !== 0 || p.saturation !== 0;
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
    if (db > 0 || grade) {
      var ampD = db * 2.6;
      for (i = 0, px = 0; i < n; i += 4, px++) {
        r = d[i]; g = d[i + 1]; bl = d[i + 2];
        if (db > 0) { nd = hashNoise(px + seed) * ampD; r += nd; g += nd; bl += nd; }
        if (grade) {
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

  /* ── GL state ────────────────────────────────────────────────────────── */

  var gl: any = null;
  var glCanvas: any = null;
  var workCanvas: any = null;
  var workCtx: any = null;
  var vao: any = null;
  var progs: any = {};
  var midTex: any = null;
  var midFbo: any = null;
  var midW = 0, midH = 0;
  var scratch: any = null;
  var lost = false;
  var params: any = {
    shader: 'robidouxsharp', doRestore: true, antiring: 80,
    denoise: 22, deband: 18, contrast: 4, saturation: 5, sharpen: 34, grain: 0,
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
        powerPreference: 'high-performance',
      });
    } catch (e) { ctx = null; }
    if (!ctx) { lost = true; gl = null; glCanvas = null; return false; }
    if (glCanvas.addEventListener) {
      glCanvas.addEventListener('webglcontextlost', function (e: any) {
        if (e && e.preventDefault) e.preventDefault();
        lost = true; gl = null; glCanvas = null; progs = {};
        midTex = null; midFbo = null; midW = 0; midH = 0;
      });
    }
    var buf = ctx.createBuffer();
    ctx.bindBuffer(ctx.ARRAY_BUFFER, buf);
    ctx.bufferData(ctx.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), ctx.STATIC_DRAW);
    vao = ctx.createVertexArray();
    ctx.bindVertexArray(vao);
    ctx.enableVertexAttribArray(0);
    ctx.vertexAttribPointer(0, 2, ctx.FLOAT, false, 0, 0);
    gl = ctx;
    return true;
  }

  function bodyFor(id: string) {
    if (id === 'robidouxsharp') return { key: 'rs', body: ewaBody('robidouxsharp') };
    if (id === 'robidoux') return { key: 'rb', body: ewaBody('robidoux') };
    if (id === 'rcas') return { key: 'rcas', body: RCAS };
    return { key: 'easu', body: EASU };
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
    var names = ['uTex', 'uSrc', 'uDst', 'uSharp', 'uRing'];
    for (var i = 0; i < names.length; i++) u[names[i]] = gl.getUniformLocation(pr, names[i]);
    progs[key] = { program: pr, u: u };
    return progs[key];
  }

  function upload(src: any, w: number, h: number) {
    var tex = gl.createTexture();
    if (!tex) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    return tex;
  }

  function pass(pr: any, tex: any, sw: number, sh: number, dw: number, dh: number, sharp: number, ring: number, fbo: any) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, dw, dh);
    gl.useProgram(pr.program);
    gl.bindVertexArray(vao);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(pr.u.uTex, 0);
    gl.uniform2f(pr.u.uSrc, sw, sh);
    gl.uniform2f(pr.u.uDst, dw, dh);
    gl.uniform1f(pr.u.uSharp, sharp);
    gl.uniform1f(pr.u.uRing, ring);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function ensureMid(w: number, h: number) {
    if (midTex && midFbo && midW === w && midH === h) return { tex: midTex, fbo: midFbo };
    if (midTex) gl.deleteTexture(midTex);
    if (midFbo) gl.deleteFramebuffer(midFbo);
    var tex = gl.createTexture();
    var fbo = gl.createFramebuffer();
    if (!tex || !fbo) return null;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); return null; }
    midTex = tex; midFbo = fbo; midW = w; midH = h;
    return { tex: tex, fbo: fbo };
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

  function drawScaled(ctx: any, src: any, sw: number, sh: number, tw: number, th: number) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    var cw = sw, ch = sh, cur = src;
    while (cw * 2 < tw && ch * 2 < th) {
      var st = makeCanvas(Math.round(cw * 2), Math.round(ch * 2));
      var sc = st.getContext('2d');
      if (!sc) break;
      sc.imageSmoothingEnabled = true;
      sc.imageSmoothingQuality = 'high';
      sc.drawImage(cur, 0, 0, st.width, st.height);
      cur = st; cw = st.width; ch = st.height;
    }
    ctx.clearRect(0, 0, tw, th);
    ctx.drawImage(cur, 0, 0, tw, th);
  }

  /* ── frame handling ──────────────────────────────────────────────────── */

  var queue: any[] = [];
  var busy = false;

  function finish(job: any, bitmap: any) {
    if (job.bmp && job.bmp.close) job.bmp.close();
    post({ t: 'done', id: job.id, bmp: bitmap }, [bitmap]);
    busy = false;
    drain();
  }

  function fail(job: any, message: string) {
    if (job.bmp && job.bmp.close) job.bmp.close();
    post({ t: 'error', id: job.id, message: message });
    busy = false;
    drain();
  }

  function exec(job: any) {
    var w = job.w, h = job.h, p = params;
    var ctx = ensureWork(w, h);
    if (!ctx) { fail(job, '2D context unavailable'); return; }

    var usedShader = false;
    if (p.doRestore && initGL(w, h)) {
      if (glCanvas.width !== w) glCanvas.width = w;
      if (glCanvas.height !== h) glCanvas.height = h;
      var id = p.shader === 'fsr' ? 'easu' : p.shader;
      var spec = bodyFor(id);
      var pr = compile(spec.key, spec.body);
      if (pr) {
        var tex = upload(job.bmp, job.bmp.width, job.bmp.height);
        if (tex) {
          var sharp = Math.min(1, Math.max(0, p.sharpen / 100));
          var ring = Math.min(1, Math.max(0, p.antiring / 100));
          if (p.shader !== 'fsr') {
            pass(pr, tex, job.bmp.width, job.bmp.height, w, h, sharp, ring, null);
          } else {
            var mid = ensureMid(w, h);
            if (!mid) {
              pass(pr, tex, job.bmp.width, job.bmp.height, w, h, sharp, ring, null);
            } else {
              pass(pr, tex, job.bmp.width, job.bmp.height, w, h, sharp, ring, mid.fbo);
              var rs = bodyFor('rcas');
              var rp = compile(rs.key, rs.body);
              if (rp) pass(rp, mid.tex, w, h, w, h, sharp, ring, null);
              else pass(pr, mid.tex, w, h, w, h, 0, ring, null);
              gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            }
          }
          gl.deleteTexture(tex);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(glCanvas, 0, 0, w, h);
          usedShader = true;
        }
      }
    }

    if (!usedShader) drawScaled(ctx, job.bmp, job.bmp.width, job.bmp.height, w, h);

    // FSR already sharpened through RCAS — never sharpen twice.
    var chainP = usedShader && p.shader === 'fsr'
      ? { denoise: p.denoise, deband: p.deband, contrast: p.contrast, saturation: p.saturation, sharpen: 0, grain: p.grain }
      : p;

    if (needsChain(chainP)) {
      var img = ctx.getImageData(0, 0, w, h);
      applyChain(img, chainP, ensureScratch(w * h * 4), job.seed);
      ctx.putImageData(img, 0, 0);
    }

    createImageBitmap(workCanvas).then(function (out: any) {
      finish(job, out);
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
          try { if (midTex) gl.deleteTexture(midTex); } catch (e) {}
          try { if (midFbo) gl.deleteFramebuffer(midFbo); } catch (e) {}
          try {
            var ext = gl.getExtension('WEBGL_lose_context');
            if (ext) ext.loseContext();
          } catch (e) {}
        }
        gl = null; glCanvas = null; workCanvas = null; workCtx = null;
        midTex = null; midFbo = null; scratch = null; lost = false;
      }
    },
  };
}

/* ══ host ═══════════════════════════════════════════════════════════════════ */

type Job = {
  id: number;
  bmp: ImageBitmap;
  w: number;
  h: number;
  seed: number;
  resolve: (b: ImageBitmap) => void;
  reject: (e: Error) => void;
};

export function createStudioPipeline(
  initial: PipelineParams,
  onMode?: (mode: PipelineMode, accelerated: boolean) => void
): StudioPipeline {
  let mode: PipelineMode = 'main';
  let accelerated = false;
  let disposed = false;
  let seq = 0;

  const pending = new Map<number, Job>();
  let worker: Worker | null = null;
  let blobUrl: string | null = null;
  let mainApi: { handle: (m: any) => void } | null = null;
  let params = initial;

  const announce = () => { if (onMode) onMode(mode, accelerated); };

  const settle = (msg: any) => {
    const job = pending.get(msg.id);
    if (!job) {
      if (msg.bmp && msg.bmp.close) msg.bmp.close();
      return;
    }
    pending.delete(msg.id);
    if (msg.t === 'done' && msg.bmp) job.resolve(msg.bmp);
    else job.reject(new Error(msg.message || 'Frame processing failed'));
  };

  const startMain = () => {
    if (disposed) return;
    if (worker) { try { worker.terminate(); } catch { /* ignore */ } worker = null; }
    if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
    mode = 'main';
    mainApi = processorFactory(
      (m: any) => {
        if (m.t === 'ready') { accelerated = !!m.webgl; announce(); return; }
        // Main-thread messages are delivered synchronously inside run(); defer
        // so the pending map is populated before settlement.
        queueMicrotask(() => settle(m));
      },
      (w: number, h: number) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h;
        return c;
      }
    );
    mainApi.handle({ t: 'params', p: params });
    announce();
  };

  const canWorker =
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof Blob !== 'undefined' &&
    typeof URL !== 'undefined' &&
    !!URL.createObjectURL;

  if (canWorker) {
    try {
      const src =
        'var api = (' + processorFactory.toString() + ')' +
        '(function(m,t){ self.postMessage(m, t || []); },' +
        ' function(w,h){ return new OffscreenCanvas(w,h); });' +
        'self.onmessage = function(e){ api.handle(e.data); };';
      blobUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
      worker = new Worker(blobUrl);
      mode = 'worker';

      let handshook = false;
      const guard = window.setTimeout(() => {
        if (!handshook && !disposed) startMain();
      }, 4000);

      worker.onmessage = (e: MessageEvent) => {
        const m = e.data;
        if (!m) return;
        if (m.t === 'ready') {
          handshook = true;
          window.clearTimeout(guard);
          if (!m.webgl) { startMain(); return; }
          accelerated = true;
          announce();
          return;
        }
        settle(m);
      };
      worker.onerror = () => {
        window.clearTimeout(guard);
        if (!disposed) startMain();
      };
      worker.postMessage({ t: 'params', p: params });
      announce();
    } catch {
      startMain();
    }
  } else {
    startMain();
  }

  const dispatch = (msg: any, transfer?: any[]) => {
    if (mode === 'worker' && worker) worker.postMessage(msg, transfer || []);
    else if (mainApi) mainApi.handle(msg);
  };

  return {
    get mode() { return mode; },
    get accelerated() { return accelerated; },

    setParams(p: PipelineParams) {
      params = p;
      dispatch({ t: 'params', p });
    },

    run(src: ImageBitmap, w: number, h: number, seed: number) {
      if (disposed) {
        src.close();
        return Promise.reject(new Error('Pipeline disposed'));
      }
      const id = ++seq;
      return new Promise<ImageBitmap>((resolve, reject) => {
        pending.set(id, { id, bmp: src, w, h, seed, resolve, reject });
        try {
          // The host keeps its own reference for closing; transfer only in worker mode.
          if (mode === 'worker' && worker) {
            worker.postMessage({ t: 'frame', id, bmp: src, w, h, seed }, [src]);
          } else if (mainApi) {
            mainApi.handle({ t: 'frame', id, bmp: src, w, h, seed });
          } else {
            pending.delete(id);
            src.close();
            reject(new Error('No processor available'));
          }
        } catch (e: any) {
          pending.delete(id);
          try { src.close(); } catch { /* ignore */ }
          reject(new Error(e?.message || 'Dispatch failed'));
        }
      });
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      for (const job of pending.values()) {
        try { job.bmp.close(); } catch { /* ignore */ }
        job.reject(new Error('Pipeline disposed'));
      }
      pending.clear();
      if (worker) {
        try { worker.postMessage({ t: 'dispose' }); } catch { /* ignore */ }
        try { worker.terminate(); } catch { /* ignore */ }
        worker = null;
      }
      if (mainApi) { try { mainApi.handle({ t: 'dispose' }); } catch { /* ignore */ } mainApi = null; }
      if (blobUrl) { URL.revokeObjectURL(blobUrl); blobUrl = null; }
    },
  };
}