import { Builder, T, type LevelDef } from '../level';

// Chapter 1: the bar. Teaches one move at a time, then asks for two at once.
function lastOrders(): LevelDef {
  const b = new Builder(124, 24); b.spawn = [[5, 5], [7.2, 5]];
  b.rect(0, 0, 2, 24).run(16).say(7, 4, 0, 'We are out! Roll with me.').sparks(11, 4, 4);
  b.rise(1).run(5).rise(2).run(5).say(17, 5, 1, 'Puff up to jump: {expand}. Do it right as you land and you bounce higher.');
  b.sparks(20, 9, 3).gap(3).run(6).sparks(26, 9, 3, 1.4, 0, 0.4).leg(2, 34, 7);
  b.rise(5).run(12).say(33, 7, 0, 'Too tall? Hold Stick ({stick}) and push into the wall. We climb.').sparks(37, 12, 6).leg(2, 41, 12, { hold: { stick: true } });
  b.rect(39, 15, 5, 1).add({ t: 'record', x: 41.5, y: 16.9 });
  b.gap(9, 2).rect(44, 17, 15, 2).say(45, 12, 1, 'No floor. The ceiling is fine too.', 2.6).sparks(48.5, 15.6, 5, 1.4).leg(2, 57, 12);
  b.run(9).add({ t: 'lamp', x: 60, y: 12 }).say(60, 12, 0, 'Warm lamps bring us back if we go cold.', 2.4);
  b.g = 3; b.run(13).rect(64, 10, 9, 1, T.CRUMBLE).rect(73, 6, 4, 9).say(66, 12, 1, 'This board is rotten. Jump, then go heavy ({heavy}).', 2.6).leg(2, 68, 12, { r: 1.6 }).leg(2, 68, 4, { hold: { heavy: true } });
  b.sparks(66, 4, 4).add({ t: 'record', x: 65.2, y: 8.2 });
  b.run(3).down(1).run(14, T.GLASS).say(78, 4, 0, 'Glass! Go slick ({slick}) and slide.', 2.6).sparks(84, 3, 5, 1.8);
  b.gap(5).run(9).leg(2, 103, 3, { hold: { slick: true } }).sparks(95, 5, 4, 1.4, 0, 0.6);
  // too high and too smooth for one blob: fuse, stand the big ball up, split
  b.rise(5).run(15).rect(109, 2, 1, 5, T.GLASS).say(104, 3, 1, 'Too smooth to climb. But if we melt together and burst apart, one of us flies!', 3).add({ t: 'tip', x: 105.5, y: 4, r: 4.5 });
  b.leg(2, 106.5, 3.2, { r: 1.5, act: 'fuse' }).leg(2, 107, 3.2, { r: 1.6, act: 'split' }).leg(2, 113, 8);
  b.rect(112, 12, 5, 1).add({ t: 'record', x: 114.5, y: 13.8 }, { t: 'goal', x: 119, y: 7 }).leg(2, 119, 8);
  return b.build('bar1', 'Last Orders', 0, 75);
}

