// Checks the model of a person solving, which decides how hard a puzzle is.
import { deduce, runs } from '../js/engine.js';
import { TIERS, aim, glance, play, study } from '../workshop/difficulty.js';
import { redrawFor } from '../workshop/redraw.js';
import { equal, ok, random, report, test } from './check.js';

const line = (text) => [...text].reduce((m, c, i) => ({
  filled: m.filled | (c === '#' ? 1 << i : 0), crossed: m.crossed | (c === 'x' ? 1 << i : 0),
}), { filled: 0, crossed: 0 });
const shown = (look, clue, text) => {
  const { filled, crossed } = line(text);
  const r = look(text.length, clue, filled, crossed);
  return [...text].map((c, i) => (c !== '.' ? c : (r.filled >> i) & 1 ? '#' : (r.crossed >> i) & 1 ? 'x' : '.')).join('');
};

test('nobody sees more than the line proves', () => {
  const rnd = random(5);
  for (let t = 0; t < 20000; t++) {
    const n = 10 + Math.floor(rnd() * 11);
    const secret = Math.floor(rnd() * (1 << n));
    const seen = Math.floor(rnd() * (1 << n)) & (rnd() < 0.5 ? Math.floor(rnd() * (1 << n)) : -1);
    const clue = runs(secret, n);
    if (!clue.length) continue;
    const known = [secret & seen, ~secret & seen & ((1 << n) - 1)];
    const truth = deduce(n, clue, ...known);
    for (const look of [glance, study]) {
      const r = look(n, clue, ...known);
      ok(!(r.filled & ~truth.filled & ~known[0]) && !(r.crossed & ~truth.crossed & ~known[1]),
        `${look.name} n=${n} clue=${clue} filled=${known[0]} crossed=${known[1]}`);
    }
  }
});

test('easy moves are easy', () => {
  equal(shown(glance, [8], '..........'), '..######..', 'a long number overlaps itself');
  equal(shown(glance, [1, 1, 1], '...#......'), '..x#x.....', 'a 1 is closed off');
  equal(shown(glance, [3, 2, 4], '.#..............'), '.##.............', 'a run too near the edge to be anything but the first number');
  equal(shown(glance, [2, 2], '.#........#.'), '.#.xxxxxx.#.', 'both numbers are found, so nothing lies between');
  equal(shown(glance, [1, 4, 2, 1], '....x####x..........'), '....x####x..........', 'the 4 is done and splits the line');
  equal(shown(glance, [1, 1, 5], '#x#x.....'), '#x#x#####', 'what is left has to fit');
});

test('working out which run is which takes study', () => {
  // Three runs for three numbers, so the last one is the 4 and can't reach the end.
  const text = '.....#...#..#.......';
  equal(shown(glance, [2, 2, 4], text), text, 'nothing stands out');
  equal(shown(study, [2, 2, 4], text), '.....#...#..#...xxxx', 'studying it pays off');
});

test('a puzzle with easy moves all the way never gets you stuck', () => {
  const heart = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...', '.......']
    .map((r) => line(r).filled);
  equal(play(heart, 7).stuck, 0);
  ok(play(Array(7).fill(127), 7).effort < play(heart, 7).effort, 'a full grid is easier than a heart');
  equal(play([1, 2, 4, 8, 16], 5), null, 'a diagonal needs guessing');
});

test('every level has a tier and they climb', () => {
  equal(TIERS.reduce((a, t) => a + t.count, 0), 43);
  for (const n of [15, 20]) {
    let last = 0;
    for (let level = 1; level <= 43; level++) {
      const { effort } = aim(n, level);
      ok(effort > last, `${n} level ${level}`);
      last = effort;
    }
  }
});

test('a picture can be redrawn for a level', () => {
  const { puzzles } = JSON.parse(read('data/puzzles.json'));
  const bear = puzzles.find((p) => p.id === 'nature/bear');
  const { rows } = redrawFor(bear, 8, { tries: 1, steps: 6000 });
  const { tier, effort } = aim(bear.n, 8);
  const played = play(rows, bear.n);
  ok(Math.abs(played.effort / effort - 1) < 0.06, `effort ${played.effort}, aimed for ${effort}`);
  ok(played.stuck >= tier.stuck[0] && played.stuck <= tier.stuck[1], `stuck ${played.stuck} times`);
  rows.forEach((m, y) => [...bear.cells.slice(y * bear.n, (y + 1) * bear.n)].forEach((c, x) => {
    ok(c !== '.' || !((m >> x) & 1), `square ${x},${y} is filled but has no color`);
  }));
});

report('difficulty');
