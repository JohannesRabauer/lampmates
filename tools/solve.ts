// Finds a way through a level by looking ahead: from every state it tries a set of human-like moves
// (held for 0.2 s), keeps the most promising ones and repeats. The found inputs are replayed from the start as proof.
import { T, type Leg, type LevelDef } from '../src/sim/level';
import type { Solo } from '../src/game/solo';
import { DT, Sim, noInput, type Input } from '../src/sim/sim';

export interface Result { ok: boolean; time: number; leg: number; deaths: number; hurt: number; frames: Input[][]; at: string; sparks: number; records: number; stuckAt?: [number, number]; ms: number; legTimes: number[] }
const HOLD = 12;
type Act = Partial<Input>;

export function field(s: Sim, tx: number, ty: number): Float32Array {
  const { w, h } = s.lv, f = new Float32Array(w * h).fill(1e6), q: number[] = []; const free = (i: number, j: number) => { if (i < 0 || j < 0 || i >= w || j >= h) return false; const m = s.tiles[j * w + i]; return m === T.EMPTY || m === T.CRUMBLE || m === T.SLAB || m === T.UP || m === T.DOWN; };
  const start = Math.min(h - 1, Math.max(0, Math.floor(ty))) * w + Math.min(w - 1, Math.max(0, Math.floor(tx))); f[start] = 0; q.push(start); // Dijkstra on a small grid via buckets would be nicer; relaxation is enough here
  for (let k = 0; k < q.length; k++) { const c = q[k], i = c % w, j = (c / w) | 0; for (const [a, b, d] of [[1, 0, 1], [-1, 0, 1], [0, 1, 1.15], [0, -1, 1], [1, 1, 1.45], [-1, 1, 1.45], [1, -1, 1.45], [-1, -1, 1.45]]) { const I = i + a, J = j + b; if (!free(I, J) || (a && b && (!free(I, j) || !free(i, J)))) continue; let cost = d; if (!free(I, J - 1) || !free(I, J + 1)) cost += 0.15; const n = f[c] + cost, o = J * w + I; if (n < f[o] - 1e-3) { f[o] = n; q.push(o); } } }
  return f;
}
export const look = (f: Float32Array, w: number, h: number, x: number, y: number) => { let b = 1e6; const i = Math.floor(x), j = Math.floor(y); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const I = i + a, J = j + c; if (I < 0 || J < 0 || I >= w || J >= h) continue; const v = f[J * w + I] + Math.hypot(I + 0.5 - x, J + 0.5 - y); if (v < b) b = v; } return b; };

export function moves(hold: Leg['hold']): Act[] {
  const out: Act[] = []; const base: Act = { ...hold };
  for (const x of [1, -1, 0]) { out.push({ ...base, x }); out.push({ ...base, x, expand: true }); }
  if (!hold?.heavy) for (const x of [1, -1, 0]) { out.push({ ...base, x, stick: true }); out.push({ ...base, x, y: 1, stick: true }); }
  if (hold?.stick) { out.push({ ...base, y: -1 }); out.push({ ...base, x: 1, y: 1 }); out.push({ ...base, x: -1, y: 1 }); for (const x of [1, -1]) out.push({ x, stick: false }, { x, stick: false, expand: true }); }
  if (!hold?.heavy && !hold?.stick) out.push({ x: 1, slick: true }, { x: -1, slick: true });
  if (hold?.heavy) for (const x of [1, -1]) out.push({ x, heavy: false }, { x, heavy: false, expand: true }, { x, heavy: false, stick: true });
  if (!hold?.stick) { out.push({ ...base, x: 0, heavy: true }); out.push({ ...base, x: 1, heavy: true }); out.push({ ...base, x: -1, heavy: true }); out.push({ ...base, x: 1, y: 1 }, { ...base, x: -1, y: 1 }, { ...base, y: 1 }, { ...base, y: -1 }); }
  return out;
}

interface Node { s: Sim; par: Node | null; ins: Input[]; n: number; cost: number; leg: number }

