import type { DataConnection, Peer } from 'peerjs';
import type { Msg, Wire } from './online';

/** Letters and digits that nobody mixes up. */
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const CODE = 5;
export const newCode = () => [...crypto.getRandomValues(new Uint32Array(CODE))].map((v) => ABC[v % ABC.length]).join('');
/** What somebody typed, as a code. */
export const cleanCode = (s: string) => [...s.toUpperCase()].filter((c) => ABC.includes(c)).join('').slice(0, CODE);
export type Trouble = 'nobody' | 'server' | 'direct';

/** Browsers cannot look for each other in a Wi-Fi. So a small public server (PeerJS) introduces the two by the code,
 *  and a public address server (STUN) helps them find a way. After that both talk directly, and the game itself goes through no server. */
export class Link {
  private peer: Peer | null = null; private off = false; private timer = 0;
  constructor(private done: (w: Wire) => void, private fail: (t: Trouble) => void) {}
  stop() { this.off = true; clearTimeout(this.timer); this.peer?.destroy(); this.peer = null; }
  private bad(t: Trouble) { if (this.off) return; this.stop(); this.fail(t); }
  private async open(id?: string) {
    const { Peer } = await import('peerjs'); if (this.off) return null; const o = { debug: 0, config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] } };
    return (this.peer = id ? new Peer(id, o) : new Peer(o));
  }
  /** Waits for the other one. `show` gets the code as soon as it is valid. */
  async host(show: (code: string) => void) {
    try {
      const code = newCode(), p = await this.open(`lampmates-${code}`); if (!p) return; let taken = false;
      p.on('open', () => { if (!this.off) show(code); }); p.on('error', (e) => { if (e.type === 'unavailable-id') { if (!this.off) { p.destroy(); void this.host(show); } } else if (!taken && e.type !== 'peer-unavailable') this.bad('server'); });
      // the server drops quiet guests now and then, the code has to stay valid
      p.on('disconnected', () => { if (!this.off && !taken && !p.destroyed) p.reconnect(); });
      p.on('connection', (c) => { if (taken) { c.on('open', () => c.close()); return; } taken = true; clearTimeout(this.timer); this.timer = window.setTimeout(() => { if (!c.open) { taken = false; c.close(); } }, 15000); this.ready(c); });
    } catch { this.bad('server'); }
  }
  async join(code: string) {
    try {
      const p = await this.open(); if (!p) return; this.timer = window.setTimeout(() => this.bad(p.open ? 'direct' : 'server'), 15000);
      p.on('error', (e) => this.bad(e.type === 'peer-unavailable' ? 'nobody' : e.type === 'webrtc' ? 'direct' : 'server')); p.on('open', () => { const c = p.connect(`lampmates-${code}`, { reliable: true, serialization: 'json' }); this.ready(c); });
    } catch { this.bad('server'); }
  }
  private ready(c: DataConnection) {
    c.on('open', () => {
      if (this.off) return; clearTimeout(this.timer); this.peer?.disconnect(); /* introduced, the server is done */ const pc = c.peerConnection, f = pc.createDataChannel('fast', { negotiated: true, id: 900, ordered: false, maxRetransmits: 0 }); f.binaryType = 'arraybuffer'; let gone = false, heard = performance.now(), beat = 0;
      const lost = () => { if (gone) return; gone = true; clearInterval(beat); w.onGone(); this.stop(); };
      const early: Msg[] = []; let on: ((m: Msg) => void) | null = null;
      const w: Wire = {
        tell: (m) => { if (!gone && c.open) void c.send(m); }, close: () => { if (gone) return; gone = true; clearInterval(beat); setTimeout(() => this.stop(), 300); /* the goodbye still has to get out */ },
        // if the line is full, skip this one: a newer one comes right after
        fast: (d) => { if (!gone && f.readyState === 'open' && f.bufferedAmount < 60000) try { f.send(d.buffer as ArrayBuffer); } catch { /* the next one */ } },
        quiet: () => performance.now() - heard,
        get onTell() { return on ?? (() => {}); }, set onTell(h) { on = h; for (const m of early.splice(0)) h(m); }, onFast: () => {}, onGone: () => {},
      };
      f.onmessage = (e) => { heard = performance.now(); if (e.data instanceof ArrayBuffer && e.data.byteLength % 8 === 0) w.onFast(new Float64Array(e.data)); };
      c.on('data', (m) => { heard = performance.now(); if ((m as { t?: string }).t === 'beat') return; if (on) on(m as Msg); else early.push(m as Msg); });
      c.on('close', lost); pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') lost(); });
      // a phone that goes to sleep says nothing. Hidden pages may only wake up once a minute, so be patient
      beat = window.setInterval(() => { if (c.open) void c.send({ t: 'beat' }); if (performance.now() - heard > 75000) lost(); }, 2000);
      this.done(w);
    });
    c.on('error', () => { if (!c.open) this.bad('direct'); });
  }
}