function bottleNeck(): LevelDef {
  const b = new Builder(130, 24); b.spawn = [[4, 4], [6.2, 4]];
  b.rect(0, 0, 2, 24).run(14).run(1).rect(14, 7, 1, 17).add({ t: 'plate', x: 9, y: 3, w: 2.4, need: 10, sig: 'a' }, { t: 'door', x: 14.5, y: 5, w: 0.9, h: 4, dx: 0, dy: 3.9, sig: ['a'] });
  b.say(8, 4, 1, 'I will hold the plate. You go. (Alone: switch blobs with {swap}. Hold it to call me over.)', 2.6);
  b.run(9).add({ t: 'plate', x: 20, y: 3, w: 2.4, need: 10, sig: 'a', latch: true }).leg(0, 9, 4, { sig: 'a' }).leg(1, 20, 4, { act: 'call' });
  b.run(16).add({ t: 'chill', x: 28, y: 3.6, x1: 37 }).say(24, 4, 0, 'Ice cubes. Land on them heavy.', 3).sparks(28, 6, 6, 1.6, 0, 0.6).rect(30, 7, 5, 1).add({ t: 'record', x: 32.5, y: 8.8 });
  b.up(5).run(5).add({ t: 'lamp', x: 46.6, y: 9 }).leg(2, 47, 9);
  b.rect(49, 11, 7, 13).gap(13, 1).say(47.5, 9, 1, 'Both hold Stick ({stick}) and touch: a wax strand! One hangs on, one swings.', 2.4).add({ t: 'record', x: 57, y: 4 }).sparks(58, 7, 3, 1.3, -0.4);
  b.leg(0, 55, 10.1, { hold: { stick: true }, r: 0.9 }).leg(1, 64, 8, { hold: { stick: true }, other: { stick: true }, r: 1.6, act: 'call' });
  b.g = 7; b.run(5).gap(12).add({ t: 'mover', x: 70.5, y: 6.6, w: 3.6, h: 0.6, dx: 7, dy: 0, period: 6 }).sparks(71, 9, 5, 1.6, 0, 0.5);
  b.run(18).add({ t: 'lamp', x: 82.5, y: 7 }).leg(2, 83, 8);
  b.rect(98, 0, 1, 7).rect(98, 11, 1, 13).add({ t: 'plate', x: 92, y: 7, w: 2.4, need: 28, sig: 'c', latch: true }, { t: 'door', x: 98.5, y: 9, w: 0.9, h: 4, dx: 0, dy: 3.9, sig: ['c'] }, { t: 'moth', x: 88, y: 12 });
  b.say(90, 8, 0, 'Three dots: too much for one light blob. Go heavy on it.', 2.6).leg(2, 92, 8, { sig: 'c', hold: { heavy: true } });
  b.x = 99; b.run(4).rise(-3).run(5).gap(4, 1).run(16).add({ t: 'chill', x: 115, y: 4.6, x1: 121, speed: 2.4 }, { t: 'record', x: 105, y: 11.4 }, { t: 'goal', x: 125, y: 4 }).rect(103, 9, 4, 1).sparks(108, 6, 4, 1.2, 0, 0.6).leg(2, 125, 5);
  return b.build('bar2', 'Bottle Neck', 0, 85);
}

