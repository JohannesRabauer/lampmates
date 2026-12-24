import { Audio } from '../audio/audio';
import { Renderer, type Cam } from '../render/renderer';
import type { Look } from '../render/looks';
import type { LevelDef } from '../sim/level';
import { DT, FUSE_WAIT, Sim, noInput, type Input } from '../sim/sim';
import { CAMPAIGN, TITLE, VERSUS } from '../sim/levels';
import { Bot } from './bot';
import { InputHub, type Act, type Dev } from './input';
import { getLang, setLang, t, type Lang } from './i18n';
import { PIECES, SLOTS, cleanLooks, newAt, nextPiece, pieceName } from './skins';
import { findTips, tipNow } from './tips';
import { Solo } from './solo';
import { CHAPTERS, ENDING, NAMES, PROLOGUE } from './story';
import { UI, esc } from './ui';

interface Best { time: number; records: number; sparks: number }
interface Save { unlocked: number; best: Record<string, Best>; music: number; sound: number; seen: boolean; lang: Lang; looks: [Look, Look] }
type Mode = 'solo' | 'coop';
const KEY = 'lampmates.save.1';
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const devName = (d: Dev) => (d === 'kb' ? t('Keyboard: WASD') : d === 'kb2' ? t('Keyboard: arrows') : d === 'mouse' ? t('Mouse') : d === 'touch' ? t('Touch') : t('Gamepad {0}', +d.slice(3) + 1));

const grab = (el: Element, e: PointerEvent) => { try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } };
export class Game {
  cv = document.getElementById('cv') as HTMLCanvasElement; hud = document.getElementById('hud')!; talk = document.getElementById('talk')!; touchEl = document.getElementById('touch')!;
  r = new Renderer(this.cv); a = new Audio(); ui = new UI(); inp = new InputHub(this.cv);
  sim = new Sim(TITLE); solo = new Solo(); bot: Bot | null = null; mode: Mode = 'solo'; seats: (Dev | null)[] = [null, null];
  state: 'title' | 'play' | 'pause' | 'over' = 'title'; idx = 0; lv: LevelDef = TITLE; cam: Cam = { x: 9, y: 8, hh: 8 }; time = 0; t = 0; acc = 0; last = 0; slow = 0; fade = 0; failT = 0; doneT = 0;
  bubs: { el: HTMLElement; who: number; life: number }[] = []; queue: { who: number; text: string }[] = []; save: Save = { unlocked: 0, best: {}, music: 70, sound: 80, seen: false, lang: 'de', looks: [{ c: 0, h: 0, e: 0 }, { c: 0, h: 0, e: 0 }] };
  down = new Set<string>(); tips: ReturnType<typeof findTips> = []; tipEl = document.createElement('div'); tipKey = '';
  playback: Input[][] | null = null; frame = 0; joining: ((d: Dev) => void) | null = null; ft: number[] = []; joinBack = () => {}; auto = 0;

  constructor() {
    try { Object.assign(this.save, JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* storage may be blocked */ }
    setLang(this.save.lang === 'en' ? 'en' : 'de'); this.tipEl.className = 'tip'; this.tipEl.hidden = true; this.hud.after(this.tipEl); this.wear();
    // everything that is held down right now, for dialogs that must not be clicked away by accident
    addEventListener('keydown', (e) => this.down.add(e.code)); addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('pointerdown', () => this.down.add('ptr'), true); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => this.down.delete('ptr'), true); addEventListener('blur', () => this.down.clear());
    this.a.volM = this.save.music / 100; this.a.volS = this.save.sound / 100; this.ui.blip = (k) => this.a.event({ t: k, x: 0, y: 0, p: -1, v: 1 });
    const wake = () => this.a.start(); addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    addEventListener('keydown', (e) => this.key(e)); this.inp.onPadLost = (i) => { if (this.state === 'play' && (this.mode === 'solo' ? this.inp.last === `pad${i}` : this.seats.includes(`pad${i}`))) this.pause(t('Gamepad {0} disconnected. Plug it back in to go on.', i + 1), 900); };
    addEventListener('blur', () => { if (this.state === 'play' && !this.playback) this.pause(t('The game window lost focus.'), 900); });
    this.inp.aim = () => { const P = this.sim.pl[this.mode === 'solo' ? this.solo.active : Math.max(0, this.seats.indexOf('mouse'))]; return this.toScreen(P.cx, P.cy); };
    this.inp.onPartner = (x, y) => { if (this.mode !== 'solo' || this.lv.versus || this.state !== 'play') return false; const P = this.sim.pl[1 - this.solo.active], s = this.toScreen(P.cx, P.cy); return P.alive && !this.sim.fused && Math.hypot(s.x - x, s.y - y) < (innerHeight / (2 * this.cam.hh)) * 0.9; };
    this.touchUi(); this.load(TITLE); this.titleMenu(); requestAnimationFrame((n) => { this.last = n; this.loop(n); });
  }
  /** Puts the chosen looks on the blobs, their heat bars and their scores. */
  wear() { const l = (this.save.looks = cleanLooks(this.save.looks, this.save.unlocked)); this.r.setLooks(l); this.r.pal.forEach((q, p) => { const c = document.documentElement.style; c.setProperty(`--bar${p}`, q.css); c.setProperty(`--p${p}`, `rgb(${q.main.map((v) => Math.round(Math.min(1, v * 0.75 + 0.25) * 255)).join()})`); }); }
  store() { try { localStorage.setItem(KEY, JSON.stringify(this.save)); } catch { /* fine without */ } }
  toScreen(x: number, y: number) { const k = innerHeight / (2 * this.cam.hh); return { x: innerWidth / 2 + (x - this.cam.x) * k, y: innerHeight / 2 - (y - this.cam.y) * k }; }

