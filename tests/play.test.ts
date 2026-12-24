import { describe, expect, it } from 'vitest';
import { Bot } from '../src/game/bot';
import { Solo } from '../src/game/solo';
import { CAMPAIGN, VERSUS } from '../src/sim/levels';
import { Sim, noInput, type Input } from '../src/sim/sim';
import type { Raw } from '../src/game/input';

const I = (o: Partial<Input> = {}): Input => ({ ...noInput(), ...o }), R = (o: Partial<Raw> = {}): Raw => ({ ...noInput(), swap: false, ...o });
const dist = (s: Sim) => Math.hypot(s.pl[0].cx - s.pl[1].cx, s.pl[0].cy - s.pl[1].cy);

describe('two blobs pushing each other', () => {
  it('never slip into each other or run away', () => {
    let near = 9, fast = 0;
    for (let r = 0; r < 20; r++) {
      let q = r * 7919 + 1; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, s = new Sim(CAMPAIGN[0]), ins = [I(), I()]; s.place(0, 6, 5); s.place(1, 6.4 + rnd(), 5 + rnd());
      for (let k = 0; k < 480; k++) {
        if (k % 15 === 0) for (let p = 0; p < 2; p++) ins[p] = I({ x: Math.sign(s.pl[1 - p].cx - s.pl[p].cx) * (rnd() < 0.8 ? 1 : -1), expand: rnd() < 0.4, heavy: rnd() < 0.3, stick: rnd() < 0.3, slick: rnd() < 0.2 });
        s.step(ins); if (k < 60) continue; near = Math.min(near, dist(s)); fast = Math.max(fast, Math.abs(s.pl[0].vx), Math.abs(s.pl[1].vx));
      }
    }
    expect(near).toBeGreaterThan(1); expect(fast).toBeLessThan(20);
  });
});

describe('solo control', () => {
  const play = (s: Sim, c: Solo, secs: number, r: Raw) => { for (let k = 0; k < secs * 60; k++) s.step(c.step(s, r)); };
  it('a tap swaps, holding calls the partner over', () => {
    const s = new Sim(CAMPAIGN[0]), c = new Solo(); s.place(0, 9, 4); s.place(1, 6, 4); play(s, c, 0.1, R({ swap: true })); play(s, c, 0.1, R()); expect(c.active).toBe(1); expect(s.pl.every((p) => p.alive)).toBe(true);
    play(s, c, 0.8, R({ swap: true })); play(s, c, 2, R()); expect(c.active).toBe(1); expect(dist(s)).toBeLessThan(4);
  });
  const go = (s: Sim, c: Solo, secs: number, r: Raw, watch: () => void) => { for (let k = 0; k < secs * 60; k++) { s.step(c.step(s, r)); watch(); } };
  it('the partner comes along by itself, over ground and over a pit', () => {
    const s = new Sim(CAMPAIGN[0]), c = new Solo(); play(s, c, 2, R({ x: 1 })); play(s, c, 1.5, R()); expect(c.active).toBe(0); expect(s.pl[0].cx).toBeGreaterThan(12); expect(dist(s)).toBeLessThan(4);
    s.place(0, 30, 7); play(s, c, 3, R()); expect(s.pl[1].alive).toBe(true); expect(dist(s)).toBeLessThan(4); // the pit is at 26 to 29
  });
  it('the partner does not stand in the way', () => {
    const s = new Sim(CAMPAIGN[0]), c = new Solo(); s.place(0, 5, 4); s.place(1, 7, 4); let t = 0; go(s, c, 3, R({ x: 1 }), () => { if (s.pl[0].cx < 14) t++; }); expect(t / 60).toBeLessThan(1.8);
  });
  it('the partner cannot be hurt, the one you steer can', () => {
    const s = new Sim(CAMPAIGN[0]), c = new Solo(); play(s, c, 0.2, R()); s.pl[1].hp = 50; s.hurt(1, 20, 0, 1); expect(s.pl[1].hp).toBe(50); s.hurt(0, 20, 0, 1); expect(s.pl[0].hp).toBe(85); play(s, c, 2, R()); expect(s.pl[1].hp).toBeGreaterThan(55);
  });
  it('going cold, you carry on as the other one', () => {
    const s = new Sim(CAMPAIGN[0]), c = new Solo(); play(s, c, 0.5, R()); s.kill(0); play(s, c, 0.1, R()); expect(c.active).toBe(1); play(s, c, 4, R()); expect(s.failed).toBe(false); expect(s.pl[0].alive).toBe(true);
  });
  it('whoever is left on a plate stays there until another plate takes over', () => {
    const lv = CAMPAIGN.find((l) => l.id === 'bar2')!, s = new Sim(lv), c = new Solo(); s.place(0, 9, 4); s.place(1, 11.5, 4); play(s, c, 0.5, R()); play(s, c, 0.1, R({ swap: true })); play(s, c, 0.1, R()); expect(c.active).toBe(1);
    go(s, c, 1.05, R({ x: 1 }), () => {}); expect(Math.abs(s.pl[0].cx - 9)).toBeLessThan(1.5); expect(s.sig.a).toBe(true); s.place(1, 20, 4); play(s, c, 3, R()); expect(dist(s)).toBeLessThan(4);
  });
  it('the parked blob keeps holding on', () => {
    const s = new Sim(CAMPAIGN[0]), c = new Solo(); play(s, c, 0.5, R({ stick: true, swap: false })); play(s, c, 0.1, R({ stick: true, swap: true })); play(s, c, 0.3, R()); expect(c.active).toBe(1); expect(s.pl[0].inp.stick).toBe(true);
  });
  it('one button fuses, even from far away, and splits again', () => {
    const s = new Sim(CAMPAIGN[0]), c = new Solo(); s.place(0, 9, 4); s.place(1, 6, 4); play(s, c, 1.2, R({ x: 1 })); play(s, c, 0.1, R({ fuse: true })); play(s, c, 2.5, R()); expect(s.fused).toBe(true);
    play(s, c, 0.1, R({ fuse: true })); play(s, c, 0.5, R()); expect(s.fused).toBe(false);
  });
});

describe('versus', () => {
  for (const { def } of VERSUS) it(`${def.name} reaches a winner`, () => {
    const s = new Sim(def), a = new Bot(0), b = new Bot(1); s.rng = 4242; let k = 0; for (; k < 60 * 400 && !s.done; k++) s.step([a.think(s), b.think(s)]);
    expect(s.done).toBe(true); expect(Math.floor(s.score[0])).not.toBe(Math.floor(s.score[1]));
  }, 60000);
});

describe('levels', () => {
  for (const lv of CAMPAIGN) it(`${lv.name} is well formed`, () => {
    expect(lv.ents.filter((e) => e.t === 'goal').length).toBe(1); expect(lv.ents.filter((e) => e.t === 'record').length).toBe(3); expect(lv.ents.some((e) => e.t === 'lamp')).toBe(true);
    const s = new Sim(lv); for (let k = 0; k < 90; k++) s.step([I(), I()]); expect(s.failed).toBe(false); expect(s.pl.every((p) => p.alive && p.hp === 100)).toBe(true);
    for (const e of lv.ents) if (e.t === 'record' || e.t === 'spark') { const m = lv.tiles[Math.floor(e.y) * lv.w + Math.floor(e.x)]; expect(m, `${e.t} at ${e.x},${e.y}`).toBe(0); }
  });
});
