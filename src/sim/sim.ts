// Deterministic simulation: soft bodies, rigid bodies and game rules. No browser APIs in here.
import { BOSS, T, type EntDef, type LevelDef, bossOf } from './level';

export const N = 16; // particles per blob half
export const SUB = 8;
export const DT = 1 / 60;
const h = DT / SUB;
export const PR = 0.16; // particle radius
export const RR = 0.68; // ring radius of a single blob
export const BALL_R = RR + PR;
const G = 24;
const HEAVY = 2.2;

export interface Input { x: number; y: number; expand: boolean; stick: boolean; heavy: boolean; slick: boolean; fuse: boolean; call: boolean }
export const noInput = (): Input => ({ x: 0, y: 0, expand: false, stick: false, heavy: false, slick: false, fuse: false, call: false });

export interface Blob { mem: number[]; ring: number[]; age: number; e0: Float64Array; b0: Float64Array; c0: Float64Array; a0: number; bad: number; sz: number }
export interface Player {
  hp: number; alive: boolean; inv: number; bubble: number; bx: number; by: number;
  cx: number; cy: number; vx: number; vy: number;
  nx: number; ny: number; cnt: number; stuck: number; glass: number; body: number; wl: number; wr: number; ce: number; // contact summary of last frame
  air: number; impact: number; impactT: number; jumpBuf: number; coyote: number; lastJump: number; jnx: number; jny: number; rising: boolean;
  puff: number; fuseT: number; callT: number; prev: Input; inp: Input; stuckT: number;
  sparks: number; cold: number; hurtBy: number;
}
export interface Body {
  k: 'box' | 'ball'; tag: string; x: number; y: number; a: number; px: number; py: number; pa: number;
  vx: number; vy: number; w: number; im: number; ii: number; hw: number; hh: number; r: number;
  ox: number; oy: number; seen: number; def: number; ghost?: boolean; // ghost: touches nobody for now
}
export interface Ent { d: EntDef; on: boolean; v: number; x: number; y: number; dead: boolean; s: number; t: number; vx: number; vy: number; body: number; n: number }
export interface Ev { t: string; x: number; y: number; p: number; v: number; s?: string }

export const TARGET_AREA = Math.PI * RR * RR;

function mkPlayer(): Player {
  return {
    hp: 100, alive: true, inv: 0, bubble: 0, bx: 0, by: 0, cx: 0, cy: 0, vx: 0, vy: 0, nx: 0, ny: 0, cnt: 0, stuck: 0, glass: 0, body: -1, wl: 0, wr: 0, ce: 0,
    air: 0, impact: 0, impactT: 9, jumpBuf: 9, coyote: 9, lastJump: 9, jnx: 0, jny: 1, rising: false, puff: 0, fuseT: 9, callT: 0,
    prev: noInput(), inp: noInput(), stuckT: 0, sparks: 0, cold: 0, hurtBy: -1,
  };
}

const solidT = (m: number) => m !== T.EMPTY;
const boxT = (m: number) => m !== T.EMPTY && m !== T.UP && m !== T.DOWN;
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

// scratch result of queryTiles
let qd = 0, qx = 0, qy = 0, qm = 0, qi = 0, qj = 0;
// scratch result of queryBody
let bd = 0, bnx = 0, bny = 0;

/** How long a press of Fuse keeps waiting for the partner's press. */
export const FUSE_WAIT = 4;
export class Sim {
  tiles: Uint8Array;
  x = new Float64Array(2 * N); y = new Float64Array(2 * N);
  px = new Float64Array(2 * N); py = new Float64Array(2 * N);
  vx = new Float64Array(2 * N); vy = new Float64Array(2 * N);
  blobs: Blob[] = [];
  pl: Player[] = [mkPlayer(), mkPlayer()];
  bodies: Body[] = [];
  ents: Ent[] = [];
  sig: Record<string, boolean> = {};
  strand = 0; // 0 = none, otherwise its length
  /** Playing alone: the blob nobody steers cannot be hurt (-1 = both are steered), damage is a bit softer, and drop lets the partner appear without ground below. */
  guard = -1; soft = 1; drop = false;
  t = 0;
  ev: Ev[] = [];
  done = false; failed = false;
  check: [number, number] = [0, 0];
  records = 0; deaths = 0; mask = 0; // mask: which of the records were found
  score = [0, 0]; clock = 0; serve = 0; rng = 12345; zone = 0;
  boss = -1;

  constructor(public lv: LevelDef, init = true) {
    this.tiles = init ? lv.tiles.slice() : lv.tiles;
    if (!init) return;
    this.check = [lv.spawn[0][0], lv.spawn[0][1]];
    for (const d of lv.ents) {
      const e: Ent = { d, on: false, v: 0, x: d.x, y: d.y, dead: false, s: 0, t: 0, vx: 0, vy: 0, body: -1, n: 0 };
      const i = this.ents.length;
      const box = (tag: string, w: number, hh: number, im: number, ii: number) => {
        e.body = this.bodies.length;
        this.bodies.push({ k: 'box', tag, x: d.x, y: d.y, a: 0, px: d.x, py: d.y, pa: 0, vx: 0, vy: 0, w: 0, im, ii, hw: w / 2, hh: hh / 2, r: Math.hypot(w, hh) / 2, ox: d.x, oy: d.y, seen: 0, def: i });
      };
      if (d.t === 'door') box('door', d.w, d.h, 0, 0);
      if (d.t === 'mover') box('mover', d.w, d.h, 0, 0);
      if (d.t === 'spinner') { box('spinner', d.w, d.h, 0, 0); this.bodies[e.body].w = d.speed; }
      if (d.t === 'seesaw') box('seesaw', d.w, d.h, 0, 1 / (9 * d.w * d.w / 3));
      if (d.t === 'crate') { const m = d.m ?? d.w * d.h * 4; box('crate', d.w, d.h, 1 / m, 12 / (m * (d.w * d.w + d.h * d.h))); }
      if (d.t === 'boss') { const B = bossOf(d); box('boss', B.hw * 2, B.hh * 2, 0, 0); this.boss = i; e.v = B.hits; e.t = 3; e.vx = -1; }
      if (d.t === 'cube') e.dead = true;
      if (d.t === 'ball') {
        const m = d.m ?? 6; e.body = this.bodies.length;
        this.bodies.push({ k: 'ball', tag: 'ball', x: d.x, y: d.y, a: 0, px: d.x, py: d.y, pa: 0, vx: 0, vy: 0, w: 0, im: 1 / m, ii: 2 / (m * d.r * d.r), hw: d.r, hh: d.r, r: d.r, ox: d.x, oy: d.y, seen: 0, def: i });
      }
      this.ents.push(e);
    }
    this.place(0, lv.spawn[0][0], lv.spawn[0][1]);
    this.place(1, lv.spawn[1][0], lv.spawn[1][1]);
    this.summarize();
    this.clock = lv.versus === 'rush' || lv.versus === 'king' ? 75 : lv.versus === 'ball' ? 120 : 0;
    this.serve = lv.versus ? 2 : 0;
  }

  /** Cheap full copy for look-ahead search. */
  clone(): Sim {
    const s = new Sim(this.lv, false);
    s.tiles = this.tiles.slice();
    for (const k of ['x', 'y', 'px', 'py', 'vx', 'vy'] as const) s[k] = this[k].slice();
    s.blobs = this.blobs.map((b) => ({ ...b, mem: b.mem.slice(), ring: b.ring.slice() }));
    s.pl = this.pl.map((p) => ({ ...p, prev: { ...p.prev }, inp: { ...p.inp } }));
    s.bodies = this.bodies.map((b) => ({ ...b }));
    s.ents = this.ents.map((e) => ({ ...e }));
    s.sig = { ...this.sig }; s.strand = this.strand; s.t = this.t; s.done = this.done; s.failed = this.failed; s.guard = this.guard; s.soft = this.soft; s.drop = this.drop;
    s.check = [this.check[0], this.check[1]]; s.records = this.records; s.mask = this.mask; s.deaths = this.deaths;
    s.score = this.score.slice(); s.clock = this.clock; s.serve = this.serve; s.rng = this.rng; s.zone = this.zone; s.rng2 = this.rng2; s.bumpT = this.bumpT; s.roundT = this.roundT; s.kx = this.kx.slice(); s.ky = this.ky.slice(); s.touching = this.touching; s.boss = this.boss;
    return s;
  }

  rand() { this.rng = (this.rng * 1103515245 + 12345) & 0x7fffffff; return this.rng / 0x7fffffff; }
  emit(t: string, x: number, y: number, p = -1, v = 1, s?: string) { this.ev.push({ t, x, y, p, v, s }); }
  get airy() { const d = this.boss >= 0 ? this.ents[this.boss].d : null; return d?.t === 'boss' && d.kind === 'vac'; }
  get fused() { return this.blobs.some((b) => b.mem.length === 2); }
  tile(i: number, j: number) {
    if (i < 0 || i >= this.lv.w) return T.WALL;
    if (j >= this.lv.h) return T.WALL; // a lid, so nobody climbs out of the level
    if (j < 0) return T.EMPTY;
    return this.tiles[j * this.lv.w + i];
  }
  inOil(x: number, y: number) {
    const i = Math.floor(x), j = Math.floor(y);
    return i >= 0 && j >= 0 && i < this.lv.w && j < this.lv.h && this.lv.oil[j * this.lv.w + i] === 1;
  }

  // ---------------------------------------------------------------- blobs
  place(p: number, cx: number, cy: number) {
    this.blobs = this.blobs.filter((b) => !b.mem.includes(p));
    const ring: number[] = [];
    for (let k = 0; k < N; k++) {
      const i = p * N + k, a = (k / N) * Math.PI * 2;
      this.x[i] = this.px[i] = cx + Math.cos(a) * RR; this.y[i] = this.py[i] = cy + Math.sin(a) * RR;
      this.vx[i] = this.vy[i] = 0; ring.push(i);
    }
    this.blobs.push(this.mkBlob([p], ring, 1));
    const q = this.pl[p]; q.alive = true; q.bubble = 0; q.cx = cx; q.cy = cy; q.vx = q.vy = 0; q.air = 0; q.impactT = 9; q.cnt = 0;
    q.nx = 0; q.ny = 0; q.stuck = 0;
  }

  mkBlob(mem: number[], ring: number[], age: number): Blob {
    const n = ring.length, e0 = new Float64Array(n), b0 = new Float64Array(n), c0 = new Float64Array(n >> 1);
    const D = (a: number, b: number) => Math.hypot(this.x[a] - this.x[b], this.y[a] - this.y[b]);
    for (let k = 0; k < n; k++) { e0[k] = D(ring[k], ring[(k + 1) % n]); b0[k] = D(ring[k], ring[(k + 2) % n]); }
    for (let k = 0; k < n >> 1; k++) c0[k] = D(ring[k], ring[k + (n >> 1)]);
    const b: Blob = { mem, ring, age, e0, b0, c0, a0: 0, bad: 0, sz: 1 }; b.a0 = this.area(b); return b;
  }

  area(b: Blob) {
    let s = 0; const n = b.ring.length;
    for (let k = 0; k < n; k++) { const i = b.ring[k], j = b.ring[k + 1 === n ? 0 : k + 1]; s += this.x[i] * this.y[j] - this.x[j] * this.y[i]; }
    return s / 2;
  }

