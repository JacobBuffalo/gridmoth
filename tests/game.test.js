import { CROSS, EMPTY, FILL } from '../js/engine.js';
import { Game } from '../js/game.js';
import { equal, ok, random, report, test } from './check.js';

const { puzzles } = JSON.parse(read('data/puzzles.json'));
const puzzle = {
  n: 5,
  fill: ['.###.', '#####', '##.##', '.###.', '..#..']
    .map((r) => [...r].reduce((m, c, x) => (c === '#' ? m | (1 << x) : m), 0)),
};
const at = (x, y) => {
  const g = new Game(puzzle);
  g.jump(x, y);
  return g;
};
const row = (g, y) => g.line(y).join('');

test('a press marks, the same press again erases', () => {
  const g = at(1, 1);
  equal(g.press(FILL), [[6, EMPTY, FILL]]);
  g.release();
  equal(g.press(FILL), [[6, FILL, EMPTY]]);
  g.release();
  g.press(CROSS);
  g.release();
  g.press(FILL);
  equal(g.marks[6], FILL, 'fill replaces a cross');
});

test('a fresh press wraps, a held one stops at the edge', () => {
  const g = at(4, 0);
  equal(g.move(1, 0, true).moved, false);
  equal(g.x, 4);
  equal(g.move(1, 0).moved, true);
  equal([g.x, g.y], [0, 0]);
  g.move(0, -1);
  equal([g.x, g.y], [0, 4]);
});

test('holding a button paints a run and stops at the edge', () => {
  const g = at(1, 2);
  g.press(FILL);
  for (let i = 0; i < 9; i++) g.move(1, 0);
  equal(row(g, 2), '01111');
  equal(g.x, 4, 'cursor');
  equal(g.runLength, 4);
  g.release();
  equal(g.runLength, 0, 'run length after letting go');
  g.move(1, 0);
  equal(row(g, 2), '01111', 'moving after letting go');
});

test('a run leaves other marks alone', () => {
  const g = at(2, 0);
  g.press(CROSS);
  g.release();
  g.jump(0, 0);
  g.press(FILL);
  for (let i = 0; i < 4; i++) g.move(1, 0);
  equal(row(g, 0), '11211');
  g.release();
  g.jump(0, 0);
  g.press(FILL);
  for (let i = 0; i < 4; i++) g.move(1, 0);
  equal(row(g, 0), '00200', 'erasing run');
});

test('run length counts squares that were already there', () => {
  const g = at(3, 1);
  g.press(FILL);
  g.release();
  g.jump(0, 1);
  g.press(FILL);
  g.move(1, 0);
  g.move(1, 0);
  equal(g.runLength, 4);
});

test('undo and redo work a whole run at a time', () => {
  const g = at(0, 1);
  g.press(FILL);
  g.move(1, 0);
  g.move(1, 0);
  g.release();
  g.jump(0, 4);
  g.press(CROSS);
  g.release();
  g.undo();
  equal(g.marks[20], EMPTY);
  equal(row(g, 1), '11100');
  g.undo();
  equal(row(g, 1), '00000');
  equal([g.x, g.y], [0, 1], 'cursor goes back to the start of the run');
  equal(g.undo(), [], 'nothing left');
  g.redo();
  equal(row(g, 1), '11100');
  g.press(CROSS);
  g.release();
  equal(g.redo(), [], 'a new mark clears redo');
});

test('a random session undoes back to blank and redoes exactly', () => {
  const rnd = random(3);
  const g = new Game(puzzle);
  for (let i = 0; i < 600; i++) {
    const r = rnd();
    if (r < 0.5) g.move(...[[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rnd() * 4)], rnd() < 0.3);
    else if (r < 0.75) g.press(rnd() < 0.6 ? FILL : CROSS);
    else g.release();
  }
  g.release();
  const end = g.marks.join('');
  while (g.undo().length);
  equal(g.marks.join(''), '0'.repeat(25));
  while (g.redo().length);
  equal(g.marks.join(''), end);
});

test('clue numbers finish from the outside in', () => {
  const g = new Game({ n: 8, fill: [0b01101101, 0, 0, 0, 0, 0, 0, 0] });
  equal(g.clues[0], [1, 2, 2]);
  const set = (text) => [...text].forEach((c, x) => { g.marks[x] = Number(c); });
  set('12000000');
  equal(g.doneClues(0), [true, false, false], 'closed at the left edge');
  set('10000000');
  equal(g.doneClues(0), [false, false, false], 'not closed off yet');
  set('00002112');
  equal(g.doneClues(0), [false, false, true], 'closed at the right edge');
  set('01200000');
  equal(g.doneClues(0), [false, false, false], 'gap before the run');
  set('10110110');
  equal(g.doneClues(0), [true, true, true], 'whole line matches');
});

test('every puzzle can be played to the end', () => {
  for (const p of puzzles) {
    const g = new Game(p);
    for (let i = 0; i < p.n * p.n; i++) {
      if (!((p.fill[(i / p.n) | 0] >> (i % p.n)) & 1)) continue;
      ok(!g.solved, `${p.id} finished early`);
      g.jump(i % p.n, (i / p.n) | 0);
      g.press(FILL);
      g.release();
    }
    ok(g.solved, `${p.id} never finished`);
    ok(!g.marks.some((_, i) => g.isWrong(i)), `${p.id} has a wrong square`);
  }
});

test('a saved game comes back the same', () => {
  const g = at(1, 1);
  g.press(FILL);
  g.move(1, 0);
  g.release();
  const again = new Game(puzzle, g.marks.join(''));
  equal(again.marks, g.marks);
  ok(again.isWrong(12) === false && again.marks[6] === FILL, 'marks');
});

report('game');