function downTheHatch(): LevelDef {
  const b = new Builder(62, 54); b.rect(0, 0, 62, 54); b.spawn = [[4, 45], [6.2, 45]];
  b.room(2, 44, 48, 8).rect(24, 44, 3, 5, T.GLASS).add({ t: 'crate', x: 14, y: 45.1, w: 2.2, h: 2.2 }).say(10, 45, 1, 'A flight case. Push it to the glass.', 3).sparks(16, 48, 5, 1.6).leg(2, 28.5, 45);
  b.rect(35, 42, 9, 2, T.SLAB).say(33, 45, 0, 'Hard floor. One of us bounces off. Together we crash right through!', 3).add({ t: 'record', x: 48.4, y: 49.4 }).rect(46, 47, 4, 1);
  b.leg(2, 33.5, 45, { act: 'fuse', r: 1.6 }).leg(2, 39.5, 34, { hold: { heavy: true }, r: 2 });
  b.room(35, 38, 9, 4).room(4, 31, 44, 8).rect(20, 30, 11, 1, T.SHARD).add({ t: 'lamp', x: 44, y: 31 }, { t: 'spinner', x: 25.5, y: 32.6, w: 6.6, h: 0.7, speed: 1.1 }).sparks(22, 36.4, 5, 1.7).say(35, 32, 1, 'Split up if it gets tight.', 3);
  b.leg(2, 34, 32, { r: 1.6, act: 'split' }).leg(2, 17.5, 32).add({ t: 'chill', x: 11, y: 31.6, x1: 17 }, { t: 'record', x: 25.5, y: 35 });
  b.rect(5, 29, 5, 2, T.CRUMBLE).leg(2, 7.5, 21, { hold: { heavy: true }, r: 2 }).room(5, 26, 5, 3).room(4, 19, 53, 8);
  b.add({ t: 'lamp', x: 13, y: 19 }).rect(20, 18, 13, 1, T.SHARD).add({ t: 'seesaw', x: 26.5, y: 18.8, w: 10.6, h: 0.6 }, { t: 'moth', x: 27, y: 24, range: 6 }).sparks(22, 22, 6, 1.6, 0, 0.5).leg(2, 35.5, 20);
  b.rect(48, 23, 1, 4).add({ t: 'plate', x: 39, y: 19, w: 2.2, need: 10, sig: 'd' }, { t: 'plate', x: 44.5, y: 19, w: 2.2, need: 10, sig: 'e' }, { t: 'door', x: 48.5, y: 21, w: 0.9, h: 4, dx: 0, dy: 4, sig: ['d', 'e'], speed: 9, keep: true });
  b.add({ t: 'crate', x: 36.2, y: 20.1, w: 1.8, h: 1.8, m: 13 }).say(38, 20, 0, 'Two plates, one door, two of us. Hmm. And a box.', 3);
  b.leg(0, 44.5, 20, { sig: 'e' }).leg(1, 39, 20, { sig: 'd', act: 'wait', secs: 0.8 }).leg(0, 51, 20, { r: 1.4, act: 'call' }).rect(50, 17, 7, 2, T.SLAB).leg(2, 51, 20, { act: 'fuse', r: 2.2 });
  b.room(50, 13, 7, 4).room(6, 3, 52, 11).leg(2, 53, 4.5, { hold: { heavy: true }, r: 2.2 });
  b.add({ t: 'chill', x: 30, y: 3.6, x1: 44, speed: 2.6 }, { t: 'moth', x: 24, y: 9 }, { t: 'record', x: 20, y: 5.6 }, { t: 'goal', x: 11, y: 3 }).rect(28, 3, 1, 2).rect(18, 10, 4, 1).sparks(33, 6, 6, 1.7, 0, 0.7).leg(2, 11, 4);
  return b.build('bar3', 'Down the Hatch', 0, 85);
}

function onTheRocks(): LevelDef {
  const b = new Builder(44, 22); b.spawn = [[4, 7], [3, 9]]; b.g = 4; b.rect(0, 0, 2, 22).rect(42, 0, 2, 22).run(44).rect(2, 4, 4, 2);
  b.rect(10, 8, 4, 1).rect(24, 8, 4, 1).rect(17, 11, 4, 1).add({ t: 'lamp', x: 3.4, y: 6 }, { t: 'lamp', x: 34, y: 4 }, { t: 'boss', kind: 'ice', x: 22, y: 5.28, x0: 7, x1: 32, floor: 4 }, ...[0, 1, 2, 3, 4, 5].map(() => ({ t: 'cube' as const, x: 22, y: 5 })), { t: 'goal', x: 38, y: 4 }, { t: 'door', x: 32.5, y: 6.5, w: 0.9, h: 5, dx: 0, dy: 4.9, sig: ['boss'], speed: 7 }).rect(32, 9, 1, 13);
  b.say(4, 7, 2, 'LAST CALL. EVERYTHING GOES ON ICE.', 6).say(4, 7, 1, 'It gets hot when it spits. Its lid opens: jump on top and go heavy ({heavy})!', 6);
  b.add({ t: 'record', x: 12, y: 10 }, { t: 'record', x: 26, y: 10 }, { t: 'record', x: 19, y: 13 }).sparks(8, 5, 12, 2);
  return b.build('bar4', 'On the Rocks', 0, 90);
}
export const ch1 = [lastOrders(), bottleNeck(), downTheHatch(), onTheRocks()];
