import type { Look } from '../render/looks';
import { PICTURES } from './story';
/** `at` = levels finished, `rec` = records found. Every finished level brings something, and so do the records. */
export interface Piece { slot: keyof Look; id: number; name: string; at?: number; rec?: number }
export const PIECES: Piece[] = [
  { slot: 'c', id: 0, name: 'Classic', at: 0 }, { slot: 'c', id: 1, name: 'Woodruff', at: 2 }, { slot: 'c', id: 2, name: 'Flamingo', at: 5 }, { slot: 'c', id: 3, name: 'Rainbow', at: 8 }, { slot: 'c', id: 4, name: 'Gold', at: 11 }, { slot: 'c', id: 5, name: 'Ice cold', at: 14 }, { slot: 'c', id: 6, name: 'Starry night', rec: 19 }, { slot: 'c', id: 7, name: 'Mirrorball', rec: 35 },
  { slot: 'h', id: 0, name: 'No hat', at: 0 }, { slot: 'h', id: 1, name: 'Flower', at: 1 }, { slot: 'h', id: 2, name: 'Party hat', at: 3 }, { slot: 'h', id: 3, name: 'Top hat', at: 6 }, { slot: 'h', id: 4, name: 'Headphones', at: 9 }, { slot: 'h', id: 5, name: 'Crown', at: 15 }, { slot: 'h', id: 6, name: 'Bunny ears', rec: 9 }, { slot: 'h', id: 7, name: 'Disco helmet', rec: 29 },
  { slot: 'e', id: 0, name: 'Normal', at: 0 }, { slot: 'e', id: 1, name: 'Cyclops', at: 4 }, { slot: 'e', id: 2, name: 'Sunglasses', at: 7 }, { slot: 'e', id: 3, name: 'Hearts', at: 10 }, { slot: 'e', id: 4, name: 'Stars', rec: 4 },
  { slot: 'x', id: 0, name: 'Nothing', at: 0 }, { slot: 'x', id: 1, name: 'Moustache', at: 12 }, { slot: 'x', id: 2, name: 'Bow tie', at: 13 },
];
export const SLOTS: [keyof Look, string][] = [['c', 'Colour'], ['h', 'Hat'], ['e', 'Eyes'], ['x', 'Extra']];
export const pieceName = (slot: keyof Look, id: number) => PIECES.find((p) => p.slot === slot && p.id === id)?.name ?? '';
export const has = (p: Piece, finished: number, recs: number) => (p.rec !== undefined ? recs >= p.rec : p.at! <= finished);
export const newAt = (finished: number) => PIECES.filter((p) => p.at === finished && finished > 0);
/** Everything the records bring, in order. */
export const REWARDS = [...PIECES.filter((p) => p.rec !== undefined).map((p) => ({ rec: p.rec!, name: p.name, slot: p.slot as keyof Look | undefined, s: '' })), ...PICTURES.map((p) => ({ rec: p.rec, name: p.name, slot: undefined, s: p.s }))].sort((a, b) => a.rec - b.rec);
/** The next unlocked piece in a slot. Both blobs never share a special colour, or nobody could tell them apart. */
export function nextPiece(slot: keyof Look, cur: number, finished: number, other: number, recs = 0): number {
  const l = PIECES.filter((p) => p.slot === slot && has(p, finished, recs) && !(slot === 'c' && p.id > 0 && p.id === other)).map((p) => p.id); return l[(l.indexOf(cur) + 1) % l.length];
}
/** Saved looks may come from an older or edited save: keep only what is unlocked. */
export function cleanLooks(raw: unknown, finished: number, recs = 0): [Look, Look] {
  const one = (r: Partial<Look> | undefined): Look => { const f = (s: keyof Look) => (PIECES.some((p) => p.slot === s && p.id === r?.[s] && has(p, finished, recs)) ? r![s]! : 0); return { c: f('c'), h: f('h'), e: f('e'), x: f('x') }; };
  const a = Array.isArray(raw) ? raw : [], l: [Look, Look] = [one(a[0]), one(a[1])]; if (l[0].c && l[0].c === l[1].c) l[1].c = 0; return l;
}

export interface Best { time: number; records: number; sparks: number; mask?: number }
const bits = (m: number) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1);
/** Records add up over several visits: mask says which ones were found. Older saves only know how many. */
export const addRecords = (old: Best | undefined, mask: number) => { const m = (old?.mask ?? 0) | mask; return { mask: m, records: Math.max(old?.records ?? 0, bits(m)) }; };
/** Saves from before the two boss levels: they came in after the 3rd and after the 9th level. */
export const moveUnlocked = (n: number) => (n > 9 ? n + 2 : n > 3 ? n + 1 : n);
/** Saves from before the air conditioner, which came in after the 7th level. */
export const moveUnlocked2 = (n: number) => (n > 7 ? n + 1 : n);
