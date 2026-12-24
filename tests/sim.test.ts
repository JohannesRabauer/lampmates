import { describe, expect, it } from 'vitest';
import { Builder, T, type EntDef } from '../src/sim/level';
import { DT, N, Sim, TARGET_AREA, noInput, type Input } from '../src/sim/sim';

const I = (o: Partial<Input> = {}): Input => ({ ...noInput(), ...o });
function room(f?: (b: Builder) => void, spawn: [number, number][] = [[6, 4], [10, 4]]) {
  const b = new Builder(40, 22); b.run(40); b.rect(0, 0, 1, 22); b.rect(39, 0, 1, 22); b.rect(0, 21, 40, 1); f?.(b); b.spawn = spawn;
  return new Sim(b.build('t', 't', 0, 60));
}
const run = (s: Sim, secs: number, f: (t: number) => [Input, Input] = () => [I(), I()]) => { let top = -99; for (let t = 0; t < secs; t += DT) { s.step(f(t)); top = Math.max(top, s.pl[0].cy); } return top; };
const jumpHeight = (o: Partial<Input> = {}) => { const s = room(); run(s, 1); const y = s.pl[0].cy; return run(s, 1, (t) => [I({ expand: t < 0.6, ...o }), I()]) - y; };

describe('blob', () => {
  it('rests on the floor and keeps its volume', () => {
    const s = room(); run(s, 2);
    expect(s.pl[0].cy).toBeGreaterThan(3.55); expect(s.pl[0].cy).toBeLessThan(3.95);
    expect(s.area(s.blobs[0]) / TARGET_AREA).toBeGreaterThan(0.8); expect(Math.abs(s.pl[0].vx) + Math.abs(s.pl[0].vy)).toBeLessThan(0.2);
  });
  it('rolls at a good pace and stops', () => {
    const s = room(); run(s, 1); const x = s.pl[0].cx; run(s, 1, () => [I({ x: -1 }), I()]); expect(x - s.pl[0].cx).toBeGreaterThan(3);
    run(s, 1.5); expect(Math.abs(s.pl[0].vx)).toBeLessThan(0.3);
  });
  it('jumps about two tiles, and higher when bouncing on time', () => {
    const j = jumpHeight(); expect(j).toBeGreaterThan(1.9); expect(j).toBeLessThan(3.2);
    const s = room(); run(s, 1); const y = s.pl[0].cy; let was = 0, top = 0, press = 0;
    for (let t = 0; t < 4; t += DT) { const P = s.pl[0]; if (P.cnt > 0 && was > 0.1) press = 0.5; was = P.air; if (t < 0.02) press = 0.5; press -= DT; s.step([I({ expand: press > 0 }), I()]); top = Math.max(top, P.cy); }
    expect(top - y).toBeGreaterThan(j + 1);
  });
  it('climbs a wall and crosses a ceiling only while sticky', () => {
    const s = room((b) => b.rect(0, 12, 20, 1)); run(s, 1);
    run(s, 4, () => [I({ x: -1, stick: true }), I()]); expect(s.pl[0].cy).toBeGreaterThan(8);
    run(s, 1.5, () => [I({ y: 1, stick: true }), I()]); const x = s.pl[0].cx; run(s, 2, () => [I({ x: 1, stick: true }), I()]);
    expect(s.pl[0].cx).toBeGreaterThan(x + 3); expect(s.pl[0].cy).toBeGreaterThan(10);
    run(s, 1.5); expect(s.pl[0].cy).toBeLessThan(5);
  });
  it('cannot climb glass', () => {
    const s = room((b) => b.rect(0, 3, 1, 18, T.GLASS)); run(s, 1); run(s, 3, () => [I({ x: -1, stick: true }), I()]); expect(s.pl[0].cy).toBeLessThan(4.6);
  });
  it('never leaves the world under rough random input', () => {
    const s = room((b) => { b.rect(14, 3, 2, 3); b.rect(20, 7, 6, 1); b.set(28, 3, T.UP); b.rect(29, 3, 3, 1); b.add({ t: 'crate', x: 24, y: 4.2, w: 2, h: 2 }, { t: 'spinner', x: 33, y: 8, w: 5, h: 0.6, speed: 2 }); });
    let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647; let ins: [Input, Input] = [I(), I()];
    for (let f = 0; f < 60 * 60; f++) {
      if (f % 9 === 0) ins = [0, 1].map(() => I({ x: Math.sign(rnd() - 0.5), y: Math.sign(rnd() - 0.5), expand: rnd() < 0.4, stick: rnd() < 0.4, heavy: rnd() < 0.3, slick: rnd() < 0.2, fuse: rnd() < 0.15 })) as [Input, Input];
      s.step(ins);
      for (const P of s.pl) { expect(P.cx).toBeGreaterThan(1); expect(P.cx).toBeLessThan(39); expect(P.cy).toBeGreaterThan(3); expect(P.cy).toBeLessThan(21); }
    }
    expect(s.deaths).toBe(0);
  }, 60000);
});

