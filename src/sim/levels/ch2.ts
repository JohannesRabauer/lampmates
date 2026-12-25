import { Builder, T, type LevelDef } from '../level';

// Chapter 2: the boiler room. Hot oil: warm wax floats, heavy wax sinks.
function cellarDoor(): LevelDef {
  const b = new Builder(138, 26); b.rect(0, 0, 138, 26); b.spawn = [[4, 13], [6.2, 13]];
  b.room(2, 12, 12, 8).room(14, 3, 16, 17).pool(14, 3, 16, 8).rect(21, 6, 3, 14).say(11, 13, 0, 'Lamp oil, nice and hot! We float in it. Heavy sinks.', 3).sparks(17, 5, 2, 0, -1.2).sparks(21, 4.4, 3, 1.3).sparks(28, 6, 3, 0, 1.6).add({ t: 'record', x: 15.4, y: 3.9 });
  b.leg(2, 19, 5, { r: 1.4 }).leg(2, 26, 6).leg(2, 33, 13);
  b.room(30, 12, 18, 7).add({ t: 'moth', x: 38, y: 16 }, { t: 'chill', x: 35, y: 12.6, x1: 39, speed: 2.8 }, { t: 'chill', x: 40, y: 12.6, x1: 44, speed: 2.2 }, { t: 'lamp', x: 46, y: 12 }).say(34, 13, 1, 'Moths love us. Puff up right next to them and they pop.', 3).leg(2, 46, 13);
  b.room(48, 2, 18, 17).pool(48, 2, 18, 9).rect(48, 2, 4, 1, T.SHARD).rect(62, 2, 4, 1, T.SHARD).add({ t: 'plate', x: 57, y: 2, w: 3.4, need: 28, sig: 'v' }, { t: 'record', x: 57, y: 17.4 }).say(47, 13, 1, 'There is a plate down there. One dives and stays heavy, one goes ahead.', 1.6);
  b.room(66, 12, 1, 4).add({ t: 'door', x: 66.5, y: 14, w: 0.9, h: 4, dx: 0, dy: 4, sig: ['v'] }).room(67, 12, 20, 7).add({ t: 'plate', x: 71, y: 12, w: 2.4, need: 10, sig: 'v', latch: true });
  b.leg(0, 57, 2.8, { hold: { heavy: true }, sig: 'v' }).leg(1, 71, 13, { other: { heavy: true }, act: 'call' });
  b.add({ t: 'lamp', x: 74, y: 12 }).rect(80, 10, 5, 2, T.CRUMBLE).leg(2, 82.5, 4, { hold: { heavy: true }, r: 2 }).room(80, 9, 5, 1).room(76, 3, 30, 7);
  b.add({ t: 'crate', x: 89, y: 4.1, w: 2, h: 2, m: 14 }, { t: 'plate', x: 98, y: 3, w: 2.4, need: 10, sig: 'w' }, { t: 'record', x: 77.4, y: 4 }).room(106, 3, 1, 4).add({ t: 'door', x: 106.5, y: 5, w: 0.9, h: 4, dx: 0, dy: 4, sig: ['w'] }).say(87, 4, 0, 'The case could hold that plate. Or you could.', 2.6);
  b.leg(0, 98, 4, { sig: 'w' }).room(107, 3, 28, 13).add({ t: 'moth', x: 112, y: 9 }, { t: 'chill', x: 109.5, y: 3.6, x1: 113.5, speed: 2.6 }, { t: 'lamp', x: 116, y: 3 }).sparks(108, 5, 5, 1.4, 0, 0.6).leg(1, 103, 4, { other: { heavy: true } }).leg(1, 116, 4, { other: { heavy: true }, act: 'call' });
  // too high and too smooth for one blob: fuse, stand the big ball up, split
  b.rect(121, 3, 14, 5).rect(121, 3, 1, 5, T.GLASS).say(117, 4, 1, 'Too smooth to climb. But if we melt together and burst apart, one of us flies!', 2.4).add({ t: 'tip', x: 117.5, y: 4, r: 4 }, { t: 'moth', x: 128, y: 13 }, { t: 'goal', x: 131, y: 8 }).leg(2, 118.5, 4.2, { r: 1.5, act: 'fuse' }).leg(2, 119, 4.2, { r: 1.6, act: 'split' }).leg(2, 125, 9).leg(2, 131, 9);
  return b.build('cel1', 'Cellar Door', 1, 80, { ambient: 0.85 });
}

