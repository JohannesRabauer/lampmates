import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DE } from '../src/game/i18n';
import { PIECES, cleanLooks, newAt, nextPiece } from '../src/game/skins';
import { CHAPTERS, ENDING, PROLOGUE } from '../src/game/story';
import { findTips, tipNow } from '../src/game/tips';
import { CAMPAIGN, VERSUS } from '../src/sim/levels';
import { Sim, noInput, type Input } from '../src/sim/sim';

const I = (o: Partial<Input> = {}): Input => ({ ...noInput(), ...o });
const hatch = CAMPAIGN.find((l) => l.id === 'bar3')!, floorGone = (s: Sim) => [35, 37, 39, 41, 43].some((x) => s.tiles[42 * hatch.w + x] === 0);
const run = (s: Sim, n: number, a = I(), b = I()) => { for (let k = 0; k < n; k++) s.step([a, b]); };
const start = (gap = 2) => { const s = new Sim(hatch); s.place(0, 39 - gap / 2, 45); s.place(1, 39 + gap / 2, 45); run(s, 30); return s; };
const fused = () => { const s = start(); run(s, 4, I({ fuse: true }), I({ fuse: true })); run(s, 40); expect(s.fused).toBe(true); return s; };

describe('two people fusing', () => {
  it('need not press at the same time, nor touch', () => {
    for (const late of [2, 30, 90, 200]) for (const gap of [2, 3.4]) { const s = start(gap); run(s, 4, I({ fuse: true })); run(s, late); run(s, 4, I(), I({ fuse: true })); run(s, 60); expect(s.fused, `${late} ticks late, ${gap} apart`).toBe(true); }
  });
  it('stay one ball when one of them presses again right away, and split on a later press', () => {
    const s = start(); run(s, 4, I({ fuse: true })); run(s, 10, I(), I({ fuse: true })); run(s, 6); run(s, 4, I({ fuse: true })); run(s, 300); expect(s.fused).toBe(true);
    run(s, 4, I(), I({ fuse: true })); expect(s.fused).toBe(false);
  });
  it('break the hard floor when only one jumps and only one goes heavy, in any order', () => {
    for (const roll of [0, 8, 16]) for (const who of [0, 1]) for (const wait of [15, 30]) {
      const s = fused(), pick = (o: Partial<Input>, p: number): [Input, Input] => (p ? [I(), I(o)] : [I(o), I()]); run(s, roll, I({ x: 0.4 })); run(s, 30);
      run(s, wait, ...pick({ expand: true }, 1 - who)); run(s, 90, ...pick({ heavy: true }, who)); expect(floorGone(s), `rolled ${roll}, heavy ${who}, after ${wait}`).toBe(true);
    }
  });
  it('one blob alone cannot break it', () => { const s = start(); run(s, 15, I({ expand: true })); run(s, 90, I({ heavy: true })); expect(floorGone(s)).toBe(false); });
  it('get told what to press at the floor, and no longer once it is open', () => {
    const tips = findTips(hatch), s = fused(); expect(tipNow(tips, s)?.text).toContain('{heavy}'); run(s, 15, I({ expand: true })); run(s, 90, I({ heavy: true })); expect(tips.filter((q) => q.open(s)).length).toBe(tips.length - 1);
  });
});

describe('German', () => {
  it('has every text of the game', () => {
    const src = readFileSync('src/game/game.ts', 'utf8') + readFileSync('src/game/tips.ts', 'utf8'), used = new Set<string>();
    for (const l of [...CAMPAIGN, ...VERSUS.map((v) => v.def)]) { used.add(l.name); for (const e of l.ents) if (e.t === 'say') used.add(e.text); }
    for (const v of VERSUS) used.add(v.how); for (const c of CHAPTERS) { used.add(c.title); c.text.forEach((x) => used.add(x)); } for (const x of [...PROLOGUE, ...ENDING, ...PIECES.map((p) => p.name)]) used.add(x);
    for (const m of src.matchAll(/\bt\((?:[^()'"]*\? )?'([^']+)'(?: : '([^']+)')?/g)) { used.add(m[1]); if (m[2]) used.add(m[2]); }
    for (const m of src.matchAll(/text: (?:floor \? )?'([^']+)'(?: : '([^']+)')?/g)) { used.add(m[1]); if (m[2]) used.add(m[2]); }
    expect([...used].filter((x) => !(x in DE))).toEqual([]); expect(used.size).toBeGreaterThan(150);
  });
  it('keeps the placeholders', () => { for (const [k, v] of Object.entries(DE)) expect((v.match(/\{\w+\}/g) ?? []).sort(), k).toEqual((k.match(/\{\w+\}/g) ?? []).sort()); });
});

describe('looks', () => {
  it('come with every finished level', () => { for (let n = 1; n <= CAMPAIGN.length; n++) expect(newAt(n).length, `level ${n}`).toBeGreaterThan(0); });
  it('stay locked until earned, and two blobs never share a special colour', () => {
    expect(nextPiece('h', 0, 0, 0)).toBe(0); expect(nextPiece('h', 0, 1, 0)).toBe(1); expect(nextPiece('c', 0, 2, 1)).toBe(0);
    expect(cleanLooks([{ c: 4, h: 5, e: 3 }, null], 3)).toEqual([{ c: 0, h: 0, e: 0 }, { c: 0, h: 0, e: 0 }]); expect(cleanLooks([{ c: 1, h: 0, e: 0 }, { c: 1, h: 0, e: 0 }], 12)[1].c).toBe(0); expect(cleanLooks('broken', 12)[0].c).toBe(0);
  });
});
