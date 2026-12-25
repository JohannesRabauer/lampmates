// Level data model and the small builder used to author levels. World units are tiles, y points up.

export const T = {
  EMPTY: 0, WALL: 1, GLASS: 2, CRUMBLE: 3, SLAB: 4, SHARD: 5, UP: 6, DOWN: 7, SPEAKER: 8,
} as const;

export type Sig = string;

export type EntDef =
  | { t: 'plate'; x: number; y: number; w: number; need: number; sig: Sig; latch?: boolean }
  | { t: 'door'; x: number; y: number; w: number; h: number; dx: number; dy: number; sig: Sig[]; speed?: number; keep?: boolean }
  | { t: 'mover'; x: number; y: number; w: number; h: number; dx: number; dy: number; period: number; phase?: number; sig?: Sig[] }
  | { t: 'spinner'; x: number; y: number; w: number; h: number; speed: number }
  | { t: 'seesaw'; x: number; y: number; w: number; h: number }
  | { t: 'crate'; x: number; y: number; w: number; h: number; m?: number }
  | { t: 'ball'; x: number; y: number; r: number; m?: number }
  | { t: 'spark'; x: number; y: number }
  | { t: 'record'; x: number; y: number }
  | { t: 'lamp'; x: number; y: number }
  | { t: 'goal'; x: number; y: number }
  | { t: 'tip'; x: number; y: number; r: number } // shows how to fuse and split here
  | { t: 'say'; x: number; y: number; r: number; who: 0 | 1 | 2; text: string }
  | { t: 'chill'; x: number; y: number; x1: number; speed?: number }
  | { t: 'moth'; x: number; y: number; range?: number }
  | { t: 'beam'; x: number; y: number; ang: number; amp: number; period: number; len: number; half?: number; off?: Sig; phase?: number; cold?: number }
  | { t: 'fan'; x: number; y: number; w: number; h: number; ax: number; ay: number; sig?: Sig }
  | { t: 'boss'; x: number; y: number; x0: number; x1: number; floor: number; kind?: 'ice' | 'air' | 'vac' } // without a kind it is Frost
  | { t: 'cube'; x: number; y: number } // an ice cube, asleep until the ice machine throws it
  | { t: 'glow'; x: number; y: number; r: number; c: number };

/** One leg of a known way through the level. Used by the automatic playthrough, not by the game. */
export interface Leg { air?: boolean;
  who: 0 | 1 | 2; // 2 = both (fused, or steering the same way)
  x: number; y: number; r: number;
  hold?: Partial<Record<'stick' | 'heavy' | 'slick', boolean>>;
  other?: Partial<Record<'stick' | 'heavy' | 'slick', boolean>>; // what the idle partner holds
  act?: 'fuse' | 'split' | 'call' | 'wait'; // performed once when the leg is reached
  sig?: Sig; // leg is reached when this signal is on (instead of position only)
  secs?: number; // wait duration
}

export type VersusMode = 'sumo' | 'ball' | 'rush' | 'king';

/** Hits a boss takes, and half its width and height. */
export const BOSS = { frost: { hits: 5, hw: 2, hh: 0.75 }, ice: { hits: 3, hw: 1.8, hh: 1.28 }, air: { hits: 4, hw: 2.2, hh: 0.9 }, vac: { hits: 4, hw: 2.15, hh: 0.95 } } as const;
export const bossOf = (d: EntDef) => BOSS[(d.t === 'boss' && d.kind) || 'frost'];

export interface LevelDef {
  id: string; name: string; theme: 0 | 1 | 2 | 3 | 4;
  w: number; h: number;
  tiles: Uint8Array; oil: Uint8Array;
  ents: EntDef[];
  spawn: [number, number][];
  legs: Leg[];
  par: number;
  versus?: VersusMode;
  ambient?: number;
  /** slanted side walls: half width w0 at height y0 narrowing to w1 at y1, around cx */
  taper?: { cx: number; y0: number; w0: number; y1: number; w1: number };
}

export class Builder {
  tiles: Uint8Array; oil: Uint8Array;
  ents: EntDef[] = []; legs: Leg[] = [];
  spawn: [number, number][] = [];
  /** cursor column and current ground height */
  x = 0; g = 3;
  constructor(public w: number, public h: number) {
    this.tiles = new Uint8Array(w * h); this.oil = new Uint8Array(w * h);
  }
  set(x: number, y: number, m: number) { if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.tiles[y * this.w + x] = m; }
  rect(x: number, y: number, w: number, h: number, m: number = T.WALL) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, m);
    return this;
  }
  /** hollow out a room */
  room(x: number, y: number, w: number, h: number) { return this.rect(x, y, w, h, T.EMPTY); }
  pool(x: number, y: number, w: number, h: number) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++)
      if (i >= 0 && j >= 0 && i < this.w && j < this.h) this.oil[j * this.w + i] = 1;
    return this;
  }
  /** solid ground from the bottom up to the current height */
  run(n: number, m: number = T.WALL) {
    this.rect(this.x, 0, n, this.g, T.WALL);
    if (m !== T.WALL) this.rect(this.x, this.g - 1, n, 1, m);
    this.x += n; return this;
  }
  rise(k: number) { this.g += k; return this; }
  /** bottomless gap, or a pit whose floor at `shards` height is covered in cold shards */
  gap(n: number, shards = 0) {
    if (shards > 0) { this.rect(this.x, 0, n, shards - 1); this.rect(this.x, shards - 1, n, 1, T.SHARD); }
    this.x += n; return this;
  }
  up(k: number) { for (let i = 0; i < k; i++) { this.rect(this.x, 0, 1, this.g); this.set(this.x, this.g, T.UP); this.g++; this.x++; } return this; }
  down(k: number) { for (let i = 0; i < k; i++) { this.g--; this.rect(this.x, 0, 1, this.g); this.set(this.x, this.g, T.DOWN); this.x++; } return this; }
  add(...e: EntDef[]) { this.ents.push(...e); return this; }
  sparks(x: number, y: number, n: number, dx = 1.2, dy = 0, arc = 0) {
    for (let i = 0; i < n; i++) {
      const u = n > 1 ? i / (n - 1) : 0;
      this.ents.push({ t: 'spark', x: x + i * dx, y: y + i * dy + arc * 4 * u * (1 - u) });
    }
    return this;
  }
  say(x: number, y: number, who: 0 | 1 | 2, text: string, r = 3.5) { return this.add({ t: 'say', x, y, r, who, text }); }
  leg(who: 0 | 1 | 2, x: number, y: number, o: Partial<Leg> = {}) { this.legs.push({ who, x, y, r: 1.2, ...o }); return this; }
  build(id: string, name: string, theme: LevelDef['theme'], par: number, o: Partial<LevelDef> = {}): LevelDef {
    return { id, name, theme, par, w: this.w, h: this.h, tiles: this.tiles, oil: this.oil, ents: this.ents, spawn: this.spawn, legs: this.legs, ...o };
  }
}
