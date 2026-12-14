// Run by build.sh. Prints data/puzzles.json.
import { CATEGORIES, assemble } from './assemble.js';
import { parse } from './format.js';

print(assemble(CATEGORIES.flatMap(([cat]) => parse(read(`workshop/puzzles/${cat}.txt`), cat))));