  // ------------------------------------------------------------- loop
  loop(now: number) {
    requestAnimationFrame((n) => this.loop(n)); const real = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.t += real; this.pads(); this.ui.update(this.down.size > 0 || this.inp.pads().some((p) => [0, 1, 9].some((b) => p.buttons[b]?.pressed)));
    this.slow = Math.max(0, this.slow - real); const run = this.state === 'play' || this.state === 'title' || this.state === 'over'; if (run) this.acc += real * (this.slow > 0 ? 0.3 : 1);
    let n = 0; while (this.acc >= DT && n++ < 5) { this.acc -= DT; this.tick(); } if (n >= 5) this.acc = 0;
    this.camera(real); this.r.beat = this.a.beat; this.fade = Math.min(1, this.fade + real * 2.4); this.r.resize(innerWidth, innerHeight);
    this.r.draw(this.sim, this.cam, this.t, run ? real : 0, { fade: this.fade }); this.drawHud(); this.drawTalk(real); this.drawTip(); this.adapt(real);
  }
  /** Lower the resolution when the device cannot keep up. */
  adapt(dt: number) { if (document.hidden || dt >= 0.1) return; this.ft.push(dt); if (this.ft.length < 90) return; const s = [...this.ft].sort((a, b) => a - b)[45]; this.ft = []; if (s > 0.0215 && this.r.scale > 0.5) { this.r.scale *= 0.82; this.r.steps = Math.max(8, this.r.steps - 4); } }

  tick() {
    let ins: Input[]; const s = this.sim;
    if (this.state === 'title') ins = this.drift();
    else if (this.playback) { ins = this.playback[this.frame] ?? [noInput(), noInput()]; }
    else if (this.state === 'over') ins = [noInput(), noInput()];
    else if (this.lv.versus) ins = [this.seats[0] && !this.bot ? this.inp.read(this.seats[0]) : this.inp.readAny(), this.bot ? this.bot.think(s) : this.inp.read(this.seats[1]!)];
    else if (this.mode === 'coop') ins = [0, 1].map((p) => { const r = this.inp.read(this.seats[p]!); return { ...r, call: r.call || r.swap }; });
    else ins = this.solo.step(s, this.inp.readAny());
    this.frame++; this.inp.fresh.clear(); s.step(ins); for (const e of s.ev) this.event(e);
    if (this.state === 'play') {
      if (!s.done) this.time += DT;
      if (s.failed) { this.failT += DT; if (this.failT > 1.5) { this.failT = 0; this.fade = 0; s.revive(); this.solo.latch = noInput(); } }
      if (s.done) { this.doneT += DT; if (this.doneT > 1.7) this.finish(); }
    }
  }
  /** Looks menu: the two float side by side, close up. */
  get posing() { return this.state === 'title' && !!this.ui.root.querySelector('.looks'); }
  posed = false;
  /** Title screen: the blobs drift in their lamp, warm wax rising and cool wax sinking. */
  drift(): Input[] { return [0, 1].map((p) => {
    if (this.posing) { const P = this.sim.pl[p], c = (v: number) => Math.max(-0.7, Math.min(0.7, v)); return { ...noInput(), x: c((p ? 10.3 : 7.7) - P.cx - P.vx * 0.3), y: c((8 + Math.sin(this.t * 1.3 + p * 2) * 0.25 - P.cy - P.vy * 0.3) * 1.5) }; }
    const u = this.t * 0.27 + p * Math.PI; return { ...noInput(), x: Math.sin(this.t * 0.6 + p * 2) * 0.22, y: Math.sin(u) * 0.55 - 0.2, expand: Math.sin(u * 3 + p) > 0.995 }; }); }

  event(e: import('../sim/sim').Ev) {
    if (this.state === 'title' && e.t !== 'swim') { if (e.t === 'land') return; } this.r.event(e); if (this.state !== 'title') this.a.event(e);
    if (e.t === 'say') this.queue.push({ who: e.p, text: this.fill(t(e.s!)) }); if (e.t === 'bosshit' || e.t === 'bossdead') this.slow = e.t === 'bossdead' ? 1.2 : 0.35;
    if (e.t === 'bossdead') this.queue.push({ who: 2, text: t('I was only ever told to keep the light on. Nobody said it could be warm.') });
    if (['hurt', 'split', 'slam', 'cold', 'boing', 'bosshit'].includes(e.t)) this.inp.rumble(this.mode === 'coop' && e.p >= 0 ? this.seats[e.p] : null, e.t === 'boing' ? 0.3 : 0.75, 160);
  }

