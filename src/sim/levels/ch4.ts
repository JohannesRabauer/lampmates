import { Builder, T, type LevelDef } from '../level';

// Chapter 4: the roof. Wind, height, and Frost.
function nightAir(): LevelDef {
  const b = new Builder(146, 36); b.spawn = [[4, 9], [6.2, 9]]; b.g = 8;
  b.rect(0, 0, 2, 36).rect(14, 0, 1, 8).run(14).gap(9).add({ t: 'fan', x: 18.5, y: 4, w: 10, h: 12, ax: 13, ay: 10 }).say(8, 9, 0, 'Wind! Light wax flies far.', 3).sparks(15, 12, 5, 1.8, 0, 0.6).run(9).leg(2, 27, 9);
  b.gap(7).add({ t: 'fan', x: 36.5, y: 4, w: 9, h: 14, ax: -10, ay: 0 }).say(30, 9, 1, 'Headwind. Heavy wax does not care about wind.', 2.6).run(8).add({ t: 'lamp', x: 44, y: 8 }).sparks(34, 11, 4, 1.4, 0, 0.4).leg(2, 43, 9);
  b.rise(6).run(5).rect(47, 5, 1, 8, T.GLASS).add({ t: 'crate', x: 41.5, y: 9.1, w: 2, h: 2 }, { t: 'moth', x: 46, y: 17 }, { t: 'tip', x: 44.5, y: 8, r: 3.4 }).leg(2, 44.5, 9, { act: 'fuse', r: 2 }).leg(2, 45.4, 9, { act: 'split', r: 1.8 }).leg(2, 50, 15, { r: 1.6 });
  b.gap(24).add({ t: 'mover', x: 55, y: 13.6, w: 4, h: 0.6, dx: 0, dy: 3.4, period: 5 }, { t: 'mover', x: 60.5, y: 16.6, w: 4, h: 0.6, dx: 5.5, dy: 0, period: 5, phase: 0.5 }, { t: 'spinner', x: 74.5, y: 18.6, w: 4, h: 0.6, speed: 1.3 }, { t: 'moth', x: 63, y: 24 }, { t: 'record', x: 70.5, y: 18.6 }).sparks(55, 20, 7, 2.6, -0.2).leg(2, 55, 17, { r: 1.8 }).leg(2, 62, 18, { r: 2.4 }).rect(69, 0, 3, 15).leg(2, 70.5, 16, { r: 1.5 });
  b.g = 13; b.run(10).add({ t: 'lamp', x: 79, y: 13 }).leg(2, 78, 14, { act: 'wait', secs: 0.9, r: 1.3 });
  b.rect(85, 16, 6, 20).gap(13).rect(96, 0, 2, 12).rect(85, 8, 11, 1).rect(96, 8, 1, 4, T.GLASS).leg(0, 83, 14, { other: { heavy: true }, r: 1.4 }).leg(0, 86.5, 15.2, { hold: { stick: true }, other: { heavy: true }, r: 1 }).leg(0, 90, 15.1, { hold: { stick: true }, other: { heavy: true }, r: 0.9 }).leg(1, 88, 15, { hold: { stick: true }, other: { stick: true }, r: 1.3 }).leg(1, 98.8, 13, { hold: { stick: true }, other: { stick: true }, r: 1.7, act: 'call' }).add({ t: 'record', x: 91.6, y: 12.4 }).sparks(91.6, 11, 3, 1.4, 0.3);
  b.g = 12; b.run(9).add({ t: 'lamp', x: 101.3, y: 12 }, { t: 'chill', x: 104, y: 12.6, x1: 106.8, speed: 2 });
  b.gap(12).add({ t: 'fan', x: 112, y: 0, w: 13, h: 17, ax: 3, ay: 33 }, { t: 'beam', x: 112, y: 28, ang: -Math.PI / 2, amp: 0.5, period: 6, len: 17, half: 0.14, cold: 24 }).sparks(108, 16, 5, 1.8, 0, 0.4).rise(5).run(22).rect(120, 8, 1, 8, T.GLASS).leg(2, 121, 18, { r: 1.6 });
  b.add({ t: 'chill', x: 124, y: 17.6, x1: 133, speed: 3 }, { t: 'moth', x: 130, y: 23 }, { t: 'record', x: 128, y: 21.3 }, { t: 'goal', x: 137, y: 17 }).rect(126, 19, 4, 1).leg(2, 137, 18);
  return b.build('roof1', 'Night Air', 3, 85);
}