export function solve(lv: LevelDef, budgetMs = 60000, beam = 16, seedLegs?: number, cache: { leg: string; frames: Input[][] }[] = []): Result {
  const t0 = Date.now(); const root = new Sim(lv); let cur: Node = { s: root, par: null, ins: [noInput(), noInput()], n: 0, cost: 0, leg: 0 }; const legTimes: number[] = [];
  let leadNow = 0;
  const run = (nd: Node, ins: Input[], n: number, leg: Leg, test: boolean): Node | null => {
    const s = nd.s.clone(); let c = 0; const d0 = s.deaths, l0 = leadNow;
    for (let k = 0; k < n; k++) { const hp = s.pl.map((p) => p.hp); s.step(ins); s.pl.forEach((p, i) => (c += Math.max(0, hp[i] - p.hp) * 0.05)); if (s.failed || (s.deaths > d0 && !s.pl[l0].alive)) return null; if (test && reached(s, leg)) { n = k + 1; break; } }
    return { s, par: nd, ins, n, cost: nd.cost + c, leg: nd.leg };
  };
  const reached = (s: Sim, l: Leg) => { if (s.done) return true; if (l.sig) return !!s.sig[l.sig] && (l.who === 2 || Math.hypot(s.pl[l.who].cx - l.x, s.pl[l.who].cy - l.y) < l.r + 0.8); const at = (p: number) => s.pl[p].alive && (l.air || s.pl[p].cnt > 0 || s.inOil(s.pl[p].cx, s.pl[p].cy)) && (l.air || l.r > 1.4 || l.r === 1.2 || !!l.sig || Math.hypot(s.pl[p].vx, s.pl[p].vy) < 7) && Math.hypot(s.pl[p].cx - l.x, s.pl[p].cy - l.y) < l.r; return l.who === 2 ? (s.fused ? Math.hypot((s.pl[0].cx + s.pl[1].cx) / 2 - l.x, (s.pl[0].cy + s.pl[1].cy) / 2 - l.y) < l.r + 0.3 : at(0) || at(1)) : at(l.who); };
  const mk = (l: Leg, a: Act, lead: number): Input[] => { const A: Input = { ...noInput(), ...l.hold, ...a }, O: Input = { ...noInput(), ...l.other }; if (l.who === 2 && cur.s.fused) return [{ ...A }, { ...A }]; const o: Input[] = [O, O]; o[lead] = A; o[1 - lead] = { ...O }; return o; };
  const timed = lv.ents.some((e) => ['mover', 'spinner', 'beam', 'chill', 'moth'].includes(e.t));
  const legs = seedLegs ? lv.legs.slice(0, seedLegs) : lv.legs; const fail = (i: number, why: string): Result => { const p = cur.s.pl; return { ...pack(cur, false, i, why), stuckAt: [p[0].cx, p[0].cy] }; };
  const pack = (n: Node, ok: boolean, leg: number, at: string): Result => { const fr: Input[][] = []; for (let k: Node | null = n; k && k.par; k = k.par) for (let i = 0; i < k.n; i++) fr.push(k.ins); fr.reverse(); return { ok, time: fr.length * DT, leg, deaths: n.s.deaths, hurt: n.cost, frames: fr, at, sparks: n.s.pl[0].sparks + n.s.pl[1].sparks - n.s.records, records: n.s.records, ms: Date.now() - t0, legTimes }; };

  // sections solved in an earlier run are replayed, and searched again only if they no longer work
  let from = 0; const marks: Node[] = [];
  for (const c of cache) {
    const l = legs[from]; if (!l || JSON.stringify(l) !== c.leg) break; let nd: Node | null = cur; for (const f of c.frames) { nd = run(nd!, f, 1, l, false); if (!nd) break; } if (!nd) break;
    const act = l.act; if (act === 'fuse' ? !nd.s.fused : act === 'split' ? nd.s.fused : act === 'call' ? !(nd.s.pl[0].alive && nd.s.pl[1].alive) : !reached(nd.s, l)) break; cur = nd; marks.push(cur); legTimes.push(+(c.frames.length * DT).toFixed(1)); from++; if (cur.s.done) break;
  }
  const remember = () => { cache.length = from; let prev = marks[from - 1] ?? null; for (let k = from; k < marks.length; k++) { const fr: Input[][] = []; for (let n: Node | null = marks[k]; n && n !== prev && n.par; n = n.par) for (let i = 0; i < n.n; i++) fr.push(n.ins); fr.reverse(); cache.push({ leg: JSON.stringify(legs[k]), frames: fr }); prev = marks[k]; } };
  for (let li = from; li < legs.length && !cur.s.done; li++) {
    const l = legs[li]; const at0 = cur.s.t;
    // a leg for "both" is led by whoever is closer; the partner is called over as a player would do
    let lead = l.who === 2 ? (cur.s.pl[0].alive ? 0 : 1) : l.who; if (l.who === 2 && !cur.s.fused && cur.s.pl[0].alive && cur.s.pl[1].alive) { const f0 = field(cur.s, l.x, l.y); if (look(f0, lv.w, lv.h, cur.s.pl[1].cx, cur.s.pl[1].cy) < look(f0, lv.w, lv.h, cur.s.pl[0].cx, cur.s.pl[0].cy)) lead = 1; }
    if (l.who !== 2 && !l.other && !cur.s.fused && (li === 0 || legs[li - 1].who === 2)) { // fetch the partner first
      const g = field(cur.s, l.x, l.y), [A, B] = cur.s.pl, back = look(g, lv.w, lv.h, A.cx, A.cy) > look(g, lv.w, lv.h, B.cx, B.cy) ? 0 : 1;
      if (Math.hypot(A.cx - B.cx, A.cy - B.cy) > 6) { const o = [noInput(), noInput()]; o[back] = { ...noInput(), call: true }; for (let k = 0; k < 10 && (k < 2 || !(cur.s.pl[0].alive && cur.s.pl[1].alive)); k++) { const c = run(cur, k < 2 ? o : [noInput(), noInput()], 14, l, false); if (!c) return fail(li, 'died fetching'); cur = c; } }
    }
    leadNow = lead;
    if (!reached(cur.s, l)) {
      const acts = moves(l.hold), f = field(cur.s, l.x, l.y); let ver = 0, fv = f; let front: Node[] = [cur], best: Node | null = null, bestScore = 1e9, stale = 0; const visited = new Map<string, number>(); let pool: { n: Node; sc: number }[] = [];
      const tiles0 = cur.s.tiles.reduce((a, v) => a + (v ? 1 : 0), 0);
      const score = (n: Node) => { const P = n.s.pl[lead]; let d: number; if (!P.alive) d = 500; else if (n.s.fused) d = look(fv, lv.w, lv.h, (n.s.pl[0].cx + n.s.pl[1].cx) / 2, (n.s.pl[0].cy + n.s.pl[1].cy) / 2); else d = look(fv, lv.w, lv.h, P.cx, P.cy); return d + n.cost + (n.s.strand > 0 ? -0.3 : 0); };
      for (let depth = 0; depth < 260; depth++) {
        if (Date.now() - t0 > budgetMs) return fail(li, 'out of time');
        const next: { n: Node; sc: number; key: string }[] = [];
        for (const nd of front) for (const a of acts) {
          const c = run(nd, mk(l, a, lead), HOLD, l, true); if (!c) continue; if (reached(c.s, l)) { best = c; break; }
          const P = c.s.pl[lead], b = c.s.bodies, key = [Math.round(P.cx * 1.6), Math.round(P.cy * 1.6), Math.round(P.vx / 3.5), Math.round(P.vy / 3.5), P.stuck > 0 ? 1 : 0, timed ? Math.floor(c.s.t / 0.6) % 9 : 0, b.length < 9 ? b.filter((q) => q.im > 0).map((q) => Math.round(q.x)).join() : ''].join('|'); next.push({ n: c, sc: score(c), key });
        }
        if (best) break;
        const cnt = next.length ? next[0].n.s.tiles.reduce((a, v) => a + (v ? 1 : 0), 0) : tiles0; if (cnt !== tiles0 && !ver) { ver = 1; fv = field(next[0].n.s, l.x, l.y); }
        next.sort((a, b) => a.sc - b.sc); const seen = new Set<string>(); front = []; const pos = new Map<string, number>();
        for (const c of next) { if (seen.has(c.key)) continue; const v = visited.get(c.key) ?? 0; if (v > (timed ? 8 : 3)) continue; const pk = c.key.split('|').slice(0, 2).join(); if ((pos.get(pk) ?? 0) >= 2) continue; pos.set(pk, (pos.get(pk) ?? 0) + 1); seen.add(c.key); if (front.length < beam) { visited.set(c.key, v + 1); front.push(c.n); } else pool.push({ n: c.n, sc: c.sc }); }
        // keep a few runners-up alive so one bad jump cannot end the search
        pool.sort((a, b) => a.sc - b.sc); if (pool.length > 500) pool.length = 500; const take = front.length < beam / 2 ? beam : 4; for (const q of pool.splice(0, take)) front.push(q.n);
        if (!front.length) return fail(li, 'no moves left'); const bs = next.length ? next[0].sc : 1e9; if (bs < bestScore - 0.3) { bestScore = bs; stale = 0; } else if (++stale > 60) { cur = front[0]; return fail(li, `no progress, closest ${bestScore.toFixed(1)}`); }
      }
      if (!best) return fail(li, 'too long'); cur = best;
    }
    const O: Input = { ...noInput(), ...l.other }, H: Input = { ...noInput(), ...l.hold }; const push = (ins: Input[], n: number) => { const c = run(cur, ins, n, l, false); if (c) cur = c; return !!c; };
    if (l.act === 'wait') { const o: Input[] = [O, O]; if (l.who === 2) o[0] = o[1] = H; else { o[l.who] = H; o[1 - l.who] = O; } if (!push(o, Math.round((l.secs ?? 1) * 60))) return fail(li, 'died waiting'); }
    const other = 1 - lead, call = () => { const o = [{ ...H }, { ...H }]; o[other] = { ...noInput(), call: true }; if (Math.hypot(cur.s.pl[0].cx - cur.s.pl[1].cx, cur.s.pl[0].cy - cur.s.pl[1].cy) > 2.2 || !cur.s.pl[other].alive) { push(o, 24); for (let k = 0; k < 12 && !(cur.s.pl[0].alive && cur.s.pl[1].alive); k++) if (!push([H, H], 12)) return false; } return cur.s.pl[0].alive && cur.s.pl[1].alive; };
    if (l.act === 'call' || l.act === 'fuse') { if (cur.s.fused) { if (l.act === 'fuse') { legTimes.push(cur.s.t - at0); marks.push(cur); remember(); continue; } } else if (!call()) return fail(li, 'partner did not arrive'); }
    if (l.act === 'fuse') { push([noInput(), noInput()], 20); for (let k = 0; k < 6 && !cur.s.fused; k++) { const A = cur.s.pl[0], B = cur.s.pl[1], d = Math.sign(B.cx - A.cx); push([{ ...noInput(), x: d }, { ...noInput(), x: -d }], 8); push([{ ...noInput(), fuse: true }, { ...noInput(), fuse: true }], 3); push([noInput(), noInput()], 3); } if (!cur.s.fused) return fail(li, 'could not fuse'); push([noInput(), noInput()], 28); }
    if (l.act === 'split') { // turn the big ball until the throw points the right way
      const nx = legs[li + 1] ?? l, f = field(cur.s, nx.x, nx.y); let bv = 1e9, bk = 0, bd = 1; const dirs = Math.sign(nx.x - cur.s.pl[0].cx) || 1;
      for (const d of [1, -1]) for (let k = 0; k < 16; k++) { const s = cur.s.clone(); for (let i = 0; i < k * 5; i++) s.step([{ ...noInput(), x: d }, { ...noInput(), x: d }]); s.step([{ ...noInput(), fuse: true }, noInput()]); let v = 1e9; for (let i = 0; i < 75; i++) { s.step([{ ...noInput(), x: dirs, stick: true }, { ...noInput(), x: dirs, stick: true }]); if (i > 20) for (const p of s.pl) if (p.alive && p.cnt > 0) v = Math.min(v, look(f, lv.w, lv.h, p.cx, p.cy)); } if (s.deaths > cur.s.deaths || s.failed) v += 100; if (v < bv) { bv = v; bk = k; bd = d; } }
      if (bk) push([{ ...noInput(), x: bd }, { ...noInput(), x: bd }], bk * 5); push([{ ...noInput(), fuse: true }, noInput()], 1); push([{ ...noInput(), x: dirs, stick: true }, { ...noInput(), x: dirs, stick: true }], 45);
    }
    legTimes.push(+(cur.s.t - at0).toFixed(1)); marks.push(cur); remember(); if (cur.s.done) break;
  }
  if (!cur.s.done && !seedLegs) { // at the goal: wait for the partner
    const g = lv.ents.find((e) => e.t === 'goal')!; const lead = Math.hypot(cur.s.pl[0].cx - g.x, cur.s.pl[0].cy - g.y) < Math.hypot(cur.s.pl[1].cx - g.x, cur.s.pl[1].cy - g.y) ? 0 : 1; const o = [noInput(), noInput()]; if (cur.s.fused) o[0] = { ...noInput() }; else o[1 - lead] = { ...noInput(), call: true };
    for (let k = 0; k < 40 && !cur.s.done; k++) { const go = cur.s.pl.map((P) => { const d = g.x - P.cx; return { ...noInput(), x: Math.abs(d) > 1 ? Math.sign(d) * 0.6 : 0 }; }); if (k < 3 && !cur.s.fused) go[1 - lead] = o[1 - lead]; const c = run(cur, go, 12, legs[legs.length - 1], false); if (!c) return fail(legs.length, 'died at the goal'); cur = c; }
  }
  return pack(cur, seedLegs ? true : cur.s.done, legs.length, cur.s.done ? 'finished' : 'not finished');
}

