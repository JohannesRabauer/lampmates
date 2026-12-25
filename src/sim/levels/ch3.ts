import { Builder, T, type LevelDef } from '../level';

// Chapter 3: the dance floor. Speakers throw you, records spin you, Frost is watching.
function soundcheck(): LevelDef {
  const b = new Builder(132, 34); b.spawn = [[4, 4], [6.2, 4]];
  b.rect(0, 0, 2, 34).run(11).run(3, T.SPEAKER).say(8, 4, 0, 'The speakers are still on. Jump on one!', 3).rise(6).run(8).rect(14, 3, 1, 5, T.GLASS).sparks(12.5, 6, 4, 0, 1.3).leg(2, 18, 10);
  b.gap(16, 1).rect(25, 0, 2, 7).rect(25, 6, 2, 1, T.SPEAKER).rect(31, 0, 2, 6).rect(31, 5, 2, 1, T.SPEAKER).sparks(23, 12, 7, 1.8, 0, 0.6).run(10).leg(2, 40, 10).add({ t: 'lamp', x: 40, y: 9 }, { t: 'moth', x: 33, y: 13 });
  b.gap(28, 1).rect(50, 9, 3, 1, T.SPEAKER).rect(55, 14, 6, 1).rect(63, 14, 3, 1, T.SPEAKER).rect(68, 19, 7, 1).add({ t: 'chill', x: 56, y: 15.6, x1: 59.5, speed: 1.4 }, { t: 'record', x: 51.5, y: 18 }).sparks(56, 18, 3, 1.4).sparks(64.5, 17, 3, 0, 1.6).leg(2, 57, 16, { r: 1.6 }).leg(2, 70, 21, { r: 1.6 });
  b.g = 19; b.run(4).add({ t: 'lamp', x: 72, y: 20 }).say(73, 20, 1, 'Downhill! Go slick and do not brake.', 2.6).down(13).run(5).up(3).sparks(80, 21, 6, 1.5, -1.45).gap(9).run(6).sparks(101, 12, 5, 1.7, 0, 0.7).leg(2, 113, 10, { hold: { slick: true }, r: 1.6 });
  b.add({ t: 'record', x: 105, y: 17.2 }).run(4, T.SPEAKER).rise(7).run(10).rect(120, 9, 1, 6, T.GLASS).add({ t: 'moth', x: 124, y: 20 }, { t: 'goal', x: 128, y: 16 }, { t: 'record', x: 112, y: 25 }).leg(2, 127, 17);
  return b.build('dis1', 'Soundcheck', 2, 60);
}

function mirrorball(): LevelDef {
  const b = new Builder(136, 26); b.spawn = [[4, 4], [6.2, 4]];
  b.rect(0, 0, 2, 26).run(52).add({ t: 'ball', x: 12, y: 4.2, r: 1.15, m: 8 }, { t: 'beam', x: 49.7, y: 4.15, ang: Math.PI, amp: 0, period: 4, len: 33, half: 0.17, cold: 120, off: 'm' }, { t: 'plate', x: 45, y: 3, w: 3, need: 7, sig: 'm', latch: true }).rect(50, 7, 1, 19).add({ t: 'door', x: 50.5, y: 5, w: 0.9, h: 4, dx: 0, dy: 4, sig: ['m'] });
  b.say(9, 4, 2, 'Oh! You are awake. Roll me ahead of you, dears. Cold light cannot get past me.', 3.4).sparks(18, 4, 8, 3).rect(17, 9, 34, 17).add({ t: 'record', x: 33, y: 7.9 }).leg(2, 43, 4, { sig: 'm' });
  b.run(6).add({ t: 'lamp', x: 54, y: 3 }).leg(2, 54, 4);
  b.gap(18, 1).add({ t: 'spinner', x: 62.6, y: 3.2, w: 6, h: 0.7, speed: -1.5 }, { t: 'spinner', x: 71.2, y: 3.6, w: 6, h: 0.7, speed: 1.5 }, { t: 'moth', x: 67, y: 12 }).sparks(61, 7, 7, 2, 0, 0.4).run(6).add({ t: 'lamp', x: 79.5, y: 3 }, { t: 'record', x: 67, y: 9.6 }).leg(2, 79, 4);
  b.run(26).rect(87, 3, 2, 2).rect(94, 3, 2, 2).rect(101, 3, 2, 2).add({ t: 'beam', x: 95, y: 17, ang: -Math.PI / 2, amp: 0.85, period: 4.8, len: 17, half: 0.16 }, { t: 'chill', x: 90, y: 3.6, x1: 93, speed: 1.6 }, { t: 'chill', x: 97, y: 3.6, x1: 100, speed: 2 }).say(82, 4, 0, 'It sweeps. Stay in the shadow of the boxes.', 2.6).sparks(88, 6, 3, 7).leg(2, 106, 4);
  b.rect(114, 7, 1, 19).run(24).add({ t: 'lamp', x: 107, y: 3 }, { t: 'plate', x: 110.5, y: 3, w: 4, need: 56, sig: 'z', latch: true }, { t: 'door', x: 114.5, y: 5, w: 0.9, h: 4, dx: 0, dy: 4, sig: ['z'] }).say(109, 4, 1, 'That one wants all of us. Fused and heavy.', 2.4).leg(2, 108, 4, { act: 'fuse', r: 1.8 }).leg(2, 110.5, 4, { hold: { heavy: true }, sig: 'z' });
  b.add({ t: 'record', x: 118, y: 9.6 }, { t: 'moth', x: 122, y: 9 }, { t: 'chill', x: 120, y: 3.6, x1: 126, speed: 3 }, { t: 'moth', x: 127, y: 11 }, { t: 'goal', x: 131, y: 3 }).rect(116, 7, 4, 1).sparks(118, 4, 5, 1.8).leg(2, 131, 4.4);
  return b.build('dis2', 'Mirrorball', 2, 75);
}

