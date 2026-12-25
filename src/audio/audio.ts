import type { Ev } from '../sim/sim';

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
interface Song { bpm: number; chords: number[][]; bass: number[][]; kick: string; snare: string; hat: string; lead: (number | null)[]; cut: number; swing: number }
// 16 steps per bar. Bass rows are semitone offsets from the chord root, 99 = rest.
const R = 99;
const SONGS: Record<string, Song> = {
  title: { bpm: 84, chords: [[45, 60, 64, 67, 71], [41, 57, 60, 64, 67], [38, 57, 60, 65, 69], [40, 56, 59, 62, 67]], bass: [[0, R, R, R, R, R, 0, R, R, R, 7, R, 12, R, R, R]], kick: 'x.......x.......', snare: '................', hat: '....x.......x...', lead: [76, null, null, 74, null, 71, null, null, 72, null, null, null, 67, null, null, null], cut: 900, swing: 0.1 },
  bar: { bpm: 104, chords: [[45, 60, 64, 67, 71], [50, 60, 65, 66, 69], [45, 60, 64, 67, 71], [43, 59, 62, 65, 69]], bass: [[0, R, R, 0, R, R, 10, 12, R, 0, R, 7, R, 10, 12, R], [0, R, 0, R, R, 12, R, 10, R, R, 7, R, 5, R, 7, 10]], kick: 'x..x..x...x.....', snare: '....x.......x..x', hat: 'x.xxx.x.x.xxx.xx', lead: [null, null, 76, null, 79, null, 76, 74, null, 72, null, 69, null, null, null, null], cut: 1500, swing: 0.16 },
  cellar: { bpm: 92, chords: [[40, 55, 59, 62, 66], [40, 55, 60, 64, 67], [36, 55, 59, 64, 66], [35, 57, 60, 63, 66]], bass: [[0, R, R, R, 0, R, 3, R, 5, R, R, 6, 7, R, R, R], [0, R, 12, R, R, R, 10, R, 7, R, R, 5, R, 3, R, R]], kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.x.x.xxx.x.x.x.', lead: [71, null, null, null, null, 70, null, 67, null, null, null, 64, null, null, null, null], cut: 800, swing: 0.2 },
  disco: { bpm: 118, chords: [[45, 60, 64, 69, 72], [41, 60, 65, 69, 72], [48, 60, 64, 67, 72], [43, 59, 62, 67, 71]], bass: [[0, R, 12, R, 0, R, 12, R, 0, R, 12, R, 0, R, 12, 10], [0, R, 12, R, 0, 0, 12, R, 0, R, 12, R, 7, R, 10, 12]], kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...xx', lead: [81, null, 79, 76, null, 79, null, null, 81, null, 84, null, 83, 79, null, null], cut: 2600, swing: 0.04 },
  roof: { bpm: 110, chords: [[38, 57, 60, 65, 69], [46, 58, 62, 65, 69], [41, 57, 60, 65, 67], [48, 58, 60, 64, 67]], bass: [[0, R, R, 0, R, R, 0, R, 12, R, R, 10, R, 7, R, R], [0, R, R, 0, R, 7, R, 0, 12, R, 10, R, 7, R, 5, R]], kick: 'x...x..xx...x...', snare: '....x.......x...', hat: 'x.x.x.x.x.x.xxxx', lead: [77, null, null, 76, null, null, 74, null, 72, null, null, 74, null, null, 69, null], cut: 1900, swing: 0.08 },
  boss: { bpm: 132, chords: [[38, 57, 62, 65, 68], [38, 58, 62, 65, 67], [36, 55, 60, 63, 67], [37, 56, 59, 64, 68]], bass: [[0, 0, 12, 0, 0, 12, 0, 10, 0, 0, 12, 0, 6, 5, 3, 1]], kick: 'x...x...x...x.x.', snare: '....x.......x..x', hat: 'xxxxxxxxxxxxxxxx', lead: [74, null, 74, null, 77, null, 80, null, 79, null, 77, null, 74, null, 73, null], cut: 2300, swing: 0 },
};

/** All music and sound is synthesised, there are no audio files. */
export class Audio {
  ctx: AudioContext | null = null; mus!: GainNode; sfx!: GainNode; fil!: BiquadFilterNode; noiseBuf!: AudioBuffer; song = ''; step = 0; next = 0; bar = 0; beats: number[] = []; volM = 0.7; volS = 0.8; echo!: GainNode; lastT: Record<string, number> = {}; duck = 1;
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const c = (this.ctx = new AudioContext()), comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(c.destination);
    this.mus = c.createGain(); this.sfx = c.createGain(); this.fil = c.createBiquadFilter(); this.fil.type = 'lowpass'; this.fil.frequency.value = 18000; this.mus.connect(this.fil).connect(comp); this.sfx.connect(comp);
    const d = c.createDelay(1), fb = c.createGain(); d.delayTime.value = 0.29; fb.gain.value = 0.34; this.echo = c.createGain(); this.echo.gain.value = 0.3; this.echo.connect(d); d.connect(fb).connect(d); d.connect(this.mus);
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const a = this.noiseBuf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; this.volumes();
    setInterval(() => this.tick(), 30);
  }
  volumes() { if (this.ctx) { this.mus.gain.setTargetAtTime(this.volM * 0.55 * this.duck, this.ctx.currentTime, 0.15); this.sfx.gain.value = this.volS * 0.9; } }
  muffle(on: boolean) { if (this.ctx) { this.fil.frequency.setTargetAtTime(on ? 420 : 18000, this.ctx.currentTime, 0.12); } }
  play(name: string) { if (this.song === name) return; this.song = name; this.step = 0; this.bar = 0; if (this.ctx) this.next = this.ctx.currentTime + 0.08; }
  get beat() { if (!this.ctx) return 0.3 + 0.3 * Math.sin(performance.now() / 280); const t = this.ctx.currentTime; while (this.beats.length > 1 && this.beats[1] <= t) this.beats.shift(); return this.beats.length && this.beats[0] <= t ? Math.exp(-(t - this.beats[0]) * 6) : 0; }

  tick() {
    const c = this.ctx, s = SONGS[this.song]; if (!c || !s || c.state !== 'running') return; if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.14) {
      const i = this.step, len = 60 / s.bpm / 4, t = this.next + (i % 2 ? len * s.swing : 0), ch = s.chords[(this.bar >> 1) % s.chords.length], sec = this.bar % 16;
      if (s.kick[i] === 'x' && sec !== 15) { this.tone(this.mus, t, 'sine', 130, 42, 0.16, 0.75); this.beats.push(t); }
      if (s.snare[i] === 'x' && this.bar >= 2) this.nz(this.mus, t, 0.13, 0.27, 1900, 'bandpass'); if (s.hat[i] === 'x' && this.bar >= 1) this.nz(this.mus, t, i % 4 === 2 ? 0.09 : 0.03, 0.085, 8200, 'highpass');
      const b = s.bass[this.bar % s.bass.length][i]; if (b !== R) this.bassNote(t, hz(ch[0] - 12 + b + (ch[0] < 40 ? 12 : 0)), len * 1.5, s.cut);
      const comp = this.song === 'title' ? i === 0 : this.song === 'disco' ? i % 4 === 2 : i === 0 || i === 7 || (i === 10 && sec % 2 === 1);
      if (comp) for (const n of ch.slice(1)) this.keys(t, hz(n), this.song === 'title' ? 1.8 : 0.26, 0.052);
      const l = s.lead[i]; if (l && sec >= 4 && (sec < 8 || sec >= 12)) this.lead(t, hz(l + (sec % 4 === 3 ? -5 : 0)), len * 2.2);
      this.next += len; if (++this.step === 16) { this.step = 0; this.bar++; }
    }
  }
  env(dst: AudioNode, t: number, a: number, d: number, v: number) { const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(dst); return g; }
  tone(dst: AudioNode, t: number, type: OscillatorType, f0: number, f1: number, d: number, v: number, a = 0.004) { const o = this.ctx!.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(this.env(dst, t, a, d, v)); o.start(t); o.stop(t + a + d + 0.05); }
  nz(dst: AudioNode, t: number, d: number, v: number, f: number, type: BiquadFilterType, q = 0.8) { const c = this.ctx!, s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = this.noiseBuf; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b).connect(this.env(dst, t, 0.002, d, v)); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.1); }
  bassNote(t: number, f: number, d: number, cut: number) { const c = this.ctx!, o = c.createOscillator(), b = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f; b.type = 'lowpass'; b.Q.value = 7; b.frequency.setValueAtTime(cut, t); b.frequency.exponentialRampToValueAtTime(170, t + d); o.connect(b).connect(this.env(this.mus, t, 0.006, d, 0.34)); o.start(t); o.stop(t + d + 0.1); }
  keys(t: number, f: number, d: number, v: number) { const c = this.ctx!, o = c.createOscillator(), m = c.createOscillator(), mg = c.createGain(), e = this.env(this.mus, t, 0.008, d, v); m.frequency.value = f * 2; mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.1, t + d); o.frequency.value = f; m.connect(mg).connect(o.frequency); o.connect(e); e.connect(this.echo); for (const x of [o, m]) { x.start(t); x.stop(t + d + 0.1); } }
  lead(t: number, f: number, d: number) { const c = this.ctx!, o = c.createOscillator(), b = c.createBiquadFilter(); o.type = 'square'; o.frequency.setValueAtTime(f * 0.97, t); o.frequency.linearRampToValueAtTime(f, t + 0.05); b.type = 'bandpass'; b.Q.value = 2.4; b.frequency.setValueAtTime(700, t); b.frequency.linearRampToValueAtTime(2100, t + d * 0.6); const e = this.env(this.mus, t, 0.02, d, 0.10); o.connect(b).connect(e); e.connect(this.echo); o.start(t); o.stop(t + d + 0.1); }

  event(e: Ev) {
    const c = this.ctx; if (!c) return; const t = c.currentTime, S = this.sfx, k = e.p === 1 ? 0.79 : 1, once = (gap: number) => { if (t - (this.lastT[e.t] ?? -9) < gap) return false; this.lastT[e.t] = t; return true; };
    const blub = (f0: number, f1: number, d: number, v: number) => { this.tone(S, t, 'sine', f0 * k, f1 * k, d, v); this.tone(S, t, 'triangle', f0 * 2.02 * k, f1 * 1.5 * k, d * 0.7, v * 0.3); };
    switch (e.t) {
      case 'jump': blub(170, e.v > 1 ? 620 : 410, 0.17, 0.42); this.nz(S, t, 0.07, 0.13, 900, 'bandpass', 3); break;
      case 'land': if (e.v > 4 && once(0.06)) { blub(210, 75, 0.12, Math.min(0.5, e.v * 0.03)); this.nz(S, t, 0.08, Math.min(0.24, e.v * 0.014), 480, 'lowpass'); } break;
      case 'swim': blub(260, 520, 0.14, 0.22); break;
      case 'spark': { const n = this.lastT.sparkN = t - (this.lastT.spark ?? 0) < 1.2 ? Math.min(9, (this.lastT.sparkN ?? 0) + 1) : 0; this.lastT.spark = t; const f = hz([76, 79, 81, 84, 86, 88, 91, 93, 96, 98][n]); this.tone(S, t, 'triangle', f, f, 0.22, 0.2); this.tone(S, t + 0.05, 'sine', f * 2, f * 2, 0.25, 0.09); break; }
      case 'record': [69, 72, 76, 81, 84].forEach((n, i) => this.tone(S, t + i * 0.075, 'triangle', hz(n), hz(n), 0.35, 0.22)); break;
      case 'hurt': this.tone(S, t, 'square', 330 * k, 90, 0.2, 0.16); this.nz(S, t, 0.16, 0.25, 3400, 'highpass'); break;
      case 'chilled': if (once(0.12)) this.nz(S, t, 0.12, 0.07, 6200, 'bandpass', 5); break;
      case 'cold': this.tone(S, t, 'sine', 620 * k, 70, 0.7, 0.34); [93, 88, 84].forEach((n, i) => this.tone(S, t + 0.1 * i, 'triangle', hz(n), hz(n - 1), 0.3, 0.1)); break;
      case 'pop': blub(300, 900, 0.09, 0.32); break;
      case 'fuse': [57, 64, 69, 76].forEach((n, i) => this.tone(S, t + i * 0.035, 'sine', hz(n) * 0.7, hz(n), 0.4, 0.2)); blub(120, 320, 0.3, 0.4); break;
      case 'split': blub(520, 130, 0.22, 0.5); this.nz(S, t, 0.16, 0.28, 1400, 'bandpass'); break;
      case 'strand': this.tone(S, t, 'triangle', 180, 420, 0.22, 0.22); break; case 'snap': this.tone(S, t, 'triangle', 520, 150, 0.12, 0.2); break;
      case 'break': if (once(0.05)) { this.nz(S, t, 0.34, 0.5, 700, 'lowpass'); this.tone(S, t, 'square', 110, 40, 0.2, 0.16); } break;
      case 'squash': this.nz(S, t, 0.2, 0.34, 3000, 'highpass'); blub(500, 180, 0.12, 0.35); break;
      case 'plate': this.tone(S, t, 'square', e.v ? 330 : 240, e.v ? 495 : 160, 0.09, 0.11); break; case 'door': if (once(0.1)) this.tone(S, t, 'sawtooth', 70, 120, 0.3, 0.13); break;
      case 'lamp': [64, 69, 73, 76].forEach((n, i) => this.tone(S, t + i * 0.09, 'triangle', hz(n), hz(n), 0.55, 0.16)); break;
      case 'goal': [69, 73, 76, 81, 85, 88].forEach((n, i) => this.tone(S, t + i * 0.1, 'triangle', hz(n), hz(n), 0.7, 0.2)); break;
      case 'boing': this.tone(S, t, 'sine', 120, 720, 0.26, 0.45); this.tone(S, t, 'sine', 55, 40, 0.3, 0.5); break; case 'swap': this.tone(S, t, 'sine', 440 * k, 660 * k, 0.1, 0.2); break;
      case 'windup': this.tone(S, t, 'sawtooth', 90, 480, 0.6, 0.18); break; case 'slam': this.nz(S, t, 0.5, 0.7, 300, 'lowpass'); this.tone(S, t, 'sine', 90, 28, 0.5, 0.7); break;
      case 'bosshit': this.nz(S, t, 0.4, 0.45, 2500, 'highpass'); [45, 57, 69, 81].forEach((n, i) => this.tone(S, t + i * 0.05, 'square', hz(n), hz(n), 0.25, 0.1)); break;
      case 'bossdead': [57, 61, 64, 69, 73, 76, 81].forEach((n, i) => this.tone(S, t + i * 0.13, 'triangle', hz(n), hz(n), 1, 0.2)); this.nz(S, t, 1.2, 0.5, 400, 'lowpass'); break;
      case 'ignite': [45, 57, 61, 64, 69, 73, 76, 81].forEach((n, i) => this.tone(S, t + i * 0.02, 'triangle', hz(n) * 0.98, hz(n), 1.9, 0.12)); [88, 93, 97, 100].forEach((n, i) => this.tone(S, t + 0.25 + i * 0.09, 'sine', hz(n), hz(n), 0.8, 0.09)); blub(90, 420, 0.5, 0.4); break;
      case 'tooLight': this.tone(S, t, 'triangle', 520, 440, 0.25, 0.3); this.tone(S, t, 'triangle', 784, 700, 0.18, 0.16); break;
      case 'thud': this.nz(S, t, 0.16, e.v ? 0.4 : 0.14, 380, 'lowpass'); if (e.v) this.tone(S, t, 'sine', 110, 42, 0.22, 0.5); break;
      case 'spit': this.nz(S, t, 0.5, 0.35, 3800, 'highpass'); this.tone(S, t, 'sawtooth', 260, 80, 0.35, 0.14); break;
      case 'crash': this.nz(S, t, 0.45, 0.6, 900, 'lowpass'); this.tone(S, t, 'square', 140, 40, 0.3, 0.2); [74, 79].forEach((n, i) => this.tone(S, t + 0.3 + i * 0.16, 'sine', hz(n), hz(n) * 0.97, 0.3, 0.1)); break;
      case 'point': case 'steal': [72, 76, 79, 84].forEach((n, i) => this.tone(S, t + i * 0.06, 'square', hz(n) * k, hz(n) * k, 0.16, 0.09)); break;
      case 'fail': this.tone(S, t, 'triangle', 300, 60, 1.1, 0.3); break; case 'ui': this.tone(S, t, 'triangle', 520, 700, 0.06, 0.13); break; case 'ok': this.tone(S, t, 'triangle', 600, 1200, 0.1, 0.18); break;
      case 'say': this.tone(S, t, 'triangle', 340 * k, 460 * k, 0.07, 0.1); this.tone(S, t + 0.08, 'triangle', 400 * k, 380 * k, 0.07, 0.1); break;
    }
  }
}
