/** Picks the drawing resolution. A lower one is only kept when it really makes the game faster: often something else
 *  holds the frames back (a browser saving power, a busy computer), and then a blurry picture would be for nothing. */
const SLOW = 0.0215, WINDOW = 45, STEP = 1.15;

export class Sharp {
  scale = 1;
  private times: number[] = []; private wait = 0; private hold = 0; private slow = 0; private good = 0;
  private before = 0; private patience = 12; private pause = 120;
  /** One frame took dt seconds. min is the lowest scale that still looks fine on this screen. */
  frame(dt: number, min: number) {
    if (dt >= 0.1) return; this.scale = Math.max(this.scale, min); this.hold = Math.max(0, this.hold - dt);
    if (this.wait > 0) { this.wait--; return; } // changing the size costs a few frames itself
    this.times.push(dt); if (this.times.length < WINDOW) return;
    const m = this.times.sort((a, b) => a - b)[WINDOW >> 1]; this.times = [];
    if (this.before) { // was the lower resolution worth it?
      const helped = m < this.before * 0.85; this.before = 0;
      if (!helped) { this.set(1); this.hold = this.pause; this.pause *= 2; return; }
    }
    if (m > SLOW) {
      this.good = 0; if (this.scale <= min || this.hold > 0 || ++this.slow < 3) return; // a short hiccup does not count
      this.slow = 0; if (this.scale < 1) this.patience *= 2; this.before = m; this.set(min);
    } else {
      this.slow = 0; if (this.scale >= 1) return; this.good += m * WINDOW;
      if (this.good > this.patience) { this.good = 0; this.set(Math.min(1, this.scale * STEP)); }
    }
  }
  private set(s: number) { this.scale = s; this.wait = 10; }
}
/** Never coarser than 0.8 dots per CSS pixel, and never below 55 %. */
export const minScale = (dpr: number) => Math.min(1, Math.max(0.55, 0.8 / Math.min(dpr || 1, 2)));
