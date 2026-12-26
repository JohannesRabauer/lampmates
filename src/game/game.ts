import { Audio } from '../audio/audio';
import { Renderer, type Cam } from '../render/renderer';
import type { Look } from '../render/looks';
import { bossOf, type LevelDef } from '../sim/level';
import { DT, FUSE_WAIT, Sim, noInput, type Input } from '../sim/sim';
import { CAMPAIGN, TITLE, VERSUS } from '../sim/levels';
import { Online, VERSION, type Msg, type Wire } from '../net/online';
import { CODE, Link, cleanCode, type Trouble } from '../net/link';
import { Bot } from './bot';
import { InputHub, type Act, type Dev } from './input';
import { flag } from './flags';
import { LANGS, getLang, rtl, setLang, t, type Lang } from './i18n';
import { fromCode, mergeSave, toCode, writeSave, type Save } from './save';
import { PIECES, REWARDS, SLOTS, addRecords, cleanLooks, newAt, nextPiece, pieceName } from './skins';
import { paint } from './scenes';
import { dress, portrait } from '../render/studio';
import { Sharp, minScale } from './sharp';
import { drift } from './drift';
import { ALONE, findTips, tipNow } from './tips';
import { Solo } from './solo';
import { CHAPTERS, ENDING, NAMES, PICTURES, PROLOGUE, type Beat } from './story';
import { UI, esc } from './ui';

type Mode = 'solo' | 'coop';
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const devName = (d: Dev) => (d === 'kb' ? t('Keyboard: WASD') : d === 'kb2' ? t('Keyboard: arrows') : d === 'mouse' ? t('Mouse') : d === 'touch' ? t('Touch') : t('Gamepad {0}', +d.slice(3) + 1));

const grab = (el: Element, e: PointerEvent) => { try { el.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ } };
export class Game {
  cv = document.getElementById('cv') as HTMLCanvasElement; hud = document.getElementById('hud')!; talk = document.getElementById('talk')!; touchEl = document.getElementById('touch')!;
  r = new Renderer(this.cv); a = new Audio(); ui = new UI(); inp = new InputHub(this.cv);
  sim = new Sim(TITLE); solo = new Solo(); bot: Bot | null = null; mode: Mode = 'solo'; seats: (Dev | null)[] = [null, null];
  state: 'title' | 'play' | 'pause' | 'over' = 'title'; idx = 0; lv: LevelDef = TITLE; cam: Cam = { x: 9, y: 8, hh: 8 }; time = 0; t = 0; acc = 0; last = 0; slow = 0; fade = 0; failT = 0; doneT = 0;
  bubs: { el: HTMLElement; who: number; life: number; age: number; at?: [number, number] }[] = []; queue: { who: number; text: string; at?: [number, number] }[] = []; 
  down = new Set<string>(); tips: ReturnType<typeof findTips> = []; tipEl = document.createElement('div'); tipKey = '';
  playback: Input[][] | null = null; frame = 0; joining: ((d: Dev) => void) | null = null; joinBack = () => {}; auto = 0;