  camera(dt: number) {
    const s = this.sim, lv = this.lv, asp = innerWidth / innerHeight; let x: number, y: number, hh: number; const base = Math.max(7.2, 9.4 / asp), P = s.pl;
    if (this.state === 'title') { hh = asp > 1.1 ? 11 : 15; x = asp > 1.1 ? 9 - hh * asp * 0.46 : 9; y = asp > 1.1 ? 8 : 5; if (this.posing) { hh = asp > 1.1 ? 3.6 : 5.2; x = asp > 1.1 ? 9 - hh * asp * 0.36 : 9; y = asp > 1.1 ? 8 : 5.4; } }
    else if (lv.versus) { hh = Math.max(lv.h / 2, lv.w / 2 / asp); x = lv.w / 2; y = lv.h / 2; }
    else {
      const act = this.mode === 'solo' && !this.playback ? [P[this.solo.active]] : P.filter((p) => p.alive); const A = act.length ? act : P;
      let x0 = Math.min(...A.map((p) => p.cx)), x1 = Math.max(...A.map((p) => p.cx)), y0 = Math.min(...A.map((p) => p.cy)), y1 = Math.max(...A.map((p) => p.cy));
      if (this.mode === 'solo' && !this.playback) { const o = P[1 - this.solo.active]; if (o.alive && Math.hypot(o.cx - x0, o.cy - y0) < 11) { x0 = Math.min(x0, o.cx * 0.6 + x0 * 0.4); x1 = Math.max(x1, o.cx * 0.6 + x1 * 0.4); y0 = Math.min(y0, o.cy * 0.6 + y0 * 0.4); y1 = Math.max(y1, o.cy * 0.6 + y1 * 0.4); } }
      const vx = A.reduce((a, p) => a + p.vx, 0) / A.length; hh = Math.min(15, Math.max(base, (x1 - x0) / 2 / asp + 3.6, (y1 - y0) / 2 + 4.2)); const boss = s.boss >= 0 && !s.ents[s.boss].dead; if (boss) hh = Math.max(hh, 8.6);
      x = (x0 + x1) / 2 + Math.max(-2.4, Math.min(2.4, vx * 0.42)); y = (y0 + y1) / 2 + 1.1; const hw = hh * asp; x = lv.w > 2 * hw ? Math.max(hw, Math.min(lv.w - hw, x)) : lv.w / 2; y = Math.max(hh - 0.6, y);
    }
    if (this.posing) this.posed = true; else if (Math.abs(this.cam.hh - hh) < 0.1 || this.state !== 'title') this.posed = false;
    const c = this.cam, k = this.state === 'title' && !this.posing && !this.posed ? 1 : 1 - Math.exp(-dt * 5.5); c.x += (x - c.x) * k; c.y += (y - c.y) * k; c.hh += (hh - c.hh) * (1 - Math.exp(-dt * 2.6));
  }

  // ------------------------------------------------------------- level flow
  load(lv: LevelDef) {
    this.lv = lv; this.tips = findTips(lv); this.sim = new Sim(lv); this.r.setLevel(lv); this.solo = new Solo(); this.time = 0; this.frame = 0; this.failT = this.doneT = 0; this.fade = 0; this.queue = []; for (const b of this.bubs) b.el.remove(); this.bubs = [];
    const P = this.sim.pl[0]; this.cam = { x: P.cx + 4, y: P.cy + 2, hh: 9 }; if (lv.versus) this.cam = { x: lv.w / 2, y: lv.h / 2, hh: lv.h / 2 };
    this.a.play(lv === TITLE ? 'title' : lv.versus ? 'disco' : this.sim.boss >= 0 ? 'boss' : ['bar', 'cellar', 'disco', 'roof', 'title'][lv.theme]); this.a.muffle(false);
  }
  begin(lv: LevelDef) { this.playback = null; this.load(lv); this.ui.clear(); this.state = 'play'; this.inp.playing = true; this.inp.fresh.clear(); this.inp.mouse.heavy = this.inp.mouse.slick = false; (document.activeElement as HTMLElement)?.blur?.(); }
  startLevel(i: number) {
    this.idx = i; this.bot = null; const ch = CHAPTERS.find((c) => c.at === i), go = () => { const lv = CAMPAIGN[i]; this.begin(lv); this.banner(t(lv.name)); };
    if (i === 0 && !this.save.seen) this.cards('It is closing time', PROLOGUE, () => { this.save.seen = true; this.store(); this.startLevel(0); }); else if (ch) this.cards(ch.title, ch.text, go); else go();
  }
  cards(title: string, text: string[], done: () => void, i = 0) {
    if (this.state !== 'title') { this.state = 'title'; this.load(TITLE); } this.inp.playing = false;
    this.ui.show(`<div class="panel story"><h2>${esc(t(title))}</h2><p>${esc(t(text[i]))}</p><div class="row"></div></div>`, 'mid dim', [{ label: i + 1 < text.length ? t('Go on') : t("Let's go"), go: () => (i + 1 < text.length ? this.cards(title, text, done, i + 1) : done()) }, ...(text.length > 1 ? [{ label: t('Skip story'), go: done }] : [])], '.row', done);
  }
  bannerEl: HTMLElement | null = null; banner(s: string) { this.bannerEl?.remove(); const e = document.createElement('div'); e.className = 'big'; e.textContent = s; this.bannerEl = e; setTimeout(() => e.remove(), 2200); this.hudKey = ''; }