function sideB(): LevelDef {
  const b = new Builder(160, 34); b.spawn = [[4, 9], [6.2, 9]]; b.g = 8;
  b.rect(0, 0, 2, 34).run(14).gap(26, 1).add({ t: 'mover', x: 17, y: 7.6, w: 3.6, h: 0.6, dx: 5, dy: 0, period: 4 }, { t: 'spinner', x: 29, y: 8, w: 7, h: 0.7, speed: -1.5 }, { t: 'mover', x: 36, y: 6, w: 3.4, h: 0.6, dx: 0, dy: 5, period: 4 }, { t: 'moth', x: 30, y: 14 }).sparks(17, 11, 8, 2.8, 0, 0.3).say(9, 9, 1, 'This is the long side. Ready?', 3);
  b.run(8).add({ t: 'lamp', x: 43, y: 8 }).leg(2, 24, 10, { r: 1.8 }).leg(2, 43, 9);
  // strand across the dark
  b.rect(47, 11, 6, 23).gap(13, 1).leg(0, 52, 10.1, { hold: { stick: true }, r: 0.9 }).leg(1, 62.6, 8, { hold: { stick: true }, other: { stick: true }, r: 1.7, act: 'call' }).add({ t: 'record', x: 55, y: 3.6 }).sparks(55, 6, 4, 1.4, 0.3);
  b.g = 7; b.run(7).add({ t: 'lamp', x: 64, y: 7 }).leg(2, 64, 8, { act: 'fuse', r: 2 });
  // fused: too heavy a door for one
  b.rect(68, 11, 24, 23).run(24).rect(72, 7, 2, 4, T.SLAB).rect(80, 7, 2, 4, T.SLAB).add({ t: 'chill', x: 75, y: 7.6, x1: 79, speed: 2.4 }, { t: 'chill', x: 83, y: 7.6, x1: 88, speed: 3 }).say(66, 8, 0, 'Fused we can just walk through walls. Heavy, and at full speed!', 2.6).sparks(76, 8, 2, 1.6).sparks(84, 8, 3, 1.6);
  b.leg(2, 89.5, 8.4, { hold: { heavy: true }, r: 1.8 });
  b.run(4).add({ t: 'lamp', x: 93.6, y: 7 }).leg(2, 94, 8.4, { r: 2, act: 'split' });
  b.gap(22, 1).rect(99, 5, 2, 1, T.SPEAKER).rect(103, 10, 5, 1).rect(111, 9, 2, 1, T.SPEAKER).add({ t: 'beam', x: 106, y: 24, ang: -Math.PI / 2, amp: 0.45, period: 4.5, len: 20, half: 0.13 }, { t: 'record', x: 105.5, y: 17.4 }).sparks(100, 12, 6, 2.6, 0, 0.6).leg(2, 105.5, 12, { r: 1.7 });
  b.g = 12; b.run(8).add({ t: 'lamp', x: 120, y: 12 }).leg(2, 120, 13).add({ t: 'record', x: 121, y: 20 }).rect(119, 18, 4, 1);
  b.down(8).run(4).up(3).gap(6).run(13).add({ t: 'chill', x: 146.5, y: 7.6, x1: 150.5, speed: 2.4 }, { t: 'goal', x: 155, y: 7 }).sparks(127, 12.4, 6, 1.3, -1.3).sparks(142, 10, 4, 1.4, 0, 0.6).leg(2, 155, 8);
  return b.build('dis3', 'Side B', 2, 90);
}

function cleanSweep(): LevelDef {
  const b = new Builder(46, 22); b.spawn = [[4, 7], [3, 9]]; b.g = 4; b.rect(0, 0, 2, 22).rect(44, 0, 2, 22).run(46).rect(2, 4, 4, 2);
  b.rect(12, 8, 4, 1).rect(25, 8, 4, 1).add({ t: 'lamp', x: 3.4, y: 6 }, { t: 'lamp', x: 38.4, y: 4 }, { t: 'boss', kind: 'vac', x: 27, y: 4.95, x0: 6, x1: 35, floor: 4 }, { t: 'goal', x: 40.6, y: 4 }, { t: 'door', x: 35.5, y: 6.5, w: 0.9, h: 5, dx: 0, dy: 4.9, sig: ['boss'], speed: 7 }).rect(35, 9, 1, 13);
  b.say(4, 7, 2, 'PARTY OVER. ALL CRUMBS INTO THE BAG.', 6).say(4, 7, 0, 'Let it suck you in, then puff up ({expand}) right in its nozzle. That chokes it! When it charges, jump over it.', 6);
  b.add({ t: 'record', x: 14, y: 10 }, { t: 'record', x: 27, y: 10 }, { t: 'record', x: 20.5, y: 11 }).sparks(8, 5, 13, 2);
  return b.build('dis4', 'Clean Sweep', 2, 90);
}
export const ch3 = [soundcheck(), mirrorball(), sideB(), cleanSweep()];
