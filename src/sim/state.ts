import type { Blob, Sim } from './sim';

type Flat = Record<string, unknown>;
/** Everything that changes while playing, as a flat list of numbers. The same walk writes and reads, so the two cannot drift apart.
 *  Things that are still as they were at the start of the level cost one bit. */
function walk(s: Sim, base: Sim, n: (v: number) => number) {
  // numbers and flags of an object, in the order the object was made
  const obj = (o: Flat, like: Flat) => { for (const k of Object.keys(like)) { const v = like[k]; if (typeof v === 'number') o[k] = n(o[k] as number); else if (typeof v === 'boolean') o[k] = !!n(o[k] ? 1 : 0); else if (k === 'prev' || k === 'inp') obj(o[k] as Flat, v as Flat); } };
  const list = (a: number[]) => { const l = n(a.length); a.length = Math.min(l, 1e4); for (let k = 0; k < a.length; k++) a[k] = n(a[k] ?? 0); return a; };
  const floats = (a: Float64Array) => { const l = n(a.length), o = a.length === l ? a : new Float64Array(l); for (let k = 0; k < l; k++) o[k] = n(o[k]); return o; };
  const some = <T>(a: T[], same: (i: number) => boolean, one: (i: number) => void, reset: (i: number) => void) => {
    for (let i = 0; i < a.length; i += 30) { let m = 0; for (let k = i; k < Math.min(i + 30, a.length); k++) if (!same(k)) m |= 1 << (k - i); m = n(m); for (let k = i; k < Math.min(i + 30, a.length); k++) if ((m >> (k - i)) & 1) one(k); else reset(k); }
  };
  const flat = <T extends object>(a: T[], b: T[]) => some(a, (i) => Object.keys(b[i]).every((k) => typeof (b[i] as Flat)[k] === 'object' || Object.is((a[i] as Flat)[k], (b[i] as Flat)[k])), (i) => obj(a[i] as Flat, b[i] as Flat), (i) => { for (const k of Object.keys(b[i])) if (typeof (b[i] as Flat)[k] !== 'object') (a[i] as Flat)[k] = (b[i] as Flat)[k]; });
  for (const a of [s.x, s.y, s.px, s.py, s.vx, s.vy, s.kx, s.ky]) floats(a);
  const nb = n(s.blobs.length); s.blobs.length = Math.min(nb, 2);
  for (let k = 0; k < s.blobs.length; k++) { const b = (s.blobs[k] ??= { mem: [], ring: [], age: 0, e0: new Float64Array(), b0: new Float64Array(), c0: new Float64Array(), a0: 0, bad: 0, sz: 1 } as Blob); list(b.mem); list(b.ring); b.age = n(b.age); b.e0 = floats(b.e0); b.b0 = floats(b.b0); b.c0 = floats(b.c0); b.a0 = n(b.a0); b.bad = n(b.bad); b.sz = n(b.sz); }
  s.pl.forEach((P, p) => obj(P as unknown as Flat, base.pl[p] as unknown as Flat));
  for (const b of s.bodies) b.ghost ??= false; for (const b of base.bodies) b.ghost ??= false;
  flat(s.bodies, base.bodies); flat(s.ents, base.ents);
  const cut: number[] = []; for (let i = 0; i < s.tiles.length; i++) if (s.tiles[i] !== base.tiles[i]) cut.push(i, s.tiles[i]);
  list(cut); s.tiles.set(base.tiles); for (let k = 0; k + 1 < cut.length; k += 2) s.tiles[cut[k]] = cut[k + 1];
  const sigs = [...new Set([...s.lv.ents.flatMap((d) => (d.t === 'plate' ? [d.sig] : [])), 'boss'])]; for (const k of sigs) { const on = !!n(s.sig[k] ? 1 : 0); if (on || k in s.sig) s.sig[k] = on; }
  for (const k of ['t', 'strand', 'guard', 'soft', 'records', 'mask', 'deaths', 'clock', 'serve', 'rng', 'zone', 'rng2', 'bumpT', 'roundT', 'touching'] as const) s[k] = n(s[k]);
  s.done = !!n(s.done ? 1 : 0); s.failed = !!n(s.failed ? 1 : 0); s.drop = !!n(s.drop ? 1 : 0); list(s.check); list(s.score); list(s.pv);
}
export function pack(s: Sim, base: Sim): number[] { const o: number[] = []; walk(s, base, (v) => (o.push(v), v)); return o; }
/** Puts a packed state into a game of the same level. */
export function unpack(s: Sim, base: Sim, d: ArrayLike<number>, at = 0) { walk(s, base, () => { if (at >= d.length) throw new Error('state cut short'); return d[at++]; }); s.ev.length = 0; }
