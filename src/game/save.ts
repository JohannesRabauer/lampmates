import type { Look } from '../render/looks';
import { CAMPAIGN } from '../sim/levels';
import { browserLang, type Lang } from './i18n';
import { addRecords, moveUnlocked, moveUnlocked2, type Best } from './skins';

/** `picked`: the player chose the language, otherwise the browser decides. */
export interface Save { v: number; unlocked: number; best: Record<string, Best>; music: number; sound: number; seen: boolean; lang: Lang; picked?: boolean; looks: [Look, Look] }
const KEY = 'lampmates.save.1', plain = (): Look => ({ c: 0, h: 0, e: 0, x: 0 });
export const newSave = (): Save => ({ v: 3, unlocked: 0, best: {}, music: 70, sound: 80, seen: false, lang: 'en', looks: [plain(), plain()] });

export function readSave(): Save {
  const s = newSave();
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}'); if (o.unlocked !== undefined && !o.v) { o.unlocked = moveUnlocked(o.unlocked); o.seen = false; o.v = 2; } if (o.v === 2) { o.unlocked = moveUnlocked2(o.unlocked ?? 0); o.v = 3; } if (o.lang === 'en') o.picked = true; /* German was the default, so English was a choice */ Object.assign(s, o); } catch { /* storage may be blocked */ }
  if (!s.picked) s.lang = browserLang(navigator.languages ?? [navigator.language]); return s;
}
export function writeSave(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* fine without */ } }

// ------------------------------------------------------------- the save game as a code to take along
/** Levels by number in the code. Only ever add new ones at the end, or old codes point to the wrong level. */
export const IDS = ['bar1', 'bar2', 'bar3', 'bar4', 'cel1', 'cel2', 'cel3', 'dis1', 'dis2', 'dis3', 'dis4', 'roof1', 'roof2', 'roof3', 'cel4'];
const MARK = 'LM1-', int = (v: number, m: number) => Math.min(m, Math.max(0, Math.round(v) || 0));
const sum = (b: number[]) => { let c = 0xffff; for (const x of b) { c ^= x << 8; for (let i = 0; i < 8; i++) c = c & 0x8000 ? ((c << 1) ^ 0x1021) & 0xffff : (c << 1) & 0xffff; } return c; };

export function toCode(s: Save): string {
  const b = [s.unlocked ? IDS.indexOf(CAMPAIGN[Math.min(s.unlocked, CAMPAIGN.length) - 1].id) + 1 : 0, s.seen ? 1 : 0]; for (const l of s.looks) b.push((l.c << 4) | l.h, (l.e << 4) | l.x);
  IDS.forEach((id, i) => { const q = s.best[id]; if (!q) return; const c = int(q.time * 100, 0xffffff); b.push(i, c >> 16, (c >> 8) & 255, c & 255, (int(q.records, 3) << 3) | ((q.mask ?? 0) & 7), int(q.sparks, 255)); });
  const c = sum(b); b.push(c >> 8, c & 255); return MARK + btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
/** Finds the code anywhere in a text, so a whole file or message will do. null if there is none or a piece is missing. */
export function fromCode(text: string): Save | null { return parse(text) ?? parse(text.replace(/\s+/g, '')); /* mail programs break long lines */ }
function parse(text: string): Save | null {
  const m = text.match(/LM1-([A-Za-z0-9_-]+)/); if (!m) return null; let b: number[];
  try { b = [...atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))].map((c) => c.charCodeAt(0)); } catch { return null; }
  if (b.length < 8 || (b.length - 8) % 6) return null; const d = b.slice(0, -2); if (sum(d) !== b[b.length - 2] * 256 + b[b.length - 1]) return null;
  const s = newSave(), look = (i: number): Look => ({ c: d[i] >> 4, h: d[i] & 15, e: d[i + 1] >> 4, x: d[i + 1] & 15 }); s.unlocked = d[0] ? CAMPAIGN.findIndex((l) => l.id === IDS[d[0] - 1]) + 1 : 0; s.seen = !!d[1]; s.looks = [look(2), look(4)];
  for (let i = 6; i < d.length; i += 6) { const id = IDS[d[i]]; if (id) s.best[id] = { time: ((d[i + 1] << 16) | (d[i + 2] << 8) | d[i + 3]) / 100, records: (d[i + 4] >> 3) & 3, mask: d[i + 4] & 7, sparks: d[i + 5] }; }
  return s;
}
/** The best of both, so loading can never lose anything. Settings stay as they are on this device. */
export function mergeSave(a: Save, b: Save): Save {
  const best = { ...a.best }; for (const [id, q] of Object.entries(b.best)) { const o = best[id]; if (!o) { best[id] = q; continue; } const r = addRecords(o, q.mask ?? 0); best[id] = { time: Math.min(o.time, q.time), sparks: Math.max(o.sparks, q.sparks), mask: r.mask, records: Math.max(r.records, q.records) }; }
  return { ...a, best, unlocked: Math.max(a.unlocked, b.unlocked), seen: a.seen || b.seen, looks: a.unlocked ? a.looks : b.looks };
}
