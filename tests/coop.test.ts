import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DE, LANGS, browserLang } from '../src/game/i18n';
import es from '../src/game/lang/es'; import zh from '../src/game/lang/zh'; import ru from '../src/game/lang/ru'; import ar from '../src/game/lang/ar';
import { IDS, fromCode, mergeSave, newSave, toCode } from '../src/game/save';
import { drift } from '../src/game/drift';
import { PIECES, REWARDS, SLOTS, addRecords, cleanLooks, moveUnlocked, moveUnlocked2, newAt, nextPiece } from '../src/game/skins';
import { SCENES } from '../src/game/scenes';
import { CHAPTERS, ENDING, PICTURES, PROLOGUE } from '../src/game/story';
import { findTips, tipNow } from '../src/game/tips';
import { CAMPAIGN, TITLE, VERSUS } from '../src/sim/levels';
import { bossOf } from '../src/sim/level';
import { Sim, noInput, type Input } from '../src/sim/sim';
import { Solo } from '../src/game/solo';
import { fightSmall } from '../tools/solve';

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

describe('languages', () => {
  it('German has every text of the game', () => {
    const src = readFileSync('src/game/game.ts', 'utf8') + readFileSync('src/game/tips.ts', 'utf8'), used = new Set<string>();
    for (const l of [...CAMPAIGN, ...VERSUS.map((v) => v.def)]) { used.add(l.name); for (const e of l.ents) if (e.t === 'say') used.add(e.text); }
    for (const v of VERSUS) used.add(v.how); for (const c of CHAPTERS) { used.add(c.title); c.text.forEach((x) => used.add(x.text)); } for (const x of [...PROLOGUE, ...ENDING].map((b) => b.text)) used.add(x); for (const x of [...PIECES, ...PICTURES]) used.add(x.name); for (const x of SLOTS) used.add(x[1]);
    for (const m of src.matchAll(/\bt\((?:[^()'"]*\? )?'([^']+)'(?: : '([^']+)')?/g)) { used.add(m[1]); if (m[2]) used.add(m[2]); }
    for (const m of src.matchAll(/text: (?:floor \? )?'([^']+)'(?: : '([^']+)')?/g)) { used.add(m[1]); if (m[2]) used.add(m[2]); }
    expect([...used].filter((x) => !(x in DE))).toEqual([]); expect(used.size).toBeGreaterThan(150);
  });
  it('the others have the same texts as German', () => { for (const [n, d] of Object.entries({ es, zh, ru, ar })) { expect(Object.keys(DE).filter((k) => !d[k]), n).toEqual([]); expect(Object.keys(d).filter((k) => !(k in DE)), n).toEqual([]); } });
  it('start with what the browser asks for', () => { expect(browserLang(['de-AT', 'en'])).toBe('de'); expect(browserLang(['fr-FR', 'es-MX'])).toBe('es'); expect(browserLang(['zh-CN'])).toBe('zh'); expect(browserLang(['fr'])).toBe('en'); expect(browserLang([])).toBe('en'); expect(LANGS.length).toBe(6); });
  it('keep the placeholders', () => { for (const [k, v] of [DE, es, zh, ru, ar].flatMap((d) => Object.entries(d))) expect((v.match(/\{\w+\}/g) ?? []).sort(), k).toEqual((k.match(/\{\w+\}/g) ?? []).sort()); });
});

describe('looks', () => {
  it('come with every finished level', () => { for (let n = 1; n <= CAMPAIGN.length; n++) expect(newAt(n).length, `level ${n}`).toBeGreaterThan(0); });
  it('stay locked until earned, and two blobs never share a special colour', () => {
    expect(nextPiece('h', 0, 0, 0)).toBe(0); expect(nextPiece('h', 0, 1, 0)).toBe(1); expect(nextPiece('c', 0, 2, 1)).toBe(0);
    expect(cleanLooks([{ c: 4, h: 5, e: 3 }, null], 3)).toEqual([{ c: 0, h: 0, e: 0, x: 0 }, { c: 0, h: 0, e: 0, x: 0 }]); expect(cleanLooks([{ c: 1, h: 0, e: 0 }, { c: 1, h: 0, e: 0 }], 12)[1].c).toBe(0); expect(cleanLooks('broken', 12)[0].c).toBe(0);
  });
});

describe('records', () => {
  const all = CAMPAIGN.length * 3;
  it('bring a prize every few records, and all prizes can be won', () => { let last = 0; for (const q of REWARDS) { expect(q.rec - last).toBeGreaterThan(0); expect(q.rec - last).toBeLessThanOrEqual(5); last = q.rec; } expect(last).toBeLessThanOrEqual(all); for (const l of CAMPAIGN) expect(l.ents.filter((e) => e.t === 'record').length, l.id).toBe(3); });
  it('stay locked until enough are found', () => { expect(nextPiece('h', 0, 0, 0, 8)).toBe(0); expect(nextPiece('h', 0, 0, 0, 9)).toBe(6); expect(cleanLooks([{ c: 6, h: 0, e: 0, x: 0 }], 14, 18)[0].c).toBe(0); expect(cleanLooks([{ c: 6, h: 0, e: 0, x: 0 }], 14, 19)[0].c).toBe(6); });
  it('add up over several visits without counting one twice', () => { const a = addRecords(undefined, 1), b = addRecords({ time: 1, sparks: 0, ...a }, 5); expect(a.records).toBe(1); expect(b.records).toBe(2); expect(addRecords({ time: 1, sparks: 0, records: 2 }, 1).records).toBe(2); });
  it('are told apart by the simulation', () => { const s = new Sim(hatch), r = hatch.ents.filter((e) => e.t === 'record')[1]; s.place(0, r.x, r.y); s.step([I(), I()]); expect(s.mask).toBe(2); });
  it('every picture and story beat has its scene', () => { for (const b of [...PROLOGUE, ...ENDING, ...CHAPTERS.flatMap((c) => c.text), ...PICTURES]) expect(b.s in SCENES, b.s).toBe(true); });
});

describe('older saves', () => { it('keep their place although three boss levels were added', () => {
  const id = (n: number) => CAMPAIGN[moveUnlocked2(moveUnlocked(n))]?.id, two = (n: number) => CAMPAIGN[moveUnlocked2(n)]?.id;
  expect([0, 3, 4, 8, 9, 11].map(id)).toEqual(['bar1', 'bar4', 'cel2', 'dis3', 'dis4', 'roof3']); expect(moveUnlocked2(moveUnlocked(12))).toBe(CAMPAIGN.length);
  expect([6, 7, 8, 11, 13].map(two)).toEqual(['cel3', 'cel4', 'dis2', 'roof1', 'roof3']); expect(moveUnlocked2(14)).toBe(CAMPAIGN.length);
}); });
describe('every boss has its own weak spot', () => {
  const start = (id: string) => { const s = new Sim(CAMPAIGN.find((l) => l.id === id)!), e = s.ents[s.boss], b = s.bodies[e.body]; return { s, e, b, max: e.v }; }, off = () => ({ ...noInput() });
  const open = (id: string) => { const q = start(id); for (let k = 0; k < 3000 && q.e.s !== 3; k++) { q.s.pl.forEach((P) => (P.hp = 100)); q.s.step([off(), off()]); } expect(q.e.s).toBe(3); return q; };
  const drop = (q: ReturnType<typeof start>, both: boolean) => { for (const c of q.s.ents) if (c.d.t === 'cube') c.dead = true; for (let y = 8; y < 13; y++) for (let x = 8; x < 32; x++) q.s.tiles[y * q.s.lv.w + x] = 0; /* no ledges in the way */ const H = bossOf(q.e.d).hh; q.s.place(0, q.b.x - (both ? 1 : 0), q.b.y + H + (both ? 5 : 3)); q.s.place(1, both ? q.b.x + 1 : q.b.x + 9, both ? q.b.y + H + 5 : q.b.y + 3); if (both) { q.s.blobs.forEach((z) => (z.age = 1)); for (let k = 0; k < 30 && !q.s.fused; k++) q.s.step([{ ...noInput(), x: 1, fuse: k % 6 < 3 }, { ...noInput(), x: -1, fuse: k % 6 < 3 }]); expect(q.s.fused).toBe(true); } for (let k = 0; k < 90 && q.e.v === q.max; k++) q.s.step([{ ...noInput(), heavy: true }, { ...noInput(), heavy: both }]); };
  it('ice machine: heavy onto the open lid', () => { const q = open('bar4'); drop(q, false); expect(q.e.v).toBe(q.max - 1); });
  it('Frost: one alone is too light, both as one ball are not, and the hit throws them apart', () => { const q = open('roof3'); drop(q, false); expect(q.e.v).toBe(q.max); const r = open('roof3'); drop(r, true); expect(r.e.v).toBe(r.max - 1); expect(r.s.fused).toBe(false); });
  it('air conditioner: from above nothing happens, from below out of the oil it does', () => { const q = open('cel4'); drop(q, false); expect(q.e.v).toBe(q.max); expect(fightSmall(CAMPAIGN.find((l) => l.id === 'cel4')!, 150, new Solo()).ok).toBe(true); });
  it('vacuum cleaner: chokes on a blob that puffs up in its nozzle', () => {
    const go = (puff: boolean) => { const q = start('dis4'); q.e.s = 0; q.e.t = 9; q.e.vx = -1; q.s.place(0, q.b.x - 5.5, 5); q.s.place(1, 4, 7); for (let k = 0; k < 240 && q.e.v === q.max; k++) q.s.step([{ ...noInput(), expand: puff && q.b.x - q.s.pl[0].cx < 3.6 }, off()]); return q; };
    expect(go(true).e.v).toBe(3); const n = go(false); expect(n.e.v).toBe(n.max); expect(n.s.pl[0].hp).toBeLessThan(100);
  });
  it('the cold of the air conditioner stops at the oil', () => { const hp = (heavy: boolean) => { const q = start('cel4'); q.s.place(0, 22, 7.5); q.s.place(1, 24, 7.5); for (let k = 0; k < 150; k++) q.s.step([{ ...noInput(), heavy }, { ...noInput(), heavy }]); return Math.min(...q.s.pl.map((P) => P.hp)); }; expect(hp(true)).toBeGreaterThan(80); expect(hp(false)).toBeLessThan(60); });
});

describe('the save game as a code', () => {
  const full = () => { const s = newSave(); s.unlocked = CAMPAIGN.length; s.seen = true; s.looks = [{ c: 6, h: 7, e: 4, x: 2 }, { c: 1, h: 5, e: 2, x: 1 }]; CAMPAIGN.forEach((l, i) => { s.best[l.id] = { time: 31.25 + i * 7, records: 3, mask: 7, sparks: 20 + i }; }); return s; };
  it('brings everything back', () => { const s = full(), r = fromCode(toCode(s))!; expect(r.unlocked).toBe(s.unlocked); expect(r.seen).toBe(true); expect(r.looks).toEqual(s.looks); expect(r.best).toEqual(s.best); expect(fromCode(toCode(newSave()))!.best).toEqual({}); expect(toCode(s).length).toBeLessThan(150); });
  it('is found in a longer text and across line breaks, but not when a piece is missing or wrong', () => { const c = toCode(full()); expect(fromCode(`Lampmates\n${c}\n`)).not.toBeNull(); expect(fromCode(`${c.slice(0, 40)}\n${c.slice(40)}`)).not.toBeNull(); expect(fromCode(`My save: ${c} thanks`)).not.toBeNull(); expect(fromCode(c.slice(0, -5))).toBeNull(); expect(fromCode(c.slice(0, 20) + (c[20] === 'A' ? 'B' : 'A') + c.slice(21))).toBeNull(); expect(fromCode('hello')).toBeNull(); expect(fromCode('LM1-%%%')).toBeNull(); });
  it('knows every level', () => { expect(CAMPAIGN.map((l) => l.id).filter((id) => !IDS.includes(id))).toEqual([]); });
  it('keeps the best of both when loading', () => {
    const a = newSave(), b = newSave(); a.unlocked = 2; b.unlocked = 1; a.music = 5; a.best = { bar1: { time: 50, records: 1, mask: 1, sparks: 9 } }; b.best = { bar1: { time: 40, records: 1, mask: 4, sparks: 3 }, bar2: { time: 60, records: 0, mask: 0, sparks: 1 } };
    const m = mergeSave(a, b); expect(m.unlocked).toBe(2); expect(m.music).toBe(5); expect(m.best.bar1).toEqual({ time: 40, records: 2, mask: 5, sparks: 9 }); expect(m.best.bar2.time).toBe(60);
  });
});

describe('start screen', () => {
  it('lets the two float calmly, always apart, also when coming back from a level or the looks menu', () => {
    for (const t0 of [0, 4, 9, 15, 21, 27]) for (const looks of [false, true]) {
      const s = new Sim(TITLE); let fast = 0, near = 99; for (let k = 0; k < 60 * 40; k++) { const t = t0 + k / 60; s.step(drift(s, t, looks && t % 18 > 11)); if (k > 60) { fast = Math.max(fast, ...s.pl.map((P) => Math.hypot(P.vx, P.vy))); near = Math.min(near, Math.hypot(s.pl[0].cx - s.pl[1].cx, s.pl[0].cy - s.pl[1].cy)); } }
      expect(fast).toBeLessThan(1.6); expect(near).toBeGreaterThan(2.1);
    }
  });
});

describe('lamps', () => {
  it('two players at two lamps do not keep taking the way back from each other', () => {
    const s = new Sim(CAMPAIGN.find((l) => l.id === 'roof1')!); let lit = 0; s.place(0, 80, 13.9); s.place(1, 45, 8.9); for (let k = 0; k < 120; k++) { s.step([I(), I()]); lit += s.ev.filter((e) => e.t === 'lamp').length; }
    expect(lit).toBeLessThan(3); expect(s.check[0]).toBe(79);
  });
  it('bring both back safely, everywhere: untouched, nobody is flung off a ledge or into the ice', () => {
    for (const lv of CAMPAIGN) for (const l of lv.ents) if (l.t === 'lamp') {
      const s = new Sim(lv); s.check = [l.x, l.y]; s.revive(); for (let k = 0; k < 120; k++) s.step([I(), I()]);
      for (const P of s.pl) { expect(P.alive && P.hp > 80, `${lv.id} lamp ${l.x}`).toBe(true); expect(Math.hypot(P.cx - l.x, P.cy - l.y), `${lv.id} lamp ${l.x}`).toBeLessThan(4.5); }
    }
  });
});

describe('Frost', () => {
  it('also drops when both hide in a corner', () => { const s = new Sim(CAMPAIGN.find((l) => l.id === 'roof3')!); let slams = 0; s.place(0, 3, 5); s.place(1, 5, 5); for (let k = 0; k < 60 * 12; k++) { s.step([I(), I()]); slams += s.ev.filter((e) => e.t === 'slam').length; } expect(slams).toBeGreaterThan(0); });
});
