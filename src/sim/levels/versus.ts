import { Builder, T, type LevelDef } from '../level';

function sumo(): LevelDef { const b = new Builder(30, 18); b.spawn = [[10, 7], [20, 7]]; b.rect(8, 3, 14, 1, T.CRUMBLE).rect(12, 3, 6, 1).rect(12, 0, 6, 3); b.add({ t: 'glow', x: 15, y: 13, r: 13, c: 2 }, { t: 'spinner', x: 15, y: 10.6, w: 5, h: 0.6, speed: 0.8 }); return b.build('vs1', 'Turntable Sumo', 2, 0, { versus: 'sumo' }); }
function ball(): LevelDef { const b = new Builder(38, 20); b.spawn = [[10, 4], [28, 4]]; b.run(38).rect(0, 0, 1, 20).rect(37, 0, 1, 20).rect(0, 8, 3, 1).rect(35, 8, 3, 1).rect(1, 9, 2, 11).rect(35, 9, 2, 11); b.set(3, 3, T.DOWN); b.set(34, 3, T.UP); b.tiles[3 * 38 + 3] = T.EMPTY; b.tiles[3 * 38 + 34] = T.EMPTY; b.rect(13, 3, 2, 0).rect(18, 2, 2, 1, T.SPEAKER).add({ t: 'ball', x: 19, y: 11, r: 1.25, m: 5 }, { t: 'glow', x: 19, y: 15, r: 15, c: 0 }, { t: 'glow', x: 7, y: 13, r: 10, c: 2 }, { t: 'glow', x: 31, y: 13, r: 10, c: 3 }); return b.build('vs2', 'Mirrorball Match', 2, 0, { versus: 'ball' }); }
function rush(): LevelDef { const b = new Builder(36, 21); b.spawn = [[6, 4], [30, 4]]; b.run(36).rect(0, 0, 1, 21).rect(35, 0, 1, 21).rect(5, 8, 7, 1).rect(24, 8, 7, 1).rect(14, 12, 8, 1).rect(16, 2, 4, 1, T.SPEAKER).rect(1, 13, 4, 1).rect(31, 13, 4, 1); for (const [x, y] of [[4, 5], [9, 10], [18, 7], [27, 10], [32, 5], [18, 14], [12, 5], [24, 5]]) b.add({ t: 'spark', x, y }); b.add({ t: 'glow', x: 9, y: 14, r: 12, c: 0 }, { t: 'glow', x: 27, y: 14, r: 12, c: 1 }, { t: 'glow', x: 18, y: 5, r: 9, c: 2 }); return b.build('vs3', 'Spark Rush', 0, 0, { versus: 'rush' }); }
function king(): LevelDef { const b = new Builder(36, 21); b.spawn = [[5, 4], [31, 4]]; b.run(36).rect(0, 0, 1, 21).rect(35, 0, 1, 21).rect(13, 6, 10, 1).rect(3, 10, 7, 1).rect(26, 10, 7, 1).rect(14, 14, 8, 1).rect(10, 2, 2, 1, T.SPEAKER).rect(24, 2, 2, 1, T.SPEAKER).add({ t: 'glow', x: 18, y: 7.8, r: 3, c: 0 }, { t: 'glow', x: 6.5, y: 11.8, r: 3, c: 0 }, { t: 'glow', x: 18, y: 4, r: 3, c: 0 }, { t: 'glow', x: 29.5, y: 11.8, r: 3, c: 0 }, { t: 'glow', x: 18, y: 15.8, r: 3, c: 0 }); return b.build('vs4', 'Last Warm Spot', 3, 0, { versus: 'king' }); }

export const arenas: { def: LevelDef; how: string }[] = [
  { def: sumo(), how: 'Bump your rival off the record before it crumbles. First to 5.' },
  { def: ball(), how: 'Mirrorball into the far goal. First to 5, or most after two minutes.' },
  { def: rush(), how: 'Grab the most sparks in 75 seconds. Heavy bumps steal.' },
  { def: king(), how: 'Hold the warm spot alone. It moves.' },
];