function oilChange(): LevelDef {
  const b = new Builder(158, 30); b.rect(0, 0, 158, 30); b.spawn = [[4, 15], [6.2, 15]];
  b.room(2, 14, 40, 9).rect(22, 14, 2, 2).rect(33, 14, 2, 2).add({ t: 'beam', x: 28.5, y: 22.8, ang: -Math.PI / 2, amp: 0.62, period: 4.4, len: 11, half: 0.17 }).say(14, 15, 1, 'Cold light. It drains us. Wait behind the bricks, then run.', 3).sparks(25.5, 16, 5, 1.5).leg(2, 38, 15);
  b.add({ t: 'record', x: 28.5, y: 20.2 }, { t: 'lamp', x: 39.5, y: 14 });
  b.room(42, 3, 30, 20).pool(42, 3, 30, 10).rect(49, 3, 2, 5, T.SHARD).rect(56, 7, 2, 16).rect(56, 6, 2, 1, T.SHARD).rect(64, 3, 2, 6, T.SHARD).add({ t: 'moth', x: 68, y: 17 }, { t: 'moth', x: 52, y: 17 });
  b.sparks(46, 8, 3, 1.8, 1).sparks(55, 4.4, 3, 1.6).sparks(61, 9, 3, 1.8, 0.8).add({ t: 'record', x: 53.4, y: 3.9 }).leg(2, 50, 10.5).leg(2, 57, 4.4).leg(2, 65, 11).leg(2, 75, 15);
  b.room(72, 14, 16, 8).add({ t: 'lamp', x: 75.5, y: 14 }, { t: 'plate', x: 83, y: 14, w: 2.4, need: 10, sig: 'l' }).say(81, 15, 0, 'The lift only runs while somebody stands here.', 2.6);
  b.room(88, 13, 6, 15).add({ t: 'mover', x: 91, y: 13.4, w: 4.4, h: 0.6, dx: 0, dy: 7.7, period: 7, sig: ['l'] }).room(94, 21, 15, 7).add({ t: 'plate', x: 98, y: 21, w: 2.4, need: 10, sig: 'l', latch: true }).rect(88, 13, 1, 10, T.GLASS).rect(94, 13, 1, 8, T.GLASS).room(88, 14, 1, 8);
  b.leg(0, 83, 15, { sig: 'l' }).leg(1, 98, 22, { other: { heavy: true }, act: 'call' }).rect(102, 18, 5, 3, T.SLAB).leg(2, 100, 22, { act: 'fuse', r: 2 });
  b.room(96, 4, 59, 14).leg(2, 104.5, 6, { hold: { heavy: true }, r: 2.4 }).add({ t: 'chill', x: 108, y: 4.6, x1: 116, speed: 3.4 }, { t: 'beam', x: 114, y: 17.6, ang: -Math.PI / 2, amp: 0.5, period: 3.4, len: 15, half: 0.15 }, { t: 'record', x: 99.5, y: 15.5 }).rect(118, 4, 2, 2).rect(98, 13, 3, 1).sparks(108, 6, 6, 1.6, 0, 0.6).say(121.5, 5, 0, 'Split up if it gets tight.', 2.4).leg(2, 121, 5.2, { r: 1.8, act: 'split' });
  // the first swing: whoever falls lands in warm oil and climbs back up
  b.x = 122; b.g = 4; b.up(5).run(3).rect(130, 1, 13, 8, T.EMPTY).pool(130, 1, 13, 2).rect(130, 11, 7, 7).add({ t: 'lamp', x: 128, y: 9 }).rect(143, 1, 12, 6).rect(143, 1, 1, 4, T.GLASS).say(127.5, 9, 1, 'Both hold Stick ({stick}) and touch: a wax strand! One hangs on, one swings.', 2.4).sparks(138, 7, 3, 1.3, -0.4);
  b.leg(2, 128, 10).leg(0, 136, 10.1, { hold: { stick: true }, r: 0.9 }).leg(1, 145, 8, { hold: { stick: true }, other: { stick: true }, r: 1.6, act: 'call' }).add({ t: 'goal', x: 151, y: 7 }).leg(2, 151, 8);
  return b.build('cel2', 'Oil Change', 1, 95, { ambient: 0.85 });
}

