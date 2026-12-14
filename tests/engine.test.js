import {
  CROSS, FILL, columns, deduce, lineClues, mistakes, nextStep, overlap, rate, runs, solve,
} from '../js/engine.js';
import { equal, ok, random, report, test } from './check.js';

const rowsOf = (text) => text.trim().split('\n')
  .map((r) => [...r.trim()].reduce((m, c, x) => (c === '#' ? m | (1 << x) : m), 0));

// Every arrangement of a clue that agrees with the known squares.
function bruteForce(n, clue, filled, crossed) {
  const want = clue.join();
  let always = (1 << n) - 1;
  let never = (1 << n) - 1;
  let count = 0;
  for (let m = 0; m < 1 << n; m++) {
    if ((m & filled) !== filled || (m & crossed) || runs(m, n).join() !== want) continue;
    always &= m;
    never &= ~m;
    count++;
  }
  return count ? { filled: always, crossed: never } : null;
}

test('clues read left to right and top to bottom', () => {
  const rows = rowsOf(`
    ##.#
    ....
    .###
    #...`);
  equal(lineClues(rows, 4), [[2, 1], [], [3], [1], [1, 1], [1, 1], [1], [1, 1]]);
});

test('line logic matches brute force on 4,000 random lines', () => {
  const rnd = random(7);
  for (let t = 0; t < 4000; t++) {
    const n = 5 + Math.floor(rnd() * 6);
    const secret = Math.floor(rnd() * (1 << n));
    const clue = runs(secret, n);
    const seen = Math.floor(rnd() * (1 << n)) & Math.floor(rnd() * (1 << n));
    const filled = secret & seen;
    const crossed = ~secret & seen;
    equal(deduce(n, clue, filled, crossed), bruteForce(n, clue, filled, crossed),
      `n=${n} clue=${clue} filled=${filled} crossed=${crossed}`);
  }
});

test('line logic spots contradictions', () => {
  equal(deduce(5, [5], 0, 1), null);
  equal(deduce(5, [1, 1], 0b00111, 0), null);
  equal(overlap(5, [], 1, 0), null);
});

test('overlap never claims more than full line logic', () => {
  const rnd = random(11);
  for (let t = 0; t < 4000; t++) {
    const n = 8 + Math.floor(rnd() * 13);
    const secret = Math.floor(rnd() * (1 << n));
    const seen = Math.floor(rnd() * (1 << n)) & Math.floor(rnd() * (1 << n));
    const clue = runs(secret, n);
    const a = overlap(n, clue, secret & seen, ~secret & seen);
    const b = deduce(n, clue, secret & seen, ~secret & seen);
    ok((a.filled & ~b.filled) === 0 && (a.crossed & ~b.crossed) === 0, `n=${n} secret=${secret} seen=${seen}`);
  }
});

test('all 65,536 pictures at 4×4: solved means unique and correct', () => {
  const groups = new Map();
  const boards = [];
  for (let m = 0; m < 65536; m++) {
    const rows = [m & 15, (m >> 4) & 15, (m >> 8) & 15, (m >> 12) & 15];
    const key = JSON.stringify(lineClues(rows, 4));
    groups.set(key, (groups.get(key) || 0) + 1);
    boards.push([rows, key]);
  }
  let solvable = 0;
  for (const [rows, key] of boards) {
    const s = solve(rows, 4);
    if (!s.solved) continue;
    solvable++;
    equal(s.answer, rows, 'answer');
    equal(groups.get(key), 1, `pictures sharing clues ${key}`);
  }
  ok(solvable > 40000, `only ${solvable} solvable`);
});

const HEART = rowsOf(`
  .##.##.
  #######
  #######
  .#####.
  ..###..
  ...#...
  .......`);
const DIAGONAL = rowsOf(`
  #....
  .#...
  ..#..
  ...#.
  ....#`);

test('a heart solves, a diagonal needs guessing', () => {
  ok(solve(HEART, 7).solved, 'heart');
  equal(solve(DIAGONAL, 5).stuck.length, 25);
  equal(rate(DIAGONAL, 5), null);
});

test('a full grid is easier than a heart', () => {
  const full = Array(7).fill(127);
  ok(rate(full, 7).score < rate(HEART, 7).score, 'scores');
});

test('mistakes finds wrong fills and wrong crosses only', () => {
  const marks = Array(49).fill(0);
  marks[0] = FILL;
  marks[1] = CROSS;
  marks[2] = FILL;
  marks[3] = CROSS;
  equal(mistakes(HEART, 7, marks), [0, 1]);
  equal(nextStep(HEART, 7, marks).kind, 'mistake');
});

test('following hints always finishes the puzzle', () => {
  const n = 7;
  const marks = Array(49).fill(0);
  const answer = [...HEART, ...columns(HEART, n)];
  for (let t = 0; t < 99; t++) {
    const step = nextStep(HEART, n, marks);
    if (step.kind === 'done') return;
    equal(step.kind, 'step');
    const i = step.line;
    for (let k = 0; k < n; k++) {
      const at = i < n ? i * n + k : k * n + (i - n);
      marks[at] = (answer[i] >> k) & 1 ? FILL : CROSS;
    }
  }
  throw new Error('never finished');
});

test('a finished line needs no crosses before the hint moves on', () => {
  const marks = Array(49).fill(0);
  for (let x = 0; x < 7; x++) marks[7 + x] = FILL;
  const step = nextStep(HEART, 7, marks);
  ok(step.line !== 1, 'hint pointed at the finished row');
});

report('engine');
