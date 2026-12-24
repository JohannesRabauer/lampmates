import { T } from '../sim/level';
import { noInput, type Input, type Sim } from '../sim/sim';
import type { Raw } from './input';

const DT = 1 / 60;
/** One player, two blobs. You steer one. The other comes along by itself and cannot be hurt, so there is nobody to babysit.
 *  When you switch, the blob you leave stays and holds its pose for as long as that is of use, then it follows again. */
export class Solo {
  /** Hanging over an abyss for a while: time to explain the swing. */
  hint = false; private hang = 0;
  active = 0; latch: Input = noInput(); pose: Input = noInput(); follow = true;
  private held = 0; private was = false; private wantFuse = 0; private fuseWas = false;
  private far = 0; private hop = 0; private stand = 0; private roped = false; private burst = 0; private calling = 0; private jam = 0; private late = 0;

  clone(): Solo { const c = new Solo(); Object.assign(c, this); c.latch = { ...this.latch }; c.pose = { ...this.pose }; return c; }
  /** Both start again side by side at a lamp. */
  reset() { this.release(); this.wantFuse = this.burst = this.calling = 0; }

  step(sim: Sim, r: Raw): Input[] {
    const { swap, ...inp } = r, fused = sim.fused; sim.soft = 0.75; sim.drop = false;
    if (fused) { sim.guard = -1; this.hint = false; this.release(); this.wantFuse = this.held = this.calling = 0; this.was = swap; if (inp.fuse && !this.fuseWas) this.burst = 2.5; this.fuseWas = inp.fuse; return [{ ...inp, call: false }, { ...inp, call: false }]; }
    // gone cold? carry on as the other one right away
    if (!sim.pl[this.active].alive && sim.pl[1 - this.active].alive) { this.turn(sim); this.release(); }
    if (swap && !this.was) this.pose = { ...noInput(), stick: inp.stick, heavy: inp.heavy, slick: inp.slick }; // what you hold when pressing swap stays held
    if (swap) this.held += DT;
    if (!swap && this.was && this.held < 0.25 && sim.pl[1 - this.active].alive) { this.turn(sim); this.latch = this.pose; this.follow = false; this.far = 0; this.roped = sim.strand > 0; }
    if ((swap && this.held > 0.25) || inp.call) this.calling = 1.6; if (!swap) this.held = 0; this.was = swap;
    if (inp.fuse && !this.fuseWas) this.wantFuse = 2.5; this.fuseWas = inp.fuse;
    this.wantFuse = Math.max(0, this.wantFuse - DT); this.calling = Math.max(0, this.calling - DT); this.burst = Math.max(0, this.burst - DT);

    const L = sim.pl[this.active], F = sim.pl[1 - this.active], d = Math.hypot(L.cx - F.cx, L.cy - F.cy); this.stand = L.cnt > 0 && !L.ce ? this.stand + DT : 0;
    this.hang = L.alive && L.ce > 0 && this.follow ? this.hang + DT : 0; this.hint = this.hang > 1.2 && ![2, 3, 4, 5, 6].some((k) => { const m = sim.tile(Math.floor(L.cx), Math.floor(L.cy) - k); return m !== T.EMPTY && m !== T.SHARD; });
    // after a split, go on as the one who made it up to the ledge
    if (this.burst > 0 && F.alive && F.cnt > 0 && !F.ce && F.vy < 1 && this.stand > 0.15 && F.cy > L.cy + 2.5) { this.burst = 0; this.turn(sim); this.release(); return this.step(sim, r); }
    sim.guard = 1 - this.active; sim.drop = this.wantFuse > 0 || this.calling > 0;
    const o: Input[] = [noInput(), noInput()], me = this.active; o[me] = { ...inp, call: false, fuse: false };
    if (this.wantFuse > 0 && L.alive && F.alive && d < 2.3) { this.wantFuse = 0; o[0].fuse = o[1].fuse = true; if (!this.follow) this.release(); return o; }
    if (this.calling > 0 || this.wantFuse > 0) this.release();
    if (!this.follow && this.idle(sim, d)) this.release();
    o[1 - me] = this.follow ? this.partner(sim, inp, d) : this.parked(sim); return o;
  }
  private turn(sim: Sim) { this.active = 1 - this.active; const P = sim.pl[this.active]; sim.emit('swap', P.cx, P.cy, this.active); }
  private release() { this.follow = true; this.latch = noInput(); this.roped = false; }

