import type { Look } from '../render/looks';
/** One new look for every finished level, two for the last one. `at` = levels finished. */
export interface Piece { slot: keyof Look; id: number; name: string; at: number }
export const PIECES: Piece[] = [
  { slot: 'c', id: 0, name: 'Classic', at: 0 }, { slot: 'c', id: 1, name: 'Woodruff', at: 2 }, { slot: 'c', id: 2, name: 'Flamingo', at: 5 }, { slot: 'c', id: 3, name: 'Rainbow', at: 8 }, { slot: 'c', id: 4, name: 'Gold', at: 11 }, { slot: 'c', id: 5, name: 'Ice cold', at: 12 },
  { slot: 'h', id: 0, name: 'No hat', at: 0 }, { slot: 'h', id: 1, name: 'Flower', at: 1 }, { slot: 'h', id: 2, name: 'Party hat', at: 3 }, { slot: 'h', id: 3, name: 'Top hat', at: 6 }, { slot: 'h', id: 4, name: 'Headphones', at: 9 }, { slot: 'h', id: 5, name: 'Crown', at: 12 },
  { slot: 'e', id: 0, name: 'Normal', at: 0 }, { slot: 'e', id: 1, name: 'Cyclops', at: 4 }, { slot: 'e', id: 2, name: 'Sunglasses', at: 7 }, { slot: 'e', id: 3, name: 'Hearts', at: 10 },
];
export const SLOTS: [keyof Look, string][] = [['c', 'Colour'], ['h', 'Hat'], ['e', 'Eyes']];
export const pieceName = (slot: keyof Look, id: number) => PIECES.find((p) => p.slot === slot && p.id === id)?.name ?? '';
export const newAt = (finished: number) => PIECES.filter((p) => p.at === finished && finished > 0);
/** The next unlocked piece in a slot. Both blobs never share a special colour, or nobody could tell them apart. */
export function nextPiece(slot: keyof Look, cur: number, finished: number, other: number): number {
  const l = PIECES.filter((p) => p.slot === slot && p.at <= finished && !(slot === 'c' && p.id > 0 && p.id === other)).map((p) => p.id); return l[(l.indexOf(cur) + 1) % l.length];
}
/** Saved looks may come from an older or edited save: keep only what is unlocked. */
export function cleanLooks(raw: unknown, finished: number): [Look, Look] {
  const one = (r: Partial<Look> | undefined): Look => { const f = (s: keyof Look) => (PIECES.some((p) => p.slot === s && p.id === r?.[s] && p.at <= finished) ? r![s]! : 0); return { c: f('c'), h: f('h'), e: f('e') }; };
  const a = Array.isArray(raw) ? raw : [], l: [Look, Look] = [one(a[0]), one(a[1])]; if (l[0].c && l[0].c === l[1].c) l[1].c = 0; return l;
}
