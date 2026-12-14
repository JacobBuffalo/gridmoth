// Checks every puzzle in data/puzzles.json, including that a person can finish
// it without guessing.
import { lineClues, solve } from '../js/engine.js';
import { TIERS, play } from '../workshop/difficulty.js';
import { equal, ok, report, test } from './check.js';

const PER_SIZE = 43;
const { categories, puzzles } = JSON.parse(read('data/puzzles.json'));
const each = (fn) => puzzles.forEach((p) => {
  try { fn(p); } catch (e) { throw new Error(`${p.id}: ${e.message}`); }
});

test('every record is complete', () => {
  ok(puzzles.length > 0, 'no puzzles');
  const cats = categories.map((c) => c.id);
  each((p) => {
    ok(cats.includes(p.cat) && p.id.startsWith(`${p.cat}/`), 'category');
    ok(/^[a-z0-9/+-]+$/.test(p.id), 'id');
    ok(p.n === 15 || p.n === 20, 'size');
    ok(p.name && p.name.length <= 28, 'name');
    ok(p.src === 'drawn' || /^twemoji:[0-9a-f-]+$/.test(p.src), 'source');
    ok(p.pal.every((c) => /^#[0-9a-f]{6}$/.test(c)), 'colors');
    equal(p.cells.length, p.n * p.n, 'squares');
    ok([...p.cells].every((c) => c === '.' || c.charCodeAt(0) - 97 < p.pal.length), 'color letters');
    equal(p.fill.length, p.n, 'rows');
    ok(p.fill.every((m) => m >= 0 && m < 1 << p.n), 'row masks');
  });
});

test('no picture or name is used twice', () => {
  for (const key of ['id', 'name', 'src']) {
    const seen = puzzles.map((p) => p[key]).filter((v) => v !== 'drawn');
    equal(seen.filter((v, i) => seen.indexOf(v) !== i), [], `repeated ${key}`);
  }
});

test('every puzzle solves by logic alone, to the stored picture', () => {
  each((p) => {
    const s = solve(p.fill, p.n);
    ok(s.solved, 'needs guessing');
    equal(s.answer, p.fill, 'answer');
  });
});

test('no two puzzles look alike', () => {
  const differ = (a, b) => a.fill.reduce((sum, m, y) => {
    let d = m ^ b.fill[y];
    let c = 0;
    while (d) { d &= d - 1; c++; }
    return sum + c;
  }, 0);
  for (const n of [15, 20]) {
    const same = puzzles.filter((p) => p.n === n);
    same.forEach((p, i) => same.slice(i + 1).forEach((q) => {
      const d = differ(p, q);
      ok(d >= n * n * 0.09, `${p.id} and ${q.id} differ by only ${d} squares`);
    }));
  }
});

test('every filled square has a color to reveal', () => {
  each((p) => p.fill.forEach((m, y) => {
    for (let x = 0; x < p.n; x++) ok(!((m >> x) & 1) || p.cells[y * p.n + x] !== '.', `square ${x},${y}`);
  }));
});

test('clues fit beside the board', () => {
  each((p) => {
    const longest = Math.max(...lineClues(p.fill, p.n).map((c) => c.length));
    ok(longest <= 7, `${longest} clue numbers on one line`);
  });
});

const HARD = 'magic';
const finished = puzzles.filter((p) => p.cat !== HARD);
const ladders = (cats) => cats.flatMap((cat) => [15, 20].map((n) => puzzles.filter((p) => p.cat === cat && p.n === n)));

test('the seven finished categories are just as they were published', () => {
  equal(finished.length, 602);
  for (const ladder of ladders(categories.map((c) => c.id).filter((id) => id !== HARD))) {
    equal(ladder.map((p) => p.level), ladder.map((_, i) => i + 1), `${ladder[0].id} levels`);
    equal(['easy', 'medium', 'hard'].map((t) => ladder.filter((p) => p.tier === t).length), [15, 14, 14], `${ladder[0].id} tiers`);
  }
  // Saved games depend on these squares. If you mean to change one, update this.
  const text = JSON.stringify(finished.map((p) => [p.id, p.level, p.tier, p.name, p.pal, p.cells, p.fill]));
  equal([...text].reduce((sum, c) => (Math.imul(sum, 31) + c.charCodeAt(0)) >>> 0, 0), 3076417159);
});

test('the hard category climbs, and gets you stuck as often as it says', () => {
  for (const ladder of ladders([HARD])) {
    ok(ladder.length > 0 && ladder.length <= PER_SIZE, `${ladder.length} levels`);
    let before = 0;
    ladder.forEach((p, i) => {
      const { effort, stuck } = play(p.fill, p.n);
      const tier = TIERS.find((t) => t.id === p.tier);
      equal(p.level, i + 1, `${p.id} level`);
      ok(effort >= before, `${p.id} is easier than the level before`);
      ok(stuck >= tier.stuck[0] && stuck <= tier.stuck[1], `${p.id} is ${tier.id} but gets you stuck ${stuck} times`);
      ok(!i || TIERS.indexOf(tier) >= TIERS.findIndex((t) => t.id === ladder[i - 1].tier), `${p.id} steps back a tier`);
      before = effort;
    });
  }
});

report('puzzles');
