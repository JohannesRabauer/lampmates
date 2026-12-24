import { noInput, type Input, type Sim } from '../sim/sim';
import type { Raw } from './input';

/** One player, two blobs: steer one, the other keeps holding its last pose. */
export class Solo {
  active = 0; latch: Input = noInput(); held = 0; was = false; wantFuse = 0; fuseWas = false; pose: Input = noInput();
  step(sim: Sim, r: Raw): Input[] {
    const { swap, ...inp } = r, fused = sim.fused, other = 1 - this.active;
    if (swap && !this.was) this.pose = { ...noInput(), stick: inp.stick, heavy: inp.heavy, slick: inp.slick }; // what you hold when pressing swap stays held
    if (swap) this.held += 1 / 60;
    if (!swap && this.was && this.held < 0.25 && !fused && sim.pl[other].alive) {
      this.latch = this.pose; this.active = other; sim.emit('swap', sim.pl[other].cx, sim.pl[other].cy, other);
      if (!swap) { this.was = swap; this.held = 0; }
      return this.pack(sim, inp, false, false);
    }
    const call = (swap && this.held > 0.25) || inp.call; if (!swap) this.held = 0; this.was = swap;
    if (fused) { this.wantFuse = 0; this.fuseWas = inp.fuse; return [{ ...inp, call: false }, { ...inp, expand: inp.expand, call: false }]; }
    if (inp.fuse && !this.fuseWas) this.wantFuse = 1.6; this.fuseWas = inp.fuse; this.wantFuse = Math.max(0, this.wantFuse - 1 / 60);
    const [A, B] = sim.pl, d = Math.hypot(A.cx - B.cx, A.cy - B.cy), near = A.alive && B.alive && d < 2.3;
    const goal = sim.ents.some((e) => e.d.t === 'goal' && e.v === 1 && Math.hypot(sim.pl[this.active].cx - e.x, sim.pl[this.active].cy - e.y) < 3.4);
    if (this.wantFuse > 0 && near) { this.wantFuse = 0; return this.pack(sim, inp, false, true); }
    return this.pack(sim, inp, call || goal || (this.wantFuse > 0 && !near), false);
  }
  pack(_sim: Sim, inp: Input, call: boolean, fuse: boolean): Input[] {
    const o: Input[] = [noInput(), noInput()]; if (call) this.latch = noInput();
    o[this.active] = { ...inp, call: false, fuse }; o[1 - this.active] = { ...this.latch, call, fuse }; return o;
  }
}
