import { Builder, T, type LevelDef } from '../level';
import { ch1 } from './ch1'; import { ch2 } from './ch2'; import { ch3 } from './ch3'; import { ch4 } from './ch4';
import { arenas } from './versus';

function lamp(): LevelDef {
  const b = new Builder(18, 18); b.rect(0, 0, 18, 18).rect(3, 1, 12, 15, T.EMPTY).pool(3, 1, 12, 15);
  b.spawn = [[8, 4], [10, 12]]; return b.build('title', 'Lampmates', 4, 0, { taper: { cx: 9, y0: 1, w0: 5.2, y1: 16, w1: 3.5 } });
}
export const TITLE = lamp();
export const CAMPAIGN: LevelDef[] = [...ch1, ...ch2, ...ch3, ...ch4];
export const VERSUS = arenas;