const LAG = 10, ERR = 0.22;
/** A clumsy player: looks about a second ahead, reacts 0.17 s late, picks a wrong move now and then, restarts at lamps. */
export function clumsy(lv: LevelDef, seed: number, prefix: Input[][] = [], from = 0, to = 99, maxGame = 240, maxMs = 50000) {
  const t0 = Date.now(); let s = new Sim(lv), rng = seed * 7919 + 1; const rnd = () => (rng = (rng * 16807) % 2147483647) / 2147483647; let falls = 0, wrong = false; const per: number[] = []; let lead = 0;
  const step = (i: Input[]) => { s.step(i); if (s.failed) { falls++; s.revive(); } }, idle = (n: number, i = [noInput(), noInput()]) => { for (let k = 0; k < n; k++) step(i); };
  const bring = (o: number) => { const i = [noInput(), noInput()]; i[o] = { ...noInput(), call: true }; for (let k = 0; k < 12 && (k < 2 || !(s.pl[0].alive && s.pl[1].alive)); k++) idle(14, k < 2 ? i : undefined); };
  const doFuse = () => { for (let k = 0; k < 8 && !s.fused; k++) { if (Math.hypot(s.pl[0].cx - s.pl[1].cx, s.pl[0].cy - s.pl[1].cy) > 2.2) bring(1 - lead); const d = Math.sign(s.pl[1].cx - s.pl[0].cx); idle(8, [{ ...noInput(), x: d }, { ...noInput(), x: -d }]); idle(3, [{ ...noInput(), fuse: true }, { ...noInput(), fuse: true }]); idle(5); } idle(25); };
  for (const f of prefix) s.step(f); const born = s.deaths; let big = s.fused; to = Math.min(to, lv.legs.length);
  for (let li = from; li < to && !s.done; li++) {
    const l = lv.legs[li], f = field(s, l.x, l.y), acts = moves(l.hold).filter((_, i) => i < 24), start = s.t; let fv = f, tiles = s.tiles.join('').length; const deaths0 = s.deaths + falls;
    const dist = (z: Sim, p: number) => (z.fused ? look(fv, lv.w, lv.h, (z.pl[0].cx + z.pl[1].cx) / 2, (z.pl[0].cy + z.pl[1].cy) / 2) : look(fv, lv.w, lv.h, z.pl[p].cx, z.pl[p].cy));
    if (s.fused && l.who !== 2) { idle(1, [{ ...noInput(), fuse: true }, noInput()]); idle(40); }
    lead = l.who === 2 ? (dist(s, 0) <= dist(s, 1) && s.pl[0].alive ? 0 : 1) : l.who; if (l.who !== 2 && !l.other && (li === 0 || lv.legs[li - 1].who === 2) && Math.hypot(s.pl[0].cx - s.pl[1].cx, s.pl[0].cy - s.pl[1].cy) > 6) bring(dist(s, 0) > dist(s, 1) ? 0 : 1);
    const hit = (z: Sim) => { if (z.done) return true; const P = z.pl[lead], near = z.fused ? Math.hypot((z.pl[0].cx + z.pl[1].cx) / 2 - l.x, (z.pl[0].cy + z.pl[1].cy) / 2 - l.y) < l.r + 0.3 : P.alive && Math.hypot(P.cx - l.x, P.cy - l.y) < l.r; return l.sig ? !!z.sig[l.sig] && (l.who === 2 || Math.hypot(P.cx - l.x, P.cy - l.y) < l.r + 0.8) : near && (P.cnt > 0 || z.inOil(P.cx, P.cy)); };
    let act: Act = {}; const n0 = s.tiles.reduce((a, v) => a + (v ? 1 : 0), 0);
    const mk = (a: Act, z: Sim): Input[] => { const A: Input = { ...noInput(), ...l.hold, ...a }; if (z.fused) return [{ ...A }, { ...A }]; const o = [noInput(), noInput()]; o[lead] = A; o[1 - lead] = { ...noInput(), ...l.other }; return o; };
    while (!hit(s)) {
      if (s.t > maxGame || Date.now() - t0 > maxMs) return { ok: false, time: s.t - prefix.length * DT, deaths: s.deaths + falls - born, per, leg: li, at: [s.pl[lead].cx, s.pl[lead].cy] };
      if (big && !s.fused && l.who === 2) doFuse(); if (l.who === 2 && !s.fused && !s.pl[lead].alive && s.pl[1 - lead].alive) lead = 1 - lead; if (!s.pl[lead].alive) { idle(10); continue; }
      if (tiles && s.tiles.reduce((a, v) => a + (v ? 1 : 0), 0) !== n0) { fv = field(s, l.x, l.y); tiles = 0; }
      let front = [{ z: s, first: act, sc: 0 }], best = act, bs = 1e9; const lag = s.clone(); for (let k = 0; k < LAG; k++) lag.step(mk(act, lag)); front[0].z = lag;
      for (let d = 0; d < 5; d++) { const nx: typeof front = []; for (const q of front) for (const a of acts) { const z = q.z.clone(), h0 = z.pl[lead].hp, d0 = z.deaths; let won = false; for (let k = 0; k < 14 && !won; k++) { z.step(mk(a, z)); won = hit(z); } const sc = z.failed || (z.deaths > d0 && !z.pl[lead].alive) ? 1e4 : won ? -100 + d : dist(z, lead) + Math.max(0, h0 - z.pl[lead].hp) * 0.08 + q.sc * 0.02 + (z.pl[lead].cnt ? 0 : 0.4); nx.push({ z, first: d ? q.first : a, sc }); } nx.sort((a, b) => a.sc - b.sc); front = []; const sk = new Set<string>(); for (const q of nx) { const P = q.z.pl[lead], k = `${Math.round(P.cx)}|${Math.round(P.cy)}`; if (sk.has(k)) continue; sk.add(k); front.push(q); if (front.length >= 4) break; } if (front[0].sc < bs) { bs = front[0].sc; best = front[0].first; } if (bs < -50) break; }
      const prev = act; wrong = rnd() < ERR; act = wrong || (s.t - start > 12 && rnd() < 0.25) ? acts[Math.floor(rnd() * acts.length)] : best; for (let k = 0; k < 16; k++) { step(mk(k < LAG ? prev : act, s)); if (hit(s)) break; }
    }
    if (l.act === 'fuse') { doFuse(); big = true; } if (l.act === 'call') bring(1 - lead); if (l.act === 'wait') idle(Math.round((l.secs ?? 1) * 60)); 
    if (l.act === 'split') { big = false; const nx = lv.legs[li + 1] ?? l, g = field(s, nx.x, nx.y), dx = Math.sign(nx.x - s.pl[0].cx) || 1; for (let tries = 0; tries < 8; tries++) { if (!s.fused) doFuse(); let bv = 1e9, bk = 0; for (let k = 0; k < 14; k++) { const z = s.clone(); for (let i = 0; i < k * 5; i++) z.step([{ ...noInput(), x: dx }, { ...noInput(), x: dx }]); z.step([{ ...noInput(), fuse: true }, noInput()]); let v = 1e9; for (let i = 0; i < 70; i++) { z.step([{ ...noInput(), x: dx, stick: true }, { ...noInput(), x: dx, stick: true }]); if (i > 20) for (const p of z.pl) if (p.alive && p.cnt > 0) v = Math.min(v, look(g, lv.w, lv.h, p.cx, p.cy)); } if (v < bv) { bv = v; bk = k; } } idle(Math.max(0, bk * 5 + Math.round((rnd() - 0.5) * 8)), [{ ...noInput(), x: dx }, { ...noInput(), x: dx }]); idle(1, [{ ...noInput(), fuse: true }, noInput()]); idle(60, [{ ...noInput(), x: dx, stick: true }, { ...noInput(), x: dx, stick: true }]); if (s.pl.some((p) => p.alive && look(g, lv.w, lv.h, p.cx, p.cy) < bv + 3)) break; } }
    if (l.act === 'fuse') big = true; else if (l.who !== 2) big = false; per.push(s.deaths + falls - deaths0);
  }
  if (!s.done && to === lv.legs.length) for (let k = 0; k < 20 && !s.done; k++) { const g = lv.ents.find((e) => e.t === 'goal')!; if (s.fused) idle(12); else { const far = Math.hypot(s.pl[0].cx - g.x, s.pl[0].cy - g.y) > Math.hypot(s.pl[1].cx - g.x, s.pl[1].cy - g.y) ? 0 : 1; if (k % 5 === 0) bring(far); else idle(12); } }
  return { ok: to < lv.legs.length || s.done, time: s.t - prefix.length * DT, deaths: s.deaths + falls - born, per, leg: lv.legs.length, at: [s.pl[0].cx, s.pl[0].cy] };
}

