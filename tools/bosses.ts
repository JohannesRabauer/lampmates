// Is each boss harder than the one before? Every boss is fought several times from different starts, alone and for two.
// npx tsx tools/bosses.ts [ids]                          simple rules and human reaction time, takes seconds
// MODE=alone (or two) CLUMSY=1 npx tsx tools/bosses.ts   a clumsy player: looks about a second ahead, reacts 0.17 s late and picks a random move about one time in five. About a minute
import { spawn } from 'node:child_process'; import { cpus } from 'node:os'; import { fileURLToPath } from 'node:url';
import { Solo } from '../src/game/solo'; import { CAMPAIGN } from '../src/sim/levels'; import { bossOf } from '../src/sim/level'; import { fightBoss, fightSmall } from './solve'; import { Sim, noInput, type Input } from '../src/sim/sim';
const LAG = 10, ERR = 0.2, STEP = 14, MAX = 120, WALL = 50000, ACTS: Partial<Input>[] = [-1, 0, 1].flatMap((x): Partial<Input>[] => [{ x }, { x, expand: true }, { x, heavy: true }, { x, stick: true }]).concat([{ fuse: true }, { y: 1, expand: true }]);

function fight(id: string, solo: boolean, seed: number) {
  const lv = CAMPAIGN.find((l) => l.id === id)!, B = bossOf(lv.ents.find((e) => e.t === 'boss')!), goal = lv.ents.find((e) => e.t === 'goal')!; let s = new Sim(lv), c: Solo[] = solo ? [new Solo()] : [], rng = seed * 7919 + 1, tries = 1, hot = 0; const t0 = Date.now();
  const rnd = () => (rng = (rng * 16807) % 2147483647) / 2147483647, full = (a: Partial<Input>): Input => ({ ...noInput(), ...a });
  // for two, both players think for themselves and take the other one's last move as given
  const step = (z: Sim, k: Solo[], a: Partial<Input>[]) => z.step(k.length ? k[0].step(z, { ...full(a[0]), swap: false }) : [full(a[0]), full(a[1])]);
  const me = (k: Solo[], p: number) => (k.length ? k[0].active : p);
  const worth = (z: Sim, k: Solo[], p: number) => {
    const P = z.pl[me(k, p)], e = z.ents[z.boss], b = z.bodies[e.body]; if (z.done) return -1e4; if (!P.alive) return 500; let v = -P.hp * 0.5 + e.v * 400; const dx = Math.abs(P.cx - b.x);
    if (e.dead) return v + Math.abs(P.cx - goal.x) - 1000; const kind = e.d.t === 'boss' ? e.d.kind : undefined, Q = z.pl[1 - me(k, p)], gap = dx - B.hw;
    if (kind === 'air') return v + (e.s === 3 && !e.on ? dx * 1.5 + (P.vy > 3 && dx < 2 ? -Math.min(P.cy, 10) * 2 : P.cy * 0.8) : Math.max(0, P.cy - 5) + Math.abs(dx - 2) * 0.3 + (P.cx < 10 || P.cx > 34 ? Math.abs(P.cx - 22) : 0));
    if (kind === 'vac' && e.s === 0) return v + ((P.cx - b.x) * e.vx > 0 ? Math.abs(gap - 1.9) * 1.5 : 8) + (P.cy > b.y + 1.6 ? 2 : 0);
    if (!kind && !z.fused) v += Math.hypot(P.cx - Q.cx, P.cy - Q.cy) * 2 + 25; if (e.s === 3 && !e.on) v += dx * 2 + Math.max(0, b.y + B.hh + 2 - P.cy) * 1.5; else v += Math.abs(dx - 5) + (P.cx < 5 || P.cx > lv.w - 5 ? 2 : 0); return v;
  };
  const act: Partial<Input>[] = [{}, {}], next: Partial<Input>[] = [{}, {}];
  while (!s.done && s.t < MAX && Date.now() - t0 < WALL) {
    for (let p = 0; p < (solo ? 1 : 2); p++) {
      let z0 = s.clone(), k0 = c.map((q) => q.clone()); for (let k = 0; k < LAG; k++) step(z0, k0, act); let front = [{ z: z0, k: k0, first: act[p] }], best = act[p], bs = 1e9;
      for (let d = 0; d < 4; d++) { const nx: ((typeof front)[0] & { v: number })[] = []; for (const q of front) for (const a of ACTS) { const z = q.z.clone(), k = q.k.map((o) => o.clone()), ins = [...act]; ins[p] = a; for (let i = 0; i < STEP; i++) step(z, k, ins); nx.push({ z, k, first: d ? q.first : a, v: worth(z, k, p) }); } nx.sort((a, b) => a.v - b.v); front = nx.slice(0, 2); if (nx[0].v <= bs) { bs = nx[0].v; best = nx[0].first; } }
      next[p] = rnd() < ERR ? ACTS[Math.floor(rnd() * ACTS.length)] : best;
    }
    for (let k = 0; k < STEP && !s.done; k++) { if (k === LAG) for (const p of [0, 1]) act[p] = next[p]; const hp = s.pl.map((P) => P.hp), al = s.pl.map((P) => P.alive), cold = s.deaths; step(s, c, act); s.pl.forEach((P, p) => { if (al[p]) hot += s.deaths > cold && !P.alive && P.hp === 60 ? hp[p] : P.alive ? Math.max(0, hp[p] - P.hp) : 0; }); if (s.failed) { tries++; s.revive(); c[0]?.reset(); } }
  }
  const hits = B.hits - s.ents[s.boss].v; return { ok: s.done, time: s.t, hits, need: B.hits, lost: hot / 100, cold: s.deaths, tries };
}
const a = process.argv.slice(2), N = +(process.env.N ?? 4);
if (a[0] === '--one') { console.log(JSON.stringify(fight(a[1], a[2] === 'alone', +a[3]))); process.exit(); }
const modes = process.env.MODE ? [process.env.MODE] : ['alone', 'two'], ids = a.length ? a : ['bar4', 'cel4', 'dis4', 'roof3'], jobs = ids.flatMap((i) => modes.flatMap((m) => Array.from({ length: N }, (_, k) => [i, m, String(k + 1)]))).sort((x, y) => (x[1] < y[1] ? 1 : -1)), out: Record<string, ReturnType<typeof fight>[]> = {}, file = fileURLToPath(import.meta.url);
if (!process.env.CLUMSY) {
  for (const id of ids) for (const m of modes) {
    const lv = CAMPAIGN.find((l) => l.id === id)!, r = Array.from({ length: 10 }, (_, k) => { const at = { ...lv, spawn: (id === 'roof3' ? [[6 + k * 0.22, 5], [9 + k * 0.3, 5]] : id === 'cel4' ? [[3.4 + k * 0.1, 9], [5.6 + k * 0.2, 9]] : [[3 + k * 0.22, 7], [3.2 + k * 0.1, 9]]) as [number, number][] }, c = m === 'alone' ? new Solo() : undefined; return id === 'roof3' ? fightBoss(at, 200, c) : fightSmall(at, 200, c); }), av = (f: (q: (typeof r)[0]) => number) => (r.reduce((x, q) => x + f(q), 0) / r.length).toFixed(1);
    console.log(`${id.padEnd(6)} ${m.padEnd(6)} won ${r.filter((q) => q.ok).length}/10  ${av((q) => q.time)}s  hits taken ${av((q) => q.hurt)}  went cold ${av((q) => q.deaths)}`);
  }
  process.exit();
}
const go = async (): Promise<void> => { const j = jobs.shift(); if (!j) return; await new Promise<void>((d) => { const p = spawn(process.execPath, ['--import', 'tsx', file, '--one', ...j]); let b = ''; p.stdout.on('data', (x) => (b += x)); p.on('exit', () => { (out[`${j[0]} ${j[1]}`] ??= []).push(JSON.parse(b)); d(); }); }); return go(); };
await Promise.all(Array.from({ length: +(process.env.JOBS ?? Math.max(2, cpus().length - 4)) }, go));
const sum = (r: number[]) => r.reduce((x, y) => x + y, 0);
// a slow computer may stop a fight early, so everything is counted per fight from the hits that were landed
for (const i of ids) for (const m of modes) { const r = out[`${i} ${m}`], f = sum(r.map((q) => q.hits)) / r[0].need, per = (k: 'time' | 'lost' | 'cold') => (sum(r.map((q) => q[k])) / f).toFixed(1); console.log(`${i.padEnd(6)} ${m.padEnd(6)} won ${r.filter((q) => q.ok).length}/${r.length}  per won fight: ${per('time')}s, ${per('lost')} full heat bars lost, went cold ${per('cold')}x, back to the lamp ${(sum(r.map((q) => q.tries - 1)) / f).toFixed(1)}x   [${r.map((q) => `${q.time.toFixed(0)}s/${q.hits}/${q.lost.toFixed(1)}`).join(' ')}]`); }
