// Turns the category files into data/puzzles.json: checks each puzzle, then
// ranks every category and size from easy to hard.

import { rate, solve } from '../js/engine.js';

export const CATEGORIES = [
  ['household', 'Household'],
  ['vehicles', 'Vehicles'],
  ['travel', 'Travel and places'],
  ['nature', 'Animals and nature'],
  ['food', 'Food and drink'],
  ['play', 'Sports, games and music'],
  ['things', 'Clothes, tech and tools'],
];

// 15, 14 and 14 of the 43 levels. Shorter ladders keep the same proportions.
const tierAt = (i, count) => {
  if (i < Math.ceil((count * 15) / 43)) return 'easy';
  return i < Math.ceil((count * 29) / 43) ? 'medium' : 'hard';
};

export function assemble(all) {
  const ids = new Set();
  for (const p of all) {
    if (ids.has(p.id)) throw new Error(`${p.id} appears twice`);
    ids.add(p.id);
    if (!solve(p.fill, p.n).solved) throw new Error(`${p.id} can't be solved by logic`);
    p.score = rate(p.fill, p.n).score;
  }
  const puzzles = [];
  for (const [cat] of CATEGORIES) {
    for (const n of [15, 20]) {
      const ladder = all.filter((p) => p.cat === cat && p.n === n)
        .sort((a, b) => a.score - b.score || (a.id < b.id ? -1 : 1));
      ladder.forEach((p, i) => puzzles.push({ ...p, level: i + 1, tier: tierAt(i, ladder.length) }));
    }
  }
  const order = ['id', 'cat', 'n', 'level', 'tier', 'score', 'name', 'src', 'pal', 'cells', 'fill'];
  const categories = JSON.stringify(CATEGORIES.map(([id, name]) => ({ id, name })));
  return `{"categories":${categories},"puzzles":[\n${
    puzzles.map((p) => JSON.stringify(p, order)).join(',\n')}\n]}`;
}
