import { T, bossOf, type LevelDef } from '../sim/level';
import { BALL_R, FUSE_WAIT, N, PR, type Ev, type Sim } from '../sim/sim';
import { CLASSIC, palette, type Look, type Palette } from './looks';
import * as S from './shaders';
import { VIEW } from './studio';

type RGB = [number, number, number];
const SIGC: RGB[] = [[1, 0.72, 0.2], [0.25, 0.95, 0.65], [1, 0.32, 0.6], [0.4, 0.7, 1]];
export interface Cam { x: number; y: number; hh: number }
interface Tex { t: WebGLTexture; w: number; h: number }
interface Fbo extends Tex { f: WebGLFramebuffer; t2?: WebGLTexture }
interface Prog { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> }
interface Fx { k: 'drop' | 'ring' | 'puff' | 'chip' | 'mote'; x: number; y: number; vx: number; vy: number; r: number; life: number; max: number; c: RGB; ow: number; rot: number }

const STR = 12, MAXP = 1400;

export class Renderer {
  gl: WebGL2RenderingContext; W = 0; H = 0; scale = 1; float = true;
  progs: Record<string, Prog> = {};
  quad: WebGLVertexArrayObject; propVao: WebGLVertexArrayObject; propBuf: WebGLBuffer; propData = new Float32Array(MAXP * STR); np = 0;
  waxVao: WebGLVertexArrayObject; waxBuf: WebGLBuffer; waxData: number[] = [];
  sdf!: Tex; tile!: Tex; oil!: Tex; lv!: LevelDef; lastTiles: Uint8Array | null = null;
  fb: { light?: Fbo; scene?: Fbo; wax?: Fbo; comp?: Fbo; b1?: Fbo; b1b?: Fbo; b2?: Fbo; b2b?: Fbo } = {};
  fx: Fx[] = []; shake = 0; beat = 0; blink = [2, 3.1]; look = [0, 0]; mood = [0, 0]; cold = 0; steps = 18;
  looks: Look[] = [{ c: 0, h: 0, e: 0, x: 0 }, { c: 0, h: 0, e: 0, x: 0 }]; pal: Palette[] = [...CLASSIC]; tilt = [0, 0]; duck = [0, 0]; ez: number[] = []; dt = 0; now = 0;
  /** Seconds since both reached the lamp. They leap in and set it alight. */
  finale = 0;
  setLooks(l: Look[]) { this.looks = l.map((q) => ({ ...q })); this.pal = l.map((q, p) => palette(p, q)); }

