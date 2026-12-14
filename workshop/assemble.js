// Turns the category files into data/puzzles.json, with a level and a tier for
// every puzzle.

import { solve } from '../js/engine.js';
import { play, tierFor } from './difficulty.js';

export const CATEGORIES = [
  ['household', 'Household'],
  ['vehicles', 'Vehicles'],
  ['travel', 'Travel and places'],
  ['nature', 'Animals and nature'],
  ['food', 'Food and drink'],
  ['play', 'Sports, games and music'],
  ['things', 'Clothes, tech and tools'],
  ['magic', 'Monsters and magic'],
];

// The first seven are finished: their levels follow the order in their files.
// The hard one is ranked by playing each puzzle the way a person would.
const HARD = 'magic';
const settled = (i) => (i < 15 ? 'easy' : i < 29 ? 'medium' : 'hard');

export function assemble(all) {
  const ids = new Set();
  for (const p of all) {
    if (ids.has(p.id)) throw new Error(`${p.id} appears twice`);
    ids.add(p.id);
    if (!solve(p.fill, p.n).solved) throw new Error(`${p.id} can't be solved by logic`);
  }
  const puzzles = [];
  for (const [cat] of CATEGORIES) {
    for (const n of [15, 20]) {
      let ladder = all.filter((p) => p.cat === cat && p.n === n);
      if (cat === HARD) {
        ladder = ladder.map((p) => ({ p, ...play(p.fill, n) })).sort((a, b) => a.effort - b.effort)
          .map(({ p, stuck }) => ({ ...p, tier: tierFor(stuck) }));
      }
      ladder.forEach((p, i) => puzzles.push({ tier: settled(i), ...p, level: i + 1 }));
    }
  }
  const order = ['id', 'cat', 'n', 'level', 'tier', 'name', 'src', 'pal', 'cells', 'fill'];
  const categories = JSON.stringify(CATEGORIES.map(([id, name]) => ({ id, name })));
  return `{"categories":${categories},"puzzles":[\n${
    puzzles.map((p) => JSON.stringify(p, order)).join(',\n')}\n]}`;
}
