import { T, type LevelDef } from '../sim/level';
import type { Sim } from '../sim/sim';

/** A place where the two have to fuse, and what to do once they are one ball. */
export interface Tip { x: number; y: number; r: number; text: string; open: (s: Sim) => boolean }

export function findTips(lv: LevelDef): Tip[] {
  const out: Tip[] = [], seen = new Set<number>(); if (lv.versus) return out;
  for (let k = 0; k < lv.w * lv.h; k++) {
    if (lv.tiles[k] !== T.SLAB || seen.has(k)) continue;
    const st = [k], cells: number[] = []; seen.add(k); while (st.length) { const c = st.pop()!; cells.push(c); for (const d of [1, -1, lv.w, -lv.w]) if (lv.tiles[c + d] === T.SLAB && !seen.has(c + d)) { seen.add(c + d); st.push(c + d); } }
    const xs = cells.map((c) => c % lv.w), ys = cells.map((c) => Math.floor(c / lv.w)), x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, y0 = Math.min(...ys), y1 = Math.max(...ys) + 1, floor = x1 - x0 > y1 - y0;
    out.push({ x: (x0 + x1) / 2, y: floor ? y1 + 1 : (y0 + y1) / 2, r: 7, text: floor ? 'Now jump: {expand}, and hold Heavy on the way down: {heavy}' : 'Now hold Heavy: {heavy}, and roll into the wall', open: (s) => cells.every((c) => s.tiles[c] === T.SLAB) });
  }
  lv.ents.forEach((d, i) => {
    if (d.t === 'plate' && d.need > 50) out.push({ x: d.x, y: d.y + 1, r: 6, text: 'Now hold Heavy on the plate: {heavy}', open: (s) => !s.ents[i].on });
    if (d.t === 'boss' && !d.kind) out.push({ x: d.x, y: d.floor + 1, r: 40, text: 'Now get on top of it and hold Heavy: {heavy}', open: (s) => !s.ents[i].dead });
    if (d.t === 'tip') out.push({ x: d.x, y: d.y + 1, r: d.r, text: 'Roll until one of you is on top, then split: {fuse}', open: () => true });
  });
  return out;
}
/** What the blobs say instead when one person plays both. */
export const ALONE: Record<string, string> = {
  'I will hold the plate. You go.': 'Stand on the plate and switch ({swap}). The one who stays holds the door open and follows later.',
  'Both hold Stick ({stick}) and touch: a wax strand! One hangs on, one swings.': 'Hang on to the ceiling ({stick}). Fetch your partner (hold {call}), switch ({swap}) and swing across!',
  'There is a plate down there. One dives and stays heavy, one goes ahead.': 'There is a plate down there. Dive onto it, keep holding Heavy ({heavy}) and switch ({swap}). The one who stays holds it down.',
};
/** The nearest tip that still matters. Both have to be around, or there is nobody to fuse with. */
export function tipNow(tips: Tip[], s: Sim): Tip | null {
  let best: Tip | null = null, bd = 1e9;
  for (const q of tips) { const d = Math.max(...s.pl.map((P) => Math.hypot(P.cx - q.x, (P.cy - q.y) * 1.4))); if (d < q.r && d < bd && q.open(s)) { bd = d; best = q; } }
  return best;
}
