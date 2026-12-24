import { noInput, type Input, type Sim } from '../sim/sim';

/** Versus opponent. Reacts late and aims a little off on purpose. */
export class Bot {
  t = 0; hold = 0; aim = 0; heavy = 0;
  constructor(public p: number) {}
  think(s: Sim): Input {
    const o = noInput(), me = s.pl[this.p], he = s.pl[1 - this.p], m = s.lv.versus, w = s.lv.w; if (!me.alive) return o;
    this.t -= 1 / 60; this.hold -= 1 / 60; this.heavy -= 1 / 60; let tx = he.cx, ty = he.cy, heavy = false;
    if (m === 'sumo') { const mid = w / 2, d = he.cx - me.cx; tx = he.alive ? he.cx : mid; heavy = Math.abs(d) < 2.6 && Math.abs(he.vx) > 2.5; if (Math.abs(me.cx - mid) > 6.2 && Math.sign(me.cx - mid) === Math.sign(me.vx || 1)) { tx = mid; heavy = false; } }
    if (m === 'ball') { const b = s.bodies.find((q) => q.tag === 'ball')!, own = this.p === 0 ? 0 : w, dir = this.p === 0 ? 1 : -1; tx = b.x - dir * 1.5; ty = b.y; if ((b.x - me.cx) * dir < 0.4) tx = own + dir * Math.max(3.4, Math.abs(b.x - own) - 4); heavy = Math.abs(b.x - me.cx) < 2.2 && b.y < me.cy + 0.6 && (b.x - me.cx) * dir > 0 && me.cnt > 0; }
    if (m === 'rush') { let best = 1e9; for (const e of s.ents) if (e.d.t === 'spark' && !e.dead) { const c = Math.abs(e.x - me.cx) + Math.abs(e.y - me.cy) * 1.7; if (c < best) { best = c; tx = e.x; ty = e.y; } } heavy = Math.hypot(he.cx - me.cx, he.cy - me.cy) < 2 && s.score[1 - this.p] > 0; }
    if (m === 'king') { const z = s.zoneAt(); tx = z[0]; ty = z[1]; if (Math.hypot(he.cx - z[0], he.cy - z[1]) < 2.6 && Math.abs(me.cy - z[1]) < 1.5) { tx = he.cx; heavy = Math.abs(he.cx - me.cx) < 2; } }
    if (this.t <= 0) { this.t = 0.13 + s.rand() * 0.16; this.aim = tx + (s.rand() - 0.5) * 1.1; if ((ty > me.cy + 1.1 || (me.cnt > 0 && Math.abs(me.vx) < 0.7 && Math.abs(tx - me.cx) > 1.2)) && me.cnt > 0) this.hold = 0.1 + s.rand() * 0.3; if (heavy && s.rand() < 0.55) this.heavy = 0.35; }
    const dx = this.aim - me.cx; o.x = Math.abs(dx) < 0.35 ? 0 : Math.sign(dx); o.expand = this.hold > 0; o.heavy = this.heavy > 0; if (ty > me.cy + 2.6 && Math.abs(dx) > 0.5 && this.hold <= 0) { o.stick = true; o.y = 1; } return o;
  }
}
