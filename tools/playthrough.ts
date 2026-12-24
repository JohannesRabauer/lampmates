// npm run playthrough [levelId ...]   plays the campaign, one process per level, in parallel
import { spawn } from 'node:child_process'; import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'; import { cpus } from 'node:os'; import { fileURLToPath } from 'node:url';
import { CAMPAIGN } from '../src/sim/levels'; import { fightBoss, fightSmall, solve, verify } from './solve';
const args = process.argv.slice(2), dir = 'tools/out'; mkdirSync(dir, { recursive: true });
if (args[0] === '--one') {
  const lv = CAMPAIGN.find((l) => l.id === args[1])!, cf = `${dir}/${lv.id}.cache.json`, cache = !process.env.FRESH && existsSync(cf) ? JSON.parse(readFileSync(cf, 'utf8')) : []; const r = lv.id === 'roof3' ? fightBoss(lv) : !lv.legs.length ? fightSmall(lv) : solve(lv, +(process.env.SECS ?? 240) * 1000, 14, undefined, cache); const v = verify(lv, r.frames);
  writeFileSync(cf, JSON.stringify(cache)); writeFileSync(`${dir}/${lv.id}.json`, JSON.stringify(r.frames)); const all = lv.ents.filter((e) => e.t === 'spark').length;
  console.log(`${r.ok && v.done ? 'OK  ' : 'FAIL'} ${lv.id.padEnd(9)} ${lv.name.padEnd(16)} play ${r.time.toFixed(0)}s par ${lv.par}s  lost heat ${(r.hurt * 20).toFixed(0)}  deaths ${r.deaths}  sparks ${r.sparks}/${all} records ${r.records}/3  legs ${r.legTimes.join(' ')}  [${(r.ms / 1000).toFixed(0)}s]${r.ok ? '' : `  leg ${r.leg} (${JSON.stringify(lv.legs[r.leg])}): ${r.at}, at ${r.stuckAt?.map((q) => q.toFixed(1))}`}`); process.exit(r.ok && v.done ? 0 : 1);
}
const ids = args.length ? CAMPAIGN.filter((l) => args.includes(l.id)) : CAMPAIGN, me = fileURLToPath(import.meta.url), q = [...ids]; let bad = 0;
const next = async (): Promise<void> => { const l = q.shift(); if (!l) return; await new Promise<void>((done) => { const p = spawn(process.execPath, ['--import', 'tsx', me, '--one', l.id], { stdio: 'inherit' }); p.on('exit', (c) => { if (c) bad++; done(); }); }); return next(); };
await Promise.all(Array.from({ length: Math.min(ids.length, +(process.env.JOBS ?? Math.max(2, cpus().length - 4))) }, next)); console.log(bad ? `${bad} level(s) not finished` : `all ${ids.length} level(s) finished`); process.exit(bad ? 1 : 0);
