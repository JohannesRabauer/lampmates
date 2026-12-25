import type { LevelDef } from '../sim/level';
import { CAMPAIGN, VERSUS } from '../sim/levels';
import { Sim, noInput, type Ev, type Input } from '../sim/sim';
import { pack, unpack } from '../sim/state';
import type { Look } from '../render/looks';

/** What the two games tell each other, in order and without loss. */
export type Msg =
  | { t: 'hi'; v: string; look: Look }
  | { t: 'begin'; id: string; run: number; looks: [Look, Look] }
  | { t: 'ev'; run: number; l: Ev[] }
  | { t: 'pause' } | { t: 'resume' } | { t: 'menu' } | { t: 'bye' };
/** A line to the other game. `tell` always arrives, `fast` may get lost or overtake. */
export interface Wire { tell(m: Msg): void; fast(d: Float64Array): void; close(): void; /** ms since the other one was heard */ quiet(): number; onTell: (m: Msg) => void; onFast: (d: Float64Array) => void; onGone: () => void }

/** Both must have the same levels and rules, or they would see different games. Raise NET when the messages or the rules change. */
const NET = 1;
export const VERSION = (() => { let h = NET; for (const c of JSON.stringify([...CAMPAIGN, ...VERSUS.map((v) => v.def)].map((l) => [l.id, l.w, l.h, l.ents, l.spawn, Array.from(l.tiles).join('')]))) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); })();

const BITS = ['expand', 'stick', 'heavy', 'slick', 'fuse', 'call'] as const, KEEP = 12;
const toBits = (i: Input) => BITS.reduce((a, k, b) => a | (i[k] ? 1 << b : 0), 0);
const fromBits = (x: number, y: number, m: number): Input => { const i = noInput(), c = (v: number) => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0); i.x = c(x); i.y = c(y); BITS.forEach((k, b) => (i[k] = !!((m >> b) & 1))); return i; };

/** Two games on two devices. The host's game counts. The guest plays ahead with its own buttons, so it feels no delay,
 *  and is put right by the host's state, on top of which it repeats what the host has not seen yet. */
export class Online {
  run = 0; ready = false; private base: Sim | null = null; private seq = 0; private ack = 0; private frame = 0; private seen = -1; time = 0;
  /** host: the guest's buttons still to be played. guest: own buttons the host has not confirmed */
  private line: { n: number; i: Input }[] = []; private last: Input = noInput(); private got = 0;
  constructor(public wire: Wire, public host: boolean) { wire.onFast = (d) => (host ? this.buttons(d) : this.state(d)); }
  get me() { return this.host ? 0 : 1; }
  begin(lv: LevelDef, run: number) { this.run = run; this.base = new Sim(lv); this.seq = this.ack = this.frame = this.got = 0; this.seen = -1; this.line = []; this.last = noInput(); this.fresh = null; }

  // ---- host
  private buttons(d: Float64Array) {
    if (d[0] !== this.run) return; const n = d[1];
    for (let k = 0; 2 + k * 3 + 2 < d.length; k++) { const q = n - k; if (q > this.got) this.line.push({ n: q, i: fromBits(d[2 + k * 3], d[3 + k * 3], d[4 + k * 3]) }); }
    this.got = Math.max(this.got, n); this.line.sort((a, b) => a.n - b.n);
  }
  /** The guest's buttons for the next step. Runs a little behind if the line stutters, and catches up without losing a tap. */
  take(): Input {
    const a = this.line.shift(); if (!a) return this.last; let i = a.i, n = a.n;
    while (this.line.length > 5) { const b = this.line.shift()!; for (const k of BITS) b.i[k] ||= i[k]; i = b.i; n = b.n; }
    this.ack = n; return (this.last = i);
  }
  /** After each step of the host. */
  share(s: Sim, time: number) {
    if (s.ev.length) this.wire.tell({ t: 'ev', run: this.run, l: s.ev.filter((e) => e.t !== 'chilled') });
    if (this.frame++ % 2 === 0 && this.base) this.wire.fast(Float64Array.from([this.run, this.frame, this.ack, time, ...pack(s, this.base)]));
  }

  // ---- guest
  private fresh: Float64Array | null = null;
  private state(d: Float64Array) { if (d[0] === this.run && d[1] > this.seen) { this.seen = d[1]; this.fresh = d; } }
  /** One step of the guest: takes over the newest state, repeats what is still on its way, and plays on. */
  play(s: Sim, mine: Input) {
    const d = this.fresh; this.fresh = null;
    if (d && this.base) { this.time = d[3]; unpack(s, this.base, d, 4); const ack = d[2]; this.line = this.line.filter((q) => q.n > ack).slice(-30); for (const q of this.line) this.ahead(s, q.i); }
    this.line.push({ n: ++this.seq, i: { ...mine } }); if (this.line.length > 60) this.line.shift();
    const o = [this.run, this.seq]; for (let k = 0; k < Math.min(KEEP, this.line.length); k++) { const i = this.line[this.line.length - 1 - k].i; o.push(i.x, i.y, toBits(i)); } this.wire.fast(Float64Array.from(o));
    this.ahead(s, mine);
  }
  private ahead(s: Sim, mine: Input) { if (this.seen < 0 || s.failed || (s.done && !s.lv.versus)) return; s.step([s.pl[0].inp, mine]); s.ev.length = 0; }
}
