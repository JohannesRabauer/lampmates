import { noInput, type Input, type Sim } from '../sim/sim';

const lim = (v: number, m: number) => Math.max(-m, Math.min(m, v)), W = 0.2, LIFT = 0.225; // LIFT holds against the hot oil, which carries wax up
/** Steers the two through the start screen's lamp. They circle each other, always on opposite sides, or float side by side when posing for the looks menu.
 *  The way ahead follows from where they are right now, never from a clock: otherwise they would have to push past each other to get to their places. */
export function drift(s: Sim, t: number, posing: boolean): Input[] {
  const [A, B] = s.pl, left = A.cx <= B.cx ? 0 : 1, angle = Math.atan2((A.cy - B.cy) / 4.1, (A.cx - B.cx) / 2);
  return s.pl.map((P, p) => {
    const go = (X: number, Y: number, vx: number, vy: number): Input => ({ ...noInput(), x: lim((X - P.cx) * 0.25 + (vx - P.vx) * 0.3, 0.15), y: lim((Y - P.cy) * 0.25 + (vy - P.vy) * 0.3, 0.15) - LIFT });
    if (posing) { const side = p === left ? -1 : 1, apart = Math.abs(A.cx - B.cx) > 1.9; return go(9 + side * 1.3, apart ? 8 + Math.sin(t * 1.3 + p * 2) * 0.25 : P.cy, 0, 0); } // sideways first, then level
    const a = angle + W * 0.4 + p * Math.PI; return go(9 + 2 * Math.cos(a), 8.3 + 4.1 * Math.sin(a), -2 * W * Math.sin(a), 4.1 * W * Math.cos(a));
  });
}
