// npm run solo-check [levelId ...]   one player finishes every level alone, with the same buttons and the same self-following partner as in the game
import { spawn } from 'node:child_process'; import { mkdirSync, writeFileSync } from 'node:fs'; import { cpus } from 'node:os'; import { fileURLToPath } from 'node:url';
import { Solo } from '../src/game/solo'; import type { Raw } from '../src/game/input'; import type { LevelDef } from '../src/sim/level'; import { CAMPAIGN } from '../src/sim/levels'; import { DT, Sim, noInput } from '../src/sim/sim';
import { field, fightBoss, fightSmall, look, moves } from './solve';

const R = (o: Partial<Raw> = {}): Raw => ({ ...noInput(), swap: false, ...o });
interface Node { s: Sim; c: Solo; par: Node | null; raw: Raw; n: number; cost: number }

function solo(lv: LevelDef, budget: number) {
  const t0 = Date.now(), w = lv.w, h = lv.h; let cur: Node = { s: new Sim(lv), c: new Solo(), par: null, raw: R(), n: 0, cost: 0 }, swaps = 0, calls = 0; const secs: string[] = [];
  const at = (n: Node) => { const s = n.s, P = s.pl[n.c.active], [A, B] = s.pl; return s.fused ? { cx: (A.cx + B.cx) / 2, cy: (A.cy + B.cy) / 2, cnt: P.cnt, alive: true, P } : { cx: P.cx, cy: P.cy, cnt: P.cnt, alive: P.alive, P }; };
  const run = (nd: Node, raw: Raw, n: number, stop?: (n: Node) => boolean): Node | null => {
    const o: Node = { s: nd.s.clone(), c: nd.c.clone(), par: nd, raw, n, cost: nd.cost }; for (let k = 0; k < n; k++) { const d = o.s.deaths, a = o.s.pl[o.c.active].hp; o.s.step(o.c.step(o.s, raw)); if (o.s.failed || o.s.deaths > d) return null; o.cost += Math.max(0, a - o.s.pl[o.c.active].hp) * 0.05; if (stop?.(o)) { o.n = k + 1; break; } } return o;
  };
  const go = (raw: Raw, n: number, stop?: (n: Node) => boolean) => { const c = run(cur, raw, n, stop); if (c) cur = c; return !!c; };
  const out = (ok: boolean, why: string, leg: number) => { const raws: Raw[] = []; for (let n: Node | null = cur; n?.par; n = n.par) for (let i = 0; i < n.n; i++) raws.push(n.raw); return { ok, why, leg, raws: raws.reverse(), swaps, calls, secs, ms: Date.now() - t0 }; };
  let role = [0, 1]; const legs = lv.legs, timed = lv.ents.some((e) => ['mover', 'spinner', 'beam', 'chill', 'moth'].includes(e.t));
  for (let li = 0; li < legs.length && !cur.s.done; li++) {
    const l = legs[li], was = legs[li - 1], begin = cur.s.t; if (l.who === 1 && l.other?.stick && legs[li + 1]?.who === 1 && legs[li + 1].other?.stick) continue; // the partner is brought over instead of climbing after
    if (l.who !== 2) {
      if (!was || was.who === 2) role = l.who === 0 ? [cur.c.active, 1 - cur.c.active] : [1 - cur.c.active, cur.c.active];
      if (cur.c.active !== role[l.who]) {
        if (l.other?.stick) { calls++; for (let k = 0; k < 40 && !cur.s.strand; k++) if (!go(R({ stick: true, swap: k < 5 }), 6)) return out(false, 'fell while calling', li); if (!cur.s.strand) return out(false, 'no strand', li); if (!go(R({ stick: true }), 20)) return out(false, 'lost the strand', li); }
        if (was?.sig && !l.other?.stick) for (let k = 0; k < 8; k++) { const e = lv.ents.find((q) => q.t === 'plate' && q.sig === was.sig && Math.abs(q.x - was.x) < 2)!, v = (e.x - at(cur).cx) * 0.9 - at(cur).P.vx * 0.25; go(R({ ...was.hold, x: Math.max(-1, Math.min(1, v)) }), 5); } // stop on the plate first
        const p: Partial<Raw> = { ...l.other }; if (!go(R({ ...p, swap: true }), 5) || !go(R({ ...p, stick: !!l.other?.stick }), 3)) return out(false, 'died switching', li); swaps++;
      }
    }
    const hit = (n: Node) => { const s = n.s, q = at(n); if (s.done) return true; const d = Math.hypot(q.cx - l.x, q.cy - l.y); if (l.sig) return !!s.sig[l.sig] && (l.who === 2 || d < l.r + 0.8); return q.alive && d < l.r + 0.3 && (!!l.air || q.cnt > 0 || s.inOil(q.cx, q.cy)); };
    if (!hit(cur)) {
      const f0 = field(cur.s, l.x, l.y), acts = moves(l.hold), tiles0 = cur.s.tiles.reduce((a, v) => a + (v ? 1 : 0), 0); let f = f0, dug = false, front = [cur], best: Node | null = null, top = 1e9, stale = 0, pool: { n: Node; sc: number }[] = []; const visited = new Map<string, number>();
      for (let depth = 0; depth < 260 && !best; depth++) {
        if (Date.now() - t0 > budget) return out(false, 'out of time', li);
        const next: { n: Node; sc: number; key: string; pos: string }[] = [];
        for (const nd of front) { for (const a of acts) {
          const c = run(nd, R({ ...l.hold, ...a }), 12, hit); if (!c) continue; if (hit(c)) { best = c; break; } const q = at(c), P = q.P; if (!q.alive) continue;
          const pos = `${Math.round(q.cx * 1.6)},${Math.round(q.cy * 1.6)}`; next.push({ n: c, pos, sc: look(f, w, h, q.cx, q.cy) + c.cost, key: [pos, Math.round(P.vx / 3.5), Math.round(P.vy / 3.5), P.stuck > 0 ? 1 : 0, timed ? Math.floor(c.s.t / 0.6) % 9 : 0, c.s.bodies.length < 9 ? c.s.bodies.filter((b) => b.im > 0).map((b) => Math.round(b.x)).join() : ''].join('|') });
        } if (best) break; }
        if (best) break;
        const broken = next.find((q) => q.n.s.tiles.reduce((a, v) => a + (v ? 1 : 0), 0) !== tiles0); if (broken && !dug) { dug = true; f = field(broken.n.s, l.x, l.y); }
        next.sort((a, b) => a.sc - b.sc); front = []; const seen = new Set<string>(), per = new Map<string, number>();
        for (const c of next) { if (seen.has(c.key) || (visited.get(c.key) ?? 0) > (timed ? 8 : 3) || (per.get(c.pos) ?? 0) >= 2) continue; seen.add(c.key); per.set(c.pos, (per.get(c.pos) ?? 0) + 1); if (front.length < 14) { visited.set(c.key, (visited.get(c.key) ?? 0) + 1); front.push(c.n); } else pool.push({ n: c.n, sc: c.sc }); }
        pool.sort((a, b) => a.sc - b.sc); if (pool.length > 400) pool.length = 400; for (const q of pool.splice(0, front.length < 7 ? 14 : 4)) front.push(q.n);
        const sc = next[0]?.sc ?? 1e9; if (!front.length) return out(false, 'no moves left', li); if (sc < top - 0.3) { top = sc; stale = 0; } else if (++stale > 110) { cur = front[0]; return out(false, `no progress, closest ${top.toFixed(1)}`, li); }
      }
      if (!best) return out(false, 'too long', li); cur = best;
    }
    if (l.act === 'wait') go(R({ ...l.hold }), Math.round((l.secs ?? 1) * 60));
    if (l.act === 'fuse' && !cur.s.fused) { for (let k = 0; k < 6 && !cur.s.fused; k++) { go(R({ fuse: true }), 4); go(R(), 160, (n) => n.s.fused); } if (!cur.s.fused) return out(false, 'could not fuse', li); go(R(), 60); }
    if (l.act === 'split') {
      const nx = legs[li + 1] ?? l, f = field(cur.s, nx.x, nx.y), dx = Math.sign(nx.x - at(cur).cx) || 1; let bv = 1e9, bn: Node | null = null;
      for (const d of [1, -1]) for (let k = 0; k < 16; k++) { let n: Node | null = k ? run(cur, R({ x: d }), k * 5) : cur; n = n && run(n, R({ fuse: true }), 2); n = n && run(n, R({ x: dx, stick: true }), 80); if (!n) continue; const q = at(n), v = look(f, w, h, q.cx, q.cy) + n.cost + (q.cnt ? 0 : 2); if (v < bv) { bv = v; bn = n; } }
      if (!bn) return out(false, 'split failed', li); cur = bn;
    }
    secs.push((cur.s.t - begin).toFixed(1));
  }
  for (let k = 0; k < 60 && !cur.s.done; k++) { const g = lv.ents.find((e) => e.t === 'goal')!, q = at(cur), d = g.x - q.cx - q.P.vx * 0.35; if (!go(R({ x: Math.abs(d) > 0.8 ? Math.sign(d) * 0.6 : 0 }), 12)) return out(false, 'died at the goal', legs.length); }
  return out(cur.s.done, cur.s.done ? '' : 'partner did not reach the lamp', legs.length);
}