  /** With `cut` the wax is drawn without a background, for the story pictures. */
  constructor(public cv: HTMLCanvasElement, public cut = false) {
    const gl = cv.getContext('webgl2', { antialias: false, alpha: cut, powerPreference: 'high-performance' }); if (!gl) throw new Error('This game needs WebGL 2.');
    this.gl = gl; this.float = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    const P = (n: string, vs: string, fs: string) => (this.progs[n] = this.prog(vs, fs));
    P('prop', S.PROP_VS, S.PROP_FS); P('wax', S.WAX_VS, S.WAX_FS); P('comp', S.QUAD_VS, S.COMP_FS);
    if (cut) P('cut', S.QUAD_VS, S.CUT_FS); else { P('light', S.QUAD_VS, S.LIGHT_FS); P('scene', S.QUAD_VS, S.SCENE_FS); P('down', S.QUAD_VS, S.DOWN_FS); P('blur', S.QUAD_VS, S.BLUR_FS); P('post', S.QUAD_VS, S.POST_FS); }
    this.quad = gl.createVertexArray()!; gl.bindVertexArray(this.quad); const qb = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.propVao = gl.createVertexArray()!; gl.bindVertexArray(this.propVao); gl.bindBuffer(gl.ARRAY_BUFFER, qb); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.propBuf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.propBuf); gl.bufferData(gl.ARRAY_BUFFER, this.propData.byteLength, gl.DYNAMIC_DRAW);
    for (let k = 0; k < 3; k++) { gl.enableVertexAttribArray(1 + k); gl.vertexAttribPointer(1 + k, 4, gl.FLOAT, false, STR * 4, k * 16); gl.vertexAttribDivisor(1 + k, 1); }
    this.waxVao = gl.createVertexArray()!; gl.bindVertexArray(this.waxVao); this.waxBuf = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.waxBuf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 36, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 36, 8); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.FLOAT, false, 36, 24);
    gl.bindVertexArray(null);
  }

  prog(vs: string, fs: string): Prog {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) { const o = gl.createShader(t)!; gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(o)); gl.attachShader(p, o); }
    ['a', 'i0', 'i1', 'i2'].forEach((n, i) => { if (vs.includes(`in vec2 ${n}`) || vs.includes(`in vec4 ${n}`)) gl.bindAttribLocation(p, i, n); });
    if (vs.includes('in vec2 pos')) { gl.bindAttribLocation(p, 0, 'pos'); gl.bindAttribLocation(p, 1, 'd'); gl.bindAttribLocation(p, 2, 'm'); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
    const u: Prog['u'] = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i)!; u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  tex(w: number, h: number, data: ArrayBufferView | null, one: boolean, linear: boolean): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    if (one) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    else gl.texImage2D(gl.TEXTURE_2D, 0, this.float ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, this.float ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    const f = linear ? gl.LINEAR : gl.NEAREST; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  fbo(old: Fbo | undefined, w: number, h: number, two = false): Fbo {
    const gl = this.gl; if (old && old.w === w && old.h === h) return old; if (old) { gl.deleteFramebuffer(old.f); gl.deleteTexture(old.t); if (old.t2) gl.deleteTexture(old.t2); }
    const f = gl.createFramebuffer()!, t = this.tex(w, h, null, false, true); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let t2: WebGLTexture | undefined; if (two) { t2 = this.tex(w, h, null, false, true); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, t2, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); }
    return { f, t, t2, w, h };
  }
  resize(w: number, h: number) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * this.scale; this.size(Math.max(2, Math.round(w * dpr)), Math.max(2, Math.round(h * dpr)));
  }
  size(W: number, H: number) {
    if (W === this.W && H === this.H) return;
    this.W = this.cv.width = W; this.H = this.cv.height = H; const f = this.fb, q = (n: number) => [Math.max(1, W >> n), Math.max(1, H >> n)] as const;
    f.scene = this.fbo(f.scene, W, H); f.comp = this.fbo(f.comp, W, H); f.wax = this.fbo(f.wax, W, H, true); f.light = this.fbo(f.light, ...q(2)); f.b1 = this.fbo(f.b1, ...q(2)); f.b1b = this.fbo(f.b1b, ...q(2)); f.b2 = this.fbo(f.b2, ...q(4)); f.b2b = this.fbo(f.b2b, ...q(4));
  }

  setLevel(lv: LevelDef) {
    const gl = this.gl; this.lv = lv; this.fx = []; this.cold = 0; this.ez = []; this.finale = 0; for (const t of [this.sdf, this.tile, this.oil]) if (t) gl.deleteTexture(t.t);
    const K = 6, w = lv.w * K, h = lv.h * K, out = new Uint8Array(w * h), R = 3;
    const draw = (m: number) => m === T.WALL || m === T.GLASS || m === T.UP || m === T.DOWN || m === T.SPEAKER; const at = (i: number, j: number) => (i < 0 || i >= lv.w ? T.WALL : j < 0 ? lv.tiles[i] : j >= lv.h ? (lv.theme === 3 ? 0 : T.WALL) : lv.tiles[j * lv.w + i]);
    for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) {
      const x = (a + 0.5) / K, y = (b + 0.5) / K, ci = Math.floor(x), cj = Math.floor(y), m = at(ci, cj); let ins = draw(m), d = R;
      if (m === T.UP) ins = y - cj < x - ci; if (m === T.DOWN) ins = y - cj < 1 - x + ci;
      for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
        const q = at(i, j), slope = q === T.UP || q === T.DOWN; if (!slope && draw(q) === ins) continue;
        let e: number;
        if (!slope) e = Math.hypot(Math.max(i - x, 0, x - i - 1), Math.max(j - y, 0, y - j - 1));
        else { // distance to the diagonal and, from outside, to the triangle behind it
          const u = q === T.UP ? x - i : 1 - x + i, v = y - j, s = Math.min(1, Math.max(0, (u + v) / 2)); e = Math.hypot(u - s, v - s);
          if (!ins) { e = Math.min(e, Math.hypot(u - 1, v - Math.min(1, Math.max(0, v))), Math.hypot(u - Math.min(1, Math.max(0, u)), v)); }
        }
        if (e < d) d = e;
      }
      if (lv.taper) { const q = lv.taper, sl = (q.w1 - q.w0) / (q.y1 - q.y0), e = (q.w0 + sl * (y - q.y0) - Math.abs(x - q.cx)) / Math.hypot(1, sl); if (!ins && e < d) { d = Math.abs(e); ins = e < 0; } else if (ins && e < 0 && y > q.y0 && y < q.y1) d = Math.min(R, -e); }
      out[b * w + a] = Math.round(Math.min(1, Math.max(0, 0.5 + (ins ? -d : d) / 6)) * 255);
    }
    this.sdf = { t: this.tex(w, h, out, true, true), w, h }; this.tile = { t: this.tex(lv.w, lv.h, lv.tiles, true, false), w: lv.w, h: lv.h }; this.oil = { t: this.tex(lv.w, lv.h, lv.oil.map((v) => v * 255), true, false), w: lv.w, h: lv.h };
  }

  add(kind: number, x: number, y: number, hw: number, hh: number, rot = 0, p0 = 0, p1 = 0, c: RGB = [1, 1, 1], a = 1) {
    if (this.np >= MAXP) return; const d = this.propData, o = this.np++ * STR; d[o] = x; d[o + 1] = y; d[o + 2] = hw; d[o + 3] = hh; d[o + 4] = rot; d[o + 5] = kind; d[o + 6] = p0; d[o + 7] = p1; d[o + 8] = c[0]; d[o + 9] = c[1]; d[o + 10] = c[2]; d[o + 11] = a;
  }

  // ------------------------------------------------------------- effects from simulation events
  burst(x: number, y: number, n: number, sp: number, k: Fx['k'], c: RGB, r: number, ow = -1, life = 0.7) {
    for (let i = 0; i < n && this.fx.length < 260; i++) { const a = Math.random() * 6.283, v = sp * (0.3 + Math.random() * 0.8); this.fx.push({ k, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v + sp * 0.3, r: r * (0.5 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.6), max: life, c, ow, rot: a }); }
  }
  ring(x: number, y: number, r: number, c: RGB, life = 0.45) { this.fx.push({ k: 'ring', x, y, vx: 0, vy: 0, r, life, max: life, c, ow: -1, rot: 0 }); }
  event(e: Ev) {
    const c = e.p === 0 || e.p === 1 ? this.pal[e.p].main : ([1, 0.8, 0.5] as RGB), ow = e.p;
    if (e.t === 'land' && e.v > 5) { this.burst(e.x, e.y - 0.7, Math.min(12, e.v), e.v * 0.35, 'drop', c, 0.13, ow, 0.5); this.shake = Math.max(this.shake, (e.v - 8) * 0.015); }
    if (e.t === 'jump') { this.burst(e.x, e.y - 0.6, e.v > 1 ? 9 : 4, 4, 'drop', c, 0.13, ow, 0.5); if (e.v > 1) this.ring(e.x, e.y - 0.7, 1.8, c); }
    if (e.t === 'swim') this.burst(e.x, e.y, 5, 2.5, 'mote', [1, 0.7, 0.4], 0.12);
    if (e.t === 'spark') { this.burst(e.x, e.y, 7, 4, 'mote', [1, 0.8, 0.35], 0.13); this.ring(e.x, e.y, 0.9, [1, 0.75, 0.3], 0.3); }
    if (e.t === 'record') { this.burst(e.x, e.y, 26, 7, 'mote', [1, 0.4, 0.8], 0.16, -1, 1.1); this.ring(e.x, e.y, 3, [1, 0.5, 0.9], 0.7); }
    if (e.t === 'hurt') { this.burst(e.x, e.y, 12, 6, 'drop', c, 0.16, ow); this.shake = 0.28; this.mood[e.p] = 1; }
    if (e.t === 'chilled' && Math.random() < 0.3) this.burst(e.x, e.y + 0.4, 1, 2, 'mote', [0.6, 0.85, 1], 0.1);
    if (e.t === 'fuse') { this.ring(e.x, e.y, 3.2, [1, 0.5, 0.9], 0.6); this.burst(e.x, e.y, 22, 6, 'mote', [1, 0.6, 0.9], 0.15, -1, 0.9); this.shake = 0.15; }
    if (e.t === 'split') { this.ring(e.x, e.y, 3.6, [1, 0.8, 0.5]); this.burst(e.x, e.y, 10, 8, 'drop', this.pal[0].main, 0.17, 0); this.burst(e.x, e.y, 10, 8, 'drop', this.pal[1].main, 0.17, 1); this.shake = 0.2; }
    if (e.t === 'cold') { this.burst(e.x, e.y, 26, 7, 'drop', c, 0.2, ow, 0.9); this.ring(e.x, e.y, 2.5, [0.5, 0.8, 1]); this.shake = 0.35; }
    if (e.t === 'pop') { this.burst(e.x, e.y, 12, 5, 'mote', c, 0.14); this.ring(e.x, e.y, 1.6, c); }
    if (e.t === 'break') { this.burst(e.x, e.y, 5, 6, 'chip', e.v === T.SLAB ? [0.3, 0.25, 0.5] : [0.5, 0.27, 0.17], 0.22, -1, 1.1); this.shake = 0.35; }
    if (e.t === 'squash') { this.burst(e.x, e.y, 18, 7, 'chip', [0.7, 0.9, 1], 0.14, -1, 0.8); this.ring(e.x, e.y, 1.8, [0.6, 0.85, 1]); this.shake = 0.15; }
    if (e.t === 'lamp' || e.t === 'goal') { this.ring(e.x, e.y, 4, [1, 0.6, 0.25], 0.8); this.burst(e.x, e.y, 24, 5, 'mote', [1, 0.7, 0.3], 0.16, -1, 1.2); }
    if (e.t === 'boing') { this.ring(e.x, e.y - 0.8, 2, [1, 0.35, 0.65]); this.shake = 0.1; }
    if (e.t === 'slam') { this.ring(e.x, e.y + 0.3, 5.5, [0.7, 0.9, 1], 0.5); this.burst(e.x, e.y + 0.2, 24, 9, 'chip', [0.45, 0.5, 0.6], 0.2, -1, 0.9); this.shake = 0.6; }
    if (e.t === 'thud' && e.v) { this.burst(e.x, e.y + 0.1, 8, 5, 'puff', [0.7, 0.85, 1], 0.2); this.shake = Math.max(this.shake, 0.3); }
    if (e.t === 'tooLight') this.ring(e.x, e.y, 2.4, [0.7, 0.8, 1], 0.35);
    if (e.t === 'spit') { this.burst(e.x, e.y, 26, 8, 'mote', [0.6, 0.85, 1], 0.16, -1, 0.9); this.shake = 0.3; }
    if (e.t === 'crash') { this.ring(e.x, e.y, 3.5, [1, 0.7, 0.3], 0.5); this.burst(e.x, e.y, 26, 9, 'chip', [0.5, 0.35, 0.5], 0.17, -1, 1); this.shake = 0.7; }
    if (e.t === 'ignite') { this.ring(e.x, e.y + 2.4, 9, [1, 0.6, 0.35], 1.1); this.ring(e.x, e.y + 2.4, 5, [1, 0.8, 0.5], 0.7); for (const p of [0, 1]) this.burst(e.x, e.y + 3, 34, 9, 'mote', this.pal[p].main, 0.2, -1, 1.9); this.shake = 0.3; }
    if (e.t === 'bosshit') { this.ring(e.x, e.y, 5, [1, 0.6, 0.2], 0.7); this.burst(e.x, e.y, 36, 10, 'mote', [1, 0.75, 0.3], 0.2, -1, 1.1); this.shake = 0.7; }
    if (e.t === 'bossdead') { for (let i = 0; i < 5; i++) this.ring(e.x + i - 2, e.y, 4 + i * 2, [1, 0.5 + i * 0.1, 0.3], 0.8 + i * 0.25); this.burst(e.x, e.y, 80, 14, 'mote', [1, 0.7, 0.3], 0.26, -1, 2); this.shake = 1; }
    if (e.t === 'point' || e.t === 'steal') { this.ring(e.x, e.y, 4, c, 0.7); this.burst(e.x, e.y, 30, 9, 'mote', c, 0.2, -1, 1.2); this.shake = 0.3; }
  }

  // ------------------------------------------------------------- wax meshes
  wv(x: number, y: number, cov: number, dome: number, u: number, v: number, ow: number, st: number, warm: number) { this.waxData.push(x, y, cov, dome, u, v, ow, st, warm); }
  waxBlob(sim: Sim, ring: number[], fused: boolean, extra: number) {
    const n = ring.length, SUBD = 4, M = n * SUBD, E = 0.2; const X: number[] = [], Y: number[] = [], O: number[] = [], St: number[] = [], Wm: number[] = []; let cx = 0, cy = 0;
    const F = this.leap(sim, ring[0] < N && !fused ? 0 : fused ? 2 : 1, this.now);
    const st = (p: number) => { const i = sim.pl[p].inp; return this.finale ? 0 : i.heavy ? 3 : i.slick ? 2 : i.stick ? 1 : 0; }, wm = (p: number) => Math.min(1, Math.max(0.12, sim.pl[p].hp / 70)) * (1 - 0.5 * sim.pl[p].cold);
    for (let k = 0; k < n; k++) {
      const [a, b, c, d] = [ring[(k + n - 1) % n], ring[k], ring[(k + 1) % n], ring[(k + 2) % n]]; cx += sim.x[b] / n; cy += sim.y[b] / n;
      for (let s = 0; s < SUBD; s++) {
        const t = s / SUBD, t2 = t * t, t3 = t2 * t, f0 = (-t3 + 2 * t2 - t) / 2, f1 = (3 * t3 - 5 * t2 + 2) / 2, f2 = (-3 * t3 + 4 * t2 + t) / 2, f3 = (t3 - t2) / 2, ob = b < N ? 0 : 1, oc = c < N ? 0 : 1;
        const lx = sim.vx[b] * extra, ly = sim.vy[b] * extra;
        X.push(sim.x[a] * f0 + sim.x[b] * f1 + sim.x[c] * f2 + sim.x[d] * f3 + lx); Y.push(sim.y[a] * f0 + sim.y[b] * f1 + sim.y[c] * f2 + sim.y[d] * f3 + ly);
        O.push(ob + (oc - ob) * t); St.push(st(ob) * (1 - t) + st(oc) * t); Wm.push(wm(ob) * (1 - t) + wm(oc) * t);
      }
    }
    if (F) { for (let k = 0; k < M; k++) { X[k] = F.x + (X[k] - F.cx) * F.s; Y[k] = F.y + (Y[k] - F.cy) * F.s; } cx = F.x; cy = F.y; } const sc = F ? F.s : 1;
    const R = fused ? BALL_R * 1.41 : BALL_R, co = fused ? 0.5 : O[0], cs = fused ? (st(0) === st(1) ? st(0) : 0) : St[0], cw = fused ? (wm(0) + wm(1)) / 2 : Wm[0], ph = fused ? 0 : (ring[0] % N);
    const NX: number[] = [], NY: number[] = []; for (let k = 0; k < M; k++) { const a = (k + M - 2) % M, b = (k + 2) % M, dx = X[b] - X[a], dy = Y[b] - Y[a], l = Math.hypot(dx, dy) || 1; NX.push(dy / l); NY.push(-dx / l); }
    const V = (k: number, w: number) => { // w: 0 outer, 1 inner
      const o = (w ? PR - E : PR + E) * sc, a = (k / M) * 6.28318 + ph, r = w ? 1 - E / R : 1 + E / R, us = fused ? 1.35 : 1; this.wv(X[k] + NX[k] * o, Y[k] + NY[k] * o, w, w ? E / R : -E / R, Math.cos(a) * r * us, Math.sin(a) * r * us, O[k], St[k], Wm[k]);
    };
    for (let k = 0; k < M; k++) { const j = (k + 1) % M; V(k, 0); V(j, 0); V(k, 1); V(k, 1); V(j, 0); V(j, 1); V(k, 1); V(j, 1); this.wv(cx, cy, 1, 1, 0, 0, co, cs, cw); }
  }
  get glow() { const u = Math.min(1, Math.max(0, (this.finale - 1) / 0.5)); return u * u * (3 - 2 * u); }
  /** Where a blob is on its way into the lamp: 0 Mango, 1 Plum, 2 fused. */
  leap(sim: Sim, p: number, t: number) {
    const g = this.finale > 0 && !this.lv.versus ? this.lv.ents.find((e) => e.t === 'goal') : undefined; if (!g) return null;
    const [A, B] = sim.pl, cx = p === 2 ? (A.cx + B.cx) / 2 : sim.pl[p].cx, cy = p === 2 ? (A.cy + B.cy) / 2 : sim.pl[p].cy; const u = Math.min(1, Math.max(0, (this.finale - 0.1 - (p === 1 ? 0.22 : 0)) / 1.05)), k = u * u * (3 - 2 * u);
    const w = Math.sin(t * 0.9 + p * 3), tx = g.x + (p === 2 ? 0 : (p ? 0.12 : -0.12)) + 0.08 * w, ty = g.y + 2.25 + (p === 2 ? 0 : p ? -0.42 : 0.52) + 0.16 * w, top = Math.max(cy + 2, g.y + 6.4);
    const a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k; return { cx, cy, x: a * cx + b * g.x + c * tx, y: a * cy + b * top + c * ty, s: 1 + (((p === 2 ? 0.4 : 0.52) - 1) * k) };
  }
  waxDrop(x: number, y: number, r: number, ow: number, warm = 1) { const E = 1.55, n = 8; for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, b = ((k + 1) / n) * 6.2832; this.wv(x + Math.cos(a) * r * E, y + Math.sin(a) * r * E, 0, 0, x, y, ow, 0, warm); this.wv(x + Math.cos(b) * r * E, y + Math.sin(b) * r * E, 0, 0, x, y, ow, 0, warm); this.wv(x, y, 1.3, 0.8, x + 0.4, y, ow, 0, warm); } }
  waxStrand(sim: Sim, t: number) {
    const [A, B] = sim.pl, dx = B.cx - A.cx, dy = B.cy - A.cy, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, K = 22; let px: number[] = [];
    for (let k = 0; k <= K; k++) { const u = k / K, m = 4 * u * (1 - u), w = (0.62 - m * (0.34 + Math.min(0.12, l * 0.014))) * (1 + 0.08 * Math.sin(u * 20 - t * 5)), wob = m * 0.07 * Math.sin(t * 6 + u * 9); const x = A.cx + dx * u + nx * wob, y = A.cy + dy * u + ny * wob, q = [x, y, w, u];
      if (k) for (const s of [-1, 1]) { const [a, b, c, d] = px; const o = (X: number, Y: number, W: number, U: number, e: number) => this.wv(X + nx * W * e * s, Y + ny * W * e * s, e ? 0 : 1, e ? 0 : 0.7, U * 3, e * s * 0.4, U, 1, 1); o(a, b, c, d, 0); o(a, b, c, d, 1); o(x, y, w, u, 1); o(a, b, c, d, 0); o(x, y, w, u, 1); o(x, y, w, u, 0); }
      px = q; }
  }

  // ------------------------------------------------------------- draw
  sigColor(s: string) { let k = 0; for (const c of s) k += c.charCodeAt(0); return SIGC[k % SIGC.length]; }

  face(sim: Sim, p: number, x: number, y: number, s: number, dt: number) {
    const P = sim.pl[p]; this.blink[p] -= dt; if (this.blink[p] < -0.13) this.blink[p] = 1.5 + Math.random() * 3.5; this.mood[p] = Math.max(0, this.mood[p] - dt * 1.4);
    const want = Math.max(-1, Math.min(1, P.vx * 0.14 + P.inp.x * 0.4)); this.look[p] += (want - this.look[p]) * Math.min(1, dt * 9);
    let lid = this.blink[p] < 0 ? 0.06 : 1; if (P.inp.heavy) lid *= 0.5; if (P.inp.slick) lid *= 0.75; if (P.puff > 0 || this.mood[p] > 0) lid = 1.18;
    const ex = x + this.look[p] * 0.2 * s, ey = y + 0.17 * s + Math.max(-0.12, Math.min(0.16, P.vy * 0.014)), g = Math.atan2(P.vy * 0.5, this.look[p] * 6 + 0.001), am = Math.min(1, Math.hypot(P.vx, P.vy) * 0.16 + Math.abs(P.inp.x) * 0.4), c = this.pal[p].main;
    if (this.finale) lid = 1;
    const rx = p ? 0.155 : 0.18, ry = p ? 0.225 : 0.19;
    const eyes = this.looks[p].e;
    if (eyes === 1) this.add(27, ex, ey + 0.02 * s, 0.3 * s, 0.3 * s, 0, lid, g, c, am);
    else if (eyes === 2) this.add(46, ex, ey, 0.5 * s, 0.21 * s, 0, 0, 0, c);
    else if (eyes === 4) for (const k of [-1, 1]) this.add(60, ex + k * 0.235 * s, ey, 0.21 * s, 0.21 * s * Math.max(0.35, Math.min(1.1, lid)), 0, 0, 0, c);
    else if (eyes === 3) for (const k of [-1, 1]) this.add(47, ex + k * 0.235 * s, ey, 0.22 * s, 0.22 * s * Math.max(0.3, Math.min(1.1, lid)), 0, 0, 0, c);
    else for (const k of [-1, 1]) this.add(27, ex + k * 0.215 * s, ey, rx * s, ry * s, 0, lid, g, c, am);
    const oh = !this.finale && (this.mood[p] > 0 || P.puff > 0 || (P.air > 0.5 && this.lv.theme !== 4)); this.add(28, ex + this.look[p] * 0.04, ey - 0.33 * s, (oh ? 0.09 : 0.14) * s, (oh ? 0.1 : 0.085) * s, 0, P.inp.heavy ? -0.7 : P.hp < 35 ? -0.8 : 1, oh ? 1 : 0, c);
    const neck = this.looks[p].x; if (neck === 1) this.add(58, ex + this.look[p] * 0.04, ey - 0.235 * s, 0.33 * s, 0.13 * s, 0, 0, 0, c); if (neck === 2) this.add(59, ex, ey - 0.56 * s, 0.25 * s, 0.15 * s, 0, 0, 0, c);
  }

  /** The hat rides on the highest point of the wax, so it bobs along with every squash. */
  hat(sim: Sim, p: number, dt: number, F: { cx: number; cy: number; x: number; y: number; s: number } | null = null) {
    const h = this.looks[p].h, P = sim.pl[p]; if (!h) return; let x = P.cx, y = P.cy + 0.75, s = 1, wide = BALL_R;
    if (P.alive) { const ring = sim.blobs.find((b) => b.mem.includes(p))!.ring; let top = -1e9; for (const i of ring) if (Math.abs(sim.x[i] - P.cx) < 0.45) top = Math.max(top, sim.y[i]); wide = Math.max(0.62, Math.min(1.15, Math.max(...ring.map((i) => (Math.abs(sim.y[i] - P.cy) < 0.4 ? Math.abs(sim.x[i] - P.cx) : 0))) + PR)); y = Math.max(P.cy + 0.35, Math.min(P.cy + 1.1, top + PR)); } else { x = P.bx; y = P.by + 0.42; s = 0.75; }
    // under a low ceiling the hat slides down over the forehead, and folds if that is not enough
    const need = [0, 0.3, 0.85, 0.75, 0.18, 0.46, 0.85, 0.5][h] ?? 0; let free = need; if (P.alive && !F && sim.tiles) for (let k = 0; k < need; k += 0.12) { const m = sim.tile(Math.floor(x), Math.floor(y + k)); if (m !== T.EMPTY && m !== T.SHARD) { free = k; break; } }
    this.duck[p] += (need - free - this.duck[p]) * Math.min(1, dt * 14); const low = Math.min(0.4, this.duck[p]), fold = 1 - Math.max(0, this.duck[p] - 0.4) / (need || 1); y -= low;
    const one = sim.blobs.some((b) => b.mem.length === 2); // fused: one pair of headphones around the whole ball
    if (one && P.alive) y -= 0.13; // the shoulders of the big ball slope away
    if (one && h === 4 && P.alive) { const ring = sim.blobs[0].ring, X = ring.map((i) => sim.x[i]), Y = ring.map((i) => sim.y[i]), x0 = Math.min(...X), x1 = Math.max(...X), y0 = Math.min(...Y), y1 = Math.max(...Y), S = F?.s ?? 1, ax = (x0 + x1) / 2, ay = (y0 + y1) / 2; this.add(43, F ? F.x + (ax - F.cx) * S : ax, F ? F.y + (ay - F.cy) * S : ay, ((x1 - x0) / 2 + PR) * 1.14 * S, ((y1 - y0) / 2 + PR) * 1.16 * S, 0, 0, 0, this.pal[p].main); return; }
    if (F) { x = F.x + (x - F.cx) * F.s; y = F.y + (y - F.cy) * F.s; s *= F.s; }
    this.tilt[p] += (Math.max(-0.45, Math.min(0.45, -P.vx * 0.035)) - this.tilt[p]) * Math.min(1, dt * 8); const a = this.tilt[p]; const at = (k: number, w: number, hh: number, up: number, side = 0) => this.add(k, x + side * s - Math.sin(a) * up * s, y + Math.cos(a) * up * s * fold, w * s, hh * s * fold, a, 0, 0, this.pal[p].main);
    if (h === 1) at(40, 0.27, 0.27, 0.02, 0.3); else if (h === 2) at(41, 0.36, 0.46, 0.36); else if (h === 3) at(42, 0.5, 0.42, 0.3); else if (h === 4) { const hh = Math.max(0.62, (y - (F ? F.y : P.alive ? P.cy : P.by)) / s + 0.14); at(43, wide * 1.17, hh, 0.14 - hh); } else if (h === 6) at(61, 0.42, 0.46, 0.4); else if (h === 7) at(57, 0.62, 0.62, -0.16); else at(44, 0.42, 0.28, 0.17);
  }

  draw(sim: Sim, cam: Cam, t: number, dt: number, o: { fade?: number; faces?: boolean; hideGoal?: boolean } = {}) {
    this.dt = dt; this.now = t; const gl = this.gl, lv = this.lv, f = this.fb, asp = this.W / this.H; this.shake = Math.max(0, this.shake - dt * 1.6); const sh = this.shake * this.shake * 1.6;
    const cx = cam.x + Math.sin(t * 71) * sh, cy = cam.y + Math.sin(t * 83 + 2) * sh, hw = cam.hh * asp, hh = cam.hh; const see = (x: number, y: number, r: number) => Math.abs(x - cx) < hw + r && Math.abs(y - cy) < hh + r;
    // lights
    const L: { x: number; y: number; r: number; c: RGB; d: number }[] = []; const lit = (x: number, y: number, r: number, c: RGB, k = 1) => { if (see(x, y, r)) L.push({ x, y, r, c: [c[0] * k, c[1] * k, c[2] * k], d: Math.hypot(x - cx, y - cy) - (k > 5 ? 99 : 0) }); };
    sim.pl.forEach((P, p) => { if (P.alive) L.push({ x: P.cx, y: P.cy, r: 8.5, c: this.pal[p].light.map((v) => v * (0.35 + 0.65 * Math.min(1, P.hp / 80)) * (1 + P.puff * 2)) as RGB, d: -99 }); });
    for (const e of sim.ents) { const d = e.d; if (d.t === 'lamp') lit(e.x, e.y, e.on ? 9 : 3.5, [1.3, 0.72, 0.28], e.on ? 1.1 : 0.4); else if (d.t === 'goal') lit(e.x, e.y + 2.2, 9 + 7 * this.glow, [1.25, 0.55, 0.4], 0.75 + 0.15 * Math.sin(t * 2) + 0.55 * this.glow); else if (d.t === 'glow' && lv.versus !== 'king') lit(d.x, d.y, d.r, SIGC[d.c % 4], 0.85); else if (d.t === 'record' && !e.dead) lit(e.x, e.y, 4, [1, 0.3, 0.8], 0.7); else if (d.t === 'boss' && !e.dead) lit(e.x, e.y - 1, 9, [0.55, 0.85, 1.2], 0.9); else if (d.t === 'beam' && e.on) lit(e.x, e.y, 5, [0.5, 0.75, 1.1], 0.6); }
    if (lv.versus === 'king') { const z = sim.zoneAt(); lit(z[0], z[1], 9, [1.3, 0.8, 0.3], 1.2); }
    L.sort((a, b) => a.d - b.d); L.length = Math.min(L.length, 12);
    const U = (n: string) => { const p = this.progs[n]; gl.useProgram(p.p); return p.u; }, bindT = (k: number, x: WebGLTexture, u: WebGLUniformLocation | null) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(u, k); };
    const to = (b: Fbo | null) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b ? b.f : null); gl.viewport(0, 0, b ? b.w : this.W, b ? b.h : this.H); }, full = () => { gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    gl.disable(gl.BLEND);
    let u = U('light'); to(f.light!); bindT(0, this.sdf.t, u.uSdf); gl.uniform2f(u.uSize, lv.w, lv.h); gl.uniform4f(u.uCam, cx, cy, hw, hh); gl.uniform1i(u.uN, L.length); gl.uniform1i(u.uSteps, this.steps);
    if (L.length) { gl.uniform4fv(u.uL, L.flatMap((l) => [l.x, l.y, l.r, 0])); gl.uniform3fv(u.uC, L.flatMap((l) => l.c)); } full();
    const amb = (lv.ambient ?? 1) * 0.27, am: RGB = lv.theme === 4 ? [0.4, 0.2, 0.15] : lv.theme === 3 ? [amb * 0.9, amb * 0.8, amb * 1.3] : [amb * 1.2, amb * 0.85, amb * 1.05];
    u = U('scene'); to(f.scene!); bindT(0, this.sdf.t, u.uSdf); bindT(1, f.light!.t, u.uLight); bindT(2, this.tile.t, u.uTile); bindT(3, this.oil.t, u.uOil); gl.uniform2f(u.uSize, lv.w, lv.h); gl.uniform4f(u.uCam, cx, cy, hw, hh); gl.uniform1f(u.uT, t); gl.uniform1i(u.uTheme, lv.theme); gl.uniform1f(u.uBeat, this.beat); gl.uniform3fv(u.uAmb, am); full();
    this.np = 0; this.props(sim, t, see, !!o.hideGoal); this.flush(f.light!.t, t, cx, cy, hw, hh, am, bindT);
    // wax
    this.waxData.length = 0; if (lv.theme === 4) this.lampWax(sim, t, dt); for (const b of sim.blobs) this.waxBlob(sim, b.ring, b.mem.length === 2, 0); if (sim.strand > 0 && !this.finale) this.waxStrand(sim, t); this.stepFx(sim, dt);
    to(f.wax!); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); u = U('wax'); gl.uniform4f(u.uCam, cx, cy, hw, hh); gl.uniform1f(u.uT, t); gl.uniform3fv(u.uPal, this.pal.flatMap((q) => q.ramp.flat())); gl.uniform2f(u.uRain, this.pal[0].rain ?? 0, this.pal[1].rain ?? 0); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.waxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.waxBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.waxData), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, this.waxData.length / 9);
    gl.disable(gl.BLEND); u = U('comp'); to(f.comp!); bindT(0, f.scene!.t, u.uScene); bindT(1, f.wax!.t, u.uW0); bindT(2, f.wax!.t2!, u.uW1); bindT(3, f.light!.t, u.uLight); gl.uniform2f(u.uPx, 1 / this.W, 1 / this.H); gl.uniform4f(u.uCam, cx, cy, hw, hh); gl.uniform1f(u.uT, t); gl.uniform1f(u.uCut, lv.theme === 4 ? 2 : 0); full();
    // on top: faces, effects, beams
    this.np = 0; this.front(sim, t, dt, see, o.faces !== false); this.flush(f.light!.t, t, cx, cy, hw, hh, am, bindT);
    gl.disable(gl.BLEND);
    const pass = (n: string, src: Fbo, dst: Fbo, px: number, py: number, th = 0) => { u = U(n); to(dst); bindT(0, src.t, u.uA); gl.uniform2f(u.uPx, px / src.w, py / src.h); if (u.uTh) gl.uniform1f(u.uTh, th); full(); };
    pass('down', f.comp!, f.b1!, 1, 1, 0.82); pass('blur', f.b1!, f.b1b!, 1, 0); pass('blur', f.b1b!, f.b1!, 0, 1); pass('down', f.b1!, f.b2!, 1, 1, 0); pass('blur', f.b2!, f.b2b!, 1, 0); pass('blur', f.b2b!, f.b2!, 0, 1); pass('blur', f.b2!, f.b2b!, 2, 0); pass('blur', f.b2b!, f.b2!, 0, 2);
    const cold = Math.max(...sim.pl.map((P) => (P.alive ? Math.max(P.cold * 0.35, P.hp < 30 ? (30 - P.hp) / 90 : 0) : 0))); this.cold += ((sim.failed ? 0.8 : cold) - this.cold) * Math.min(1, dt * 5);
    u = U('post'); to(null); bindT(0, f.comp!.t, u.uA); bindT(1, f.b1!.t, u.uB); bindT(2, f.b2!.t, u.uB2); gl.uniform1f(u.uT, t); gl.uniform1f(u.uCold, this.cold); gl.uniform1f(u.uFade, o.fade ?? 1); full();
  }

  /** One blob on a clear background, drawn like in the game. `pose` sets the face after the wax is shaped. */
  portrait(sim: Sim, p: number, t: number, pose: () => void, arm = 0) {
    const gl = this.gl, f = this.fb, hh = VIEW, am: RGB = [0.45, 0.4, 0.42]; this.now = t; this.dt = 0;
    const U = (n: string) => { const q = this.progs[n]; gl.useProgram(q.p); return q.u; }, bindT = (k: number, x: WebGLTexture, u: WebGLUniformLocation | null) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, x); gl.uniform1i(u, k); };
    const to = (b: Fbo | null, r = 0, g = 0, bl = 0, a = 0) => { gl.bindFramebuffer(gl.FRAMEBUFFER, b ? b.f : null); gl.viewport(0, 0, b ? b.w : this.W, b ? b.h : this.H); gl.clearColor(r, g, bl, a); gl.clear(gl.COLOR_BUFFER_BIT); }, full = () => { gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    gl.disable(gl.BLEND); to(f.light!, 0.35, 0.3, 0.32, 1); to(f.scene!, 0.16, 0.07, 0.12, 1);
    this.waxData.length = 0; const b = sim.blobs[0]; this.waxBlob(sim, b.ring, b.mem.length === 2, 0);
    if (arm) for (const s of [-1, 1]) { // two arms: the one on the side of `arm` waves, the other hangs loosely
      const up = s === Math.sign(arm), w = (up ? 0.3 : 0.06) * Math.sin(t * (up ? 7 : 2.3) + s); for (let k = 0; k <= 9; k++) { const v = k / 9; this.waxDrop(s * (0.62 + 0.62 * v - 0.12 * v * v + w * v * 0.45), up ? 0.02 + 0.95 * v * v : -0.05 - 0.12 * v - 0.3 * v * v + w * v, 0.17 - 0.03 * v, p); }
    }
    to(f.wax!); let u = U('wax'); gl.uniform4f(u.uCam, 0, 0, hh, hh); gl.uniform1f(u.uT, t); gl.uniform3fv(u.uPal, this.pal.flatMap((q) => q.ramp.flat())); gl.uniform2f(u.uRain, this.pal[0].rain ?? 0, this.pal[1].rain ?? 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(this.waxVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.waxBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.waxData), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, this.waxData.length / 9);
    gl.disable(gl.BLEND); u = U('comp'); to(f.comp!); bindT(0, f.scene!.t, u.uScene); bindT(1, f.wax!.t, u.uW0); bindT(2, f.wax!.t2!, u.uW1); bindT(3, f.light!.t, u.uLight); gl.uniform2f(u.uPx, 1 / this.W, 1 / this.H); gl.uniform4f(u.uCam, 0, 0, hh, hh); gl.uniform1f(u.uT, t); gl.uniform1f(u.uCut, 1); full();
    pose(); this.np = 0; this.face(sim, p, 0, 0, 1, 0); this.hat(sim, p, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, f.comp!.f); this.flush(f.light!.t, t, 0, 0, hh, hh, am, bindT);
    gl.disable(gl.BLEND); u = U('cut'); to(null); bindT(0, f.comp!.t, u.uA); full(); return this.cv;
  }

  /** The start screen's lamp: loose wax rises from the pool, cools at the top and sinks again. It makes room for the two and for the pointer. */
  lampF = new Float32Array(55 * 79 * 2);
  poke: { x: number; y: number } | null = null; poked = { x: 9, y: -9 };
  lampWax(sim: Sim, t: number, dt: number) {
    const k = Math.min(1, dt * 5), to = this.poke ?? { x: this.poked.x, y: -9 }; this.poked.x += (to.x - this.poked.x) * k; this.poked.y += (to.y - this.poked.y) * k;
    const half = (y: number) => 5.2 - (y - 1) * 0.113;
    const away = [...sim.pl.map((P) => ({ x: P.cx, y: P.cy, r: 1.15 })), { ...this.poked, r: 1.1 }];
    const B: number[] = [], ball = (x: number, y: number, r: number, ow: number) => B.push(x, y, r * 1.7, ow);
    for (let i = 0; i < 9; i++) { // the pool at the bottom and what gathers under the cap
      ball(9 + (i - 4) * 1.25, 0.45 + 0.4 * Math.sin(t * 0.5 + i * 1.9) + 0.25 * Math.sin(t * 0.31 - i), 1.1, i % 3 ? 0 : 0.35);
      if (i > 1 && i < 7) ball(9 + (i - 4) * 1.35, 16.6 + 0.35 * Math.sin(t * 0.4 + i * 2.3), 0.85, i % 2 ? 1 : 0.7);
    }
    for (let i = 0; i < 10; i++) {
      const R = 0.4 + 0.62 * ((i * 0.618) % 1), T = 26 + 17 * ((i * 0.37) % 1), v = (t / T + i * 0.273) % 1, a = v * Math.PI * 2, y = 8.4 - 8.3 * Math.cos(a), sp = Math.abs(Math.sin(a)), up = v < 0.5 ? -1 : 1, ow = Math.min(1, Math.max(0, (y - 3) / 10 + (i % 3 - 1) * 0.35));
      let x = 9 + (half(y) - R - 0.55) * Math.sin(i * 2.4 + t * 0.09 * (1 + (i % 4) * 0.3)), yy = y;
      for (const q of away) { const dx = x - q.x, dy = yy - q.y, d = Math.hypot(dx, dy) || 1, m = q.r + R + 0.5; if (d < m) { const f = ((m - d) / d) * 0.85; x += dx * f; yy += dy * f; } }
      const w = half(yy) - R * 0.9; x = Math.max(9 - w, Math.min(9 + w, x)); // a tail follows while it is on its way
      ball(x, yy, R, ow); ball(x + 0.12 * Math.sin(t + i), yy + up * R * (0.6 + 0.35 * sp), R * 0.72, ow); ball(x + 0.2 * Math.sin(t * 0.9 + i), yy + up * R * (1.1 + 0.8 * sp), R * 0.45, ow);
    }
    // one smooth skin around all of them, on a grid
    const C = 0.2, x0 = 3.6, y0 = 0.8, nx = 54, ny = 78, F = this.lampF; F.fill(0);
    for (let b = 0; b < B.length; b += 4) {
      const [bx, by, r, ow] = [B[b], B[b + 1], B[b + 2], B[b + 3]], i0 = Math.max(0, Math.ceil((bx - r - x0) / C)), i1 = Math.min(nx, Math.floor((bx + r - x0) / C)), j0 = Math.max(0, Math.ceil((by - r - y0) / C)), j1 = Math.min(ny, Math.floor((by + r - y0) / C));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = x0 + i * C - bx, dy = y0 + j * C - by, q = 1 - (dx * dx + dy * dy) / (r * r); if (q > 0) { const k = (j * (nx + 1) + i) * 2; F[k] += q * q; F[k + 1] += q * q * ow; } }
    }
    const V = (i: number, j: number) => { const k = (j * (nx + 1) + i) * 2, f = F[k], x = x0 + i * C, y = y0 + j * C; this.wv(x, y, Math.max(0, Math.min(1, 0.5 + (f - 0.427) * 2)), 1 - Math.sqrt(Math.max(0, 2.89 * (1 - Math.sqrt(Math.min(1, f))))), x * 0.8, y * 0.8 - t * 0.1, f ? F[k + 1] / f : 0, 0, 1); };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = (j * (nx + 1) + i) * 2, l = k + (nx + 1) * 2; if (Math.max(F[k], F[k + 2], F[l], F[l + 2]) < 0.17) continue; V(i, j); V(i + 1, j); V(i, j + 1); V(i, j + 1); V(i + 1, j); V(i + 1, j + 1); }
  }

  flush(light: WebGLTexture, t: number, cx: number, cy: number, hw: number, hh: number, am: RGB, bindT: (k: number, x: WebGLTexture, u: WebGLUniformLocation | null) => void) {
    if (!this.np) return; const gl = this.gl, p = this.progs.prop; gl.useProgram(p.p); bindT(0, light, p.u.uLight); gl.uniform4f(p.u.uCam, cx, cy, hw, hh); gl.uniform1f(p.u.uT, t); gl.uniform1f(p.u.uBeat, this.beat); gl.uniform3fv(p.u.uAmb, am);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(this.propVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.propBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.propData.subarray(0, this.np * STR)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.np);
  }

  props(sim: Sim, t: number, see: (x: number, y: number, r: number) => boolean, hideGoal: boolean) {
    const lv = this.lv, w = lv.w;
    for (let j = 0; j < lv.h; j++) for (let i = 0; i < w; i++) {
      const m = sim.tiles[j * w + i]; if (m < 3 || m === T.UP || m === T.DOWN || !see(i, j, 2)) continue; const x = i + 0.5, y = j + 0.5;
      if (m === T.SHARD) { const s = (a: number, b: number) => { const q = sim.tile(a, b); return q !== T.EMPTY && q !== T.SHARD; }; const rot = s(i, j - 1) || j === 0 ? 0 : s(i, j + 1) ? Math.PI : s(i - 1, j) ? -Math.PI / 2 : s(i + 1, j) ? Math.PI / 2 : 0; this.add(3, x, y, 0.56, 0.5, rot, i * 1.7 + j); }
      else if (m === T.SPEAKER) this.add(4, x, y, 0.5, 0.5); else this.add(m === T.CRUMBLE ? 8 : 9, x, y, 0.5, 0.5);
    }
    if (lv.versus === 'king') { const z = sim.zoneAt(); this.add(26, z[0], z[1], 2.6, 2.6, 0, 0, 0, [1, 0.7, 0.25], 0.9); }
    if (lv.versus === 'ball') for (const s of [0, 1]) this.add(1, s ? w - 2.1 : 2.1, 5.5, 1.1, 2.5, 0, 0.2, 0, this.pal[s].main.map((v) => v * 0.5) as RGB, 0.35);
    this.wires(sim, see); let k = -1;
    const soft = (on: boolean) => (this.ez[k] = (this.ez[k] ?? (on ? 1 : 0)) + ((on ? 1 : 0) - (this.ez[k] ?? (on ? 1 : 0))) * Math.min(1, this.dt * 11));
    if (lv.id === 'roof3') { const B = sim.ents[sim.boss], free = B?.dead; this.add(1, 22, 21.2, 0.05, 3.2, 0, 0.02, 0, [0.3, 0.36, 0.45]); this.add(48, 22, 17.2 + 0.06 * Math.sin(t * 1.4), 1.0, 1.05, Math.sin(t * 1.4) * 0.05, free ? 0 : 1, free ? 1 : 0.3 + 0.12 * Math.sin(t * 9) * Math.sin(t * 2.3)); }
    for (const e of sim.ents) {
      k++; const d = e.d; if (!see(e.x, e.y, 16)) continue; const b = e.body >= 0 ? sim.bodies[e.body] : null;
      switch (d.t) {
        case 'plate': this.add(10, d.x, d.y + 0.5, d.w / 2 + 0.3, 0.5, 0, soft(e.on), d.need, this.sigColor(d.sig)); break;
        case 'door': this.add(11, b!.x, b!.y, d.w / 2, d.h / 2, b!.a, soft(e.on), 0, this.sigColor(d.sig[0])); break;
        case 'mover': { const live = !d.sig || d.sig.every((q) => sim.sig[q]); this.add(29, b!.x, b!.y, d.w / 2 + 0.04, 0.85, 0, soft(live), lv.theme); break; }
        case 'spinner': case 'seesaw': this.add(23, b!.x, b!.y, d.w / 2, d.h / 2, b!.a, 0, 0, [1, 0.5, 0.3]); break;
        case 'crate': this.add(12, b!.x, b!.y, d.w / 2, d.h / 2, b!.a); break;
        case 'ball': this.add(13, b!.x, b!.y, d.r, d.r, b!.a); this.add(2, b!.x, b!.y, d.r * 2.6, d.r * 2.6, 0, 0, 0, [0.12, 0.14, 0.24]); break;
        case 'spark': if (!e.dead) this.add(5, e.x, e.y + Math.sin(t * 2.4 + e.x) * 0.09, 0.5, 0.5, 0, 0, 0, [1, 0.74, 0.26]); break;
        case 'record': if (!e.dead) this.add(6, e.x, e.y + Math.sin(t * 2) * 0.12, 0.62, 0.62, 0, e.x); break;
        case 'lamp': this.add(7, e.x, e.y + 0.15, 1.05, 1.05, 0, e.on ? 1 : 0); break;
        case 'goal': if (!hideGoal) { this.ez[k] = (this.ez[k] ?? 0) + (e.v / 2 - (this.ez[k] ?? 0)) * Math.min(1, this.dt * 6); this.add(2, e.x, e.y + 2.4, 5.5 + 5 * this.glow, 5.5 + 5 * this.glow, 0, 0, 0, [0.30 + this.glow * 0.5, 0.11 + this.glow * 0.25, 0.10 + this.glow * 0.15]); this.add(18, e.x, e.y + 2.4, 1.75, 2.75, 0, this.ez[k], this.glow); } break;
        case 'fan': if (e.on) this.add(19, d.x, d.y + d.h / 2, d.w / 2, d.h / 2, 0, d.ay, 0, [1, 1, 1], 1); break;
        case 'chill': if (!e.dead) this.add(14, e.x, e.y + 0.05, 0.95, 0.95, 0, d.x, e.s); break;
        case 'cube': if (!e.dead) this.add(55, e.x, e.y, 0.5, 0.5, -e.x * 1.6); break;
        case 'moth': if (!e.dead) this.add(15, e.x, e.y, 1.1, 0.88, Math.max(-0.4, Math.min(0.4, e.vx * -0.12)), d.x, soft(Math.hypot(e.vx, e.vy) > 1.6)); break;
        case 'boss': if (d.kind) {
          const rage = bossOf(d).hits - e.v, open = soft((e.s === 3 && !e.on) || e.dead); if (d.kind === 'ice') { const sq = e.s === 1 ? 1.05 : e.s === 2 ? 1 + 0.05 * Math.sin(t * 40) : 1 - 0.05 * Math.max(0, Math.sin(t * 4)); this.add(51, b!.x, b!.y + (sq - 1), 2.69 * (2 - sq), 2.3 * sq, 0, open, Math.min(1, rage / 2), [1, 1, 1], Math.sign(sim.pl[0].cx - b!.x) || 1); }
          else if (d.kind === 'air') {
            for (const o of [-1.3, 1.3]) if (!e.dead) this.add(1, b!.x + o, (b!.y + 0.9 + lv.h - 2) / 2, 0.06, (lv.h - 2.9 - b!.y) / 2, 0, 0.05, 0, [0.4, 0.4, 0.5]);
            this.add(62, b!.x, b!.y, 3, 2.1, 0, open, Math.min(1, rage / 3)); if (open > 0.1 && !e.dead) this.add(2, b!.x, b!.y - 1.3, 2.6, 1.9, 0, 0, 0, [1.1 * open, 0.45 * open, 0.1 * open]);
          } else { if (e.s < 2 && !e.dead) this.add(53, b!.x + e.vx * 7.1, b!.y - 0.2, 4.4, 1.9, e.vx > 0 ? 0 : Math.PI, 0); this.add(52, b!.x, b!.y, 3.17, 2.03, e.s === 2 ? -0.05 * e.vx : 0, open, (e.vx || 1) * (1 + rage)); }
          if (open > 0.5 && !e.dead && d.kind !== 'air') for (const o of [0, 1, 2]) { const a = t * 3 + o * 2.09; this.add(5, b!.x + Math.cos(a) * 1.3, b!.y + 2.5 + Math.sin(a) * 0.25, 0.3, 0.3, 0, 0, 0, [1, 0.8, 0.3]); }
          break;
        } { this.add(17, b!.x, b!.y, 2, 0.75, e.dead ? sim.t * 0.8 % 0.5 : 0, e.s === 3 ? 1 : 0, 5 - e.v); if (!e.dead) { this.add(1, b!.x, b!.y + 4.4, 0.07, 3.6, 0, 0.05, 0, [0.4, 0.4, 0.5]); this.add(1, b!.x, b!.y + 0.92, 0.7, 0.2, 0, 0.08, 0, e.s === 3 && !e.on ? [3, 1.2, 0.3] : [0.3, 0.3, 0.4]); if (e.s === 3 && !e.on) this.add(2, b!.x, b!.y + 1.2, 2, 1.6, 0, 0, 0, [1.2, 0.5, 0.12]); } break; }
      }
    }
  }

  /** Cables from the switches to what they move, and the rails of the platforms. */
  wires(sim: Sim, see: (x: number, y: number, r: number) => boolean) {
    const line = (x0: number, y0: number, x1: number, y1: number, on: boolean, c: RGB) => { const l = Math.hypot(x1 - x0, y1 - y0); if (l > 0.2 && see((x0 + x1) / 2, (y0 + y1) / 2, l / 2 + 1)) this.add(56, (x0 + x1) / 2, (y0 + y1) / 2, l / 2 + 0.05, 0.12, Math.atan2(y1 - y0, x1 - x0), on ? 1 : 0, 0, c); };
    for (const e of sim.ents) {
      const d = e.d;
      if (d.t === 'plate') for (const o of sim.ents) {
        const q = o.d; if (!('sig' in q) || q.t === 'plate' || !(Array.isArray(q.sig) ? q.sig : [q.sig]).includes(d.sig)) continue;
        const ty = q.t === 'door' ? q.y + q.h / 2 + 0.25 : q.t === 'mover' ? q.y + 0.4 : q.y + 0.4, tx = q.x + (q.t === 'mover' ? (d.x < q.x ? -q.w * 0.4 : q.w * 0.4) : 0), hy = Math.max(d.y + 1.6, ty), c = this.sigColor(d.sig), x0 = d.x + (tx > d.x ? 1 : -1) * (d.w / 2 + 0.2); if (Math.abs(tx - d.x) > 45) continue;
        line(x0, d.y + 0.1, x0, hy, e.on, c); line(x0, hy, tx, hy, e.on, c); if (hy > ty + 0.2) line(tx, hy, tx, ty, e.on, c);
      }
      if (d.t === 'mover' && e.body >= 0) {
        const b = sim.bodies[e.body], len = Math.hypot(d.dx, d.dy), x = d.x + d.dx / 2, y = d.y + d.dy / 2; if (!see(x, y, len)) continue; const run = Math.hypot(b.x - d.x, b.y - d.y), a = Math.atan2(d.dy, d.dx) - Math.PI / 2, side = d.dy ? d.w * 0.33 : 0;
        for (const s of side ? [-1, 1] : [1]) { this.add(50, x + side * s, y, 0.2, len / 2 + 0.75, a, run); for (const u of [-1, 1]) this.add(54, x + side * s + (d.dx / 2 + (d.dx ? 0.55 : 0)) * u, y + (d.dy / 2 + (d.dy ? 0.55 : 0)) * u, 0.42, 0.42, 0, run * 2.4 * s); }
      }
      if (d.t === 'spinner' && see(d.x, d.y, 2)) this.add(54, d.x, d.y, 0.8, 0.8, 0, -sim.t * d.speed);
    }
  }

  front(sim: Sim, t: number, dt: number, see: (x: number, y: number, r: number) => boolean, faces: boolean) {
    for (const e of sim.ents) {
      const d = e.d;
      if (d.t === 'beam' && see(e.x, e.y, d.len)) { const a = sim.beamAngle(e), half = d.half ?? 0.2; this.add(1, e.x, e.y, 0.42, 0.3, a, 0.1, 0, [0.6, 0.65, 0.75]); if (e.on) { let len = d.len; for (let s = 0.4; s < d.len; s += 0.25) { const m = sim.tile(Math.floor(e.x + Math.cos(a) * s), Math.floor(e.y + Math.sin(a) * s)); if (m !== T.EMPTY) { len = s + 0.3; break; } } this.add(16, e.x + (Math.cos(a) * len) / 2, e.y + (Math.sin(a) * len) / 2, len / 2, Math.tan(half) * len, a, 0, 0, [1, 1, 1], 1.6); } }
      if (d.t === 'boss' && d.kind === 'air' && !e.dead && e.s === 0) { const a = -Math.PI / 2 + Math.sin(sim.t * 1.1) * 0.2, len = Math.max(1, (e.y - 0.7 - d.floor) / Math.cos(a + Math.PI / 2)); this.add(16, e.x + (Math.cos(a) * len) / 2, e.y - 0.7 + (Math.sin(a) * len) / 2, len / 2, 0.2 * len * 1.1, a, 0, 0, [1, 1, 1], 1.8); }
      if (d.t === 'boss' && !d.kind && !e.dead && e.s === 0) { const a = -Math.PI / 2 + Math.sin(sim.t * 1.3) * 0.35, len = Math.max(1, (e.y - d.floor) / Math.cos(a + Math.PI / 2)); this.add(16, e.x + (Math.cos(a) * len) / 2, e.y - 0.5 + (Math.sin(a) * len) / 2, len / 2, 0.2 * len * 1.1, a, 0, 0, [1, 1, 1], 2); }
    }
    if (faces) {
      const F = sim.blobs.find((b) => b.mem.length === 2);
      for (let p = 0; p < 2; p++) {
        const P = sim.pl[p];
        if (P.alive) { const s = F ? 1.08 : 1, J = this.leap(sim, F ? 2 : p, t); if (J) { this.face(sim, p, J.x + (P.cx - J.cx) * J.s, J.y + (P.cy - J.cy) * J.s, s * J.s, dt); this.hat(sim, p, dt, J); continue; } this.face(sim, p, P.cx, P.cy, s, dt); this.hat(sim, p, dt); if (P.inv > 0 && (!F || !p)) { const Q = F ? sim.pl[1] : P, w = (F ? 1.6 : 1.15) + 0.05 * Math.sin(t * 9); this.add(24, (P.cx + Q.cx) / 2, (P.cy + Q.cy) / 2, w, w, 0, 0.2, 0, [1, 1, 1], Math.min(0.75, P.inv)); } /* cannot be hurt right now */ if (!F && P.fuseT < FUSE_WAIT) { const w = 1.15 + 0.12 * Math.sin(t * 9); this.add(24, P.cx, P.cy, w, w, 0, 0.2, 0, this.pal[p].main, 0.95); } }
        else if (!sim.failed) { this.add(22, P.bx, P.by, 0.75, 0.75, 0, 0, 0, this.pal[p].main); this.face(sim, p, P.bx, P.by - 0.1, 0.7, dt); this.hat(sim, p, dt); }
      }
    }
    for (const q of this.fx) { const u = q.life / q.max; if (q.k === 'ring') this.add(24, q.x, q.y, q.r * (1.1 - u * 0.8), q.r * (1.1 - u * 0.8), 0, 0.28 * u + 0.03, 0, q.c, u); else if (q.k === 'mote') this.add(2, q.x, q.y, q.r * 2.4 * u + 0.05, q.r * 2.4 * u + 0.05, 0, 0, 0, q.c.map((v) => v * 1.6) as RGB); else if (q.k === 'chip') this.add(1, q.x, q.y, q.r, q.r * 0.7, q.rot, 0.03, 0, q.c, Math.min(1, u * 2)); }
  }

  stepFx(sim: Sim, dt: number) {
    for (const q of this.fx) {
      q.life -= dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.k === 'drop' || q.k === 'chip') { q.vy -= 20 * dt; q.rot += q.vx * dt; if (sim.tile(Math.floor(q.x), Math.floor(q.y)) !== T.EMPTY) { q.vx *= 0.5; q.vy = Math.abs(q.vy) * 0.3; q.y += 0.04; } } else { q.vx *= 1 - dt * 2.5; q.vy *= 1 - dt * 2.5; }
      if (q.k === 'drop' && q.life > 0) this.waxDrop(q.x, q.y, q.r * Math.min(1, (q.life / q.max) * 2), q.ow === 1 ? 1 : 0);
    }
    this.fx = this.fx.filter((q) => q.life > 0);
  }
}