function highVoltage(): LevelDef {
  const b = new Builder(154, 40); b.spawn = [[4, 5], [6.2, 5]]; b.g = 4;
  b.rect(0, 0, 2, 40).run(12).gap(18, 1).rect(16, 0, 2, 4).rect(16, 3, 2, 1, T.SPEAKER).add({ t: 'spinner', x: 24, y: 8, w: 7, h: 0.7, speed: 1.7 }, { t: 'moth', x: 25, y: 14 }).sparks(17, 9, 5, 2.6).say(8, 5, 1, 'I can see the sign. Do not look down.', 3).rise(4).run(8).add({ t: 'lamp', x: 33, y: 8 }).leg(2, 33, 9);
  // two watchers over the dark
  b.run(20).rect(41, 8, 2, 2).rect(49, 8, 2, 2).add({ t: 'beam', x: 42, y: 21, ang: -Math.PI / 2, amp: 0.7, period: 5, len: 16, half: 0.15 }, { t: 'beam', x: 50, y: 21, ang: -Math.PI / 2, amp: 0.7, period: 5, len: 16, half: 0.15, phase: 0.5 }, { t: 'chill', x: 44, y: 8.6, x1: 47.4, speed: 2.2 }, { t: 'record', x: 46, y: 17.6 }).sparks(44, 9, 3, 1.4).add({ t: 'lamp', x: 55.5, y: 8 }).leg(2, 55, 9);
  // wind shaft with a valve
  b.add({ t: 'plate', x: 53, y: 8, w: 2, need: 10, sig: 'w' }, { t: 'fan', x: 63.5, y: 0, w: 9, h: 22, ax: 0, ay: 37, sig: 'w' }).gap(10).rect(59, 3, 9, 1, T.GLASS).rect(58, 12, 1, 28).say(55.6, 9, 0, 'You blow, I fly. Then I open the valve for you.', 1.6);
  b.g = 21; b.run(9).rect(68, 0, 1, 20, T.GLASS).rect(58, 12, 1, 28, T.GLASS).add({ t: 'plate', x: 73, y: 21, w: 2.4, need: 10, sig: 'w', latch: true }, { t: 'record', x: 60.2, y: 23 }, { t: 'lamp', x: 75.4, y: 21 }).sparks(62.5, 11, 4, 0, 2.6).leg(0, 53, 9, { sig: 'w' }).leg(1, 73, 22, { other: { heavy: true }, act: 'call' });
  // slide, leap, slide
  b.down(10).run(3).up(3).gap(8).sparks(80, 20.6, 6, 1.4, -1.3).g = 11; b.run(3).down(5).run(3).up(3).gap(8).sparks(94, 16, 4, 1.4, 0, 0.6); b.g = 7; b.run(9).add({ t: 'lamp', x: 127, y: 7 }).leg(2, 103, 12, { hold: { slick: true }, r: 2 }).leg(2, 127, 8, { hold: { slick: true }, r: 1.8 });
  // fused drop through the skylight
  b.rect(131, 7, 1, 7, T.GLASS).run(8).add({ t: 'plate', x: 128.8, y: 7, w: 2.6, need: 56, sig: 'q', latch: true }, { t: 'mover', x: 124.6, y: 9.6, w: 3, h: 0.6, dx: 0, dy: 4.6, period: 5, sig: ['q'] }).leg(2, 127, 8, { act: 'fuse', r: 2.4 }).leg(2, 128.8, 8, { hold: { heavy: true }, sig: 'q' }).leg(2, 134, 8.4, { r: 1.8 });
  b.add({ t: 'record', x: 128, y: 19 }).gap(6, 1).rect(146, 0, 8, 7).rect(152, 0, 2, 40).add({ t: 'chill', x: 146.6, y: 7.6, x1: 148.4, speed: 1.2 }, { t: 'moth', x: 143, y: 12 }, { t: 'moth', x: 147, y: 13 }, { t: 'goal', x: 149.6, y: 7 }).sparks(138, 10, 4, 1.5, 0, 0.6).leg(2, 149, 8.4);
  return b.build('roof2', 'High Voltage', 3, 95);
}

function frost(): LevelDef {
  const b = new Builder(44, 24); b.spawn = [[6, 5], [8.2, 5]]; b.g = 4; b.rect(0, 0, 2, 24).rect(42, 0, 2, 24).run(44);
  b.rect(2, 8, 5, 1).rect(37, 8, 5, 1).add({ t: 'lamp', x: 4, y: 4 }, { t: 'lamp', x: 40, y: 4 }, { t: 'boss', x: 22, y: 13, x0: 6, x1: 38, floor: 4 }, { t: 'goal', x: 22, y: 4 });
  b.say(6, 5, 2, 'TWO HEAT SOURCES. PLEASE SWITCH OFF.', 6).say(8, 5, 0, 'It drops when we are under it. Alone we are too light. Melt together ({fuse}), get on top and go heavy ({heavy})!', 6).add({ t: 'record', x: 4, y: 10 }, { t: 'record', x: 38, y: 7.8 }, { t: 'record', x: 22, y: 9 }).sparks(12, 6, 11, 2);
  return b.build('roof3', 'Frost', 3, 120);
}
export const ch4 = [nightAir(), highVoltage(), frost()];
