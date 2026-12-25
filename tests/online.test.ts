import { describe, expect, it } from 'vitest';
import { cleanCode, newCode } from '../src/net/link';
import { Online, type Msg, type Wire } from '../src/net/online';
import { CAMPAIGN, VERSUS } from '../src/sim/levels';
import { Sim, noInput, type Input } from '../src/sim/sim';
import { pack, unpack } from '../src/sim/state';

const I = (o: Partial<Input> = {}): Input => ({ ...noInput(), ...o });
const dice = (seed: number) => { let q = seed * 7919 + 1; return () => (q = (q * 16807) % 2147483647) / 2147483647; };
/** A player who presses all kinds of things. */
const wild = (rnd: () => number) => { let i = I(), k = 0; return () => { if (k++ % 14 === 0) i = I({ x: Math.sign(rnd() - 0.35), expand: rnd() < 0.4, heavy: rnd() < 0.25, stick: rnd() < 0.3, slick: rnd() < 0.15, fuse: rnd() < 0.12 }); return i; }; };

describe('the state of a game as numbers', () => {
  it('goes over completely: both games go on in exactly the same way, in every level and arena', () => {
    for (const lv of [...CAMPAIGN, ...VERSUS.map((v) => v.def)]) {
      const a = new Sim(lv), b = new Sim(lv), base = new Sim(lv), p = wild(dice(3)), q = wild(dice(8)); for (let k = 0; k < 400; k++) { a.step([p(), q()]); if (a.failed) a.revive(); }
      const d = pack(a, base); unpack(b, base, d); expect(pack(b, base), lv.id).toEqual(d);
      for (let k = 0; k < 120; k++) { const i = [p(), q()]; a.step(i); b.step(i); } expect(Array.from(b.x), lv.id).toEqual(Array.from(a.x)); expect(b.pl.map((P) => P.hp)).toEqual(a.pl.map((P) => P.hp));
    }
  });
  it('is small', () => { const s = new Sim(CAMPAIGN[4]); for (let k = 0; k < 60; k++) s.step([I({ x: 1 }), I()]); expect(pack(s, new Sim(s.lv)).length * 8).toBeLessThan(9000); });
});

/** Two games with a line that is slow, loses things and mixes up the order. */
function pair(rnd: () => number, late: number, loss: number) {
  let now = 0; const post: { at: number; go: () => void }[] = [], blank = () => ({ onTell: (_: Msg) => {}, onFast: (_: Float64Array) => {}, onGone: () => {}, close: () => {}, quiet: () => 0 });
  const A: Wire = { ...blank(), tell: (m) => post.push({ at: now + late, go: () => B.onTell(m) }), fast: (d) => { if (rnd() > loss) post.push({ at: now + late * (0.5 + rnd()), go: () => B.onFast(d) }); } };
  const B: Wire = { ...blank(), tell: (m) => post.push({ at: now + late, go: () => A.onTell(m) }), fast: (d) => { if (rnd() > loss) post.push({ at: now + late * (0.5 + rnd()), go: () => A.onFast(d) }); } };
  return { A, B, tick: () => { now++; for (const p of post.filter((q) => q.at <= now)) { post.splice(post.indexOf(p), 1); p.go(); } } };
}
describe('two devices', () => {
  it('see the same game, also when the line is bad', () => {
    for (const id of ['bar2', 'cel1', 'roof3']) {
      const lv = CAMPAIGN.find((l) => l.id === id)!, rnd = dice(5), w = pair(rnd, 3, 0.1), host = new Online(w.A, true), guest = new Online(w.B, false), a = new Sim(lv), b = new Sim(lv), p = wild(dice(2)), q = wild(dice(9)); host.begin(lv, 1); guest.begin(lv, 1); let off = 0, n = 0;
      for (let k = 0; k < 1500; k++) { const quiet = k > 1400; a.step([quiet ? I() : p(), host.take()]); if (a.failed) a.revive(); host.share(a, k / 60); guest.play(b, quiet ? I() : q()); w.tick(); if (k > 60 && a.pl[1].alive && b.pl[1].alive) { off += Math.hypot(a.pl[1].cx - b.pl[1].cx, a.pl[1].cy - b.pl[1].cy); n++; } }
      expect(off / n, id).toBeLessThan(1); for (const k of [0, 1]) if (a.pl[k].alive) expect(Math.hypot(a.pl[k].cx - b.pl[k].cx, a.pl[k].cy - b.pl[k].cy), id).toBeLessThan(0.6);
    }
  });
  it('a short tap of the guest is never lost', () => {
    const lv = CAMPAIGN[0], w = pair(dice(4), 6, 0.3), host = new Online(w.A, true), guest = new Online(w.B, false), b = new Sim(lv); host.begin(lv, 1); guest.begin(lv, 1); let taps = 0, was = false;
    for (let k = 0; k < 2000; k++) { guest.play(b, I({ expand: k % 40 === 0 && k < 1900 })); if (k % 200 === 0) guest.play(b, I()); /* a clock that runs faster */ const i = host.take(); if (i.expand && !was) taps++; was = i.expand; w.tick(); } expect(taps).toBe(48);
  });
  it('ignores what belongs to the level before', () => { const lv = CAMPAIGN[0], w = pair(dice(1), 1, 0), h = new Online(w.A, true), g = new Online(w.B, false), b = new Sim(lv); h.begin(lv, 2); g.begin(lv, 1); g.play(b, I({ x: 1 })); w.tick(); w.tick(); expect(h.take().x).toBe(0); });
  it('codes have five characters that nobody mixes up', () => { for (let k = 0; k < 50; k++) expect(newCode()).toMatch(/^[A-HJKMNP-Z2-9]{5}$/); expect(cleanCode(' ab-c 23x')).toBe('ABC23'); });
});
