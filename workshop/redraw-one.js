// Run by redraw.sh. Prints one puzzle redrawn for a level.
import { aim } from './difficulty.js';
import { parse, print as toText } from './format.js';
import { redrawFor } from './redraw.js';

const [id, level, tries = 3] = arguments;
const [cat] = id.split('/');
const p = parse(read(`workshop/puzzles/${cat}.txt`), cat).find((q) => q.id === id);
if (!p) throw new Error(`There is no puzzle called ${id}`);
const best = redrawFor(p, Number(level), { tries: Number(tries) });
if (best) {
  print(`# level ${level} (${aim(p.n, Number(level)).tier.id}): effort ${best.effort}, stuck ${best.stuck}, strays ${Math.round(best.damage)}`);
  print(toText({ ...p, fill: best.rows }));
} else print(`# ${id} can't be drawn for level ${level}`);