  constructor(public save: Save) {
    this.tipEl.className = 'tip'; this.tipEl.hidden = true; this.hud.after(this.tipEl); this.wear();
    // everything that is held down right now, for dialogs that must not be clicked away by accident
    addEventListener('keydown', (e) => this.down.add(e.code)); addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('pointerdown', () => this.down.add('ptr'), true); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => this.down.delete('ptr'), true); addEventListener('blur', () => this.down.clear());
    this.a.volM = this.save.music / 100; this.a.volS = this.save.sound / 100; this.ui.blip = (k) => this.a.event({ t: k, x: 0, y: 0, p: -1, v: 1 });
    const wake = () => this.a.start(); addEventListener('pointerdown', wake); addEventListener('keydown', wake);
    addEventListener('keydown', (e) => this.key(e)); this.inp.onPadLost = (i) => { if (this.state === 'play' && (this.mode === 'solo' || this.net ? this.inp.last === `pad${i}` : this.seats.includes(`pad${i}`))) this.pause(t('Gamepad {0} disconnected. Plug it back in to go on.', i + 1), 900); };
    addEventListener('blur', () => { if (this.state === 'play' && !this.playback) this.pause(t('The game window lost focus.'), 900); });
    this.inp.aim = () => { const P = this.sim.pl[this.net ? this.net.me : this.mode === 'solo' ? this.solo.active : Math.max(0, this.seats.indexOf('mouse'))]; return this.toScreen(P.cx, P.cy); };
    this.inp.onPartner = (x, y) => { if (this.mode !== 'solo' || this.lv.versus || this.state !== 'play') return false; const P = this.sim.pl[1 - this.solo.active], s = this.toScreen(P.cx, P.cy); return P.alive && !this.sim.fused && Math.hypot(s.x - x, s.y - y) < (innerHeight / (2 * this.cam.hh)) * 0.9; };
    // on the start screen the pointer pushes the loose wax around
    addEventListener('pointermove', (e) => { const k = (2 * this.cam.hh) / innerHeight; this.r.poke = this.state === 'title' ? { x: this.cam.x + (e.clientX - innerWidth / 2) * k, y: this.cam.y - (e.clientY - innerHeight / 2) * k } : null; }); document.addEventListener('pointerleave', () => { this.r.poke = null; });
    this.touchUi(); this.load(TITLE); this.titleMenu(); setTimeout(() => portrait(0, 0, {}), 900); /* gets the story pictures ready, so the first one does not stutter */ requestAnimationFrame((n) => { this.last = n; this.loop(n); });
  }
  /** Puts the chosen looks on the blobs, their heat bars and their scores. */
  wear() { this.save.looks = cleanLooks(this.save.looks, this.save.unlocked, this.recs); const l = this.net ? this.netLooks : this.save.looks; this.r.setLooks(l); dress(l); this.r.pal.forEach((q, p) => { const c = document.documentElement.style; c.setProperty(`--bar${p}`, q.css); c.setProperty(`--p${p}`, `rgb(${q.main.map((v) => Math.round(Math.min(1, v * 0.75 + 0.25) * 255)).join()})`); }); }
  /** All records found so far, over every level. */
  get recs() { return CAMPAIGN.reduce((a, l) => a + (this.save.best[l.id]?.records ?? 0), 0); }
  store() { writeSave(this.save); }
  toScreen(x: number, y: number) { const k = innerHeight / (2 * this.cam.hh); return { x: innerWidth / 2 + (x - this.cam.x) * k, y: innerHeight / 2 - (y - this.cam.y) * k }; }

  // ------------------------------------------------------------- loop
  loop(now: number) {
    requestAnimationFrame((n) => this.loop(n)); const real = Math.min(0.1, (now - this.last) / 1000); this.last = now; this.t += real; this.pads(); this.ui.update(this.down.size > 0 || this.inp.pads().some((p) => [0, 1, 9].some((b) => p.buttons[b]?.pressed)));
    this.slow = Math.max(0, this.slow - real); const run = this.state === 'play' || this.state === 'title' || this.state === 'over'; if (run) this.acc += real * (this.slow > 0 ? 0.3 : 1);
    let n = 0; while (this.acc >= DT && n++ < 5) { this.acc -= DT; this.tick(); } if (n >= 5) this.acc = 0;
    this.camera(real); this.r.beat = this.a.beat; this.fade = Math.min(1, this.fade + real * 2.4); this.r.resize(innerWidth, innerHeight);
    const fc = this.film && this.ui.root.querySelector<HTMLCanvasElement>('canvas.film'); if (fc) { this.film!.t += real; paint(fc, this.film!.s, this.film!.t, Math.max(1, (fc.nextElementSibling as HTMLElement).offsetHeight - 70)); return this.after(real); } this.film = null;
    this.r.finale = this.lv.versus || !this.sim.done || this.state === 'title' ? 0 : Math.max(0.001, this.doneT); this.r.draw(this.sim, this.cam, this.t, run ? real : 0, { fade: this.fade }); this.after(real);
  }
  /** The picture on screen instead of the game, while a story is told. */
  film: { s: string; t: number } | null = null;
  after(real: number) {
    this.drawHud(); this.drawTalk(real); this.drawTip(); this.adapt(real);
  }
  /** The resolution follows what the device can do, see sharp.ts. */
  sharp = new Sharp();
  adapt(dt: number) { if (document.hidden || this.film) return; this.sharp.frame(dt, minScale(devicePixelRatio)); this.r.scale = this.sharp.scale; this.r.steps = this.sharp.scale < 0.9 ? 10 : 18; }

  tick() {
    let ins: Input[]; const s = this.sim;
    if (this.state === 'title') ins = this.drift();
    else if (s.done && !this.lv.versus) ins = [noInput(), noInput()];
    else if (this.playback) { ins = this.playback[this.frame] ?? [noInput(), noInput()]; }
    else if (this.state === 'over') ins = [noInput(), noInput()];
    else if (this.net) { const r = this.inp.readAny(), mine = { ...r, call: r.call || r.swap }; if (!this.net.host) return this.guest(mine); ins = [mine, this.net.take()]; }
    else if (this.lv.versus) ins = [this.seats[0] && !this.bot ? this.inp.read(this.seats[0]) : this.inp.readAny(), this.bot ? this.bot.think(s) : this.inp.read(this.seats[1]!)];
    else if (this.mode === 'coop') ins = [0, 1].map((p) => { const r = this.inp.read(this.seats[p]!); this.still[p] = r.x || r.y || r.expand || r.stick || r.heavy || r.slick ? 0 : this.still[p] + DT; return { ...r, call: r.call || r.swap || this.lost(p) }; });
    else ins = this.solo.step(s, this.inp.readAny());
    this.frame++; this.inp.fresh.clear(); s.step(ins); for (const e of s.ev) this.event(e); if (this.net && this.state === 'play') this.net.share(s, this.time);
    if (this.state === 'play') {
      if (!s.done) this.time += DT;
      if (s.failed) { this.failT += DT; if (this.failT > 1.5) { this.failT = 0; this.fade = 0; s.revive(); this.solo.reset(); } }
      this.wind();
    }
  }
  /** The end of a level: the lamp comes on, then the result. */
  wind() {
    const s = this.sim;
      if (s.done) {
        const was = this.doneT, g = this.lv.versus ? undefined : this.lv.ents.find((e) => e.t === 'goal'); this.doneT += DT;
        if (g && was < 1.35 && this.doneT >= 1.35) { this.event({ t: 'ignite', x: g.x, y: g.y, p: -1, v: 1 }); this.banner(t('Let it glow!')); }
        if (this.doneT > (g ? 3.5 : 1.7)) this.finish();
      }
  }
  /** Looks menu: the two float side by side, close up. */
  get posing() { return this.state === 'title' && !!this.ui.root.querySelector('.looks'); }
  posed = false;
  /** Title screen: the two float slowly around each other. No jumps here: a kick would throw them about. */
  drift(): Input[] { return drift(this.sim, this.t, this.posing); }

  /** Together: seconds without a button, per player. */
  still = [0, 0];
  /** Two that are too far apart for one screen: the one who does not move comes over, or nobody would be in the picture. */
  lost(p: number) { const [A, B] = this.sim.pl; return !this.sim.fused && this.still[p] > 1.5 && this.still[p] > this.still[1 - p] && (Math.abs(A.cx - B.cx) > (30 * innerWidth) / innerHeight - 3 || Math.abs(A.cy - B.cy) > 27); }
  /** The first seat whose gamepad is gone. */
  gone() { return this.mode === 'coop' && !this.net && !this.playback ? this.seats.findIndex((d) => !!d?.startsWith('pad') && !this.inp.pads().some((p) => d === `pad${p.index}`)) : -1; }

  event(e: import('../sim/sim').Ev) {
    if (this.state === 'title' && e.t !== 'swim') { if (e.t === 'land') return; } this.r.event(e); if (this.state !== 'title') this.a.event(e);
    if (e.t === 'say') this.queue.push({ who: e.p, text: this.fill(t((this.mode === 'solo' && ALONE[e.s!]) || e.s!)), at: [e.x, e.y] }); if (e.t === 'bosshit' || e.t === 'bossdead') this.slow = e.t === 'bossdead' ? 1.2 : 0.35;
    if (e.t === 'tooLight' && this.sim.t - this.light > 9) { this.light = this.sim.t; this.queue.push({ who: e.p, text: t('Too light alone. We have to melt together!'), at: [e.x, e.y] }); }
    if (e.t === 'bossdead') { const d = this.sim.ents[this.sim.boss].d, k = d.t === 'boss' ? d.kind : undefined; this.queue.push({ who: 2, text: k === 'ice' ? t('Fine. No ice, then. The chute is behind me.') : k === 'air' ? t('Do what you like. I was only rented for the summer anyway.') : k === 'vac' ? t('Bag full. Nobody ever gets wax out of a carpet anyway.') : t('I was only ever told to keep the light on. Nobody said it could be warm.') }); }
    if (['hurt', 'split', 'slam', 'cold', 'boing', 'bosshit', 'thud', 'crash', 'ignite'].includes(e.t)) if (!this.net || e.p < 0 || e.p === this.net.me) this.inp.rumble(this.mode === 'coop' && !this.net && e.p >= 0 ? this.seats[e.p] : null, e.t === 'boing' ? 0.3 : 0.75, 160);
  }

  private light = -99; // when a blob last said that it is too light
  camera(dt: number) {
    const s = this.sim, lv = this.lv, asp = innerWidth / innerHeight; let x: number, y: number, hh: number; const base = Math.max(7.2, 9.4 / asp), P = s.pl;
    if (this.state === 'title') { const side = rtl() ? -1 : 1; hh = asp > 1.1 ? 11 : 15; x = asp > 1.1 ? 9 - side * hh * asp * 0.46 : 9; y = asp > 1.1 ? 8 : 5; if (this.posing) { hh = asp > 1.1 ? 3.6 : 5.2; x = asp > 1.1 ? 9 - side * hh * asp * 0.36 : 9; y = asp > 1.1 ? 8 : 5.4; } }
    else if (lv.versus) { hh = Math.max(lv.h / 2, lv.w / 2 / asp); x = lv.w / 2; y = lv.h / 2; }
    else {
      const mine = this.net ? this.net.me : this.mode === 'solo' && !this.playback ? this.solo.active : -1, act = mine >= 0 ? [P[mine]] : P.filter((p) => p.alive); const A = act.length ? act : P;
      let x0 = Math.min(...A.map((p) => p.cx)), x1 = Math.max(...A.map((p) => p.cx)), y0 = Math.min(...A.map((p) => p.cy)), y1 = Math.max(...A.map((p) => p.cy));
      if (mine >= 0) { const o = P[1 - mine]; if (o.alive && Math.hypot(o.cx - x0, o.cy - y0) < 11) { x0 = Math.min(x0, o.cx * 0.6 + x0 * 0.4); x1 = Math.max(x1, o.cx * 0.6 + x1 * 0.4); y0 = Math.min(y0, o.cy * 0.6 + y0 * 0.4); y1 = Math.max(y1, o.cy * 0.6 + y1 * 0.4); } }
      const vx = A.reduce((a, p) => a + p.vx, 0) / A.length; hh = Math.min(15, Math.max(base, (x1 - x0) / 2 / asp + 3.6, (y1 - y0) / 2 + 4.2)); const boss = s.boss >= 0 && !s.ents[s.boss].dead; if (boss) hh = Math.max(hh, 8.6); const g = s.done ? lv.ents.find((e) => e.t === 'goal') : undefined; if (g) { x0 = x1 = g.x; y0 = y1 = g.y + 1.9; hh = Math.max(5.4, 6 / Math.max(asp, 0.8)); }
      x = (x0 + x1) / 2 + (g ? 0 : Math.max(-2.4, Math.min(2.4, vx * 0.42))); y = (y0 + y1) / 2 + 1.1; const hw = hh * asp; x = lv.w > 2 * hw ? Math.max(hw, Math.min(lv.w - hw, x)) : lv.w / 2; y = Math.max(hh - 0.6, y); if (asp < 0.8 && this.inp.last === 'touch') y = Math.min(y, (y0 + y1) / 2 - hh * 0.2); // an upright phone: play above the buttons, not under them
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
  begin(lv: LevelDef) { this.playback = null; if (this.net?.host) { this.netRun++; this.wear(); this.net.wire.tell({ t: 'begin', id: lv.id, run: this.netRun, looks: this.netLooks }); } this.net?.begin(lv, this.netRun); this.load(lv); this.ui.clear(); this.state = 'play'; this.inp.playing = true; this.inp.fresh.clear(); this.inp.mouse.heavy = this.inp.mouse.slick = false; (document.activeElement as HTMLElement)?.blur?.(); }
  startLevel(i: number) {
    this.idx = i; this.bot = null; const ch = CHAPTERS.find((c) => c.at === i), go = () => { const lv = CAMPAIGN[i]; this.begin(lv); this.banner(t(lv.name)); };
    if (i === 0 && !this.save.seen) this.cards('It is closing time', PROLOGUE, () => { this.save.seen = true; this.store(); this.startLevel(0); }); else if (ch) this.cards(ch.title, ch.text, go); else go();
  }
  /** Tells a story: a moving picture per beat, with the words below. */
  cards(title: string, beats: Beat[], done: () => void, i = 0) {
    if (this.state !== 'title') { this.state = 'title'; this.load(TITLE); } this.inp.playing = false; const b = beats[i]; if (this.film?.s !== b.s) this.film = { s: b.s, t: 0 };
    this.ui.show(`<canvas class="film"></canvas><div class="tale"><h2>${esc(t(title))}</h2><p>${esc(t(b.text))}</p><div class="foot"><div class="row"></div><div class="dots">${beats.length > 1 ? beats.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('') : ''}</div></div></div>`, 'cinema', [{ label: i + 1 < beats.length ? t('Go on') : t("Let's go"), go: () => (i + 1 < beats.length ? this.cards(title, beats, done, i + 1) : done()) }, ...(beats.length > 1 ? [{ label: t('Skip story'), go: done }] : [])], '.row', done);
  }
  bannerEl: HTMLElement | null = null; banner(s: string) { this.bannerEl?.remove(); const e = document.createElement('div'); e.className = 'big'; e.textContent = s; this.bannerEl = e; setTimeout(() => e.remove(), 2200); this.hudKey = ''; }

  finish() {
    this.state = 'over'; this.inp.playing = false; const s = this.sim, lv = this.lv; if (this.playback) return; const guest = !!this.net && !this.net.host, wait = `<p>${t('The host picks what comes next.')}</p>`, off = [{ label: t('Leave'), go: () => this.leave() }];
    if (lv.versus) {
      const [a, b] = s.score.map(Math.floor), w = a > b ? 0 : 1, who = this.bot && w === 1 ? t('The house wins') : t('{0} wins', NAMES[w]);
      this.ui.show(`<div class="panel"><h2>${who}</h2><p>${NAMES[0]} ${a}, ${NAMES[1]} ${b}</p>${guest ? wait : ''}<div class="row"></div></div>`, 'mid dim', guest ? off : [{ label: t('Rematch'), go: () => this.begin(lv) }, { label: t('Other arena'), go: () => this.versusMenu() }, { label: t('Main menu'), go: () => this.toTitle() }], '.row', () => this.toTitle(), 0, 900); return;
    }
    const all = lv.ents.filter((e) => e.t === 'spark').length, got = s.pl[0].sparks + s.pl[1].sparks - s.records, old = this.save.best[lv.id], nb = !old || this.time < old.time;
    const had = this.recs, add = addRecords(old, s.mask); this.save.best[lv.id] = { time: Math.min(old?.time ?? 1e9, this.time), ...add, sparks: Math.max(old?.sparks ?? 0, got) }; const now = this.recs, prize = REWARDS.filter((q) => q.rec > had && q.rec <= now), nxt = REWARDS.find((q) => q.rec > now); const first = this.idx === this.save.unlocked || (!guest && this.idx > this.save.unlocked), fresh = first ? newAt(this.idx + 1) : []; if (first) this.save.unlocked = this.idx + 1; this.store();
    const end = this.idx + 1 >= CAMPAIGN.length, side = first && (end || CHAPTERS.some((c) => c.at === this.idx + 1));
    const slotted = (n: string, sl: keyof Look) => `${t(n)} (${t(SLOTS.find((x) => x[0] === sl)![1])})`, news = fresh.map((q) => slotted(q.name, q.slot)).join(', ');
    const row = (h: string, d: string) => `<tr><th>${t(h)}</th><td>${d}</td></tr>`;
    const show = () => this.ui.show(`<div class="panel"><h2>${esc(t('{0}: done', t(lv.name)))}</h2>${news ? `<p class="new">${esc(t('New look unlocked: {0}', news))}</p>` : ''}${prize.length ? `<p class="new rec">${esc(t('From your record collection: {0}', prize.map((q) => (q.slot ? slotted(q.name, q.slot) : t('the picture “{0}”', t(q.name)))).join(', ')))}</p>` : ''}<div class="scrollx"><table>${row('Time', t('{0}{1} (gold: {2}{3})', fmt(this.time), nb ? t(', your best') : '', fmt(lv.par), this.time <= lv.par ? t(', earned') : ''))}${row('Sparks', t('{0} of {1}', got, all))}${row('Records', `${t('{0} of {1}', add.records, 3)}. ${esc(nxt ? t('{0} in your collection, next prize at {1}', now, nxt.rec) : t('{0} in your collection', now))}`)}${row('Went cold', t(s.deaths === 1 ? '{0} time' : '{0} times', s.deaths))}</table></div>${side ? `<p class="new" style="margin:14px 0 0">${esc(t('A whole side finished! Back up your save game so it cannot get lost.'))}</p>` : ''}${guest ? wait : ''}<div class="row"></div></div>`, 'mid dim',
      guest ? off : [{ label: end ? t('See the ending') : t('Next level'), go: () => (end ? this.cards('Afterglow', ENDING, () => this.toTitle()) : this.startLevel(this.idx + 1)) }, ...(!this.net && (fresh.length || prize.some((q) => q.slot)) ? [{ label: t('Try it on'), go: () => { this.toTitle(); this.looksMenu(); } }] : []), ...(!this.net && prize.some((q) => q.s) ? [{ label: t('Look at the picture'), go: () => { this.toTitle(); this.wall(); } }] : []), ...(side ? [{ label: t('Back up save game'), go: () => this.backup(show) }] : []), { label: t('Play again'), go: () => { this.begin(lv); } }, { label: t('Main menu'), go: () => this.toTitle() }], '.row', () => this.toTitle(), 0, 900);
    show();
  }
  pause(msg = '', lock = 250, tell = true) {
    if (this.state !== 'play') return; if (tell) this.net?.wire.tell({ t: 'pause' }); this.state = 'pause'; const guest = this.net && !this.net.host; this.inp.playing = false; this.a.muffle(true); this.inp.keys.clear();
    this.ui.show(`<div class="panel"><h2>${t('Paused')}</h2>${msg ? `<p>${esc(msg)}</p>` : ''}<div class="menu"></div></div>`, 'mid dim', [{ label: t('Keep going'), go: () => this.resume() }, ...(this.lv.versus || guest ? [] : [{ label: t('Back to last lamp'), go: () => { this.sim.revive(); this.solo.reset(); this.resume(); } }]), ...(guest ? [] : [{ label: t('Restart level'), go: () => this.begin(this.lv) }]), { label: t('Controls'), go: () => this.help(() => { this.state = 'play'; this.pause(msg); }) }, { label: t('Settings'), go: () => this.settings(() => { this.state = 'play'; this.pause(msg); }) }, { label: guest ? t('Leave') : t('Main menu'), go: () => (guest ? this.leave() : this.toTitle()) }], '.menu', () => this.resume(), 0, lock);
  }
  resume(tell = true) { if (tell) this.net?.wire.tell({ t: 'resume' }); this.ui.clear(); this.inp.fresh.clear(); this.state = 'play'; this.inp.playing = true; this.a.muffle(false); this.acc = 0; }
  toTitle() { if (this.net?.host) this.net.wire.tell({ t: 'menu' }); this.state = 'title'; this.inp.playing = false; this.playback = null; if (this.lv !== TITLE) this.load(TITLE); this.titleMenu(); }

  // ------------------------------------------------------------- menus
  /** Age rating (required by § 5c JMStV), Impressum and privacy. New content may need a new rating. */
  legal() { return `<div class="legal"><b>${t('Ages 6+')}</b> ${t('Time pressure, optional online play (rated by the provider)')} <a href="https://rabauer.dev/impressum/" target="_blank" rel="noopener">Impressum</a> <a href="https://rabauer.dev/datenschutz/" target="_blank" rel="noopener">${t('Privacy')}</a></div>`; }
  titleMenu(start = 0) {
    this.joining = null; if (this.net) return this.hub(); const u = Math.min(this.save.unlocked, CAMPAIGN.length - 1);
    this.ui.show(`<h1>Lampmates</h1><p class="sub">${t('Two blobs of lava lamp wax. One cold night. Stick together.')}</p>${this.legal()}<div class="menu"></div>`, 'title', [{ label: this.save.unlocked ? t('Continue: {0}', t(CAMPAIGN[u].name)) : t('Play alone'), go: () => { this.mode = 'solo'; this.startLevel(u); } }, { label: t('Play together'), go: () => this.join(t('Who is playing?'), () => { this.mode = 'coop'; this.levelMenu(); }) }, { label: t('Versus'), go: () => this.versusMenu() }, { label: t('Levels'), go: () => { this.mode = 'solo'; this.levelMenu(); } }, { label: t('Looks'), go: () => this.looksMenu() }, { label: t('Collection: {0}/{1}', this.recs, CAMPAIGN.length * 3), go: () => this.wall() }, { label: t('Controls'), go: () => this.help(() => this.titleMenu(6)) }, { label: t('Settings'), go: () => this.settings(() => this.titleMenu(7)) }, { ...this.langItem(), go: () => this.languageMenu(() => this.titleMenu(8)) }], '.menu', null, start);
  }
  join(head: string, done: () => void) {
    this.seats = [null, null]; let ready = 0;
    const draw = () => {
      const seat = (p: number) => `<div class="seat p${p} ${this.seats[p] ? 'in' : ''}"><span class="wax"><i></i><i></i></span><b>${NAMES[p]}</b>${this.seats[p] ? esc(devName(this.seats[p]!)) : t('Press a button to join')}</div>`; const full = !!(this.seats[0] && this.seats[1]);
      this.ui.show(`<div class="panel"><h2>${esc(head)}</h2><div class="seats">${seat(0)}${seat(1)}</div><p>${t('Gamepad: press A. Keyboard: press Space for WASD, or Enter for the arrow keys. Mouse: click a seat.')}</p><div class="row"></div></div>`, 'mid dim', [{ label: t('Start'), go: () => { this.joining = null; done(); }, off: !full }, { label: t('Swap colours'), go: () => { this.seats.reverse(); draw(); }, off: !full }, { label: t('On two devices'), go: () => { this.joining = null; this.online(); } }, { label: t('Back'), go: () => this.titleMenu(1) }], '.row', () => this.titleMenu(1), full ? 0 : 2);
      this.ui.root.querySelectorAll<HTMLElement>('.seat').forEach((e) => (e.onpointerdown = () => take('mouse', e.classList.contains('p1') ? 1 : 0))); if (full && !ready) ready = performance.now();
    };
    const take = (d: Dev, want = 0) => { if (this.seats.includes(d)) { if (this.seats[0] && this.seats[1] && performance.now() - ready > 250) this.ui.press(); return; } const p = this.seats[want] ? 1 - want : want; if (this.seats[p]) return; this.seats[p] = d; this.a.event({ t: 'pop', x: 0, y: 0, p, v: 1 }); draw(); }; this.joining = take; draw();
  }
  // ------------------------------------------------------------- two devices
  net: Online | null = null; link: Link | null = null; netRun = 0; netLooks: [Look, Look] = cleanLooks(null, 0);
  /** Open a game for somebody else, or go to one by its code. */
  online(note = '') {
    this.link?.stop(); this.link = null; const back = () => this.join(t('Who is playing?'), () => { this.mode = 'coop'; this.levelMenu(); });
    this.ui.show(`<div class="panel"><h2>${t('On two devices')}</h2>${note ? `<p class="new">${esc(note)}</p>` : ''}<p>${t('Both open this game, best in the same Wi-Fi. One opens a game and gets a code, the other types it in.')}</p><div class="menu"></div><p class="fine">${t('To connect, a PeerJS server and a Google server see your internet address, and so does the other device. After that the two talk directly. Nothing is contacted before you open a game or type in a code.')}</p></div>`, 'mid dim', [{ label: t('Open a game'), go: () => this.openGame() }, { label: t('Type in a code'), go: () => this.typeCode() }, { label: t('Back'), go: back }], '.menu', back);
  }
  private trouble(q: Trouble) { return q === 'nobody' ? t('Nobody is waiting with this code. Check the letters.') : q === 'server' ? t('The server that connects you does not answer. Is the internet working?') : t('The two devices cannot reach each other. Are both in the same Wi-Fi? Guest networks often block this.'); }
  openGame() {
    const draw = (code: string) => this.ui.show(`<div class="panel"><h2>${t('Your code')}</h2><p class="room" dir="ltr">${code || '·····'}</p><p role="status">${code ? t('Tell the other player. The game goes on as soon as they have typed it in.') : t('One moment…')}</p><div class="row"></div></div>`, 'mid dim', [{ label: t('Back'), go: () => this.online() }], '.row', () => this.online());
    draw(''); this.link = new Link((w) => this.meet(w, true), (q) => this.online(this.trouble(q))); void this.link.host(draw);
  }
  typeCode(note = '') {
    this.link?.stop(); this.link = null;
    this.ui.show(`<div class="panel"><h2>${t('Type in the code')}</h2><input id="room" class="room" type="text" dir="ltr" maxlength="${CODE + 3}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="${esc(t('Type in the code'))}"><p class="note" role="status">${esc(note)}</p><div class="row"></div></div>`, 'mid dim', [{ label: t('Back'), go: () => this.online() }], '.row', () => this.online());
    const i = document.getElementById('room') as HTMLInputElement; i.focus(); i.oninput = () => { const c = cleanCode(i.value); i.value = c; if (c.length < CODE || this.link) return; i.disabled = true; this.ui.root.querySelector('.note')!.textContent = t('One moment…'); this.link = new Link((w) => this.meet(w, false), (q) => this.typeCode(this.trouble(q))); void this.link.join(c); };
  }
  meet(w: Wire, host: boolean) {
    this.net = new Online(w, host); this.netRun = 0; this.mode = 'coop'; this.seats = [null, null]; this.bot = null; this.netLooks = [{ ...this.save.looks[0] }, { ...this.save.looks[1] }];
    w.onGone = () => this.parted(t('The other player is gone.')); w.onTell = (m) => this.told(m); w.tell({ t: 'hi', v: VERSION, look: this.save.looks[host ? 0 : 1] }); this.hub();
  }
  /** Both games lead to here between two levels. */
  hub(start = 0) {
    const n = this.net!; if (!n.ready || !n.host) { this.ui.show(`<div class="panel"><h2>${t(n.ready ? 'Connected!' : 'One moment…')}</h2><p>${n.ready ? t('You are {0}. The host picks a level.', NAMES[n.me]) : ''}</p><div class="row"></div></div>`, 'mid dim', [{ label: t('Leave'), go: () => this.leave() }], '.row'); return; }
    this.ui.show(`<div class="panel"><h2>${t('Connected!')}</h2><p>${t('You are {0}. You pick what to play.', NAMES[n.me])}</p><div class="menu"></div></div>`, 'mid dim', [{ label: t('Levels'), go: () => this.levelMenu() }, { label: t('Versus'), go: () => this.versusMenu() }, { label: t('Leave'), go: () => this.leave() }], '.menu', null, start);
  }
  leave() { this.net?.wire.tell({ t: 'bye' }); this.net?.wire.close(); this.parted(''); }
  /** Back to playing on one device. */
  parted(why: string) {
    if (!this.net) return; this.net = null; this.link = null; this.mode = 'solo'; this.wear(); this.a.muffle(false); this.toTitle();
    if (why) this.ui.show(`<div class="panel"><h2>${t('On two devices')}</h2><p>${esc(why)}</p><div class="row"></div></div>`, 'mid dim', [{ label: t('Main menu'), go: () => this.titleMenu() }], '.row', () => this.titleMenu(), 0, 600);
  }
  /** Something the other game says. */
  told(m: Msg) {
    const n = this.net; if (!n || !m) return;
    if (m.t === 'hi') {
      if (m.v !== VERSION) { n.wire.close(); return this.parted(t('The two games are different versions. Reload the page on both devices.')); }
      n.ready = true; if (n.host) { this.netLooks = cleanLooks([this.save.looks[0], m.look], 999, 999); this.wear(); } this.hub();
    } else if (m.t === 'bye') { n.wire.close(); this.parted(t('The other player is gone.')); }
    else if (m.t === 'pause') this.pause(t('The other player has paused.'), 250, false);
    else if (m.t === 'resume') { if (this.state === 'pause') this.resume(false); }
    else if (n.host) return;
    else if (m.t === 'begin') {
      const lv = [...CAMPAIGN, ...VERSUS.map((v) => v.def)].find((l) => l.id === m.id); if (!lv) return; this.netRun = m.run; this.idx = Math.max(0, CAMPAIGN.indexOf(lv)); this.netLooks = cleanLooks(m.looks, 999, 999); this.wear(); this.begin(lv); this.banner(t(lv.name));
    } else if (m.t === 'ev') { if (m.run === n.run && (this.state === 'play' || this.state === 'pause')) for (const e of m.l) this.event(e); }
    else if (m.t === 'menu') this.toTitle();
  }
  /** One step on the guest's device. The host decides, this one only plays ahead. */
  guest(mine: Input) {
    const s = this.sim, cold = s.failed; this.frame++; this.inp.fresh.clear(); this.net!.play(s, mine); this.time = this.net!.time; if (cold && !s.failed) this.fade = 0; if (this.state === 'play') this.wind();
  }

  /** Every level is a record in the rack, the colour of its label tells the side. */
  levelMenu() {
    const it = CAMPAIGN.map((l, i) => {
      const b = this.save.best[l.id], off = i > this.save.unlocked && !import.meta.env.DEV /* all open while developing */, ch = CHAPTERS.findIndex((c) => c.at === i), side = CHAPTERS.filter((c) => c.at <= i).length - 1, boss = l.ents.some((e) => e.t === 'boss'), sub = b ? fmt(b.time) + (b.time <= l.par ? ` ${t('gold time')}` : '') : off ? t('Locked') : t('Not finished yet');
      return { label: `${i + 1}. ${t(l.name)}, ${sub}, ${t('records {0}/3', b?.records ?? 0)}`, cls: `lp s${side}${b && b.time <= l.par ? ' gold' : ''}`, html: `<span class="vin"><b>${i + 1}</b></span><span class="nm">${esc(t(l.name))}${boss ? `<em>${t('Boss')}</em>` : ''}</span><small>${esc(sub)}</small><span class="recs">${[0, 1, 2].map((k) => `<i class="${k < (b?.records ?? 0) ? 'on' : ''}"></i>`).join('')}</span>`, off, head: ch >= 0 ? t(CHAPTERS[ch].title) : '', go: () => this.startLevel(i) };
    });
    this.ui.show(`<div class="panel wide"><h2>${this.mode === 'coop' ? t('Pick a level together') : t('Pick a level')}</h2><div class="grid rack"></div><div class="row"></div></div>`, 'mid dim', it, '.grid', () => this.titleMenu(), Math.min(this.save.unlocked, CAMPAIGN.length - 1)); this.addBack(() => this.titleMenu());
  }
  /** The record collection and what it has brought so far: looks, and pictures to hang on the wall. */
  wall(start = 0) {
    const n = this.recs, all = CAMPAIGN.length * 3, nx = REWARDS.find((q) => q.rec > n), back = () => this.titleMenu(5), end = this.save.unlocked >= CAMPAIGN.length, story = (title: string, beats: Beat[], k: number) => () => this.cards(title, beats, () => this.wall(k));
    const frame = (s: string, name: string, open: boolean, note: string) => `<canvas class="pic" data-s="${open ? s : ''}" width="320" height="180"></canvas><span class="nm">${esc(name)}</span><small>${esc(note)}</small>`;
    const it = [{ s: 'tip', name: t('How it began'), ok: true, note: t('Story'), go: story('It is closing time', PROLOGUE, 0) }, { s: 'home', name: t('How it ended'), ok: end, note: end ? t('Story') : t('Finish the last level'), go: story('Afterglow', ENDING, 1) }, ...PICTURES.map((p, k) => ({ s: p.s, name: t(p.name), ok: n >= p.rec, note: t('{0} records', p.rec), go: () => this.picture(k) }))].map((p) => ({ label: `${p.ok ? p.name : t('Locked')}, ${p.note}`, cls: 'frame', html: frame(p.s, p.ok ? p.name : '?', p.ok, p.note), off: !p.ok, go: p.go }));
    this.ui.show(`<div class="panel wide"><h2>${t('Record collection')}</h2><p>${esc(t('{0} of {1} records found.', n, all))} ${esc(nx ? t('Next prize at {0}: {1}.', nx.rec, nx.slot ? t(nx.name) : t('a picture')) : t('You have won every prize.'))}</p><div class="track" dir="ltr"><b style="width:${(100 * n) / all}%"></b>${REWARDS.map((q) => `<i class="${q.rec <= n ? 'on' : ''} ${q.slot ? '' : 'pc'}" style="left:${(100 * q.rec) / all}%"></i>`).join('')}</div><p class="chips">${REWARDS.filter((q) => q.slot).map((q) => `<span class="${q.rec <= n ? 'on' : ''}">${q.rec}: ${esc(t(q.name))}</span>`).join('')}</p><div class="grid wall"></div><div class="row"></div></div>`, 'mid dim', it, '.grid', back, start); this.addBack(back);
    this.ui.root.querySelectorAll<HTMLCanvasElement>('canvas.pic').forEach((c) => { if (c.dataset.s) paint(c, c.dataset.s, 5); });
  }
  picture(k: number) {
    const p = PICTURES[k], n = this.recs, open = PICTURES.map((_, i) => i).filter((i) => n >= PICTURES[i].rec), back = () => this.wall(k + 2); this.film = { s: p.s, t: 0 };
    this.ui.show(`<canvas class="film"></canvas><div class="tale"><h2>${esc(t(p.name))}</h2><div class="foot"><div class="row"></div></div></div>`, 'cinema', [{ label: t('Back'), go: back }, ...(open.length > 1 ? [{ label: t('Next picture'), go: () => this.picture(open[(open.indexOf(k) + 1) % open.length]) }] : [])], '.row', back);
  }
  addBack(go: () => void) { const b = document.createElement('button'); b.textContent = t('Back'); b.onclick = () => { this.a.event({ t: 'ok', x: 0, y: 0, p: -1, v: 1 }); go(); }; this.ui.root.querySelector('.row')!.append(b); }
  versusMenu() {
    if (this.state !== 'title') { this.state = 'title'; this.load(TITLE); } this.inp.playing = false;
    this.ui.show(`<div class="panel"><h2>${t('Versus')}</h2><p>${t('Pick an arena, then a rival.')}</p><div class="grid"></div><div class="row"></div></div>`, 'mid dim', VERSUS.map((v, k) => ({ cls: `gig g${k}`, label: t(v.def.name), sub: t(v.how), go: () => this.rival(v.def) })), '.grid', () => this.titleMenu(2)); this.addBack(() => this.titleMenu(2));
  }
  rival(lv: LevelDef) {
    const go = () => { this.begin(lv); this.banner(t(lv.name)); };
    this.ui.show(`<div class="panel"><h2>${esc(t(lv.name))}</h2><p>${esc(t(VERSUS.find((v) => v.def === lv)!.how))}</p><div class="menu"></div></div>`, 'mid dim', this.net ? [{ label: t('Start'), go: () => { this.bot = null; go(); } }, { label: t('Back'), go: () => this.versusMenu() }] : [{ label: t('Two players'), go: () => this.join(t('Who is playing?'), () => { this.mode = 'coop'; this.bot = null; go(); }) }, { label: t('Against the house'), go: () => { this.mode = 'solo'; this.seats = [null, null]; this.bot = new Bot(1); go(); } }, { label: t('Back'), go: () => this.versusMenu() }], '.menu', () => this.versusMenu());
  }
  help(back: () => void) {
    const L = (d: Dev, a: Act) => this.word(this.inp.label(d, a)), or = (a: string, b: string) => t('{0} or {1}', a, b), hold = (a: string) => t('Hold {0}', a), acts: [string, Act][] = [['Puff up (jump)', 'expand'], ['Stick', 'stick'], ['Heavy', 'heavy'], ['Slick', 'slick'], ['Fuse or split', 'fuse'], ['Alone: switch blob', 'swap']], pad: Record<string, string> = { expand: 'A', stick: or('X', 'RT'), heavy: or('B', 'LT'), slick: 'Y', fuse: 'RB', swap: 'LB' };
    const R = [['Roll', t('Left stick'), 'W A S D', t('Arrow keys'), t('Ball follows the pointer'), t('Left thumb')], ...acts.map(([n, a]) => [n, pad[a], L('kb', a), L('kb2', a), L('mouse', a), L('touch', a)]), ['Call partner', hold('LB'), hold(L('kb', 'swap')), hold(L('kb2', 'swap')), t('Hold wheel button'), hold(L('touch', 'swap'))]];
    this.ui.show(`<div class="panel wide"><h2>${t('Controls')}</h2><div class="scrollx"><table class="keys"><tr><th></th>${['Gamepad', 'Keyboard', 'Second keyboard player', 'Mouse only', 'Touch'].map((h) => `<th>${t(h)}</th>`).join('')}</tr>${R.map((r) => `<tr><th>${t(r[0])}</th>${r.slice(1).map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table></div><p style="margin-top:14px">${t('Puff up right as you land to bounce higher. Hold Stick to climb. When both hold Stick and touch, a wax strand joins you. To fuse, get close and both press Fuse. You stay one ball until somebody presses it again.')} ${t('When you play alone, the other blob follows you by itself and cannot be hurt. If you go cold, you carry on as the other one.')}</p><div class="row"></div></div>`, 'mid dim', [{ label: t('Back'), go: back }], '.row', back);
  }
  langItem() { const l = LANGS.find((q) => q.id === getLang())!; return { label: `${t('Language')}: ${l.name}`, cls: 'lang', html: `${flag(l.id)}<span>${l.name}</span>` }; }
  languageMenu(back: () => void) {
    this.ui.show(`<div class="panel"><h2>${t('Language')}</h2><div class="grid langs"></div><div class="row"></div></div>`, 'mid dim', LANGS.map((l) => ({ label: l.name, cls: 'lang', html: `${flag(l.id)}<span lang="${l.id}">${l.name}</span>`, go: () => void this.language(l.id).then(back) })), '.grid', back, LANGS.findIndex((l) => l.id === getLang())); this.addBack(back);
  }
  async language(l: Lang) { await setLang(l); this.save.lang = getLang(); this.save.picked = true; this.store(); this.hudKey = this.tipKey = ''; this.touchEl.querySelectorAll<HTMLElement>('[data-l]').forEach((b) => (b.textContent = t(b.dataset.l!))); }
  /** The save game as a code or file to take along. Nothing leaves the device by itself. */
  backup(back: () => void, note = '') {
    const code = toCode(this.save), q = <E extends HTMLElement>(s: string) => this.ui.root.querySelector<E>(s)!, say = (m: string) => { const e = q('.note'); e.textContent = m; e.hidden = !m; };
    const load = (text: string) => { const s = fromCode(text); if (!s) return say(t('There is no complete code here. Copy it again, from LM1 to the end.')); this.save = mergeSave(this.save, s); this.wear(); this.store(); this.backup(back, t('Done. The best of both save games was kept.')); };
    const copy = async () => { void navigator.storage?.persist?.().catch(() => {}); try { await navigator.clipboard.writeText(code); say(t('Copied!')); } catch { const e = q<HTMLTextAreaElement>('#own'); e.focus(); e.select(); say(t('The code is selected. Copy it now.')); } };
    const file = () => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob([`Lampmates\n${code}\n`], { type: 'text/plain' })); a.href = u; a.download = 'lampmates-save.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 9000); };
    const pick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.txt,text/plain'; i.onchange = async () => { const f = i.files?.[0]; if (f) load(f.size < 1e5 ? await f.text() : ''); }; i.click(); };
    this.ui.show(`<div class="panel"><h2>${t('Save game')}</h2><p>${esc(t('Your progress is stored only in this browser. If you clear its data, it is gone. Keep this code or the file in a safe place. Nothing is sent anywhere.'))}</p><textarea id="own" class="code" dir="ltr" readonly rows="3" tabindex="-1" aria-label="${esc(t('Save game'))}">${code}</textarea><div class="row"></div><textarea id="in" class="code" dir="auto" rows="2" spellcheck="false" placeholder="${esc(t('Paste a code here'))}"></textarea><div class="row two"></div><p class="new note" role="status" hidden></p></div>`, 'mid dim', [{ label: t('Copy code'), go: () => void copy() }, { label: t('Save as file'), go: file }, { label: t('Load code'), go: () => load(q<HTMLTextAreaElement>('#in').value) }, { label: t('Load file'), go: pick }, { label: t('Back'), go: back }], '.row', back);
    q('.two').append(...[...this.ui.root.querySelectorAll('button')].slice(2)); say(note);
  }
  looksMenu(start = 0) {
    const n = this.save.unlocked, rc = this.recs, nx = PIECES.filter((p) => (p.at ?? 0) > n).sort((a, b) => a.at! - b.at!)[0], nr = REWARDS.find((q) => q.slot && q.rec > rc), back = () => this.titleMenu(4);
    const it = [0, 1].flatMap((p) => SLOTS.map(([slot, name], k) => { const L = this.save.looks; return { label: `${t(name)}: ${t(pieceName(slot, L[p][slot]))}`, head: k ? undefined : NAMES[p], go: () => { L[p][slot] = nextPiece(slot, L[p][slot], n, L[1 - p][slot], rc); this.wear(); this.store(); this.looksMenu(p * SLOTS.length + k); } }; }));
    this.ui.show(`<div class="panel"><h2>${t('Looks')}</h2><div class="menu"></div><p>${nx ? t('Finish level {0} to unlock the next look.', nx.at!) : ''} ${nr ? t('Find {0} more records for {1}.', nr.rec - rc, t(nr.name)) : ''}${!nx && !nr ? t('You have unlocked every look.') : ''}</p><div class="row"></div></div>`, 'looks', it, '.menu', back, start); this.addBack(back);
  }
  settings(back: () => void) {
    this.ui.show(`<div class="panel"><h2>${t('Settings')}</h2><label class="set">${t('Music')} <input id="sm" type="range" dir="ltr" min="0" max="100" value="${this.save.music}"></label><label class="set">${t('Sound')} <input id="ss" type="range" dir="ltr" min="0" max="100" value="${this.save.sound}"></label><div class="row"></div></div>`, 'mid dim', [{ label: t('Back'), go: back }, { label: document.fullscreenElement ? t('Leave full screen') : t('Full screen'), go: () => { if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen?.().catch(() => {}); } }, { label: t('Save game'), go: () => this.backup(() => this.settings(back)) }, { ...this.langItem(), go: () => this.languageMenu(() => this.settings(back)) }], '.row', back);
    const q = (id: string) => document.getElementById(id) as HTMLInputElement; q('sm').oninput = () => { this.save.music = +q('sm').value; this.a.volM = this.save.music / 100; this.a.volumes(); this.store(); }; q('ss').oninput = () => { this.save.sound = +q('ss').value; this.a.volS = this.save.sound / 100; this.a.volumes(); this.store(); this.ui.blip('ui'); };
  }

  key(e: KeyboardEvent) {
    if (e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && e.target.type === 'text')) { if (e.code === 'Escape') this.ui.goBack(); return; }
    if (this.joining && !e.repeat) { if (e.code === 'Space' && !this.seats.includes('kb')) { e.preventDefault(); this.joining('kb'); return; } if (e.code === 'Enter' && !this.seats.includes('kb2') && !(this.seats[0] && this.seats[1])) { e.preventDefault(); this.joining('kb2'); return; } }
    if (this.state === 'play') { if (e.code === 'Escape') this.pause(); return; }
    if (!this.ui.open) return; const m: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], KeyW: [0, -1], KeyS: [0, 1], KeyA: [-1, 0], KeyD: [1, 0] };
    if (m[e.code]) { e.preventDefault(); this.ui.move(...m[e.code]); } else if (e.code === 'Escape') this.ui.goBack(); else if (e.code === 'Tab') setTimeout(() => this.ui.mark());
  }
  pads() {
    if (this.net && this.state === 'play' && this.time > 1 && this.net.wire.quiet() > 4000) this.pause(t('No answer from the other device.'), 250, false);
    const q = this.gone(); if (q >= 0 && this.state === 'play') this.pause(t('Gamepad {0} disconnected. Plug it back in to go on.', +this.seats[q]!.slice(3) + 1), 900);
    for (const p of this.inp.pads()) for (const b of this.inp.padPresses(p.index)) {
      const d = `pad${p.index}` as Dev; if (q >= 0 && this.state === 'pause' && !this.seats.includes(d)) this.seats[q] = d; // another gamepad takes the free seat
      if (this.state === 'play') { if (b === 9) this.pause(); continue; } if (!this.ui.open) continue;
      if (b === 0 || b === 9) { this.a.start(); if (this.joining) { const d = `pad${p.index}` as Dev; if (!this.seats.includes(d) && !(this.seats[0] && this.seats[1])) { this.joining(d); continue; } } this.ui.press(); } else if (b === 1) this.ui.goBack(); else if (b >= 12 && b <= 15) this.ui.move(b === 14 ? -1 : b === 15 ? 1 : 0, b === 12 ? -1 : b === 13 ? 1 : 0);
    }
  }

  // ------------------------------------------------------------- overlays
  hudKey = '';
  drawHud() {
    const on = this.state === 'play' || this.state === 'pause'; this.hud.hidden = !on; this.touchEl.hidden = !(on && this.state === 'play' && this.inp.last === 'touch'); if (!on) return; const s = this.sim, lv = this.lv;
    const boss = s.boss >= 0 ? s.ents[s.boss].v : -1, sc = s.score.map(Math.floor), key = [s.pl.map((p) => `${Math.round(p.hp)}${p.alive}`), this.solo.active, s.pl[0].sparks + s.pl[1].sparks, s.records, Math.floor(this.time), boss, sc, Math.ceil(s.clock), Math.ceil(s.serve), !!this.bannerEl?.isConnected].join(); if (key === this.hudKey) return; this.hudKey = key;
    const bar = (p: number) => `<div class="bar b${p} ${this.mode === 'solo' && !lv.versus && this.solo.active === p ? 'act' : ''} ${s.pl[p].hp < 30 ? 'low' : ''}" title="${NAMES[p]}"><i style="width:${Math.max(0, s.pl[p].alive || p === s.guard ? s.pl[p].hp : 0)}%"></i></div>`;
    let h = `<div class="heat">${bar(0)}${bar(1)}</div>`; if (lv.versus) h += `<div class="score"><span>${sc[0]}</span>${s.clock ? `<small>${Math.ceil(s.clock)}</small>` : ''}<span>${sc[1]}</span></div>`; else h += `<div class="got">${t('Sparks')} ${s.pl[0].sparks + s.pl[1].sparks - s.records}<br>${t('Records')} ${s.records}/3<br>${fmt(this.time)}</div>`;
    if (boss > 0) h += `<div class="boss">${Array.from({ length: bossOf(s.ents[s.boss].d).hits }, (_, i) => i + 1).map((i) => `<i class="${i > boss ? 'off' : ''}"></i>`).join('')}</div>`; if (lv.versus && s.serve > 0) h += `<div class="big" style="top:42%">${Math.ceil(s.serve)}</div>`; const keep = this.bannerEl; this.hud.innerHTML = h; if (keep) setTimeout(() => {}, 0); if (keep && !keep.dataset.done) { this.hud.append(keep); }
    if (keep && !keep.dataset.t) { keep.dataset.t = '1'; setTimeout(() => { keep.dataset.done = '1'; keep.remove(); }, 2100); }
  }
  /** Are both far away from the place a hint is about? */
  passed(at?: [number, number]) { return !!at && this.sim.boss < 0 && !this.sim.pl.some((P) => P.alive && Math.hypot(P.cx - at[0], P.cy - at[1]) < 14); }
  drawTalk(dt: number) {
    if (this.state !== 'play') { this.talk.hidden = true; return; } this.talk.hidden = false; const cur = this.bubs[0];
    // whoever is quick must not get hints for places far behind
    this.queue = this.queue.filter((q) => !this.passed(q.at)); if (cur && cur.age > 1.5 && this.passed(cur.at)) cur.life = 0;
    if (!cur && this.queue.length) { const q = this.queue.shift()!, el = document.createElement('div'); el.className = `bub w${q.who}`; el.textContent = q.text; this.talk.append(el); this.bubs.push({ el, who: q.who, life: 2 + q.text.length * 0.048, age: 0, at: q.at }); this.a.event({ t: 'say', x: 0, y: 0, p: q.who, v: 1 }); return; }
    if (!cur) return; cur.life -= dt; cur.age += dt; if (cur.life <= 0) { cur.el.remove(); this.bubs.shift(); return; }
    const w = cur.el.offsetWidth, hh = cur.el.offsetHeight; let x = innerWidth / 2, y = innerHeight * 0.2; if (cur.who < 2) { const P = this.sim.pl[cur.who], a = this.toScreen(P.cx, P.cy + 1.35); x = a.x; y = a.y; } else if (this.sim.boss >= 0) { const e = this.sim.ents[this.sim.boss], a = this.toScreen(e.x, e.y - 1.2); x = a.x; y = a.y + hh; }
    x = Math.max(w / 2 + 10, Math.min(innerWidth - w / 2 - 10, x)); y = Math.max(hh + 74, Math.min(innerHeight - 10, y)); cur.el.style.transform = `translate(${Math.round(x - w / 2)}px, ${Math.round(y - hh)}px)`;
  }
  word(l: { sign: string } | { word: string }) { return 'sign' in l ? l.sign : t(l.word); }
  /** The button for an action, as it is called on the device each player really holds. */
  btn(a: Act | 'call', p = -1) { const dev = (q: number): Dev => (this.mode === 'solo' || this.net ? this.inp.last : this.seats[q] ?? 'kb'), l = (q: number) => this.word(this.inp.label(dev(q), a === 'call' ? (dev(q) === 'mouse' ? 'fuse' : 'swap') : a)); return p >= 0 ? l(p) : [...new Set([l(0), l(1)])].join(' / '); }
  fill(s: string) { return s.replace(/\{(\w+)\}/g, (_, a) => this.btn(a as Act)); }
  /** Buttons for fusing, shown right where they are needed and whenever one of the two is waiting for the other. */
  drawTip() {
    const s = this.sim, lv = this.lv, el = this.tipEl, off = () => { el.hidden = true; this.tipKey = ''; }, swing = this.mode === 'solo' && !this.playback && this.solo.hint; if (this.state !== 'play' || lv.versus || s.done || s.failed || (!swing && !s.pl[0].alive) || (!swing && !s.pl[1].alive)) return off();
    const [A, B] = s.pl, wait = s.pl.map((P) => !s.fused && P.fuseT < FUSE_WAIT), tip = tipNow(this.tips, s); if (!swing && !tip && !wait[0] && !wait[1]) return off(); if (s.fused && !tip) return off();
    const kbd = (x: string) => `<kbd>${esc(x)}</kbd>`; let h: string;
    if (s.fused || swing) h = `<span>${esc(t(swing ? Object.values(ALONE)[1] : tip!.text)).replace(/\{(\w+)\}/g, (_, a) => kbd(this.btn(a as Act)))}</span>`;
    else { const pr = (p?: number) => `<span>${t('press {0}', '\u0001').replace('\u0001', kbd(this.btn('fuse', p)))}</span>`; const far = (wait[0] || wait[1]) && Math.hypot(A.cx - B.cx, A.cy - B.cy) > 3; h = `<b>${t(far ? 'Get closer' : 'Melt together')}</b>` + (this.mode === 'solo' ? pr() : [0, 1].map((p) => `<span class="w${p}">${NAMES[p]}: ${wait[p] ? t('ready') : pr(p)}</span>`).join('')); }
    el.hidden = false; if (h !== this.tipKey) { this.tipKey = h; el.innerHTML = h; }
    const P = this.mode === 'solo' ? s.pl[this.solo.active] : null, over = swing && this.inp.last === 'touch', a = this.toScreen(P ? P.cx : (A.cx + B.cx) / 2, (P ? P.cy : Math.min(A.cy, B.cy)) + (over ? 1.1 : swing ? -3.4 : -1.5)), w = el.offsetWidth, pads = this.inp.last === 'touch' && innerWidth > 700, /* between the stick and the buttons */ x = Math.max(w / 2 + (pads ? 180 : 10), Math.min(innerWidth - w / 2 - (pads ? 280 : 10), a.x)), y = Math.max(80, Math.min(innerHeight - el.offsetHeight - 14, a.y - (over ? el.offsetHeight : 0))) /* the touch buttons are below */; el.style.transform = `translate(${Math.round(x - w / 2)}px, ${Math.round(y)}px)`;
  }
  touchUi() {
    const T = this.inp.touch, el = this.touchEl; el.innerHTML = '<div class="pad"><div class="stk" style="left:min(110px, 17vw);bottom:46px;top:auto"><i></i></div></div>'; const B: [string, string, number, number][] = [['expand', 'Puff', 22, 22], ['stick', 'Stick', 128, 20], ['heavy', 'Heavy', 118, 102], ['slick', 'Slick', 36, 128], ['fuse', 'Fuse', 204, 40], ['swap', 'Switch', 196, 122]];
    for (const [n, l, rx, by] of B) { const b = document.createElement('button'); b.className = n; b.dataset.l = l; b.textContent = t(l); b.style.right = `${rx}px`; b.style.bottom = `${by}px`; const set = (v: boolean) => { b.classList.toggle('dn', v); if (v) T.btn.add(n); else T.btn.delete(n); this.inp.last = 'touch'; }; b.onpointerdown = (e) => { e.preventDefault(); grab(b, e); set(true); }; b.onpointerup = b.onpointercancel = () => set(false); el.append(b); }
    const p = document.createElement('button'); p.textContent = 'II'; p.style.cssText = 'top:14px;left:50%;width:50px;height:50px;margin-left:-25px'; p.setAttribute('aria-label', t('Pause')); p.onclick = () => this.pause(); el.append(p);
    const pad = el.querySelector<HTMLElement>('.pad')!, stk = el.querySelector<HTMLElement>('.stk')!, nub = stk.querySelector('i')!; let ox = 0, oy = 0, id = -1;
    pad.onpointerdown = (e) => { id = e.pointerId; grab(pad, e); const r = pad.getBoundingClientRect(); ox = e.clientX; oy = e.clientY; stk.style.left = `${ox - r.left}px`; stk.style.top = `${oy - r.top}px`; stk.style.bottom = 'auto'; T.x = T.y = 0; };
    pad.onpointermove = (e) => { if (e.pointerId !== id) return; let dx = e.clientX - ox, dy = e.clientY - oy; const l = Math.hypot(dx, dy); if (l > 46) { dx *= 46 / l; dy *= 46 / l; } nub.style.transform = `translate(${dx}px,${dy}px)`; const f = (v: number) => (Math.abs(v) < 0.22 ? 0 : Math.abs(v) > 0.7 ? Math.sign(v) : v); T.x = f(dx / 46); T.y = f(-dy / 46); }; pad.onpointerup = pad.onpointercancel = () => { id = -1; T.x = T.y = 0; nub.style.transform = ''; };
    addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') this.inp.last = 'touch'; }, { capture: true });
  }
}