  finish() {
    this.state = 'over'; this.inp.playing = false; const s = this.sim, lv = this.lv; if (this.playback) return;
    if (lv.versus) {
      const [a, b] = s.score.map(Math.floor), w = a > b ? 0 : 1, who = this.bot && w === 1 ? t('The house wins') : t('{0} wins', NAMES[w]);
      this.ui.show(`<div class="panel"><h2>${who}</h2><p>${NAMES[0]} ${a}, ${NAMES[1]} ${b}</p><div class="row"></div></div>`, 'mid dim', [{ label: t('Rematch'), go: () => this.begin(lv) }, { label: t('Other arena'), go: () => this.versusMenu() }, { label: t('Main menu'), go: () => this.toTitle() }], '.row', () => this.toTitle(), 0, 900); return;
    }
    const all = lv.ents.filter((e) => e.t === 'spark').length, got = s.pl[0].sparks + s.pl[1].sparks - s.records, old = this.save.best[lv.id], nb = !old || this.time < old.time;
    this.save.best[lv.id] = { time: Math.min(old?.time ?? 1e9, this.time), records: Math.max(old?.records ?? 0, s.records), sparks: Math.max(old?.sparks ?? 0, got) }; const fresh = this.idx + 1 > this.save.unlocked ? newAt(this.idx + 1) : []; this.save.unlocked = Math.max(this.save.unlocked, this.idx + 1); this.store();
    const end = this.idx + 1 >= CAMPAIGN.length;
    const row = (h: string, d: string) => `<tr><th>${t(h)}</th><td>${d}</td></tr>`;
    this.ui.show(`<div class="panel"><h2>${esc(t('{0}: done', t(lv.name)))}</h2>${fresh.length ? `<p class="new">${esc(t('New look unlocked: {0}', fresh.map((q) => `${t(q.name)} (${t(SLOTS.find((x) => x[0] === q.slot)![1])})`).join(', ')))}</p>` : ''}<div class="scrollx"><table>${row('Time', t('{0}{1} (gold: {2}{3})', fmt(this.time), nb ? t(', your best') : '', fmt(lv.par), this.time <= lv.par ? t(', earned') : ''))}${row('Sparks', t('{0} of {1}', got, all))}${row('Records', t('{0} of {1}', s.records, 3))}${row('Went cold', t(s.deaths === 1 ? '{0} time' : '{0} times', s.deaths))}</table></div><div class="row"></div></div>`, 'mid dim',
      [{ label: end ? t('See the ending') : t('Next level'), go: () => (end ? this.cards('Afterglow', ENDING, () => this.toTitle()) : this.startLevel(this.idx + 1)) }, ...(fresh.length ? [{ label: t('Try it on'), go: () => { this.toTitle(); this.looksMenu(); } }] : []), { label: t('Play again'), go: () => { this.begin(lv); } }, { label: t('Main menu'), go: () => this.toTitle() }], '.row', () => this.toTitle(), 0, 900);
  }
  pause(msg = '', lock = 250) {
    if (this.state !== 'play') return; this.state = 'pause'; this.inp.playing = false; this.a.muffle(true); this.inp.keys.clear();
    this.ui.show(`<div class="panel"><h2>${t('Paused')}</h2>${msg ? `<p>${esc(msg)}</p>` : ''}<div class="menu"></div></div>`, 'mid dim', [{ label: t('Keep going'), go: () => this.resume() }, ...(this.lv.versus ? [] : [{ label: t('Back to last lamp'), go: () => { this.sim.revive(); this.solo.latch = noInput(); this.resume(); } }]), { label: t('Restart level'), go: () => this.begin(this.lv) }, { label: t('Controls'), go: () => this.help(() => { this.state = 'play'; this.pause(msg); }) }, { label: t('Settings'), go: () => this.settings(() => { this.state = 'play'; this.pause(msg); }) }, { label: t('Main menu'), go: () => this.toTitle() }], '.menu', () => this.resume(), 0, lock);
  }
  resume() { this.ui.clear(); this.inp.fresh.clear(); this.state = 'play'; this.inp.playing = true; this.a.muffle(false); this.acc = 0; }
  toTitle() { this.state = 'title'; this.inp.playing = false; this.playback = null; if (this.lv !== TITLE) this.load(TITLE); this.titleMenu(); }