/** Beats the three smaller bosses with simple rules and human reaction time. */
export function fightSmall(lv: LevelDef, secs = 150, solo?: Solo): Result {
  const t0 = Date.now(), s = new Sim(lv), frames: Input[][] = [], e = s.ents[s.boss], d = e.d as Extract<(typeof e)['d'], { t: 'boss' }>, g = lv.ents.find((q) => q.t === 'goal')!; let hurt = 0, last = 0, seen = 0, rise = 0;
  for (let k = 0; k < secs * 60 && !s.done && !s.failed; k++) {
    const P = s.pl[solo?.active ?? 0], b = s.bodies[e.body], o = noInput(), other = noInput(), dx = b.x - P.cx; if (e.s !== last) { last = e.s; seen = 0; } seen += DT; const st = seen < 0.25 ? -1 : e.s, side = Math.sign(-dx) || 1;
    if (e.dead) for (const [q, i] of [[P, o], [s.pl[1], other]] as const) { i.x = Math.abs(g.x - q.cx) > 1 ? Math.sign(g.x - q.cx) : 0; i.expand = (Math.abs(q.vx) < 1 || s.inOil(q.cx, q.cy)) && Math.floor(s.t * 3) % 2 === 0; }
    else if (d.kind === 'air') {
      // under the oil while it blows, then up from below
      const X = st === 3 ? b.x : Math.max(d.x0, Math.min(d.x1, P.cx)), off = X - P.cx; o.x = Math.abs(off) > 0.5 ? Math.sign(off) : 0;
      if (P.cx < d.x0 - 2) { o.x = 1; o.expand = P.cnt > 0 && Math.abs(P.vx) < 1; } else if (P.cx > d.x1 + 2) { o.x = -1; o.expand = P.cnt > 0 && Math.abs(P.vx) < 1; }
      else if (st === 3 && !e.on && (P.cy < 4.2 || rise > 0) && Math.abs(off) < 1.3) { rise = rise > 0 ? rise - DT : 0.9; o.y = 1; o.expand = !P.inp.expand || rise > 0.2; } else { rise = 0; o.heavy = true; }
    }
    else if (d.kind === 'vac' && e.s < 2) {
      if (st === 1) { o.x = side; o.stick = Math.abs(dx) > 4; } else if (st === 0) { const front = -dx * e.vx > 0, gap = Math.abs(dx) - b.hw, on = gap < 0.6 || (P.cy > b.y + 1.2 && gap < 2); o.x = on ? (P.cx < d.x0 + 3 ? 1 : P.cx > d.x1 - 3 ? -1 : side) : gap > 3.2 ? -side : gap < 1.1 && !front ? side : 0; o.expand = !on && front && gap < 1.65 && P.cnt > 0 && !P.inp.expand; }
    }
    else if (d.kind === 'ice' && st === 3 && !e.on) { if (P.cy > b.y + b.hh + 1.5 || (P.inp.heavy && P.vy < -1)) { o.x = Math.abs(dx) > 0.5 ? Math.sign(dx) : 0; o.heavy = Math.abs(dx) < b.hw + 0.3 && P.vy < 1; } else { o.x = Math.sign(dx); o.expand = (Math.abs(dx) < b.hw + 2.9 || s.ents.some((c) => c.d.t === 'cube' && !c.dead && Math.abs(c.x - P.cx) < 2.4 && c.y < P.cy + 1)) && !(P.inp.expand && P.cnt > 0); } }
    else if (d.kind === 'ice') { o.x = P.cx < d.x0 + 2 ? 1 : P.cx > d.x1 - 1 ? -1 : Math.abs(dx) < 5 ? side : 0; if (st === 1 && Math.abs(dx) < 3.6) o.x = P.cx < 12 ? 1 : P.cx > 28 ? -1 : side; for (const c of s.ents) if (c.d.t === 'cube' && !c.dead && Math.abs(c.x - P.cx) < 2.2 && c.y < P.cy + 1) o.expand = P.cnt > 0; }
    else { if (e.s === 2 && Math.abs(dx) < 5.6 && Math.sign(dx) === -Math.sign(e.vx)) { o.expand = P.cnt > 0 || P.inp.expand; o.x = -e.vx; } }
    const hp = P.hp, f = solo ? solo.step(s, { ...o, swap: false }) : [o, other]; frames.push(f); s.step(f); hurt += Math.max(0, hp - P.hp) / 20;
  }
  return { ok: s.done, time: frames.length * DT, leg: 0, deaths: s.deaths, hurt, frames, at: `boss has ${e.v} hits left, failed ${s.failed}`, sparks: s.pl[0].sparks + s.pl[1].sparks, records: s.records, ms: Date.now() - t0, legTimes: [], stuckAt: [s.pl[0].cx, s.pl[0].cy] };
}

