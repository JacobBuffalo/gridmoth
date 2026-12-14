// Checks every puzzle in data/puzzles.json, including that a person can finish
// it without guessing.
import { CROSS, FILL, columns, lineClues, nextStep, rate, solve } from '../js/engine.js';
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

test('every filled square has a color to reveal', () => {
  each((p) => p.fill.forEach((m, y) => {
    for (let x = 0; x < p.n; x++) ok(!((m >> x) & 1) || p.cells[y * p.n + x] !== '.', `square ${x},${y}`);
  }));
});

test('clues fit beside the board', () => {
  each((p) => {
    const longest = Math.max(...lineClues(p.fill, p.n).map((c) => c.length));
    ok(longest <= (p.n === 15 ? 6 : 7), `${longest} clue numbers on one line`);
  });
});

test('hints alone can finish every puzzle', () => {
  each((p) => {
    const answer = [...p.fill, ...columns(p.fill, p.n)];
    const marks = Array(p.n * p.n).fill(0);
    for (let t = 0; t <= 2 * p.n; t++) {
      const step = nextStep(p.fill, p.n, marks);
      if (step && step.kind === 'done') return;
      ok(step && step.kind === 'step', 'no hint available');
      for (let k = 0; k < p.n; k++) {
        const at = step.line < p.n ? step.line * p.n + k : k * p.n + step.line - p.n;
        marks[at] = (answer[step.line] >> k) & 1 ? FILL : CROSS;
      }
    }
    throw new Error('hints went in circles');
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
    }
  }
});

const full = categories.length * 2 * PER_SIZE;
print(`        ${puzzles.length} of ${full} puzzles made so far`);
report('puzzles');
