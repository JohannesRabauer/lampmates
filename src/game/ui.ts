type Item = { label: string; html?: string; cls?: string; sub?: string; go: () => void; off?: boolean; head?: string };
export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** Menu screens, all usable with gamepad, keyboard, mouse and touch. */
export class UI {
  root = document.getElementById('ui')!; back: (() => void) | null = null; blip: (k: 'ui' | 'ok') => void = () => {}; open = false;
  /** A dialog that appears during play ignores everything until it was visible for a moment and all buttons were let go. */
  lock = 0; since = 0; quiet = 0;
  update(held: boolean) { if (!this.lock) return; const n = performance.now(); if (held) this.quiet = n; if ((n - this.since > this.lock && n - this.quiet > Math.min(300, this.lock)) || n - this.since > 8000) { this.lock = 0; this.root.classList.remove('wait'); } }
  clear() { this.lock = 0; this.root.classList.remove('wait'); this.root.innerHTML = ''; this.back = null; this.open = false; }
  show(html: string, cls: string, items: Item[], where = '.menu', back: (() => void) | null = null, start = 0, lock = 0) {
    this.lock = lock; this.since = this.quiet = performance.now(); this.root.classList.toggle('wait', lock > 0);
    this.root.innerHTML = `<div class="scr ${cls}">${html}</div>`; this.back = back; this.open = true; const box = this.root.querySelector(where)!;
    items.forEach((it) => { if (it.head) { const h = document.createElement('h3'); h.textContent = it.head; box.append(h); } const b = document.createElement('button'); b.className = it.cls ?? ''; b.innerHTML = it.html ?? esc(it.label) + (it.sub ? `<small>${esc(it.sub)}</small>` : ''); if (it.html) b.setAttribute('aria-label', it.label); b.disabled = !!it.off; b.onclick = () => { if (this.lock) return; this.blip('ok'); it.go(); }; box.append(b); });
    const l = this.list(); (l[start] ?? l[0])?.focus({ preventScroll: true }); this.mark();
  }
  list() { return [...this.root.querySelectorAll<HTMLElement>('button:not(:disabled),input,textarea:not([readonly])')]; }
  mark() { for (const e of this.list()) e.classList.toggle('foc', e === document.activeElement); }
  move(dx: number, dy: number) {
    if (this.lock) return;
    const l = this.list(), cur = document.activeElement as HTMLElement; if (!l.length) return; if (!l.includes(cur)) { l[0].focus(); this.mark(); return; }
    if (cur instanceof HTMLInputElement && cur.type === 'range' && dx) { cur.value = String(+cur.value + dx * 10); cur.dispatchEvent(new Event('input')); return; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2; let best: HTMLElement | null = null, bs = 1e9;
    for (const e of l) { if (e === cur) continue; const b = e.getBoundingClientRect(), x = b.left + b.width / 2 - ax, y = b.top + b.height / 2 - ay, along = x * dx + y * dy, off = Math.abs(x * dy) + Math.abs(y * dx); if (along < 8) continue; const s = along + off * 2.2; if (s < bs) { bs = s; best = e; } }
    if (!best) { const i = l.indexOf(cur) + (dx + dy > 0 ? 1 : -1); best = l[(i + l.length) % l.length]; }
    best.focus(); best.scrollIntoView({ block: 'nearest' }); this.mark(); this.blip('ui');
  }
  goBack() { if (!this.lock) this.back?.(); }
  press() { if (this.lock) return; const e = document.activeElement; if (e instanceof HTMLButtonElement && this.root.contains(e)) e.click(); else this.list()[0]?.focus(); this.mark(); }
}