describe('together', () => {
  const near = () => room(undefined, [[8, 4], [9.8, 4]]);
  it('fuses into one body and splits again', () => {
    const s = near(); run(s, 0.6); run(s, 0.3, () => [I({ x: 1 }), I({ x: -1 })]); s.step([I({ fuse: true }), I({ fuse: true })]); expect(s.fused).toBe(true); run(s, 1);
    expect(s.area(s.blobs[0]) / TARGET_AREA).toBeGreaterThan(1.6); const top = run(s, 1.2, (t) => [I({ fuse: t < 0.05 }), I()]); expect(s.fused).toBe(false); expect(s.blobs.length).toBe(2); expect(top).toBeLessThan(15); run(s, 1);
    for (const b of s.blobs) expect(s.area(b) / TARGET_AREA).toBeGreaterThan(0.8);
  });
  it('carries a partner on a strand from the ceiling', () => {
    const s = room((b) => b.rect(0, 11, 20, 1), [[8, 10.1], [8, 8.4]]); const both = (): [Input, Input] => [I({ stick: true }), I({ stick: true })];
    run(s, 0.5, both); expect(s.strand).toBeGreaterThan(0); run(s, 3, () => [I({ stick: true }), I({ stick: true, y: -1 })]);
    expect(s.pl[0].cy).toBeGreaterThan(9.5); expect(s.pl[1].cy).toBeGreaterThan(3.5); expect(s.pl[0].cy - s.pl[1].cy).toBeGreaterThan(4); run(s, 1, () => [I({ stick: true }), I()]); expect(s.strand).toBe(0);
  });
  it('brings a lost partner back', () => {
    const s = near(); run(s, 0.5); s.pl[1].hp = 0; run(s, 0.1); expect(s.pl[1].alive).toBe(false); run(s, 3); expect(s.pl[1].alive).toBe(true); expect(s.failed).toBe(false);
  });
  it('is deterministic and clones exactly', () => {
    const s = near(); run(s, 1, () => [I({ x: 1, expand: true }), I({ x: -1 })]); const c = s.clone(); const go = (z: Sim) => run(z, 2, (t) => [I({ x: 1, expand: t % 0.8 < 0.3 }), I({ x: -1, stick: true })]); go(s); go(c);
    expect(Array.from(c.x)).toEqual(Array.from(s.x)); expect(c.x.length).toBe(2 * N);
  });
});

describe('world', () => {
  it('heavy breaks crumbling floor, only a fused heavy ball breaks a slab', () => {
    const mk = (m: number) => room((b) => { b.rect(4, 8, 12, 1, m); }, [[8, 15], [9.8, 15]]);
    const a = mk(T.CRUMBLE); run(a, 2, () => [I({ heavy: true }), I()]); expect(a.pl[0].cy).toBeLessThan(6);
    const b = mk(T.SLAB); run(b, 2, () => [I({ heavy: true }), I({ heavy: true })]); expect(b.pl[0].cy).toBeGreaterThan(8);
    const c = mk(T.SLAB); c.step([I({ fuse: true }), I({ fuse: true })]); expect(c.fused).toBe(true); run(c, 2, () => [I({ heavy: true }), I({ heavy: true })]); expect(c.pl[0].cy).toBeLessThan(6);
  });
  it('plates open doors and heavy plates need weight', () => {
    const ents: EntDef[] = [{ t: 'plate', x: 6, y: 3, w: 2, need: 28, sig: 'a' }, { t: 'door', x: 20, y: 5, w: 1, h: 4, dx: 0, dy: 4, sig: ['a'] }];
    const s = room((b) => b.add(...ents)); run(s, 1.5); expect(!!s.sig.a).toBe(false); run(s, 1, () => [I({ heavy: true }), I()]); expect(s.sig.a).toBe(true); expect(s.bodies[0].y).toBeGreaterThan(8);
  });
  it('crates settle and can be pushed', () => {
    const s = room((b) => b.add({ t: 'crate', x: 9, y: 5, w: 2, h: 2 }), [[6, 4], [30, 4]]); run(s, 1.5); const b = s.bodies[0]; expect(Math.abs(b.y - 4)).toBeLessThan(0.15); const x = b.x; run(s, 1.5, () => [I({ x: 1 }), I()]); expect(b.x).toBeGreaterThan(x + 1);
  });
});