  fuse() {
    if (this.fused || this.blobs.length < 2) return false;
    const [A, B] = this.blobs[0].mem[0] === 0 ? this.blobs : [this.blobs[1], this.blobs[0]];
    let best = 1e9, a = 0, b = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const d = Math.hypot(this.x[A.ring[i]] - this.x[B.ring[j]], this.y[A.ring[i]] - this.y[B.ring[j]]);
      if (d < best) { best = d; a = i; b = j; }
    }
    if (best > 0.95) return false;
    // Walk once around A and then once around B: the outline becomes one closed ring without moving a particle.
    const ring: number[] = [];
    for (let k = 1; k <= N; k++) ring.push(A.ring[(a + k) % N]);
    for (let k = 1; k <= N; k++) ring.push(B.ring[(b + k) % N]);
    this.blobs = [this.mkBlob([0, 1], ring, 0)]; this.strand = 0;
    this.emit('fuse', (this.pl[0].cx + this.pl[1].cx) / 2, (this.pl[0].cy + this.pl[1].cy) / 2);
    return true;
  }

  /** Draws two blobs that both want to fuse toward each other. */
  pull() {
    const [A, B] = this.pl, dx = B.cx - A.cx, dy = B.cy - A.cy, l = Math.hypot(dx, dy) || 1, k = 0.75;
    for (let i = 0; i < N; i++) { this.kx[i] += (dx / l) * k; this.ky[i] += (dy / l) * k; this.kx[i + N] -= (dx / l) * k; this.ky[i + N] -= (dy / l) * k; }
  }

  split() {
    const f = this.blobs.find((b) => b.mem.length === 2); if (!f) return;
    const r0 = f.ring.filter((i) => i < N), r1 = f.ring.filter((i) => i >= N);
    // keep each arc in ring order, starting right after the seam
    const order = (r: number[], own: (i: number) => boolean) => {
      const n = f.ring.length; let s = 0;
      for (let k = 0; k < n; k++) if (own(f.ring[k]) && !own(f.ring[(k + n - 1) % n])) s = k;
      return r.map((_, k) => f.ring[(s + k) % n]);
    };
    this.blobs = [this.mkBlob([0], order(r0, (i) => i < N), 0), this.mkBlob([1], order(r1, (i) => i >= N), 0)];
    this.summarizePos();
    const [p, q] = this.pl;
    let dx = q.cx - p.cx, dy = q.cy - p.cy; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const base = [0, 1].map((k) => { const gnd = this.pl[k].cnt > 0 || this.pl[k].coyote < 0.1; return gnd; });
    const push = (k: number, sx: number, sy: number) => {
      const v = base[1 - k] || base[k] ? 15.5 : 10.5; const down = sy < -0.35 && base[k];
      for (let i = k * N; i < k * N + N; i++) {
        if (down) { this.vx[i] *= 0.3; this.vy[i] *= 0.3; continue; }
        this.vx[i] = this.vx[i] * 0.4 + sx * v * (Math.abs(sy) > 0.5 ? 1 : 0.75);
        this.vy[i] = Math.max(this.vy[i] * 0.4, 0) + sy * v + (Math.abs(sy) < 0.5 ? 5 : 0);
      }
      const P = this.pl[k]; P.lastJump = 0; P.rising = false; P.puff = 0.25;
    };
    push(0, -dx, -dy); push(1, dx, dy);
    this.emit('split', (p.cx + q.cx) / 2, (p.cy + q.cy) / 2);
  }

  solveBlob(b: Blob) {
    const { x, y } = this, r = b.ring, n = r.length, scale = Math.sqrt(n / N);
    const u = Math.min(1, b.age / 0.4);
    let puff = 0; for (const m of b.mem) puff = Math.max(puff, this.pl[m].puff);
    b.sz += clamp((puff > 0 ? 1.24 : 1) - b.sz, -2 * h, 4 * h); // swell smoothly, never in one step
    const big = b.sz, kc = puff > 0 ? 0.2 : 0.014;
    const R = RR * scale * big;
    const et = 2 * R * Math.sin(Math.PI / n), bt = 2 * R * Math.sin((2 * Math.PI) / n), ct = 2 * R;
    const pair = (i: number, j: number, rest: number, k: number) => {
      const dx = x[j] - x[i], dy = y[j] - y[i], d = Math.sqrt(dx * dx + dy * dy) || 1e-6;
      const c = (0.5 * k * (d - rest)) / d; x[i] += dx * c; y[i] += dy * c; x[j] -= dx * c; y[j] -= dy * c;
    };
    for (let k = 0; k < n; k++) pair(r[k], r[(k + 1) % n], b.e0[k] + (et - b.e0[k]) * u, 0.45);
    for (let k = 0; k < n; k++) pair(r[k], r[(k + 2) % n], b.b0[k] + (bt - b.b0[k]) * u, 0.07);
    for (let k = 0; k < n >> 1; k++) pair(r[k], r[k + (n >> 1)], b.c0[k] + (ct - b.c0[k]) * u, kc);
    // incompressible wax: push the outline until the enclosed area is right
    const at = Math.PI * R * R * 0.975, a0 = b.a0 + (at - b.a0) * u, C = this.area(b) - a0;
    let w = 0;
    for (let k = 0; k < n; k++) { const i = r[(k + n - 1) % n], j = r[(k + 1) % n]; const gx = (y[j] - y[i]) / 2, gy = (x[i] - x[j]) / 2; gxs[k] = gx; gys[k] = gy; w += gx * gx + gy * gy; }
    // limit the step as a whole: clamping single particles would create momentum out of nothing
    let gm = 0; for (let k = 0; k < n; k++) gm = Math.max(gm, Math.abs(gxs[k]), Math.abs(gys[k]));
    const lm = 0.03 / (gm + 1e-9), l = clamp((-C / (w + 1e-6)) * 0.22, -lm, lm);
    for (let k = 0; k < n; k++) { x[r[k]] += gxs[k] * l; y[r[k]] += gys[k] * l; }
  }

  // ---------------------------------------------------------------- collision queries
  /** Signed distance from a point to the tile world; result in the q* scratch variables. */
  queryTiles(x: number, y: number, rng: number): boolean {
    qd = 1e9; const i0 = Math.floor(x - rng), i1 = Math.floor(x + rng), j0 = Math.floor(y - rng), j1 = Math.floor(y + rng);
    const ci = Math.floor(x), cj = Math.floor(y), cm = this.tile(ci, cj);
    if (boxT(cm)) {
      const fx = x - ci, fy = y - cj; let d = 1e9;
      if (!boxT(this.tile(ci, cj + 1)) && 1 - fy < d) { d = 1 - fy; qx = 0; qy = 1; }
      if (!boxT(this.tile(ci - 1, cj)) && fx < d) { d = fx; qx = -1; qy = 0; }
      if (!boxT(this.tile(ci + 1, cj)) && 1 - fx < d) { d = 1 - fx; qx = 1; qy = 0; }
      if (!boxT(this.tile(ci, cj - 1)) && fy < d) { d = fy; qx = 0; qy = -1; }
      if (d === 1e9) { d = 1 - fy; qx = 0; qy = 1; }
      qd = -d; qm = cm; qi = ci; qj = cj; return true;
    }
    if (cm === T.UP || cm === T.DOWN) {
      const fx = cm === T.UP ? x - ci : 1 - (x - ci), fy = y - cj, s = (fy - fx) * Math.SQRT1_2;
      if (s < rng) { qd = s; qx = cm === T.UP ? -Math.SQRT1_2 : Math.SQRT1_2; qy = Math.SQRT1_2; qm = cm; qi = ci; qj = cj; }
    }
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (i === ci && j === cj) continue;
      const m = this.tile(i, j); if (!solidT(m)) continue;
      let nx: number, ny: number;
      if (boxT(m)) { nx = x < i ? i : x > i + 1 ? i + 1 : x; ny = y < j ? j : y > j + 1 ? j + 1 : y; }
      else { // nearest point on a triangle, seen from outside its cell
        const fx = clamp(m === T.UP ? x - i : 1 - (x - i), -1, 2), fy = y - j;
        let u: number, v: number;
        if (fy <= 0) { u = clamp(fx, 0, 1); v = 0; }
        else if (fx >= 1) { u = 1; v = clamp(fy, 0, 1); }
        else { const s = clamp((fx + fy) / 2, 0, 1); u = s; v = s; }
        nx = i + (m === T.UP ? u : 1 - u); ny = j + v;
      }
      const dx = x - nx, dy = y - ny, d = Math.sqrt(dx * dx + dy * dy);
      if (d < qd && d > 1e-9) { qd = d; qx = dx / d; qy = dy / d; qm = m; qi = i; qj = j; }
    }
    const tp = this.lv.taper;
    if (tp) {
      const sl = (tp.w1 - tp.w0) / (tp.y1 - tp.y0), cs = 1 / Math.hypot(1, sl), sd = Math.sign(x - tp.cx) || 1, d = (tp.w0 + sl * (y - tp.y0) - Math.abs(x - tp.cx)) * cs;
      if (d < qd) { qd = d; qx = -sd * cs; qy = sl * cs; qm = T.GLASS; }
    }
    return qd < rng;
  }

  queryBody(b: Body, x: number, y: number) {
    const dx = x - b.x, dy = y - b.y;
    if (b.k === 'ball') { const d = Math.hypot(dx, dy) || 1e-6; bd = d - b.r; bnx = dx / d; bny = dy / d; return; }
    const c = Math.cos(b.a), s = Math.sin(b.a), lx = dx * c + dy * s, ly = -dx * s + dy * c;
    const ax = Math.abs(lx) - b.hw, ay = Math.abs(ly) - b.hh; let nx: number, ny: number;
    if (ax <= 0 && ay <= 0) { if (ax > ay) { bd = ax; nx = Math.sign(lx) || 1; ny = 0; } else { bd = ay; nx = 0; ny = Math.sign(ly) || 1; } }
    else { const ex = Math.max(ax, 0), ey = Math.max(ay, 0); bd = Math.hypot(ex, ey); nx = (ex / bd) * Math.sign(lx); ny = (ey / bd) * Math.sign(ly); }
    bnx = nx * c - ny * s; bny = nx * s + ny * c;
  }

  // ---------------------------------------------------------------- particle contacts
  contactTiles(i: number, p: number, inp: Input, moving: boolean) {
    const { x, y, px, py } = this;
    for (let it = 0; it < 2; it++) {
      const near = inp.stick && !inp.slick ? PR + 0.07 : PR;
      if (!this.queryTiles(x[i], y[i], near + 0.01) || qd >= near) return;
      const P = this.pl[p], glass = qm === T.GLASS || qm === T.SHARD, stick = inp.stick && !inp.slick && !glass && qm !== T.SPEAKER && P.lastJump > 0.14;
      let c = PR - qd;
      if (c < 0) { if (!stick) return; c = Math.max(c, moving ? -0.0016 : -0.0045); }
      const nx = qx, ny = qy;
      const vn = ((x[i] - px[i]) * nx + (y[i] - py[i]) * ny) / h;
      if (qm === T.SHARD && c > 0) this.hurt(p, 24, nx, ny);
      if (qm === T.SPEAKER && vn < -1.5 && P.lastJump > 0.15) this.bounce(p, nx, ny);
      // fused, one of the two holding Heavy is enough, whichever half lands
      if ((qm === T.CRUMBLE || (qm === T.SLAB && this.fused)) && (inp.heavy || (this.fused && this.pl[1 - p].inp.heavy)) && vn < (this.fused ? -3 : -5)) { this.smash(qi, qj, qm); return; }
      x[i] += nx * c; y[i] += ny * c;
      this.touch(P, nx, ny, stick, glass, -1);
      const tx = -ny, ty = nx, dt = (x[i] - px[i]) * tx + (y[i] - py[i]) * ty;
      let mu = inp.slick ? 0.01 : glass ? 0.05 : 0.9;
      const lim = stick && !moving ? 1 : mu * Math.max(c, 0) + (stick ? 0.0004 : 0);
      const f = clamp(dt, -lim, lim); x[i] -= tx * f; y[i] -= ty * f;
    }
  }

  touch(P: Player, nx: number, ny: number, stick: boolean, glass: boolean, body: number) {
    P.nx += nx; P.ny += ny; P.cnt++; if (stick) { P.stuck++; if (nx > 0.7) P.wl++; if (nx < -0.7) P.wr++; if (ny < -0.7) P.ce++; } if (glass) P.glass++; if (body >= 0) P.body = body;
  }

  contactBody(i: number, p: number, bi: number, inp: Input, moving: boolean, m: number) {
    const { x, y, px, py } = this, b = this.bodies[bi];
    const dx0 = x[i] - b.x, dy0 = y[i] - b.y, rr = b.r + PR + 0.1; if (dx0 * dx0 + dy0 * dy0 > rr * rr) return;
    if (b.ghost) return; this.queryBody(b, x[i], y[i]);
    const stick = inp.stick && !inp.slick && b.tag !== 'boss' && this.pl[p].lastJump > 0.14;
    let c = PR - bd; if (c < 0 && !(stick && c > -0.07)) return; if (c < 0) c = Math.max(c, moving ? -0.0016 : -0.0045);
    const nx = bnx, ny = bny, P = this.pl[p];
    this.touch(P, nx, ny, stick, false, bi);
    const rx = x[i] - nx * PR - b.x, ry = y[i] - ny * PR - b.y, rn = rx * ny - ry * nx;
    const wp = 1 / m, wb = b.im + b.ii * rn * rn, l = c / (wp + wb);
    x[i] += nx * l * wp; y[i] += ny * l * wp;
    b.x -= nx * l * b.im; b.y -= ny * l * b.im; b.a -= rn * l * b.ii;
    // friction against the moving surface
    const da = b.a - b.pa, sx = b.x - b.px - ry * da, sy = b.y - b.py + rx * da;
    const tx = -ny, ty = nx, dt = (x[i] - px[i] - sx) * tx + (y[i] - py[i] - sy) * ty;
    const lim = stick && !moving ? 1 : (inp.slick ? 0.01 : 0.9) * Math.max(c, 0) + (stick ? 0.0004 : 0);
    const f = clamp(dt, -lim, lim), rt = rx * ty - ry * tx, wt = b.im + b.ii * rt * rt, lt = f / (wp + wt);
    x[i] -= tx * lt * wp; y[i] -= ty * lt * wp;
    b.x += tx * lt * b.im; b.y += ty * lt * b.im; b.a += rt * lt * b.ii;
    b.seen = this.t;
  }

  blobVsBlob(m0: number, m1: number) {
    const { x, y, px, py } = this, P = this.pl[0], Q = this.pl[1];
    if (Math.abs(P.cx - Q.cx) > 3 || Math.abs(P.cy - Q.cy) > 3) return;
    let ax = 0, ay = 0, bx = 0, by = 0; for (let i = 0; i < N; i++) { ax += x[i]; ay += y[i]; bx += x[i + N]; by += y[i + N]; }
    let ex = (bx - ax) / N, ey = (by - ay) / N; const el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el; if (el > 2.6) return;
    const D = 2 * PR; let touch = false;
    // every point of one outline against the nearest edge of the other
    for (let side = 0; side < 2; side++) {
      const o = side ? 0 : N, wa = 1 / (side ? m1 : m0), wb = 1 / (side ? m0 : m1), sx = side ? ex : -ex, sy = side ? ey : -ey; // away from the other blob
      for (let i = N - o; i < 2 * N - o; i++) {
        let best = 1e9, bj = 0, bu = 0, inside = false; const X = x[i], Y = y[i];
        for (let k = 0; k < N; k++) {
          const j = o + k, l = o + (k + 1) % N, jx = x[j], jy = y[j], lx = x[l] - jx, ly = y[l] - jy;
          if (jy > Y !== y[l] > Y && X < (lx * (Y - jy)) / ly + jx) inside = !inside;
          const u = clamp(((X - jx) * lx + (Y - jy) * ly) / (lx * lx + ly * ly + 1e-12), 0, 1), dx = X - jx - lx * u, dy = Y - jy - ly * u, d = dx * dx + dy * dy; if (d < best) { best = d; bj = k; bu = u; }
        }
        const d = Math.sqrt(best); if (!inside && d >= D) continue;
        const j = o + bj, l = o + (bj + 1) % N, s = inside ? -1 : 1, qx = x[j] + (x[l] - x[j]) * bu, qy = y[j] + (y[l] - y[j]) * bu;
        let nx = sx, ny = sy; if (d > 1e-6) { nx = (s * (X - qx)) / d; ny = (s * (Y - qy)) / d; }
        if (nx * sx + ny * sy < 0) { nx = sx; ny = sy; } // deep inside: leave the way it came
        const v0 = 1 - bu, v1 = bu, c = Math.min(0.05, inside ? D + d : D - d) / (wa + wb * (v0 * v0 + v1 * v1));
        x[i] += nx * c * wa; y[i] += ny * c * wa; x[j] -= nx * c * wb * v0; y[j] -= ny * c * wb * v0; x[l] -= nx * c * wb * v1; y[l] -= ny * c * wb * v1; touch = true;
        this.touch(side ? Q : P, nx, ny, false, false, -1); this.touch(side ? P : Q, -nx, -ny, false, false, -1);
        const tx = -ny, ty = nx, dt = (x[i] - px[i] - v0 * (x[j] - px[j]) - v1 * (x[l] - px[l])) * tx + (y[i] - py[i] - v0 * (y[j] - py[j]) - v1 * (y[l] - py[l])) * ty;
        const f = clamp(dt, -0.3 * c * wa, 0.3 * c * wa) / 2; x[i] -= tx * f; y[i] -= ty * f; x[j] += tx * f * v0; y[j] += ty * f * v0; x[l] += tx * f * v1; y[l] += ty * f * v1;
      }
    }
    if (touch) this.touching = 0.12;
  }
  touching = 0;

  // ---------------------------------------------------------------- rigid bodies
  stepBody(b: Body) {
    b.px = b.x; b.py = b.y; b.pa = b.a;
    if (b.im > 0) {
      const oil = this.inOil(b.x, b.y);
      b.vy -= (oil ? -4 : G) * h; if (oil) { b.vx *= 0.995; b.vy *= 0.99; }
    }
    if (b.tag === 'seesaw') b.w += (-b.a * 1.2 - b.w * 0.8) * h;
    b.x += b.vx * h; b.y += b.vy * h; b.a += b.w * h;
  }
  pushBody(b: Body, x: number, y: number, nx: number, ny: number, c: number, mu: number) {
    const rx = x - b.x, ry = y - b.y, rn = rx * ny - ry * nx, w = b.im + b.ii * rn * rn; if (w <= 0) return;
    const l = c / w; b.x += nx * l * b.im; b.y += ny * l * b.im; b.a += rn * l * b.ii;
    const da = b.a - b.pa, tx = -ny, ty = nx, dt = (b.x - b.px - ry * da) * tx + (b.y - b.py + rx * da) * ty;
    const f = clamp(dt, -mu * c, mu * c), rt = rx * ty - ry * tx, lt = f / (b.im + b.ii * rt * rt);
    b.x -= tx * lt * b.im; b.y -= ty * lt * b.im; b.a -= rt * lt * b.ii;
  }
  bodyContacts() {
    const bs = this.bodies;
    for (let bi = 0; bi < bs.length; bi++) {
      const b = bs[bi]; if (b.im === 0) continue;
      if (b.k === 'ball') {
        for (let it = 0; it < 2; it++) if (this.queryTiles(b.x, b.y, b.r)) {
          const c = b.r - qd, vn = b.vx * qx + b.vy * qy; if (c <= 0) break;
          this.pushBody(b, b.x - qx * b.r, b.y - qy * b.r, qx, qy, c, 0.5);
          if (vn < -1.5) { bounceV.push(bi, qx, qy, -vn * 0.72); }
        }
      } else {
        const c = Math.cos(b.a), s = Math.sin(b.a);
        for (let k = 0; k < 8; k++) {
          const lx = PX[k] * (b.hw - 0.06), ly = PY[k] * (b.hh - 0.06);
          const wx = b.x + lx * c - ly * s, wy = b.y + lx * s + ly * c;
          if (this.queryTiles(wx, wy, 0.06) && qd < 0.06) this.pushBody(b, wx - qx * 0.06, wy - qy * 0.06, qx, qy, 0.06 - qd, 0.7);
        }
      }
      for (let bj = 0; bj < bs.length; bj++) {
        if (bi === bj) continue; const o = bs[bj];
        if (Math.hypot(o.x - b.x, o.y - b.y) > o.r + b.r) continue;
        if (o.im > 0 && b.k === 'ball' && o.k === 'ball' && bj < bi) continue;
        const pts = b.k === 'ball' ? 1 : 8, rad = b.k === 'ball' ? b.r : 0.06, c = Math.cos(b.a), s = Math.sin(b.a);
        for (let k = 0; k < pts; k++) {
          const lx = pts === 1 ? 0 : PX[k] * (b.hw - 0.06), ly = pts === 1 ? 0 : PY[k] * (b.hh - 0.06);
          const wx = b.x + lx * c - ly * s, wy = b.y + lx * s + ly * c;
          this.queryBody(o, wx, wy); const d = rad - bd; if (d <= 0) continue;
          const nx = bnx, ny = bny, sh = o.im > 0 ? 0.5 : 1;
          this.pushBody(b, wx - nx * rad, wy - ny * rad, nx, ny, d * sh, 0.6);
          if (o.im > 0) this.pushBody(o, wx - nx * rad, wy - ny * rad, -nx, -ny, d * sh, 0.6);
          else { b.x += (o.x - o.px) * 0.3 * Math.abs(ny); }
        }
      }
    }
  }

  // ---------------------------------------------------------------- rules used from inside the solver
  hurt(p: number, dmg: number, nx: number, ny: number, src = -1) {
    const P = this.pl[p]; if (P.inv > 0 || !P.alive || this.done || p === this.guard) return;
    P.hp -= dmg * this.soft; P.inv = 0.9; P.hurtBy = src;
    const kick = this.blobs.find((b) => b.mem.includes(p)); if (kick) for (const i of kick.ring) { this.kx[i] += nx * 7; this.ky[i] += ny * 7 + (ny > -0.3 ? 3 : 0); }
    for (const m of kick?.mem ?? []) if (m !== p) this.pl[m].inv = 0.9;
    this.emit('hurt', P.cx, P.cy, p, dmg);
  }
  bounce(p: number, nx: number, ny: number) {
    const b = this.blobs.find((q) => q.mem.includes(p)); if (!b) return;
    for (const i of b.ring) { const v = this.vx[i] * nx + this.vy[i] * ny; this.kx[i] += nx * (17 - v); this.ky[i] += ny * (17 - v); }
    for (const m of b.mem) { this.pl[m].lastJump = 0; this.pl[m].rising = false; this.pl[m].puff = 0.12; }
    this.emit('boing', this.pl[p].cx, this.pl[p].cy, p);
  }
  kx = new Float64Array(2 * N); ky = new Float64Array(2 * N); // velocity kicks applied after the substep

  smash(i: number, j: number, m: number) {
    const st = [[i, j]]; let n = 0;
    while (st.length && n < 24) {
      const [a, b] = st.pop()!; if (this.tile(a, b) !== m || a < 0 || a >= this.lv.w) continue;
      this.tiles[b * this.lv.w + a] = T.EMPTY; n++; this.emit('break', a + 0.5, b + 0.5, -1, m);
      st.push([a + 1, b], [a - 1, b], [a, b + 1], [a, b - 1]);
    }
  }

  // ---------------------------------------------------------------- frame
  step(inputs: Input[]) {
    this.ev.length = 0; this.t += DT;
    if (this.serve > 0) { this.serve -= DT; inputs = [noInput(), noInput()]; }
    this.control(inputs);
    this.kinematics();
    const mass = this.pl.map((p) => (p.inp.heavy ? HEAVY : 1));
    for (const P of this.pl) { P.nx = P.ny = 0; P.cnt = P.stuck = P.glass = P.wl = P.wr = P.ce = 0; P.body = -1; }
    this.pv = [this.pl[0].vx, this.pl[0].vy, this.pl[1].vx, this.pl[1].vy];
    for (let s = 0; s < SUB; s++) this.substep(mass);
    if (this.lv.versus) this.bump();
    this.summarize();
    this.rules();
    for (const b of this.blobs) b.age += DT;
  }

  motors: { b: Blob; ax: number; ay: number; w: number; g: number; mv: boolean; cx: number; cy: number }[] = [];

  control(inputs: Input[]) {
    this.touching = Math.max(0, this.touching - DT);
    for (let p = 0; p < 2; p++) {
      const P = this.pl[p]; P.prev = P.inp; const a = inputs[p];
      const l = Math.hypot(a.x, a.y), k = l > 1 ? 1 / l : 1;
      P.inp = { ...a, x: a.x * k, y: a.y * k };
      P.jumpBuf = P.inp.expand && !P.prev.expand ? 0 : P.jumpBuf + DT;
      P.fuseT = P.inp.fuse && !P.prev.fuse ? 0 : P.fuseT + DT;
      P.callT = P.inp.call ? P.callT + DT : 0;
      P.inv = Math.max(0, P.inv - DT); P.puff = Math.max(0, P.puff - DT);
      P.lastJump += DT; P.impactT += DT; P.coyote += DT;
      if (P.cnt > 0) {
        const nl = Math.hypot(P.nx, P.ny);
        if (nl > 0.05) { P.jnx = P.nx / nl; P.jny = P.ny / nl; P.coyote = 0; }
      }
    }
    if (!this.lv.versus) {
      const [A, B] = this.pl;
      if (this.fused) {
        // a late second press must not tear the fresh ball apart again
        if ((A.fuseT === 0 || B.fuseT === 0) && this.blobs[0].age > 0.9) { this.split(); A.fuseT = B.fuseT = 9; }
      } else if (A.alive && B.alive && A.fuseT < FUSE_WAIT && B.fuseT < FUSE_WAIT && this.blobs[0].age > 0.3) {
        if (this.fuse()) A.fuseT = B.fuseT = 9;
        else if (Math.hypot(A.cx - B.cx, A.cy - B.cy) < 4.5) this.pull(); // both want it: the wax reaches for each other
      }
      for (let p = 0; p < 2; p++) if (this.pl[p].callT > 0.35 && !this.fused && this.pl[1 - p].alive && this.pl[p].alive) {
        const P = this.pl[p], Q = this.pl[1 - p]; P.callT = -99;
        if (p === this.guard || Math.hypot(P.cx - Q.cx, P.cy - Q.cy) > 2.2) { this.emit('pop', P.cx, P.cy, p); this.toBubble(p, 0.5); }
      }
      this.strandLogic();
    }
    this.motors = this.blobs.map((b) => this.motor(b));
  }

  strandLogic() {
    const [A, B] = this.pl; const s0 = A.inp.stick && !A.inp.slick, s1 = B.inp.stick && !B.inp.slick;
    if (this.fused || !A.alive || !B.alive || !s0 || !s1) { if (this.strand) this.emit('snap', (A.cx + B.cx) / 2, (A.cy + B.cy) / 2); this.strand = 0; return; }
    const d = Math.hypot(A.cx - B.cx, A.cy - B.cy);
    if (!this.strand) { if (this.touching > 0 || d < 2) { this.strand = 1.9; this.emit('strand', (A.cx + B.cx) / 2, (A.cy + B.cy) / 2); } return; }
    const hangA = A.cnt === 0, hangB = B.cnt === 0;
    if (!hangA && !hangB) this.strand = clamp(d, 1.8, 7);
    else {
      const H = hangA ? A : B, O = hangA ? B : A;
      if (H.cy < O.cy) this.strand = clamp(this.strand - H.inp.y * 4 * DT, 1.8, 7);
      if (this.strand < d - 0.4 && d < 7) this.strand = Math.min(d - 0.4, 7);
    }
    if (d > 9.5) { this.strand = 0; this.emit('snap', (A.cx + B.cx) / 2, (A.cy + B.cy) / 2); }
  }

  motor(b: Blob) {
    const ps = b.mem.map((m) => this.pl[m]);
    let ix = 0, iy = 0, nx = 0, ny = 0, cnt = 0, stuck = 0, cx = 0, cy = 0, vx = 0, vy = 0, air = 0, glass = 0, slick = false, heavy = 0, wl = 0, wr = 0, ce = 0;
    for (const P of ps) {
      ix += P.inp.x; iy += P.inp.y; nx += P.nx; ny += P.ny; cnt += P.cnt; stuck += P.stuck; glass += P.glass; wl += P.wl; wr += P.wr; ce += P.ce;
      cx += P.cx / ps.length; cy += P.cy / ps.length; vx += P.vx / ps.length; vy += P.vy / ps.length; air = Math.max(air, P.air);
      slick ||= P.inp.slick; if (P.inp.heavy) heavy++;
    }
    ix = clamp(ix, -1, 1); iy = clamp(iy, -1, 1);
    const l = Math.hypot(nx, ny); if (l > 0.05) { nx /= l; ny /= l; } else { nx = 0; ny = 1; if (cnt) cnt = 0; }
    const big = ps.length > 1, R = big ? BALL_R * 1.41 : BALL_R;
    const hv = heavy > 0;
    let ax = 0, ay = 0, w = 0, g = 1, mv = false;
    const oil = this.inOil(cx, cy);
    // speeds are relative to whatever carries the blob, so it rides platforms instead of sliding off
    let bx = 0, by = 0; const on = ps.find((P) => P.body >= 0); if (on) { const q = this.bodies[on.body], px = cx - nx * R, py = cy - ny * R; bx = q.vx - q.w * (py - q.y); by = q.vy + q.w * (px - q.x); }
    if (stuck > 0) {
      // in a corner, follow the surface the player is steering along
      if (wl && (ix < -0.5 || iy > 0.6)) { nx = 1; ny = 0; } else if (wr && (ix > 0.5 || iy > 0.6)) { nx = -1; ny = 0; }
      else if (ce && Math.abs(ix) > 0.4) { nx = 0; ny = -1; }
      const tx = ny, ty = -nx; let d = ix * tx + iy * ty; const into = ix * nx + iy * ny;
      if (Math.abs(d) < 0.35) d = into < -0.5 && Math.abs(ny) < 0.6 && Math.abs(iy) < 0.3 ? Math.sign(ty) : 0;
      const vt = (vx - bx) * tx + (vy - by) * ty, want = d * (Math.abs(ny) > 0.7 && ny > 0 ? 5 : 4.2) * (hv ? 0.6 : 1);
      mv = Math.abs(d) > 0.05; g = 0.12;
      if (mv) { const a = clamp((want - vt) * 28, -70, 70); ax = tx * a; ay = ty * a; }
      w = -want / R;
    } else if (cnt > 0 && ny > 0.25) {
      const tx = ny, ty = -nx, vt = (vx - bx) * tx + (vy - by) * ty, top = (slick ? 10.5 : 7.4) * (hv ? 0.62 : 1), want = ix * top;
      const grip = slick ? 9 : glass > cnt / 2 ? 9 : 44; let a = 0;
      if (Math.abs(ix) > 0.05) { if (Math.sign(want) !== Math.sign(vt) || Math.abs(vt) < Math.abs(want)) a = clamp((want - vt) * 14, -grip, grip); mv = true; }
      else if (!slick) a = clamp(-vt * 6, -13, 13);
      ax = tx * a; ay = ty * a; w = -(slick ? want * 0.3 : Math.abs(ix) > 0.05 ? vt + a * 0.02 : vt) / R;
    } else {
      const top = hv ? 4 : 6.6, want = ix * top;
      const hanging = this.strand > 0;
      const k = hanging ? 9 : 17;
      if (Math.abs(ix) > 0.05 && (Math.sign(want) !== Math.sign(vx) || Math.abs(vx) < top)) ax = Math.sign(ix) * k * Math.abs(ix);
      w = Math.abs(ix) > 0.05 ? -ix * 6 : 0;
    }
    if (oil) {
      const k = 20; ax = ix * k - vx * 2.4; ay = iy * k - vy * 2.4 + (hv ? -15 : slick ? 0 : 4.5); g = 0; mv = true; w = -ix * 3;
    } else {
      for (const e of this.ents) if (e.d.t === 'fan' && e.on && Math.abs(cx - e.x) < e.d.w / 2 && cy > e.y && cy < e.y + e.d.h && !hv) {
        ax += e.d.ax - vx * 0.6; ay += e.d.ay - vy * 1.6;
      }
    }
    // jump: a squeezed ball puffs up and pushes away from whatever it touches
    let buf = 9, coy = 9, last = 9, imp = 0, impT = 9, jx = 0, jy = 0;
    for (const P of ps) { buf = Math.min(buf, P.jumpBuf); if (P.coyote < coy) { coy = P.coyote; jx = P.jnx; jy = P.jny; } last = Math.min(last, P.lastJump); if (P.impactT < impT) { impT = P.impactT; imp = P.impact; } }
    if (buf < 0.13 && last > 0.18) {
      if (oil && coy > 0.05) {
        const m = Math.hypot(ix, iy), dx = m > 0.2 ? ix / m : 0, dy = m > 0.2 ? iy / m : 1;
        this.launch(b, dx, dy, 7.5, false); this.emit('swim', cx, cy, b.mem[0]);
      } else if (coy < 0.1) {
        let dx = jx, dy = jy;
        if (Math.abs(jy) < 0.45) dy = jy + 1.15; else if (jy > 0) dx *= 0.12; // on slopes jump up, so uphill speed is kept
        const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
        const bonus = impT < 0.17 ? clamp(imp * 0.36, 0, 4.6) : 0;
        const v = jy < -0.5 ? 3 : (big ? 11.2 : 10.8) + bonus;
        this.launch(b, dx, dy, hv ? v * 0.72 : v, true);
        this.emit('jump', cx, cy, b.mem[0], bonus > 1.5 ? 2 : 1);
      }
    }
    if (ps.some((P) => P.rising) && !ps.some((P) => P.inp.expand) && vy > 0 && !oil) g *= 2.1;
    return { b, ax, ay, w, g, mv, cx, cy };
  }

  launch(b: Blob, dx: number, dy: number, v: number, puff: boolean) {
    let vn = 0; for (const i of b.ring) vn += this.vx[i] * dx + this.vy[i] * dy; vn /= b.ring.length;
    const add = Math.max(v - Math.max(vn, 0), 2);
    for (const i of b.ring) { const c = Math.min(this.vx[i] * dx + this.vy[i] * dy, 0); this.vx[i] += dx * (add - c); this.vy[i] += dy * (add - c); }
    for (const m of b.mem) { const P = this.pl[m]; P.lastJump = 0; P.jumpBuf = 9; P.coyote = 9; P.puff = puff ? 0.2 : 0.12; P.rising = dy > 0.3; P.impactT = 9; }
  }

  substep(mass: number[]) {
    const { x, y, px, py, vx, vy } = this;
    for (const m of this.motors) {
      if (!this.blobs.includes(m.b)) continue;
      const r = m.b.ring, n = r.length; let cx = 0, cy = 0, ux = 0, uy = 0;
      for (const i of r) { cx += x[i]; cy += y[i]; ux += vx[i]; uy += vy[i]; } cx /= n; cy /= n; ux /= n; uy /= n;
      const sp = Math.hypot(ux, uy); if (sp > 27) { const k = 1 - 27 / sp; for (const i of r) { vx[i] -= ux * k; vy[i] -= uy * k; } ux *= 1 - k; uy *= 1 - k; }
      let om = 0, I = 0; for (const i of r) { const a = x[i] - cx, b = y[i] - cy; om += a * (vy[i] - uy) - b * (vx[i] - ux); I += a * a + b * b; } om /= I || 1;
      const dw = clamp((m.w - om) * 10 * h, -0.4, 0.4);
      for (const i of r) {
        const p = i < N ? 0 : 1, a = x[i] - cx, b = y[i] - cy;
        // internal friction of the wax: relax toward rigid motion
        const rx = ux - om * b, ry = uy + om * a;
        vx[i] += (rx - vx[i]) * 0.012 + (m.ax - dw / h * b) * h; vy[i] += (ry - vy[i]) * 0.012 + (m.ay + dw / h * a) * h;
        vy[i] -= G * m.g * (this.pl[p].inp.heavy ? 1.9 : 1) * h;
        const s2 = vx[i] * vx[i] + vy[i] * vy[i]; if (s2 > 2500) { const k = 50 / Math.sqrt(s2); vx[i] *= k; vy[i] *= k; }
        px[i] = x[i]; py[i] = y[i]; x[i] += vx[i] * h; y[i] += vy[i] * h;
      }
    }
    for (const b of this.bodies) this.stepBody(b);
    bounceV.length = 0;
    if (this.strand > 0 && this.blobs.length === 2) this.solveStrand(mass);
    for (const b of this.blobs) this.solveBlob(b);
    // alone against the vacuum cleaner, the partner must not get stuck between you and the nozzle
    if (this.blobs.length === 2 && !(this.guard >= 0 && this.airy)) this.blobVsBlob(mass[0], mass[1]);
    this.bodyContacts();
    for (const m of this.motors) {
      if (!this.blobs.includes(m.b)) continue;
      nearB.length = 0; for (let k = 0; k < this.bodies.length; k++) { const b = this.bodies[k], r = b.r + 3.6; if (Math.abs(b.x - m.cx) < r && Math.abs(b.y - m.cy) < r) nearB.push(k); }
      for (const i of m.b.ring) {
        const p = i < N ? 0 : 1, inp = this.pl[p].inp;
        for (const k of nearB) this.contactBody(i, p, k, inp, m.mv, mass[p]);
        this.contactTiles(i, p, inp, m.mv);
      }
    }
    for (const b of this.blobs) for (const i of b.ring) {
      vx[i] = (x[i] - px[i]) / h + this.kx[i]; vy[i] = (y[i] - py[i]) / h + this.ky[i]; this.kx[i] = this.ky[i] = 0;
    }
    for (const b of this.bodies) if (b.im > 0 || b.ii > 0) {
      b.vx = (b.x - b.px) / h; b.vy = (b.y - b.py) / h; b.w = ((b.a - b.pa) / h) * (b.k === 'ball' ? 0.9995 : 0.998);
      const s = Math.hypot(b.vx, b.vy); if (s > 24) { b.vx *= 24 / s; b.vy *= 24 / s; } b.w = clamp(b.w, -12, 12);
    }
    for (let k = 0; k < bounceV.length; k += 4) {
      const b = this.bodies[bounceV[k]], nx = bounceV[k + 1], ny = bounceV[k + 2], vn = b.vx * nx + b.vy * ny, add = bounceV[k + 3] - vn;
      if (add > 0) { b.vx += nx * add; b.vy += ny * add; }
    }
  }

  solveStrand(mass: number[]) {
    const { x, y } = this; const c = [0, 0, 0, 0];
    for (let i = 0; i < 2 * N; i++) { const p = i < N ? 0 : 2; c[p] += x[i] / N; c[p + 1] += y[i] / N; }
    const dx = c[2] - c[0], dy = c[3] - c[1], d = Math.hypot(dx, dy) || 1e-6; if (d <= this.strand) return;
    // the one holding on to something barely moves
    const w0 = (this.pl[0].stuck > 0 ? 0.08 : 1) / mass[0], w1 = (this.pl[1].stuck > 0 ? 0.08 : 1) / mass[1];
    const l = ((d - this.strand) * 0.25) / (w0 + w1) / d;
    for (let i = 0; i < N; i++) { x[i] += dx * l * w0; y[i] += dy * l * w0; x[i + N] -= dx * l * w1; y[i + N] -= dy * l * w1; }
  }

  summarizePos() {
    for (let p = 0; p < 2; p++) {
      const P = this.pl[p]; if (!P.alive) continue; let cx = 0, cy = 0, vx = 0, vy = 0;
      for (let i = p * N; i < p * N + N; i++) { cx += this.x[i]; cy += this.y[i]; vx += this.vx[i]; vy += this.vy[i]; }
      P.cx = cx / N; P.cy = cy / N; P.vx = vx / N; P.vy = vy / N;
    }
  }

  summarize() {
    const before = this.pl.map((P) => [P.vx, P.vy]);
    this.summarizePos();
    for (let p = 0; p < 2; p++) {
      const P = this.pl[p]; if (!P.alive) continue;
      if (P.cnt > 0) {
        if (P.air > 0.07) {
          const l = Math.hypot(P.nx, P.ny) || 1, v = -(before[p][0] * P.nx + before[p][1] * P.ny) / l;
          if (v > 1.5) { P.impact = v; P.impactT = 0; this.emit('land', P.cx, P.cy, p, v); }
        }
        P.air = 0;
      } else P.air += DT;
    }
    // safety net: a turned-inside-out outline is rebuilt in place
    for (const b of this.blobs) {
      const A = this.area(b), ok = A > TARGET_AREA * 0.3 * b.mem.length && Number.isFinite(A);
      b.bad = ok ? 0 : b.bad + DT;
      if (b.bad > 0.25 || !Number.isFinite(A)) {
        const n = b.ring.length; let cx = 0, cy = 0; for (const m of b.mem) { cx += this.pl[m].cx / b.mem.length; cy += this.pl[m].cy / b.mem.length; }
        if (!Number.isFinite(cx + cy)) { cx = this.check[0]; cy = this.check[1]; }
        b.ring.forEach((i, k) => { const a = (k / n) * Math.PI * 2; this.x[i] = this.px[i] = cx + Math.cos(a) * 0.45; this.y[i] = this.py[i] = cy + Math.sin(a) * 0.45; this.vx[i] = this.vy[i] = 0; });
        Object.assign(b, this.mkBlob(b.mem, b.ring, 0)); this.summarizePos();
      }
    }
  }

  // ---------------------------------------------------------------- world logic
  kinematics() {
    const goTo = (b: Body, tx: number, ty: number, sp: number) => {
      const dx = tx - b.x, dy = ty - b.y, d = Math.hypot(dx, dy), v = Math.min(sp, d / DT); b.vx = d > 1e-6 ? (dx / d) * v : 0; b.vy = d > 1e-6 ? (dy / d) * v : 0;
    };
    for (const e of this.ents) {
      const d = e.d; if (e.body < 0) continue; const b = this.bodies[e.body];
      if (d.t === 'door') { const open = (!!d.keep && e.on) || d.sig.every((s) => this.sig[s]); if (open !== e.on) { e.on = open; this.emit('door', d.x, d.y); } goTo(b, d.x + (open ? d.dx : 0), d.y + (open ? d.dy : 0), d.speed ?? 5); }
      else if (d.t === 'mover') {
        if (!d.sig || d.sig.every((s) => this.sig[s])) e.v += DT;
        const u = 0.5 - 0.5 * Math.cos(((e.v / d.period) + (d.phase ?? 0)) * Math.PI * 2); goTo(b, d.x + d.dx * u, d.y + d.dy * u, 30);
      } else if (d.t === 'crate' || d.t === 'ball') {
        if (b.y < -4 && !this.lv.versus) { b.x = b.px = b.ox; b.y = b.py = b.oy; b.vx = b.vy = b.w = b.a = b.pa = 0; }
      } else if (d.t === 'boss') this.bossMove(e, b, goTo);
    }
  }

  // boss: s = 0 hunting, 1 winding up, 2 dropping, 3 down and open, 4 rising. v = fuses left
  bossMove(e: Ent, b: Body, goTo: (b: Body, x: number, y: number, s: number) => void) {
    if (e.d.t !== 'boss') return; if (e.d.kind) { this.smallBoss(e, b, goTo); return; } const d = e.d, rage = BOSS.frost.hits - e.v;
    e.t -= DT; const live = this.targets(); if (e.dead || !live.length) { if (e.dead) goTo(b, b.x, d.floor - 6, 6); else goTo(b, d.x, d.y, 3); return; }
    // it goes for whoever it can get above. If all hide in a corner it does not wait forever
    const inn = live.filter((p) => p.cx > d.x0 + 0.6 && p.cx < d.x1 - 0.6), tgt = (inn.length ? inn : live).reduce((a, p) => (Math.abs(p.cx - b.x) < Math.abs(a.cx - b.x) ? p : a));
    if (e.s === 0) {
      goTo(b, clamp(tgt.cx, d.x0 + 2, d.x1 - 2), d.y + Math.sin(this.t * 2) * 0.4, 3.6 + rage * 0.7);
      if (e.t <= 0 && (Math.abs(tgt.cx - b.x) < 1.6 || (e.t < -2 && !inn.length))) { e.s = 1; e.t = 0.75 - rage * 0.07; this.emit('windup', b.x, b.y); }
    } else if (e.s === 1) { goTo(b, b.x + Math.sin(this.t * 60) * 0.06, d.y + 0.8, 5); if (e.t <= 0) { e.s = 2; e.t = 2; } }
    else if (e.s === 2) {
      goTo(b, b.x, d.floor + 0.75, 24);
      if (b.y - d.floor < 0.8) {
        e.s = 3; e.t = 3.1 - rage * 0.2; e.on = false; b.vx = b.vy = 0; this.emit('slam', b.x, d.floor);
        for (let p = 0; p < 2; p++) { const P = this.pl[p], dx = P.cx - b.x; if (P.alive && Math.abs(dx) < 5.5 && P.cy < d.floor + 1.35 && P.cnt > 0) this.hurt(p, 18, Math.sign(dx), 0.6); }
      }
    } else if (e.s === 3) { b.vx = b.vy = 0; if (e.t <= 0) { e.s = 4; e.t = 1; } }
    else { goTo(b, b.x, d.y, 7); if (Math.abs(b.y - d.y) < 0.3) { e.s = 0; e.t = 2.3 - rage * 0.3; } }
  }

  /** Air conditioner over the oil: s = 0 follows you and blows cold down, 1 shakes, 2 comes down, 3 hangs low and glows underneath, 4 rises.
   *  The cold ends at the oil. It can only be hit from below. */
  airBoss(e: Ent, b: Body, goTo: (b: Body, x: number, y: number, s: number) => void) {
    if (e.d.t !== 'boss') return; const d = e.d, B = bossOf(d), rage = B.hits - e.v, live = this.targets(), low = d.floor + 2.6 + B.hh; e.t -= DT;
    if (e.dead) { b.ghost = true; goTo(b, b.x, d.floor - 5.1, 6); return; } if (!live.length) { e.s = 0; e.t = 2.5; goTo(b, d.x, d.y, 5); return; }
    const inn = live.filter((P) => P.cx > d.x0 - 3 && P.cx < d.x1 + 3), tgt = (inn.length ? inn : live).reduce((a, P) => (Math.abs(P.cx - b.x) < Math.abs(a.cx - b.x) ? P : a));
    if (e.s === 0) { goTo(b, clamp(tgt.cx, d.x0 + B.hw, d.x1 - B.hw), d.y - 2.5 + Math.sin(this.t * 2) * 0.4, 3 + rage * 0.6); if (e.t <= 0) { e.s = 1; e.t = 0.8 - rage * 0.08; this.emit('windup', b.x, b.y); } }
    else if (e.s === 1) {
      goTo(b, b.x + Math.sin(this.t * 60) * 0.06, b.y, 5);
      if (e.t <= 0) { e.s = 2; let k = 0; this.emit('spit', b.x, b.y - 1); for (const c of this.ents) if (c.d.t === 'cube' && c.dead && k < 1 + rage) { c.dead = false; c.x = b.x; c.y = b.y - 1.4; c.vx = [3, -3, 6, -6][k] * (Math.sign(tgt.cx - b.x) || 1); c.vy = 2; c.t = 0; k++; } }
    } else if (e.s === 2) { goTo(b, b.x, low, 7); if (Math.abs(b.y - low) < 0.1) { e.s = 3; e.t = 4.2 - rage * 0.3; e.on = false; b.vx = b.vy = 0; } }
    else if (e.s === 3) { goTo(b, b.x, low, 7); if (e.t <= 0) { e.s = 4; } }
    else { goTo(b, b.x, d.y - 2.5, 7); if (b.y > d.y - 2.9) { e.s = 0; e.t = 3 - rage * 0.35; } }
  }

  /** Helpers of Frost.
   *  Ice machine: s = 0 sits, 1 hops at you, 2 shakes, 3 overheated with its lid open, 4 closes. Go heavy onto the open lid.
   *  Vacuum cleaner: s = 0 sucks you in, 1 revs up, 2 charges, 3 chokes, 4 rests after the crash. Puff up in its nozzle while it sucks. */
  smallBoss(e: Ent, b: Body, goTo: (b: Body, x: number, y: number, s: number) => void) {
    if (e.d.t !== 'boss') return; if (e.d.kind === 'air') { this.airBoss(e, b, goTo); return; } const d = e.d, B = bossOf(d), rage = B.hits - e.v, y0 = d.floor + B.hh, live = this.targets();
    const inside = this.pl.some((P) => P.alive && Math.abs(P.cx - b.x) < B.hw + 0.3 && Math.abs(P.cy - b.y) < B.hh + 0.3), hitFloor = (reach: number, dmg: number) => { for (let p = 0; p < 2; p++) { const P = this.pl[p], dx = P.cx - b.x; if (P.alive && Math.abs(dx) < reach && P.cy < d.floor + 1.5) this.hurt(p, dmg, Math.sign(dx) || 1, 0.6); } };
    // nobody rides along: whoever sits on the lid is thrown off
    const shake = () => { for (const q of this.blobs) for (const p of q.mem) { const P = this.pl[p]; if (Math.abs(P.cx - b.x) < B.hw + 0.4 && P.cy > b.y + B.hh && P.cy < b.y + B.hh + 1.3) for (let i = p * N; i < p * N + N; i++) { this.ky[i] += 11; this.kx[i] += (Math.sign(P.cx - b.x) || 1) * 7; } } };
    e.t -= DT; if (e.dead) { b.ghost = true; goTo(b, b.x, y0, 8); return; } if (!live.length) { e.s = 0; e.n = 0; e.t = 2; goTo(b, b.x, y0, 8); return; }
    const inn = live.filter((P) => P.cx > d.x0 && P.cx < d.x1), tgt = (inn.length ? inn : live).reduce((a, P) => (Math.abs(P.cx - b.x) < Math.abs(a.cx - b.x) ? P : a)), lo = d.x0 + B.hw, hi = d.x1 - B.hw;
    if (d.kind === 'ice') {
      if (e.s === 0) {
        goTo(b, b.x, y0, 12);
        if (e.t <= 0 && e.n >= 2 + Math.min(1, rage)) { e.s = 2; e.t = 0.95 - rage * 0.1; this.emit('windup', b.x, b.y); shake(); }
        else if (e.t <= 0) { const T0 = 0.92 - rage * 0.07, x = clamp(clamp(tgt.cx, b.x - 6 - rage, b.x + 6 + rage), lo, hi); e.vx = (x - b.x) / T0; e.vy = 20 * T0; e.s = 1; e.n++; this.emit('boing', b.x, b.y); }
      } else if (e.s === 1) {
        e.vy -= 40 * DT; b.vx = e.vx; b.vy = e.vy; if (b.y + e.vy * DT <= y0) { goTo(b, b.x, y0, 40); e.s = 0; e.t = 1.1 - rage * 0.15; this.emit('thud', b.x, d.floor); hitFloor(1.95, 10 + rage * 2); }
      } else if (e.s === 2) {
        goTo(b, b.x + Math.sin(this.t * 70) * 0.05, y0, 5);
        if (e.t <= 0) {
          e.s = 3; e.t = 3.8 - rage * 0.25; e.on = false; e.n = 0; let k = 0; const to = Math.sign(tgt.cx - b.x) || 1; this.emit('spit', b.x, b.y + 1);
          for (const c of this.ents) if (c.d.t === 'cube' && c.dead && k < 1 + rage) { c.dead = false; c.x = b.x; c.y = b.y + 1.2; c.vx = [5, -5, 2.4][k] * to; c.vy = 11 + (k % 2) * 2; c.t = 0; k++; }
        }
      } else if (e.s === 3) { b.vx = b.vy = 0; if (e.t <= 0) { e.s = 4; e.t = 0.5; } }
      else { b.vx = b.vy = 0; if (e.t <= 0) { e.s = 0; e.t = 0.3; } }
      b.ghost = e.s === 1 || (!!b.ghost && inside);
    } else {
      // vx is the way it faces
      if (e.s === 0) { const w = tgt.cx - b.x; if (Math.abs(w) > 1) e.vx = Math.sign(w); goTo(b, clamp(b.x + Math.sign(w) * 2, lo, hi), y0, 2 + rage * 0.5); if (e.t <= 0) { e.s = 1; e.t = 0.85 - rage * 0.08; this.emit('windup', b.x, b.y); shake(); } }
      else if (e.s === 1) goTo(b, clamp(b.x - e.vx * 0.5 + Math.sin(this.t * 60) * 0.05, lo, hi), y0, 1.2);
      if (e.s === 1 && e.t <= 0) { e.s = 2; e.t = 4; }
      if (e.s === 2) {
        const x = e.vx > 0 ? hi : lo; goTo(b, x, y0, 12 + rage * 1.5);
        for (let p = 0; p < 2; p++) { const P = this.pl[p]; if (P.alive && Math.abs(P.cx - b.x) < B.hw + 0.45 && P.cy < b.y + B.hh + 0.25) this.hurt(p, 18, e.vx, 0.8); }
        // when angry it comes straight back once before it runs hot
        if (Math.abs(b.x - x) < 0.05 && rage >= 2 && !e.n) { e.n = 1; e.s = 1; e.t = 0.5; b.vx = b.vy = 0; this.emit('thud', b.x + e.vx * B.hw, b.y); e.vx = -e.vx; }
        else if (Math.abs(b.x - x) < 0.05) { e.n = 0; e.s = 4; e.t = 1.5 - rage * 0.15; b.vx = b.vy = 0; this.emit('crash', b.x + e.vx * B.hw, b.y); }
      } else if (e.s === 3) { b.vx = b.vy = 0; if (e.t <= 0) { e.s = 1; e.n = 0; e.t = 0.9 - rage * 0.08; e.vx = Math.sign(tgt.cx - b.x) || e.vx; this.emit('windup', b.x, b.y); shake(); } }
      else if (e.s === 4) { b.vx = b.vy = 0; if (e.t <= 0) { e.s = 0; e.t = 3.6 - rage * 0.35; e.vx = -e.vx; } }
      if (e.s < 2) for (let p = 0; p < 2; p++) {
        // the pull: hold on with Stick or be heavy, or puff up in the nozzle and plug it
        const P = this.pl[p], dx = (P.cx - b.x) * e.vx; if (e.s === 3 || e.dead || !P.alive || p === this.guard || dx < 0 || dx > 10 || P.cy > d.floor + 3.4) continue;
        if (!P.stuck) for (let i = p * N; i < p * N + N; i++) this.kx[i] -= e.vx * (P.inp.heavy ? 0.05 : 0.17 + rage * 0.02);
        if (P.puff > 0 && P.lastJump < 0.35 && dx < B.hw + 1.7 && P.cy < b.y + 1.3) { e.s = 3; e.t = 1.3; e.on = false; e.n = 0; P.inv = Math.max(P.inv, 1); this.bossHit(e, b, p, e.vx * 9, 7); }
        else if (dx < B.hw + 0.85 && P.cy < b.y + 0.9) this.hurt(p, 12, e.vx, 0.7);
      }
      b.ghost = e.s === 2 || (!!b.ghost && inside);
    }
  }

  /** Ice cubes slide, bounce off walls and break after a while. */
  cube(e: Ent) {
    e.t += DT; e.vy -= 30 * DT; if (this.inOil(e.x, e.y)) { e.vy = Math.max(e.vy, -3.4); e.vx *= 0.98; } const free = (x: number, y: number) => !solidT(this.tile(Math.floor(x), Math.floor(y)));
    if (!free(e.x + e.vx * DT + Math.sign(e.vx) * 0.4, e.y)) e.vx = -e.vx; e.x += e.vx * DT;
    if (!free(e.x, e.y + e.vy * DT - 0.4)) { if (e.vy < -4) this.emit('thud', e.x, e.y, -1, 0); e.vy = e.vy < -7 ? -e.vy * 0.35 : 0; } e.y += e.vy * DT;
    if (e.t > 4.2 || e.y < -2) { e.dead = true; this.emit('squash', e.x, e.y); return; } this.foe(e, 0.4, 10);
  }

  toBubble(p: number, secs: number) {
    const P = this.pl[p]; this.blobs = this.blobs.filter((b) => !b.mem.includes(p)); P.alive = false; P.bubble = secs; P.bx = P.cx; P.by = P.cy; P.cnt = 0; this.strand = 0;
  }

  kill(p: number) {
    if (this.fused) this.split();
    const P = this.pl[p]; this.emit('cold', P.cx, P.cy, p); this.toBubble(p, this.lv.versus ? 1.2 : 2.2); P.hp = this.lv.versus ? 100 : 60; this.deaths++;
  }

  freeSpot(cx: number, cy: number, safeOnly = false): [number, number] | null {
    // first look for a place with something to stand on, then for any free place
    const floor = (x: number, y: number) => { for (let k = 1; k <= 3; k++) { const m = this.tile(Math.floor(x), Math.floor(y - k)); if (m !== T.EMPTY) return m !== T.SHARD; } return false; };
    for (const safe of safeOnly ? [true] : [true, false]) for (const [dx, dy] of [[-1.8, 0.3], [1.8, 0.3], [-1.8, 1.5], [1.8, 1.5], [0, 1.9], [0, -1.9]]) {
      const X = cx + dx, Y = cy + dy; if (safe && (dx || safeOnly) && !(this.queryTiles(X, Y - 1.5, 0.9) && qm !== T.SHARD) && !this.inOil(X, Y)) continue; if (this.queryTiles(X, Y, BALL_R)) continue; if (safeOnly && !this.inOil(X, Y) && !(floor(X - 0.5, Y) && floor(X + 0.5, Y))) continue;
      if (this.bodies.some((b) => { this.queryBody(b, X, Y); return bd < BALL_R; })) continue;
      return [X, Y];
    }
    return null;
  }

  /** Is the straight line free of solid tiles? */
  sight(x0: number, y0: number, x1: number, y1: number) {
    const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 0.3);
    for (let k = 1; k < n; k++) { const u = k / n; if (solidT(this.tile(Math.floor(x0 + (x1 - x0) * u), Math.floor(y0 + (y1 - y0) * u)))) return false; }
    return true;
  }
  beamAngle(e: Ent) { return e.d.t === 'beam' ? e.d.ang + e.d.amp * Math.sin(((this.t / e.d.period) + (e.d.phase ?? 0)) * Math.PI * 2) : 0; }

  /** How deep the outline of player p reaches into a circle; negative = apart. */
  reach(p: number, x: number, y: number, r: number) {
    let m = 1e9; for (let i = p * N; i < p * N + N; i++) m = Math.min(m, Math.hypot(this.x[i] - x, this.y[i] - y));
    const P = this.pl[p]; m = Math.min(m, Math.max(0, Math.hypot(P.cx - x, P.cy - y) - 0.4)); return r + PR - m;
  }

  weightOn(x: number, y: number, w: number) {
    let m = 0;
    for (let p = 0; p < 2; p++) { const P = this.pl[p]; if (!P.alive) continue; let c = 0; for (let i = p * N; i < p * N + N; i++) if (Math.abs(this.x[i] - x) < w / 2 + 0.15 && this.y[i] - PR < y + 0.3 && this.y[i] > y - 0.3) c++; if (c >= 1) m += N * (P.inp.heavy ? 2 : 1); }
    if (m && this.fused) m = this.pl.reduce((a, P) => a + N * (P.inp.heavy ? 2 : 1), 0);
    for (const b of this.bodies) if (b.im > 0 && Math.abs(b.x - x) < w / 2 + b.hw * 0.7 && b.y - b.hh < y + 0.35 && b.y > y) m += 1 / b.im;
    return m;
  }

  rules() {
    const pl = this.pl;
    for (let p = 0; p < 2; p++) {
      const P = pl[p]; P.cold = Math.max(0, P.cold - DT * 2);
      if (!P.alive) {
        if (this.failed || this.done) continue;
        P.bubble -= DT; const Q = pl[1 - p];
        if (this.lv.versus) { if (P.bubble <= 0) { const s = this.lv.spawn[p]; this.place(p, s[0], s[1]); P.inv = 1.5; P.hp = 100; this.emit('pop', s[0], s[1], p); } continue; }
        const tx = Q.alive ? Q.cx : this.check[0], ty = Q.alive ? Q.cy + 1.8 : this.check[1]; P.bx += (tx - P.bx) * 0.09; P.by += (ty - P.by) * 0.09; P.cx = P.bx; P.cy = P.by;
        if (P.bubble <= 0 && Q.alive && !this.fused) { const s = this.freeSpot(Q.cx, Q.cy, p === this.guard && !this.drop && P.bubble > -8); if (s) { this.place(p, s[0], s[1]); P.inv = 1.2; this.emit('pop', s[0], s[1], p); } }
        continue;
      }
      if (p === this.guard) { P.hp = Math.min(100, P.hp + 6 * DT); if (P.cy < -2) { this.toBubble(p, 0.3); continue; } }
      if (P.cy < -2) { P.hp = 0; }
      if (P.hp <= 0) this.kill(p);
    }
    if (!this.lv.versus && !pl[0].alive && !pl[1].alive && !this.failed && pl.every((P) => P.hp === 60 || P.bubble < 0)) { this.failed = true; this.emit('fail', this.check[0], this.check[1]); }

    for (const k of Object.keys(this.sig)) if (!this.ents.some((e) => e.d.t === 'plate' && e.d.sig === k && e.d.latch && e.on)) this.sig[k] = false;
    if (this.boss >= 0 && this.ents[this.boss].dead) this.sig.boss = true; // opens the way out
    for (const e of this.ents) {
      const d = e.d; if (e.dead) continue;
      switch (d.t) {
        case 'plate': {
          const was = e.on, w = this.weightOn(d.x, d.y, d.w); e.v = w; e.on = (d.latch && was) || w >= d.need - 0.5; if (e.on) this.sig[d.sig] = true;
          if (e.on !== was) this.emit('plate', d.x, d.y, -1, e.on ? 1 : 0); break;
        }
        case 'spark': case 'record':
          for (let p = 0; p < 2 && !e.dead; p++) if (pl[p].alive && Math.hypot(pl[p].cx - e.x, pl[p].cy - e.y) < 1.5 && this.reach(p, e.x, e.y, 0.35) > 0) {
            e.dead = true; pl[p].sparks++; if (d.t === 'record') { this.records++; this.mask |= 1 << this.ents.filter((o) => o.d.t === 'record').indexOf(e); this.emit('record', e.x, e.y, p); } else { pl[p].hp = Math.min(100, pl[p].hp + 2); this.emit('spark', e.x, e.y, p); if (this.lv.versus === 'rush') this.score[p]++; }
          } break;
        case 'lamp':
          for (let p = 0; p < 2; p++) if (pl[p].alive && Math.hypot(pl[p].cx - e.x, pl[p].cy - e.y) < 2) {
            pl[p].hp = Math.min(100, pl[p].hp + 40 * DT);
            // lamps are listed in the order of the way. An earlier one never takes the way back over, or two players at two lamps would keep swapping it
            if (!e.on && !this.ents.slice(this.ents.indexOf(e)).some((o) => o.d.t === 'lamp' && o.on)) { for (const o of this.ents) if (o.d.t === 'lamp') o.on = false; e.on = true; this.check = [e.x, e.y]; this.emit('lamp', e.x, e.y, p); }
          } break;
        case 'goal': {
          const near = (P: Player) => P.alive && Math.hypot(P.cx - e.x, P.cy - e.y) < 3.4; e.v = pl.filter(near).length;
          if (e.v === 2 && !this.done && (this.boss < 0 || this.ents[this.boss].dead)) { this.done = true; this.emit('goal', e.x, e.y); } break;
        }
        case 'say': if (!e.on && pl.some((P) => P.alive && Math.hypot(P.cx - e.x, P.cy - e.y) < d.r)) { e.on = true; this.emit('say', e.x, e.y, d.who, 1, d.text); } break;
        case 'fan': e.on = !d.sig || !!this.sig[d.sig]; break;
        case 'chill': {
          if (!e.s) e.s = Math.sign(d.x1 - d.x) || 1; const lo = Math.min(d.x, d.x1), hi = Math.max(d.x, d.x1);
          e.x += e.s * (d.speed ?? 1.8) * DT; if (e.x > hi) e.s = -1; if (e.x < lo) e.s = 1; this.foe(e, 0.48, 22); break;
        }
        case 'cube': this.cube(e); break;
        case 'moth': {
          const tgt = pl.filter((P) => P.alive && Math.hypot(P.cx - d.x, P.cy - d.y) < (d.range ?? 7)).sort((a, b) => Math.hypot(a.cx - e.x, a.cy - e.y) - Math.hypot(b.cx - e.x, b.cy - e.y))[0];
          const tx = tgt ? tgt.cx : d.x, ty = (tgt ? tgt.cy : d.y) + Math.sin(this.t * 5 + d.x) * 0.8; const dx = tx - e.x, dy = ty - e.y, l = Math.hypot(dx, dy) || 1, sp = Math.min(3, l * 2);
          e.vx += ((dx / l) * sp - e.vx) * 0.04; e.vy += ((dy / l) * sp - e.vy) * 0.04; e.x += e.vx * DT; e.y += e.vy * DT; this.foe(e, 0.36, 16); break;
        }
        case 'beam': {
          e.on = !(d.off && this.sig[d.off]); if (!e.on) break; const a = this.beamAngle(e);
          for (let p = 0; p < 2; p++) this.chill(p, e.x, e.y, a, d.half ?? 0.2, d.len, d.cold ?? 42); break;
        }
        case 'boss': this.bossRules(e); break;
      }
    }
    if (this.lv.versus) this.versus();
  }

  /** Cold light: drains heat while it falls on a player. */
  chill(p: number, x: number, y: number, a: number, half: number, len: number, rate: number) {
    const P = this.pl[p]; if (!P.alive || P.inv > 0.4 || p === this.guard) return; const dx = P.cx - x, dy = P.cy - y, d = Math.hypot(dx, dy); if (d > len) return;
    let da = Math.atan2(dy, dx) - a; da = Math.atan2(Math.sin(da), Math.cos(da));
    if (Math.abs(da) < half + 0.3 / Math.max(d, 1) && this.sight(x, y, P.cx, P.cy) && !this.shaded(x, y, P.cx, P.cy)) { P.hp -= rate * this.soft * DT; P.cold = Math.min(1, P.cold + DT * 6); this.emit('chilled', P.cx, P.cy, p); }
  }
  shaded(x0: number, y0: number, x1: number, y1: number) {
    const n = 12; for (const b of this.bodies) if (b.tag !== 'boss') for (let k = 1; k < n; k++) { this.queryBody(b, x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n); if (bd < 0) return true; } return false;
  }

  foe(e: Ent, r: number, dmg: number) {
    for (let p = 0; p < 2; p++) {
      const P = this.pl[p]; if (!P.alive || Math.hypot(P.cx - e.x, P.cy - e.y) > 3) continue; const deep = this.reach(p, e.x, e.y, r); if (deep < 0) continue;
      const above = P.cy > e.y + 0.3, stomp = (P.inp.heavy && above && (P.vy < -2 || P.impactT < 0.1)) || (e.d.t === 'moth' && P.puff > 0);
      if (stomp) { e.dead = true; this.emit('squash', e.x, e.y, p); const b = this.blobs.find((q) => q.mem.includes(p)); if (b) for (const i of b.ring) this.vy[i] = Math.max(this.vy[i], 7); return; }
      const l = Math.hypot(P.cx - e.x, P.cy - e.y) || 1; this.hurt(p, dmg, (P.cx - e.x) / l, Math.max(0.3, (P.cy - e.y) / l));
    }
  }

  /** Whom a boss goes for: the blobs that somebody steers. */
  targets() { return this.pl.filter((P, p) => P.alive && p !== this.guard); }

  bossHit(e: Ent, b: Body, p: number, vx: number, vy: number) {
    e.v--; this.emit('bosshit', b.x, b.y + 0.8, p, e.v); const q = this.blobs.find((z) => z.mem.includes(p));
    if (q) for (const i of q.ring) { this.vy[i] = vy; this.vx[i] += vx; } if (e.v <= 0) { e.dead = true; this.emit('bossdead', b.x, b.y); }
  }
  bossRules(e: Ent) {
    if (e.d.t !== 'boss') return; const b = this.bodies[e.body], B = bossOf(e.d), frost = !e.d.kind; e.x = b.x; e.y = b.y;
    if (e.d.kind === 'air' && e.s === 0) for (let p = 0; p < 2; p++) if (this.pl[p].cy > e.d.floor - 0.7) this.chill(p, b.x, b.y - 0.7, -Math.PI / 2 + Math.sin(this.t * 1.1) * 0.2, 0.2, 14, 24);
    if (frost && e.s === 0) for (let p = 0; p < 2; p++) this.chill(p, b.x, b.y - 0.5, -Math.PI / 2 + Math.sin(this.t * 1.3) * 0.35, 0.2, 14, 30);
    for (let p = 0; p < 2; p++) {
      const P = this.pl[p]; if (!P.alive) continue;
      const top = P.cy > b.y + B.hh && Math.abs(P.cx - b.x) < B.hw + 0.4 && this.reach(p, b.x, b.y + B.hh, 0.8) > 0;
      if (e.d.kind === 'air') {
        const under = P.cy < b.y - B.hh && Math.abs(P.cx - b.x) < B.hw + 0.4 && this.reach(p, b.x, b.y - B.hh, 0.9) > 0;
        if (e.s === 3 && !e.on && under && P.impactT < 0.12 && P.impact > 2) { e.on = true; e.t = Math.min(e.t, 0.35); this.bossHit(e, b, p, Math.sign(P.cx - b.x || 1) * 3, -7); }
      } else if (e.d.kind !== 'vac' && e.s === 3 && !e.on && top && (P.inp.heavy || (this.fused && this.pl[1 - p].inp.heavy)) && P.impactT < 0.12 && P.impact > (this.fused ? 3.5 : 5)) {
        // one blob alone is too light for Frost
        if (frost && !this.fused) { if (P.impactT < DT / 2) { this.emit('tooLight', b.x, b.y + 0.8, p); const q = this.blobs.find((z) => z.mem.includes(p)); if (q) for (const i of q.ring) this.vy[i] = 7; } }
        else { e.on = true; e.t = Math.min(e.t, 0.35); this.bossHit(e, b, p, Math.sign(P.cx - b.x || 1) * 4, 11); if (this.fused) this.split(); }
      }
      if (frost && e.s === 2 && P.cy < b.y && Math.abs(P.cx - b.x) < 2.5 && b.y - P.cy < 1.7) this.hurt(p, 30, Math.sign(P.cx - b.x) || 1, 0.2);
    }
  }

  // ---------------------------------------------------------------- versus
  versus() {
    const m = this.lv.versus!, w = this.lv.w; if (this.done) return; if (this.serve > 0) return;
    const win = (n: number) => { if (this.score[0] >= n || this.score[1] >= n) { this.done = true; this.emit('goal', w / 2, 8); } };
    this.roundT += DT;
    if (m === 'sumo') {
      // the record loses its rim, so no round lasts long
      const ring = Math.floor((this.roundT - 9) / 4); if (ring >= 0 && Math.floor((this.roundT - DT - 9) / 4) !== ring) { const row = 3 * w; let a = -1, b = -1; for (let i = 0; i < w; i++) if (this.tiles[row + i] === T.CRUMBLE) { if (a < 0) a = i; b = i; } for (const i of a < 0 ? [] : [a, b]) { this.tiles[row + i] = T.EMPTY; this.emit('break', i + 0.5, 3.5, -1, T.CRUMBLE); } }
      for (let p = 0; p < 2; p++) if (this.pl[p].alive && this.pl[p].cy < 1.8) this.kill(p);
      for (let p = 0; p < 2; p++) if (!this.pl[p].alive && this.pl[p].bubble > 1.15) { this.score[1 - p]++; this.emit('point', this.pl[1 - p].cx, this.pl[1 - p].cy, 1 - p); this.round(); break; }
      win(5);
    } else if (m === 'ball') {
      const b = this.bodies.find((q) => q.tag === 'ball')!; const s = b.x < 3.2 && b.y < 8 ? 1 : b.x > w - 3.2 && b.y < 8 ? 0 : -1;
      if (s >= 0) { this.score[s]++; this.emit('point', b.x, b.y, s); b.x = b.px = b.ox; b.y = b.py = b.oy; b.vx = b.vy = b.w = 0; this.round(); } win(5);
      // two minutes, then the next goal decides
      if ((this.clock = Math.max(0, this.clock - DT)) <= 0 && this.score[0] !== this.score[1]) { this.done = true; this.emit('goal', w / 2, 8); }
    } else {
      this.clock -= DT;
      if (m === 'rush') {
        const live = this.ents.filter((e) => e.d.t === 'spark'); for (const e of live) if (e.dead && (e.t += DT) > 2.5) { e.t = 0; e.dead = false; e.x = 2 + this.rand() * (w - 4); e.y = 4 + this.rand() * (this.lv.h - 7); for (let k = 0; k < 20 && this.queryTiles(e.x, e.y, 0.6); k++) { e.x = 2 + this.rand() * (w - 4); e.y = 4 + this.rand() * (this.lv.h - 7); } }
        const [A, B] = this.pl; if (this.touching > 0.1) for (let p = 0; p < 2; p++) { const P = this.pl[p], Q = this.pl[1 - p]; if (P.inp.heavy && !Q.inp.heavy && Q.inv <= 0 && this.score[1 - p] > 0 && Math.hypot(P.vx, P.vy) > 3) { const n = Math.min(3, this.score[1 - p]); this.score[1 - p] -= n; this.score[p] += n; Q.inv = 1.5; this.emit('steal', (A.cx + B.cx) / 2, (A.cy + B.cy) / 2, p, n); } }
      } else {
        const z = this.zoneAt(); const inn = this.pl.map((P) => P.alive && Math.hypot(P.cx - z[0], P.cy - z[1]) < 2.6);
        for (let p = 0; p < 2; p++) if (inn[p] && !inn[1 - p]) this.score[p] += DT;
        if (this.t - this.zone > 12) { this.zone = this.t; this.rng2++; this.emit('lamp', ...this.zoneAt()); }
      }
      if (this.clock <= 0) { if (Math.floor(this.score[0]) === Math.floor(this.score[1])) this.clock = 10; else { this.clock = 0; this.done = true; this.emit('goal', w / 2, 8); } }
    }
  }
  rng2 = 0;
  zoneAt(): [number, number] { const l = this.lv.ents.filter((e) => e.t === 'glow'); const e = l[this.rng2 % l.length]; return [e.x, e.y]; }
  bumpT = 0; roundT = 0;
  /** Versus: running into each other sends both flying, the heavier one much less. */
  bump() {
    this.bumpT = Math.max(0, this.bumpT - DT); const [A, B] = this.pl; if (this.touching < 0.11 || this.bumpT > 0 || !A.alive || !B.alive || this.fused) return;
    const l = Math.hypot(B.cx - A.cx, B.cy - A.cy) || 1, nx = (B.cx - A.cx) / l, ny = (B.cy - A.cy) / l, va = Math.max(0, this.pv[0] * nx + this.pv[1] * ny), vb = Math.max(0, -(this.pv[2] * nx + this.pv[3] * ny)); if (va + vb < 3) return;
    this.bumpT = 0.35; const hit = (p: number, sx: number, sy: number, v: number, by: number) => { const P = this.pl[p], k = Math.min(13, 1.5 + v * (this.pl[by].inp.heavy ? 1.7 : 0.9)) * (P.inp.heavy ? 0.4 : 1); const b = this.blobs.find((q) => q.mem.includes(p))!; for (const i of b.ring) { this.kx[i] += sx * k; this.ky[i] += Math.max(sy * k, 0.35 * k); } };
    hit(1, nx, ny, va + vb * 0.4, 0); hit(0, -nx, -ny, vb + va * 0.4, 1); this.emit('land', (A.cx + B.cx) / 2, (A.cy + B.cy) / 2, va > vb ? 0 : 1, va + vb);
  }
  pv = [0, 0, 0, 0];
  round() { if (this.lv.versus === 'sumo') this.tiles.set(this.lv.tiles); this.roundT = 0; this.serve = 1.4; for (let p = 0; p < 2; p++) { this.place(p, this.lv.spawn[p][0], this.lv.spawn[p][1]); this.pl[p].hp = 100; this.pl[p].inv = 0; } }

  /** Two spots next to the last lamp, on its floor and clear of walls and things. Inside the floor they would be flung away, off the ledge or into the ice. */
  besideLamp(): [number, number][] {
    const [cx, cy] = this.check, y = cy + BALL_R + 0.04, out: [number, number][] = [], ok = (x: number) => !this.queryTiles(x, y, BALL_R) && [-0.6, 0.6].every((q) => solidT(this.tile(Math.floor(x + q), Math.floor(cy - 0.5)))) && !this.bodies.some((b) => { this.queryBody(b, x, y); return !b.ghost && bd < BALL_R; });
    for (const d of [-1, 1, 0, -2, 2, -3, 3, -4, 4]) if (out.length < 2 && ok(cx + d) && out.every((o) => Math.abs(o[0] - cx - d) > 1.9)) out.push([cx + d, y]);
    for (const d of [-1, 1]) if (out.length < 2) out.push([cx + d, y]); // the start of a level has no lamp and may be up in the air
    return out[0][0] < out[1][0] ? out : [out[1], out[0]];
  }
  /** After both went cold: back to the last warm lamp, world state stays. */
  revive() {
    this.failed = false; const at = this.besideLamp(); this.strand = 0; at.forEach(([x, y], p) => this.place(p, x, y));
    for (const P of this.pl) { P.hp = 100; P.inv = 1.5; } this.strand = 0;
    for (const e of this.ents) if (e.d.t === 'boss' && !e.dead) { e.s = 0; e.t = 3; e.n = 0; } else if (e.d.t === 'cube') e.dead = true;
    this.summarizePos();
  }
}

const gxs = new Float64Array(2 * N), gys = new Float64Array(2 * N);
const PX = [-1, 1, 1, -1, 0, 1, 0, -1], PY = [-1, -1, 1, 1, -1, 0, 1, 0];
const bounceV: number[] = [], nearB: number[] = [];