/** Fights Frost with simple rules and human reaction time. */
export function fightBoss(lv: LevelDef, secs = 150, solo?: Solo): Result {
  const t0 = Date.now(), s = new Sim(lv), frames: Input[][] = [], e = s.ents[s.boss], d = e.d as Extract<(typeof e)['d'], { t: 'boss' }>; let hurt = 0, last = 0, seen = 0;
  for (let k = 0; k < secs * 60 && !s.done && !s.failed; k++) {
    const P = s.pl[solo?.active ?? 0], b = s.bodies[e.body], o = noInput(), dx = b.x - P.cx; if (e.s !== last) { last = e.s; seen = 0; } seen += DT; const st = seen < 0.25 ? -1 : e.s; // 0.25 s to notice a change
    const away = P.cx < (d.x0 + d.x1) / 2 ? 1 : -1;
    if (e.dead) o.x = Math.sign(22 - P.cx) * (Math.abs(22 - P.cx) > 1 ? 1 : 0);
    else if (st === 0) { const want = b.x + (e.t > 0.4 ? away * 4.5 : 0); o.x = Math.abs(want - P.cx) > 0.6 ? Math.sign(want - P.cx) : 0; }
    else if (st === 1 || st === 2) { o.x = P.cx < 8 ? 1 : P.cx > 36 ? -1 : -Math.sign(dx) || 1; if (e.s === 2 && b.y - d.floor < 4) o.expand = true; }
    else if (st === 3 && !e.on) { if (P.cy > b.y + 1.5) { o.x = Math.abs(dx) > 0.5 ? Math.sign(dx) : 0; o.heavy = Math.abs(dx) < 1.9 && P.vy < 1; } else { o.x = Math.sign(dx); o.expand = Math.abs(dx) < 4.6 && P.cnt > 0 || !P.inp.expand === false; } }
    else o.x = -Math.sign(dx);
    // it takes both: melt together again after every hit. The partner comes along
    let other = noInput(); const Q = s.pl[1 - (solo?.active ?? 0)]; if (e.dead) { other.x = Math.sign(22 - s.pl[1].cx); }
    else if (s.fused) other = { ...o }; else { const q = P.cx - Q.cx; other.x = Math.abs(q) > 1.6 ? Math.sign(q) : 0; other.expand = o.expand; if (e.s !== 2) o.fuse = other.fuse = k % 40 < 3; } const hp = P.hp; const f = solo ? solo.step(s, { ...o, swap: false }) : [o, other]; frames.push(f); s.step(f); hurt += Math.max(0, hp - P.hp) / 20;
  }
  return { ok: s.done, time: frames.length * DT, leg: 0, deaths: s.deaths, hurt, frames, at: `boss has ${e.v} fuses left, failed ${s.failed}`, sparks: s.pl[0].sparks + s.pl[1].sparks, records: s.records, ms: Date.now() - t0, legTimes: [], stuckAt: [s.pl[0].cx, s.pl[0].cy] };
}

/** Replays recorded inputs in a fresh simulation: the proof that the level can be finished. */
export function verify(lv: LevelDef, frames: Input[][]) { const s = new Sim(lv); for (const f of frames) s.step(f); return s; }
