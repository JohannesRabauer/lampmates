import { N, RR, noInput, type Sim } from '../sim/sim';
import type { Look } from './looks';
import { Renderer } from './renderer';

export interface Pose { mood?: 'happy' | 'sad' | 'oh' | 'grim' | 'love' | 'sleep'; lx?: number; ly?: number; sx?: number; sy?: number; seed?: number; arm?: number }
/** Half the height of a portrait in tiles, with room for hats, and its size in pixels. */
export const VIEW = 1.95, SIZE = 512;

/** Paints single blobs for the story pictures with the wax, faces and costumes of the game itself. */
let r: Renderer | null = null, broken = false, looks: Look[] = [{ c: 0, h: 0, e: 0, x: 0 }, { c: 0, h: 0, e: 0, x: 0 }];
export function dress(l: Look[]) { looks = l.map((q) => ({ ...q })); r?.setLooks(looks); }
/** The light a blob throws, as "r,g,b". */
export function shine(p: number) { const m = r?.pal[p === 1 ? 1 : 0].main ?? (p === 1 ? [0.42, 0.45, 1] : [1, 0.42, 0.22]); return m.map((v) => Math.round(Math.min(1, v) * 255)).join(); }

/** who: 0 Mango, 1 Plum, 2 both in one. The result is only valid until the next call. */
export function portrait(who: number, t: number, o: Pose): HTMLCanvasElement | null {
  if (broken) return null;
  if (!r) try { r = new Renderer(document.createElement('canvas'), true); r.size(SIZE, SIZE); r.setLooks(looks); } catch { broken = true; return null; }
  const seed = o.seed ?? who * 3, m = o.mood ?? 'happy', lx = o.lx ?? 0, ly = o.ly ?? 0, n = who === 2 ? 2 * N : N, x: number[] = [], y: number[] = [], ring: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (who === 2 ? Math.PI / 2 : 0), k = RR * (1 + 0.035 * Math.sin(a * 3 + t * 1.7 + seed) + 0.025 * Math.sin(a * 5 - t * 1.3 + seed)), j = who === 1 ? N + i : i;
    x[j] = Math.cos(a) * k * (o.sx ?? 1); y[j] = Math.sin(a) * k * (o.sy ?? 1); ring.push(j);
  }
  const p = who === 1 ? 1 : 0, zero = new Array(2 * N).fill(0), pl = [0, 1].map(() => ({ cx: 0, cy: 0, bx: 0, by: 0, vx: 0, vy: 0, hp: 100, cold: 0, puff: 0, air: 0, alive: true, inp: noInput() }));
  const sim = { x, y, vx: zero, vy: zero, pl, blobs: [{ ring, mem: who === 2 ? [0, 1] : [p] }] } as unknown as Sim;
  return r.portrait(sim, p, t, () => {
    const P = pl[p]; P.vx = lx * 6; P.vy = -ly * 6; r!.look[p] = lx * 0.95; r!.mood[p] = m === 'oh' ? 1 : 0; r!.tilt[p] = 0.05 * Math.sin(t * 1.3 + seed);
    P.inp.heavy = m === 'grim'; P.hp = m === 'sad' ? 20 : 100; r!.blink[p] = m === 'sleep' || Math.sin(t * 1.1 + seed * 2) > 0.985 ? -0.05 : 1;
  }, o.arm);
}
