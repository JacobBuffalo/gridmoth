// Checks every puzzle in data/puzzles.json, including that a person can finish
// it without guessing.
import { lineClues, rate, solve } from '../js/engine.js';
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

test('each ladder climbs from easy to hard with no gaps', () => {
  for (const c of categories) {
    for (const n of [15, 20]) {
      const ladder = puzzles.filter((p) => p.cat === c.id && p.n === n);
      const where = `${c.id} ${n}`;
      equal(ladder.map((p) => p.level), ladder.map((_, i) => i + 1), `${where} levels`);
      ladder.forEach((p, i) => {
        equal(p.score, rate(p.fill, p.n).score, `${p.id} score`);
        ok(!i || p.score >= ladder[i - 1].score, `${p.id} is easier than the level before`);
      });
      ok(ladder.length <= PER_SIZE, `${where} has ${ladder.length} levels`);
      if (ladder.length === PER_SIZE) {
        equal(['easy', 'medium', 'hard'].map((t) => ladder.filter((p) => p.tier === t).length), [15, 14, 14], `${where} tiers`);
      }
    }
  }
});

test('all 602 puzzles are there', () => {
  equal(puzzles.length, categories.length * 2 * PER_SIZE);
  equal(puzzles.length, 602);
});

report('puzzles');
