import { describe, expect, it } from 'vitest';
import { Sharp, minScale } from '../src/game/sharp';

/** Plays for some seconds on a device whose frame time depends on the scale, and returns the time spent at each scale. */
const play = (s: Sharp, secs: number, ms: (scale: number) => number, min = 0.64) => { let t = 0, low = 0, worst = 1; while (t < secs) { const dt = ms(s.scale) / 1000; s.frame(dt, min); t += dt; if (s.scale < 1) low += dt; worst = Math.min(worst, s.scale); } return { low: low / secs, worst }; };

describe('the picture', () => {
  it('stays sharp on a fast device', () => { expect(play(new Sharp(), 120, () => 16.7).worst).toBe(1); });
  it('ignores a short hiccup', () => { const s = new Sharp(); play(s, 5, () => 16.7); play(s, 2, () => 40); expect(play(s, 30, () => 16.7).worst).toBe(1); });
  it('is sharp again when a lower resolution does not help', () => {
    for (const ms of [33.3, 50]) { const s = new Sharp(), r = play(s, 600, () => ms); expect(s.scale).toBe(1); expect(r.low).toBeLessThan(0.03); }
  });
  it('gets coarser on a device that needs it, and stays playable', () => {
    const s = new Sharp(), gpu = (k: number) => Math.max(16.7, 40 * k * k); play(s, 20, gpu); expect(s.scale).toBeLessThan(0.8);
    let slow = 0, t = 0; while (t < 600) { const ms = gpu(s.scale); s.frame(ms / 1000, 0.64); t += ms / 1000; if (ms > 21.5) slow += ms / 1000; } expect(slow / 600).toBeLessThan(0.1);
  });
  it('comes back after a slow phase', () => { const s = new Sharp(); play(s, 20, (k) => 45 * k * k); expect(s.scale).toBeLessThan(1); play(s, 120, () => 16.7); expect(s.scale).toBe(1); });
  it('never gets coarser than the screen allows', () => { expect(minScale(1)).toBeCloseTo(0.8); expect(minScale(1.25)).toBeCloseTo(0.64); expect(minScale(3)).toBe(0.55); });
});