  // ------------------------------------------------------------- menus
  titleMenu(start = 0) {
    this.joining = null; const u = Math.min(this.save.unlocked, CAMPAIGN.length - 1);
    this.ui.show(`<h1>Lampmates</h1><p>${t('Two blobs of lava lamp wax. One cold night. Stick together.')}</p><div class="menu"></div>`, 'title', [{ label: this.save.unlocked ? t('Continue: {0}', t(CAMPAIGN[u].name)) : t('Play alone'), go: () => { this.mode = 'solo'; this.startLevel(u); } }, { label: t('Play together'), go: () => this.join(t('Who is playing?'), () => { this.mode = 'coop'; this.levelMenu(); }) }, { label: t('Versus'), go: () => this.versusMenu() }, { label: t('Levels'), go: () => { this.mode = 'solo'; this.levelMenu(); } }, { label: t('Looks'), go: () => this.looksMenu() }, { label: t('Controls'), go: () => this.help(() => this.titleMenu(5)) }, { label: t('Settings'), go: () => this.settings(() => this.titleMenu(6)) }, { label: getLang() === 'de' ? 'English' : 'Deutsch', go: () => { this.language(); this.titleMenu(7); } }], '.menu', null, start);
  }
  join(head: string, done: () => void) {
    this.seats = [null, null]; let ready = 0;
    const draw = () => {
      const seat = (p: number) => `<div class="seat p${p} ${this.seats[p] ? 'in' : ''}"><b>${NAMES[p]}</b>${this.seats[p] ? esc(devName(this.seats[p]!)) : t('Press a button to join')}</div>`; const full = !!(this.seats[0] && this.seats[1]);
      this.ui.show(`<div class="panel"><h2>${esc(head)}</h2><div class="seats">${seat(0)}${seat(1)}</div><p>${t('Gamepad: press A. Keyboard: press Space for WASD, or Enter for the arrow keys. Mouse: click a seat.')}</p><div class="row"></div></div>`, 'mid dim', [{ label: t('Start'), go: () => { this.joining = null; done(); }, off: !full }, { label: t('Swap colours'), go: () => { this.seats.reverse(); draw(); }, off: !full }, { label: t('Back'), go: () => this.titleMenu(1) }], '.row', () => this.titleMenu(1));
      this.ui.root.querySelectorAll<HTMLElement>('.seat').forEach((e) => (e.onpointerdown = () => take('mouse'))); if (full && !ready) ready = performance.now();
    };
    const take = (d: Dev) => { if (this.seats.includes(d)) { if (this.seats[0] && this.seats[1] && performance.now() - ready > 250) this.ui.press(); return; } const p = this.seats[0] ? 1 : 0; if (this.seats[p]) return; this.seats[p] = d; this.a.event({ t: 'pop', x: 0, y: 0, p, v: 1 }); draw(); }; this.joining = take; draw();
  }
  levelMenu() {
    const it = CAMPAIGN.map((l, i) => { const b = this.save.best[l.id]; return { label: `${i + 1}. ${t(l.name)}`, sub: b ? t('{0}, records {1}/3', fmt(b.time), b.records) + (b.time <= l.par ? t(', gold time') : '') : i <= this.save.unlocked ? t('Not finished yet') : t('Locked'), off: i > this.save.unlocked, head: t(CHAPTERS.find((c) => c.at === i)?.title ?? ''), go: () => this.startLevel(i) }; });
    this.ui.show(`<div class="panel" style="width:min(1000px,100%)"><h2>${this.mode === 'coop' ? t('Pick a level together') : t('Pick a level')}</h2><div class="grid"></div><div class="row"></div></div>`, 'mid dim', it, '.grid', () => this.titleMenu(), Math.min(this.save.unlocked, CAMPAIGN.length - 1)); this.addBack(() => this.titleMenu());
  }
  addBack(go: () => void) { const b = document.createElement('button'); b.textContent = t('Back'); b.onclick = () => { this.a.event({ t: 'ok', x: 0, y: 0, p: -1, v: 1 }); go(); }; this.ui.root.querySelector('.row')!.append(b); }
  versusMenu() {
    if (this.state !== 'title') { this.state = 'title'; this.load(TITLE); } this.inp.playing = false;
    this.ui.show(`<div class="panel"><h2>${t('Versus')}</h2><p>${t('Pick an arena, then a rival.')}</p><div class="grid"></div><div class="row"></div></div>`, 'mid dim', VERSUS.map((v) => ({ label: t(v.def.name), sub: t(v.how), go: () => this.rival(v.def) })), '.grid', () => this.titleMenu(2)); this.addBack(() => this.titleMenu(2));
  }
  rival(lv: LevelDef) {
    const go = () => { this.begin(lv); this.banner(t(lv.name)); };
    this.ui.show(`<div class="panel"><h2>${esc(t(lv.name))}</h2><p>${esc(t(VERSUS.find((v) => v.def === lv)!.how))}</p><div class="menu"></div></div>`, 'mid dim', [{ label: t('Two players'), go: () => this.join(t('Who is playing?'), () => { this.mode = 'coop'; this.bot = null; go(); }) }, { label: t('Against the house'), go: () => { this.mode = 'solo'; this.seats = [null, null]; this.bot = new Bot(1); go(); } }, { label: t('Back'), go: () => this.versusMenu() }], '.menu', () => this.versusMenu());
  }
  help(back: () => void) {
    const L = (d: Dev, a: Act) => this.word(this.inp.label(d, a)), or = (a: string, b: string) => t('{0} or {1}', a, b), hold = (a: string) => t('Hold {0}', a), acts: [string, Act][] = [['Puff up (jump)', 'expand'], ['Stick', 'stick'], ['Heavy', 'heavy'], ['Slick', 'slick'], ['Fuse or split', 'fuse'], ['Alone: switch blob', 'swap']], pad: Record<string, string> = { expand: 'A', stick: or('X', 'RT'), heavy: or('B', 'LT'), slick: 'Y', fuse: 'RB', swap: 'LB' };
    const R = [['Roll', t('Left stick'), 'W A S D', t('Arrow keys'), t('Ball follows the pointer'), t('Left thumb')], ...acts.map(([n, a]) => [n, pad[a], L('kb', a), L('kb2', a), L('mouse', a), L('touch', a)]), ['Call partner', hold('LB'), hold(L('kb', 'swap')), hold(L('kb2', 'swap')), t('Hold wheel button'), hold(L('touch', 'swap'))]];
    this.ui.show(`<div class="panel" style="width:min(1080px,100%)"><h2>${t('Controls')}</h2><div class="scrollx"><table class="keys"><tr><th></th>${['Gamepad', 'Keyboard', 'Second keyboard player', 'Mouse only', 'Touch'].map((h) => `<th>${t(h)}</th>`).join('')}</tr>${R.map((r) => `<tr><th>${t(r[0])}</th>${r.slice(1).map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div><p style="margin-top:14px">${t('Puff up right as you land to bounce higher. Hold Stick to climb. When both hold Stick and touch, a wax strand joins you. To fuse, get close and both press Fuse. You stay one ball until somebody presses it again.')}</p><div class="row"></div></div>`, 'mid dim', [{ label: t('Back'), go: back }], '.row', back);
  }
  language() { this.save.lang = getLang() === 'de' ? 'en' : 'de'; setLang(this.save.lang); this.store(); this.hudKey = this.tipKey = ''; this.touchEl.querySelectorAll<HTMLElement>('[data-l]').forEach((b) => (b.textContent = t(b.dataset.l!))); }
  looksMenu(start = 0) {
    const n = this.save.unlocked, nx = PIECES.filter((p) => p.at > n).sort((a, b) => a.at - b.at)[0], back = () => this.titleMenu(4);
    const it = [0, 1].flatMap((p) => SLOTS.map(([slot, name], k) => { const L = this.save.looks; return { label: `${t(name)}: ${t(pieceName(slot, L[p][slot]))}`, head: k ? undefined : NAMES[p], go: () => { L[p][slot] = nextPiece(slot, L[p][slot], n, L[1 - p][slot]); this.wear(); this.store(); this.looksMenu(p * 3 + k); } }; }));
    this.ui.show(`<div class="panel"><h2>${t('Looks')}</h2><div class="menu"></div><p>${nx ? t('Finish level {0} to unlock the next look.', nx.at) : t('You have unlocked every look.')}</p><div class="row"></div></div>`, 'looks', it, '.menu', back, start); this.addBack(back);
  }
  settings(back: () => void) {
    this.ui.show(`<div class="panel"><h2>${t('Settings')}</h2><label class="set">${t('Music')} <input id="sm" type="range" min="0" max="100" value="${this.save.music}"></label><label class="set">${t('Sound')} <input id="ss" type="range" min="0" max="100" value="${this.save.sound}"></label><div class="row"></div></div>`, 'mid dim', [{ label: t('Back'), go: back }, { label: document.fullscreenElement ? t('Leave full screen') : t('Full screen'), go: () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}); } }, { label: getLang() === 'de' ? 'Sprache: Deutsch' : 'Language: English', go: () => { this.language(); this.settings(back); } }], '.row', back);
    const q = (id: string) => document.getElementById(id) as HTMLInputElement; q('sm').oninput = () => { this.save.music = +q('sm').value; this.a.volM = this.save.music / 100; this.a.volumes(); this.store(); }; q('ss').oninput = () => { this.save.sound = +q('ss').value; this.a.volS = this.save.sound / 100; this.a.volumes(); this.store(); this.ui.blip('ui'); };
  }

  key(e: KeyboardEvent) {
    if (this.joining && !e.repeat) { if (e.code === 'Space' && !this.seats.includes('kb')) { e.preventDefault(); this.joining('kb'); return; } if (e.code === 'Enter' && !this.seats.includes('kb2') && !(this.seats[0] && this.seats[1])) { e.preventDefault(); this.joining('kb2'); return; } }
    if (this.state === 'play') { if (e.code === 'Escape') this.pause(); return; }
    if (!this.ui.open) return; const m: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
    if (m[e.code]) { e.preventDefault(); this.ui.move(...m[e.code]); } else if (e.code === 'Escape') this.ui.goBack(); else if (e.code === 'Tab') setTimeout(() => this.ui.mark());
  }
  pads() {
    for (const p of this.inp.pads()) for (const b of this.inp.padPresses(p.index)) {
      if (this.state === 'play') { if (b === 9) this.pause(); continue; } if (!this.ui.open) continue;
      if (b === 0 || b === 9) { this.a.start(); if (this.joining) { const d = `pad${p.index}` as Dev; if (!this.seats.includes(d) && !(this.seats[0] && this.seats[1])) { this.joining(d); continue; } } this.ui.press(); } else if (b === 1) this.ui.goBack(); else if (b >= 12 && b <= 15) this.ui.move(b === 14 ? -1 : b === 15 ? 1 : 0, b === 12 ? -1 : b === 13 ? 1 : 0);
    }
  }

  // ------------------------------------------------------------- overlays
  hudKey = '';
  drawHud() {
    const on = this.state === 'play' || this.state === 'pause'; this.hud.hidden = !on; this.touchEl.hidden = !(on && this.state === 'play' && this.inp.last === 'touch'); if (!on) return; const s = this.sim, lv = this.lv;
    const boss = s.boss >= 0 ? s.ents[s.boss].v : -1, sc = s.score.map(Math.floor), key = [s.pl.map((p) => `${Math.round(p.hp)}${p.alive}`), this.solo.active, s.pl[0].sparks + s.pl[1].sparks, s.records, Math.floor(this.time), boss, sc, Math.ceil(s.clock), Math.ceil(s.serve), !!this.bannerEl?.isConnected].join(); if (key === this.hudKey) return; this.hudKey = key;
    const bar = (p: number) => `<div class="bar b${p} ${this.mode === 'solo' && !lv.versus && this.solo.active === p ? 'act' : ''} ${s.pl[p].hp < 30 ? 'low' : ''}" title="${NAMES[p]}"><i style="width:${Math.max(0, s.pl[p].alive ? s.pl[p].hp : 0)}%"></i></div>`;
    let h = `<div class="heat">${bar(0)}${bar(1)}</div>`; if (lv.versus) h += `<div class="score"><span>${sc[0]}</span>${s.clock ? `<small>${Math.ceil(s.clock)}</small>` : ''}<span>${sc[1]}</span></div>`; else h += `<div class="got">${t('Sparks')} ${s.pl[0].sparks + s.pl[1].sparks - s.records}<br>${t('Records')} ${s.records}/3<br>${fmt(this.time)}</div>`;
    if (boss > 0) h += `<div class="boss">${[1, 2, 3, 4, 5].map((i) => `<i class="${i > boss ? 'off' : ''}"></i>`).join('')}</div>`; if (lv.versus && s.serve > 0) h += `<div class="big" style="top:42%">${Math.ceil(s.serve)}</div>`; const keep = this.bannerEl; this.hud.innerHTML = h; if (keep) setTimeout(() => {}, 0); if (keep && !keep.dataset.done) { this.hud.append(keep); }
    if (keep && !keep.dataset.t) { keep.dataset.t = '1'; setTimeout(() => { keep.dataset.done = '1'; keep.remove(); }, 2100); }
  }
  drawTalk(dt: number) {
    if (this.state !== 'play') { this.talk.hidden = true; return; } this.talk.hidden = false; const cur = this.bubs[0];
    if (!cur && this.queue.length) { const q = this.queue.shift()!, el = document.createElement('div'); el.className = `bub w${q.who}`; el.textContent = q.text; this.talk.append(el); this.bubs.push({ el, who: q.who, life: 2 + q.text.length * 0.048 }); this.a.event({ t: 'say', x: 0, y: 0, p: q.who, v: 1 }); return; }
    if (!cur) return; cur.life -= dt; if (cur.life <= 0) { cur.el.remove(); this.bubs.shift(); return; }
    const w = cur.el.offsetWidth, hh = cur.el.offsetHeight; let x = innerWidth / 2, y = innerHeight * 0.2; if (cur.who < 2) { const P = this.sim.pl[cur.who], a = this.toScreen(P.cx, P.cy + 1.35); x = a.x; y = a.y; } else if (this.sim.boss >= 0) { const e = this.sim.ents[this.sim.boss], a = this.toScreen(e.x, e.y - 1.2); x = a.x; y = a.y + hh; }
    x = Math.max(w / 2 + 10, Math.min(innerWidth - w / 2 - 10, x)); y = Math.max(hh + 74, Math.min(innerHeight - 10, y)); cur.el.style.transform = `translate(${Math.round(x - w / 2)}px, ${Math.round(y - hh)}px)`;
  }
  word(l: { sign: string } | { word: string }) { return 'sign' in l ? l.sign : t(l.word); }
  /** The button for an action, as it is called on the device each player really holds. */
  btn(a: Act, p = -1) { const dev = (q: number): Dev => (this.mode === 'solo' ? this.inp.last : this.seats[q] ?? 'kb'), l = (q: number) => this.word(this.inp.label(dev(q), a)); return p >= 0 ? l(p) : [...new Set([l(0), l(1)])].join(' / '); }
  fill(s: string) { return s.replace(/\{(\w+)\}/g, (_, a) => this.btn(a as Act)); }
  /** Buttons for fusing, shown right where they are needed and whenever one of the two is waiting for the other. */
  drawTip() {
    const s = this.sim, lv = this.lv, el = this.tipEl, off = () => { el.hidden = true; this.tipKey = ''; }; if (this.state !== 'play' || lv.versus || s.done || s.failed || !s.pl[0].alive || !s.pl[1].alive) return off();
    const [A, B] = s.pl, wait = s.pl.map((P) => !s.fused && P.fuseT < FUSE_WAIT), tip = tipNow(this.tips, s); if (!tip && !wait[0] && !wait[1]) return off(); if (s.fused && !tip) return off();
    const kbd = (x: string) => `<kbd>${esc(x)}</kbd>`; let h: string;
    if (s.fused) h = `<span>${esc(t(tip!.text)).replace(/\{(\w+)\}/g, (_, a) => kbd(this.btn(a as Act)))}</span>`;
    else { const pr = (p?: number) => `<span>${t('press {0}', '\u0001').replace('\u0001', kbd(this.btn('fuse', p)))}</span>`; const far = (wait[0] || wait[1]) && Math.hypot(A.cx - B.cx, A.cy - B.cy) > 3; h = `<b>${t(far ? 'Get closer' : 'Melt together')}</b>` + (this.mode === 'solo' ? pr() : [0, 1].map((p) => `<span class="w${p}">${NAMES[p]}: ${wait[p] ? t('ready') : pr(p)}</span>`).join('')); }
    el.hidden = false; if (h !== this.tipKey) { this.tipKey = h; el.innerHTML = h; }
    const P = this.mode === 'solo' ? s.pl[this.solo.active] : null, a = this.toScreen(P ? P.cx : (A.cx + B.cx) / 2, (P ? P.cy : Math.min(A.cy, B.cy)) - 1.5), w = el.offsetWidth, x = Math.max(w / 2 + 10, Math.min(innerWidth - w / 2 - 10, a.x)), y = Math.max(80, Math.min(innerHeight - el.offsetHeight - 14, a.y)); el.style.transform = `translate(${Math.round(x - w / 2)}px, ${Math.round(y)}px)`;
  }
  touchUi() {
    const T = this.inp.touch, el = this.touchEl; el.innerHTML = '<div class="pad"><div class="stk" style="left:110px;bottom:46px;top:auto"><i></i></div></div>'; const B: [string, string, number, number][] = [['expand', 'Puff', 22, 22], ['stick', 'Stick', 128, 20], ['heavy', 'Heavy', 118, 102], ['slick', 'Slick', 36, 128], ['fuse', 'Fuse', 204, 40], ['swap', 'Switch', 196, 122]];
    for (const [n, l, rx, by] of B) { const b = document.createElement('button'); b.className = n; b.dataset.l = l; b.textContent = t(l); b.style.right = `${rx}px`; b.style.bottom = `${by}px`; const set = (v: boolean) => { b.classList.toggle('dn', v); if (v) T.btn.add(n); else T.btn.delete(n); this.inp.last = 'touch'; }; b.onpointerdown = (e) => { e.preventDefault(); grab(b, e); set(true); }; b.onpointerup = b.onpointercancel = () => set(false); el.append(b); }
    const p = document.createElement('button'); p.textContent = 'II'; p.style.cssText = 'top:14px;left:50%;width:50px;height:50px;margin-left:-25px'; p.setAttribute('aria-label', t('Pause')); p.onclick = () => this.pause(); el.append(p);
    const pad = el.querySelector<HTMLElement>('.pad')!, stk = el.querySelector<HTMLElement>('.stk')!, nub = stk.querySelector('i')!; let ox = 0, oy = 0, id = -1;
    pad.onpointerdown = (e) => { id = e.pointerId; grab(pad, e); const r = pad.getBoundingClientRect(); ox = e.clientX; oy = e.clientY; stk.style.left = `${ox - r.left}px`; stk.style.top = `${oy - r.top}px`; stk.style.bottom = 'auto'; T.x = T.y = 0; };
    pad.onpointermove = (e) => { if (e.pointerId !== id) return; let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy); if (l > 46) { dx *= 46 / l; dy *= 46 / l; } nub.style.transform = `translate(${dx}px,${dy}px)`; const f = (v: number) => (Math.abs(v) < 0.22 ? 0 : Math.abs(v) > 0.7 ? Math.sign(v) : v); T.x = f(dx / 46); T.y = f(-dy / 46); }; pad.onpointerup = pad.onpointercancel = () => { id = -1; T.x = T.y = 0; nub.style.transform = ''; };
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.inp.last = 'touch'; }, { capture: true });
  }
}