function headOfSteam(): LevelDef {
  const b = new Builder(36, 88); b.rect(0, 0, 36, 88).room(3, 3, 30, 82).rect(2, 6, 1, 82, T.GLASS).rect(33, 6, 1, 82, T.GLASS); b.spawn = [[6, 4], [8.2, 4]];
  b.add({ t: 'fan', x: 26, y: 3, w: 7, h: 15, ax: 0, ay: 36 }).say(10, 4, 2, 'Up you go, little ones. Steam carries light wax. Heavy wax drops.', 6).sparks(26, 7, 5, 0, 2.2).rect(3, 16, 18, 2).leg(2, 17, 19);
  b.add({ t: 'record', x: 4.6, y: 5 }, { t: 'lamp', x: 13, y: 18 }, { t: 'mover', x: 7, y: 18.2, w: 4, h: 0.6, dx: 0, dy: 13.6, period: 7 }, { t: 'moth', x: 12, y: 26 }, { t: 'chill', x: 17.5, y: 32.6, x1: 22.4, speed: 2.4 }).rect(12, 30, 21, 2).sparks(7, 22, 4, 0, 2.4).leg(2, 16, 33);
  b.add({ t: 'plate', x: 29, y: 32, w: 2.4, need: 10, sig: 'f' }, { t: 'fan', x: 7.5, y: 32, w: 9, h: 17, ax: 0, ay: 37, sig: 'f' }, { t: 'lamp', x: 25, y: 32 }).say(27, 33, 1, 'I hold the valve open. Fly!', 2.6).rect(12, 48, 21, 2).rect(12, 47, 4, 1, T.SHARD).sparks(6, 38, 4, 0, 2.4);
  b.add({ t: 'plate', x: 20, y: 50, w: 2.4, need: 10, sig: 'f', latch: true }, { t: 'record', x: 18, y: 36.5 }).leg(0, 29, 33, { sig: 'f' }).leg(1, 20, 51, { other: { heavy: true }, act: 'call' });
  b.add({ t: 'lamp', x: 22.9, y: 50 }, { t: 'spinner', x: 27.5, y: 53.4, w: 6.5, h: 0.6, speed: 0.9 }, { t: 'mover', x: 16.5, y: 56, w: 4, h: 0.6, dx: 0, dy: 4.6, period: 5 }, { t: 'mover', x: 8.4, y: 60, w: 4.6, h: 0.6, dx: 0, dy: 6.4, period: 6 }).rect(14, 66, 19, 2).sparks(18, 60, 3, -2.4, 1.2).leg(2, 16.5, 58, { r: 1.8 }).leg(2, 8, 63, { r: 2 }).leg(2, 17, 69);
  b.add({ t: 'lamp', x: 23, y: 68 }, { t: 'fan', x: 29.5, y: 68, w: 7, h: 9, ax: 0, ay: 36 }, { t: 'moth', x: 26, y: 73 }, { t: 'chill', x: 15, y: 68.6, x1: 19.8, speed: 2 }, { t: 'beam', x: 15, y: 84.6, ang: -Math.PI / 2, amp: 0.55, period: 5, len: 12, half: 0.16 }).rect(3, 75, 22, 2).add({ t: 'record', x: 4.6, y: 69.5 }).rect(3, 67, 3, 1).sparks(29.5, 70, 4, 0, 2).leg(2, 22, 78).rect(14, 77, 2, 1).add({ t: 'goal', x: 6, y: 77 }).leg(2, 6, 78);
  return b.build('cel3', 'Head of Steam', 1, 85, { ambient: 0.9 });
}
// The air conditioner. Its cold does not get through oil, and its soft spot is underneath: dive, then shoot up
function deepBreath(): LevelDef {
  const b = new Builder(48, 26); b.rect(0, 0, 48, 26).room(2, 8, 44, 16).room(10, 2, 24, 6).pool(10, 2, 24, 6).rect(10, 2, 2, 4).rect(32, 2, 2, 4); b.spawn = [[4, 9], [6.2, 9]];
  b.add({ t: 'lamp', x: 5, y: 8 }, { t: 'lamp', x: 37, y: 8 }, { t: 'boss', kind: 'air', x: 22, y: 17, x0: 13, x1: 31, floor: 8 }, ...[0, 1, 2, 3].map(() => ({ t: 'cube' as const, x: 22, y: 17 })), { t: 'goal', x: 42, y: 8 }, { t: 'door', x: 38.9, y: 10.5, w: 0.9, h: 5, dx: 0, dy: 4.9, sig: ['boss'], speed: 7 }).rect(38, 13, 2, 11);
  b.say(5, 9, 2, 'IT IS MUCH TOO WARM DOWN HERE.', 6).say(5, 9, 1, 'Cold cannot get into the oil: dive with Heavy ({heavy})! When it hangs low and glows, shoot up from below ({expand})!', 6);
  b.add({ t: 'record', x: 13, y: 2.9 }, { t: 'record', x: 22, y: 2.9 }, { t: 'record', x: 31, y: 2.9 }).sparks(12, 6, 11, 2);
  return b.build('cel4', 'Deep Breath', 1, 90, { ambient: 0.9 });
}
export const ch2 = [cellarDoor(), oilChange(), headOfSteam(), deepBreath()];