  /** Holds its pose, and stays put on a plate instead of rolling off it. */
  private parked(sim: Sim): Input {
    const F = sim.pl[1 - this.active], o = { ...this.latch }; if (o.stick) return o;
    for (const e of sim.ents) if (e.d.t === 'plate' && Math.abs(F.cx - e.d.x) < e.d.w / 2 + 2 && Math.abs(F.cy - e.d.y) < 2) { const v = (e.d.x - F.cx) * 0.9 - F.vx * 0.25; o.x = Math.abs(v) < 0.12 ? 0 : Math.max(-1, Math.min(1, v)); }
    return o;
  }
  /** Is the blob that stayed behind no longer of use there? */
  private idle(sim: Sim, d: number): boolean {
    const F = sim.pl[1 - this.active]; if (!F.alive) return true; if (this.atGoal(sim)) return true;
    if (sim.strand > 0) this.roped = true; else if (this.roped) return this.stand > 0.4; // the swing is over
    let on = false;
    for (const e of sim.ents) if (e.d.t === 'plate' && Math.abs(F.cx - e.d.x) < e.d.w / 2 + 0.8 && Math.abs(F.cy - e.d.y) < 2) { const g = e.d.sig; on = true; if (!sim.ents.some((q) => q.d.t === 'plate' && q.d.sig === g && q.d.latch && q.on)) return false; }
    if (on) return this.stand > 0.3; // another plate keeps the door open for good
    return this.stand > 0.3 && d > (this.latch.stick && F.stuck > 0 ? 14 : this.latch.heavy || this.latch.stick || this.latch.slick ? 9 : 5);
  }

  /** Rolls after you on safe ground and does as you do. Where it cannot follow, it turns into a bubble and floats over. */
  private partner(sim: Sim, inp: Input, d: number): Input {
    const L = sim.pl[this.active], F = sim.pl[1 - this.active], o = noInput(), dx = L.cx - F.cx, dir = Math.sign(dx) || 1, hang = L.ce > 0;
    if (this.calling > 0 && d > 2.2 && F.alive && !sim.strand) { o.call = true; return o; }
    if (hang && (sim.strand > 0 || this.calling > 0)) { o.stick = inp.stick; return o; } // dangles from the one on the ceiling
    if (!F.alive || !L.alive) { this.far = 0; return o; }
    if (this.wantFuse > 0) { if (d > 4) o.call = true; else o.x = dir; return o; }
    if (this.burst > 0) { o.x = inp.x; o.stick = inp.stick; return o; } // both fly the same way
    if (d < 6) { o.heavy = inp.heavy && Math.abs(dx) > 1; o.slick = inp.slick; }
    const goal = this.atGoal(sim);
    // never in your way: it rolls ahead of you, and where it cannot, it floats over
    if (inp.x && Math.sign(inp.x) === -dir && Math.abs(dx) < 2.4 && Math.abs(L.cy - F.cy) < 1.3) {
      o.x = Math.sign(inp.x); this.jam = Math.abs(L.vx) < 4 && d < 2.1 ? this.jam + DT : Math.max(0, this.jam - DT); if (this.jam > 0.25) { o.call = true; if (this.jam > 0.9) this.jam = 0; } return o;
    }
    this.jam = 0; let blocked = false;
    if (Math.abs(dx) > (goal ? 1.6 : 2.3)) {
      if (sim.inOil(F.cx, F.cy) || F.cnt === 0 || this.ground(sim, F.cx + dir * 1.5, F.cy)) o.x = dir; else blocked = true;
      if (o.x && F.cnt > 0 && Math.abs(F.vx) < 0.8) this.hop += DT; else if (F.cnt > 0) this.hop = 0;
      if (this.hop > 0.25) { o.expand = true; if (this.hop > 0.6) this.hop = 0; }
    }
    this.late = d > 3.5 && this.stand > 0.15 ? this.late + DT : d > 3.5 ? this.late : 0; // tries for a second, then takes the easy way
    const lost = d > 7 || this.late > 1.1 || Math.abs(L.cy - F.cy) > 3.2 || (blocked && d > 3.5) || (goal && d > 4); this.far = lost && (this.stand > 0.15 || d > 9) ? this.far + DT : lost ? this.far : 0;
    if (this.far > 0.25) { o.call = true; if (this.far > 1) this.far = this.late = 0; }
    return o;
  }
  private atGoal(sim: Sim) { const L = sim.pl[this.active]; return sim.ents.some((e) => e.d.t === 'goal' && Math.hypot(L.cx - e.x, L.cy - e.y) < 3.4) && (sim.boss < 0 || sim.ents[sim.boss].dead); }
  /** Something harmless to roll on, not further down than three tiles? */
  private ground(sim: Sim, x: number, y: number) { const i = Math.floor(x); for (let k = 0; k < 4; k++) { const j = Math.floor(y - 0.3) - k; if (sim.inOil(x, j + 0.5)) return true; const m = sim.tile(i, j); if (m === T.SHARD) return false; if (m !== T.EMPTY) return true; } return false; }
}