const args = process.argv.slice(2);
if (args[0] === '--one') {
  const lv = CAMPAIGN.find((l) => l.id === args[1])!; mkdirSync('tools/out', { recursive: true });
  if (!lv.legs.length || lv.id === 'roof3') { const r = lv.id === 'roof3' ? fightBoss(lv, 200, new Solo()) : fightSmall(lv, 200, new Solo()); console.log(`${r.ok ? 'OK  ' : 'FAIL'} ${lv.id} ${r.time.toFixed(0)}s  hits taken ${r.hurt.toFixed(1)}  cold ${r.deaths}  ${r.ok ? '' : r.at}`); process.exit(r.ok ? 0 : 1); }
  const r = solo(lv, +(process.env.SECS ?? 100) * 1000), s = new Sim(lv), c = new Solo(); for (const q of r.raws) s.step(c.step(s, q)); // replay from the start as proof
  writeFileSync(`tools/out/${lv.id}.solo.json`, JSON.stringify(r.raws)); const old = lv.legs.filter((l) => l.who === 2 || l.act === 'call').length;
  console.log(`${r.ok && s.done ? 'OK  ' : 'FAIL'} ${lv.id} ${(r.raws.length * DT).toFixed(0)}s  switched ${r.swaps}x, called ${r.calls}x (before: called about ${old}x)  [${(r.ms / 1000).toFixed(0)}s]${r.ok ? (s.done ? '' : '  replay differs') : `  leg ${r.leg} ${JSON.stringify(lv.legs[r.leg])}: ${r.why}, at ${s.pl.map((P) => `${P.cx.toFixed(1)},${P.cy.toFixed(1)}`).join(' / ')} steering ${c.active}`}`); process.exit(r.ok && s.done ? 0 : 1);
}
const q = args.length ? [...args] : CAMPAIGN.map((l) => l.id), me = fileURLToPath(import.meta.url); let bad = 0;
const next = async (): Promise<void> => { const id = q.shift(); if (!id) return; await new Promise<void>((d) => { const p = spawn(process.execPath, ['--import', 'tsx', me, '--one', id], { stdio: 'inherit' }); p.on('exit', (c) => { if (c) bad++; d(); }); }); return next(); };
await Promise.all(Array.from({ length: +(process.env.JOBS ?? Math.max(2, cpus().length - 4)) }, next)); console.log(bad ? `${bad} level(s) not finished alone` : 'every level can be finished alone'); process.exit(bad ? 1 : 0);
