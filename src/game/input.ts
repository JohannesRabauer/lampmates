import { noInput, type Input } from '../sim/sim';

export type Dev = 'kb' | 'kb2' | 'mouse' | 'touch' | `pad${number}`;
export type Act = 'expand' | 'stick' | 'heavy' | 'slick' | 'fuse' | 'swap';
export interface Raw extends Input { swap: boolean }
const raw = (): Raw => ({ ...noInput(), swap: false });
const DZ = 0.28;

/** Reads every device into the same small set of actions. */
export class InputHub {
  keys = new Set<string>(); fresh = new Set<string>(); last: Dev = 'kb';
  mouse = { x: 0, y: 0, l: false, r: false, m: false, mAt: 0, heavy: false, slick: false, fuseT: 0, swap: false };
  touch = { x: 0, y: 0, on: false, btn: new Set<string>() };
  /** where the steered ball is on screen, for pointer steering */
  aim: () => { x: number; y: number } | null = () => null;
  /** true if a click at this position lands on the partner */
  onPartner: (x: number, y: number) => boolean = () => false;
  playing = false; onPadLost: (i: number) => void = () => {}; prevPad: boolean[][] = [];

  constructor(cv: HTMLElement) {
    // letters typed into a text field are no game keys, else a phone's own keyboard would hide the touch buttons
    addEventListener('keydown', (e) => { if (e.target instanceof HTMLInputElement && e.target.type === 'text' && !['Escape', 'Enter', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.key)) return; if (this.playing && ['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Slash'].includes(e.code)) e.preventDefault(); if (!e.repeat) { this.keys.add(e.code); this.fresh.add(e.code); this.last = 'kb'; } });
    addEventListener('keyup', (e) => this.keys.delete(e.code)); addEventListener('blur', () => { this.keys.clear(); this.touch.btn.clear(); this.mouse.l = this.mouse.r = this.mouse.m = false; });
    cv.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; if (Math.hypot(e.movementX, e.movementY) > 2) this.last = 'mouse'; this.mouse.x = e.clientX; this.mouse.y = e.clientY; });
    cv.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') return; this.last = 'mouse'; this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (e.button === 0) { if (this.onPartner(e.clientX, e.clientY)) this.mouse.swap = true; else this.mouse.l = true; } if (e.button === 2) this.mouse.r = true; if (e.button === 1) { this.mouse.m = true; this.mouse.mAt = performance.now(); e.preventDefault(); } });
    addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') return; if (e.button === 0) this.mouse.l = false; if (e.button === 2) this.mouse.r = false; if (e.button === 1) { if (this.mouse.m && performance.now() - this.mouse.mAt < 300) this.mouse.fuseT = performance.now() + 60; this.mouse.m = false; } });
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    let acc = 0; cv.addEventListener('wheel', (e) => { e.preventDefault(); this.last = 'mouse'; acc += e.deltaY; if (Math.abs(acc) < 40) return; const m = this.mouse; if (acc > 0) { if (m.slick) m.slick = false; else m.heavy = true; } else { if (m.heavy) m.heavy = false; else m.slick = true; } acc = 0; }, { passive: false });
    // ask the browser what is printed on the keys, so a German keyboard shows its own signs
    const kb = (navigator as unknown as { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard; kb?.getLayoutMap?.().then((m) => { for (const c of ['KeyM', 'Comma', 'Period', 'Slash', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'KeyQ']) { const v = m.get(c); if (v) this.signs[c] = v.toUpperCase(); } }).catch(() => {});
    addEventListener('gamepaddisconnected', (e) => this.onPadLost(e.gamepad.index));
  }

  signs: Record<string, string> = /^de/i.test(navigator.language) ? { Slash: '-' } : {};
  /** What is printed on the button for an action, or null if it is a word that needs translating. */
  label(d: Dev, a: Act): { sign: string } | { word: string } {
    const s = (code: string, def: string) => ({ sign: this.signs[code] ?? def });
    if (d === 'kb') return a === 'expand' ? { word: 'Space' } : s(...({ stick: ['KeyJ', 'J'], heavy: ['KeyK', 'K'], slick: ['KeyL', 'L'], fuse: ['KeyF', 'F'], swap: ['KeyQ', 'Q'] } as Record<string, [string, string]>)[a]);
    if (d === 'kb2') return a === 'expand' ? { word: 'Enter' } : a === 'swap' ? { word: 'Backspace' } : s(...({ stick: ['KeyM', 'M'], heavy: ['Period', '.'], slick: ['Comma', ','], fuse: ['Slash', '/'] } as Record<string, [string, string]>)[a]);
    if (d === 'mouse') return { word: { expand: 'Right button', stick: 'Left button', heavy: 'Wheel down', slick: 'Wheel up', fuse: 'Wheel click', swap: 'Click the other blob' }[a] };
    if (d === 'touch') return { word: { expand: 'Puff', stick: 'Stick', heavy: 'Heavy', slick: 'Slick', fuse: 'Fuse', swap: 'Switch' }[a] };
    const ps = /054c|sony|dualsense|dualshock|playstation/i.test(navigator.getGamepads()[+d.slice(3)]?.id ?? '');
    return { sign: ps ? { expand: '✕', stick: '□', heavy: '○', slick: '△', fuse: 'R1', swap: 'L1' }[a] : { expand: 'A', stick: 'X', heavy: 'B', slick: 'Y', fuse: 'RB', swap: 'LB' }[a] };
  }

  pads() { return [...navigator.getGamepads()].filter((p): p is Gamepad => !!p && p.connected); }

  read(d: Dev): Raw {
    // fresh: a tap that was already over before the game got to look
    const o = raw(), k = (c: string) => this.keys.has(c) || this.fresh.has(c), ax = (n: boolean, p: boolean) => (p ? 1 : 0) - (n ? 1 : 0);
    if (d === 'kb') { o.x = ax(k('KeyA'), k('KeyD')); o.y = ax(k('KeyS'), k('KeyW')); o.expand = k('Space'); o.stick = k('KeyJ') || k('KeyE'); o.heavy = k('KeyK'); o.slick = k('KeyL'); o.fuse = k('KeyF'); o.swap = k('Tab') || k('KeyQ'); }
    else if (d === 'kb2') { o.x = ax(k('ArrowLeft'), k('ArrowRight')); o.y = ax(k('ArrowDown'), k('ArrowUp')); o.expand = k('Enter') || k('Numpad0'); o.stick = k('KeyM') || k('Numpad1'); o.heavy = k('Period') || k('Numpad2'); o.slick = k('Comma') || k('Numpad3'); o.fuse = k('Slash') || k('Minus') || k('Numpad5'); o.swap = k('Backspace') || k('Numpad4'); }
    else if (d === 'mouse') {
      const m = this.mouse, a = this.aim(); if (a) { const dx = m.x - a.x, dy = a.y - m.y, l = Math.hypot(dx, dy); if (l > 34) { const s = Math.min(1, (l - 20) / 70); o.x = (dx / l) * s; o.y = (dy / l) * s; if (Math.abs(o.x) > 0.55) o.x = Math.sign(o.x); } }
      const now = performance.now(); o.stick = m.l; o.expand = m.r; o.heavy = m.heavy; o.slick = m.slick; o.fuse = now < m.fuseT; o.call = m.m && now - m.mAt > 300; o.swap = m.swap; m.swap = false;
    } else if (d === 'touch') { const t = this.touch, b = (n: string) => t.btn.has(n); o.x = t.x; o.y = t.y; o.expand = b('expand'); o.stick = b('stick'); o.heavy = b('heavy'); o.slick = b('slick'); o.fuse = b('fuse'); o.swap = b('swap'); }
    else {
      const p = navigator.getGamepads()[+d.slice(3)]; if (p) { const b = (i: number) => !!p.buttons[i]?.pressed || (p.buttons[i]?.value ?? 0) > 0.4; let x = p.axes[0] ?? 0, y = -(p.axes[1] ?? 0); if (Math.hypot(x, y) < DZ) x = y = 0; if (Math.abs(x) > 0.8) x = Math.sign(x);
        o.x = b(14) ? -1 : b(15) ? 1 : x; o.y = b(13) ? -1 : b(12) ? 1 : y; o.expand = b(0); o.stick = b(2) || b(7); o.heavy = b(1) || b(6); o.slick = b(3); o.fuse = b(5); o.swap = b(4); }
    }
    return o;
  }

  /** Solo: whatever the player touches works, all at once. */
  readAny(): Raw {
    const o = raw(), devs: Dev[] = ['kb', 'kb2', 'touch', ...this.pads().map((p) => `pad${p.index}` as Dev)]; if (this.last === 'mouse') devs.push('mouse');
    for (const d of devs) { const r = this.read(d); if (d !== 'mouse' && d !== 'kb' && d !== 'kb2' && Math.hypot(r.x, r.y) > 0.2) this.last = d; if (Math.abs(r.x) > Math.abs(o.x)) o.x = r.x; if (Math.abs(r.y) > Math.abs(o.y)) o.y = r.y; for (const k of ['expand', 'stick', 'heavy', 'slick', 'fuse', 'call', 'swap'] as const) o[k] ||= r[k]; }
    return o;
  }

  /** Buttons that went down on a pad since the last call. */
  padPresses(i: number): number[] {
    const p = navigator.getGamepads()[i]; if (!p) return []; const now = p.buttons.map((b) => b.pressed), was = this.prevPad[i] ?? now.map(() => false);
    const ax = p.axes; now[12] ||= ax[1] < -0.6; now[13] ||= ax[1] > 0.6; now[14] ||= ax[0] < -0.6; now[15] ||= ax[0] > 0.6; this.prevPad[i] = now; return now.flatMap((v, k) => (v && !was[k] ? [k] : []));
  }
  rumble(d: Dev | null, s: number, ms: number) {
    const go = (p: Gamepad | null) => { try { void p?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * 0.7 }); } catch { /* not supported */ } };
    if (d?.startsWith('pad')) go(navigator.getGamepads()[+d.slice(3)]); else if (!d && this.last.startsWith('pad')) go(navigator.getGamepads()[+this.last.slice(3)]); else if ((d ?? this.last) === 'touch') navigator.vibrate?.(Math.min(40, ms / 3));
  }
}
