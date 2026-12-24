import { noInput, type Input, type Sim } from '../sim/sim';

const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v));
/** Steers the two through the start screen's lamp. They circle each other, always on opposite sides, or float side by side when posing for the looks menu. */
export function drift(s: Sim, t: number, posing: boolean): Input[] {
  return s.pl.map((P, p) => {
    if (posing) return { ...noInput(), x: lim((p ? 10.3 : 7.7) - P.cx - P.vx * 0.3, 0.7), y: lim((8 + Math.sin(t * 1.3 + p * 2) * 0.25 - P.cy - P.vy * 0.3) * 1.5, 0.7) };
    const w = 0.2, a = t * w - Math.PI / 2 + p * Math.PI, X = 9 + 2 * Math.cos(a), Y = 8.3 + 4.1 * Math.sin(a), vx = -2 * w * Math.sin(a), vy = 4.1 * w * Math.cos(a);
    return { ...noInput(), x: lim((X - P.cx) * 0.25 + (vx - P.vx) * 0.3, 0.3), y: lim((Y - P.cy) * 0.25 + (vy - P.vy) * 0.3, 0.3) };
  });
}
