// npx tsx tools/bosses.ts   fights the two smaller bosses ten times each from different starts
import { CAMPAIGN } from '../src/sim/levels'; import { fightSmall } from './solve';
for (const id of ['bar4', 'dis4']) { const o: string[] = []; for (let k = 0; k < 10; k++) { const lv = CAMPAIGN.find((l) => l.id === id)!, r = fightSmall({ ...lv, spawn: [[3 + k * 0.22, 7], [3.2 + k * 0.1, 9]] }, 150); o.push(`${r.ok ? 'win' : 'LOSE'} ${r.time.toFixed(0)}s d${r.deaths}`); } console.log(id, o.join(' | ')); }
