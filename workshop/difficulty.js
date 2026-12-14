// How hard a puzzle is for a person.
//
// This plays a puzzle the way a practiced player does and adds up the effort.
// They look at each line that just changed and make the moves that need no
// thought. When those run out everywhere, they're stuck: they go back over the
// unfinished lines, working out which number each run could be, and only as a
// last resort weigh up every arrangement of a line.
//
// What makes a puzzle hard is how often that happens, and how few lines offer a
// way out when it does. A long puzzle with an easy move always open isn't hard.

import { deduce, lineClues, placements } from '../js/engine.js';

// What one look at a line costs, next to a glance. Longer clues cost more.
const STUDY = 3;
const EXHAUST = 6;
const PER_NUMBER = 0.35;

/**
 * The tiers of the hard category.
 *   count   how many of the 43 levels
 *   stuck   how many times the easy moves run out: at least, at most
 *   effort  what the first and last level aim for, by size. Levels in between
 *           climb evenly. To make everything harder or easier, move these.
 */
export const TIERS = [
  { id: 'expert', count: 15, stuck: [2, 5], effort: { 15: [350, 780], 20: [540, 1250] } },
  { id: 'master', count: 14, stuck: [6, 8], effort: { 15: [820, 1080], 20: [1320, 1850] } },
  { id: 'legend', count: 14, stuck: [9, Infinity], effort: { 15: [1120, 1400], 20: [1950, 2700] } },
];

/** The tier a level belongs to, and the effort it aims for. */
export function aim(n, level) {
  let first = 1;
  for (const tier of TIERS) {
    const step = level - first;
    if (step < tier.count) {
      const [low, high] = tier.effort[n];
      return { tier, effort: Math.round(low * (high / low) ** (step / (tier.count - 1))) };
    }
    first += tier.count;
  }
  throw new Error(`There is no level ${level}`);
}

/** The tier a puzzle earns by how often it gets a player stuck. */
export const tierFor = (stuck) => TIERS.find((t) => stuck <= t.stuck[1]).id;

const lowest = (m) => 31 - Math.clz32(m & -m);
const highest = (m) => 31 - Math.clz32(m);
const span = (a, b) => (b > a ? ((1 << (b - a)) - 1) << a : 0); // squares a to b-1
const has = (m, i) => (m >> i) & 1;
const mirror = (m, n) => {
  let r = 0;
  for (let i = 0; i < n; i++) if (has(m, i)) r |= 1 << (n - 1 - i);
  return r;
};

// Slides every number as far left and right as it goes. Squares it covers
// either way are filled, and squares no number reaches are crossed.
function slide(n, clue, filled, crossed) {
  const p = placements(n, clue, filled, crossed);
  let sure = 0;
  let reached = 0;
  const reach = clue.map((len, j) => {
    const first = lowest(p.starts[j]);
    const last = highest(p.starts[j]);
    const all = span(first, last + len);
    sure |= span(last, first + len);
    reached |= all;
    return all;
  });
  return { filled: sure, crossed: ((1 << n) - 1) & ~reached, reach };
}

// What each run and gap shows on its own. `reach` says where each number could
// be: anywhere at a glance, or worked out properly when studying the line.
function runsAndGaps(n, clue, filled, crossed, reach) {
  let fill = 0;
  let cross = 0;
  const shortest = (a, b) => {
    let best = Infinity;
    for (let j = 0; j < clue.length; j++) {
      const run = span(a, b);
      if (clue[j] >= b - a && clue[j] < best && (reach[j] & run) === run) best = clue[j];
    }
    return best;
  };
  for (let from = 0; from < n; from++) {
    if (has(crossed, from)) continue;
    let to = from;
    while (to < n && !has(crossed, to)) to++;
    const gap = span(from, to);
    if (!(filled & gap)) {
      // Too small for any number that reaches it.
      const fits = clue.some((len, j) => {
        let m = reach[j] & gap;
        for (let i = 1; i < len; i++) m &= m >> 1;
        return m;
      });
      if (!fits) cross |= gap;
    }
    for (let a = from; a < to; a++) {
      if (!has(filled, a)) {
        // Filling this square would make a run longer than any number here.
        let l = a;
        let r = a + 1;
        while (l > from && has(filled, l - 1)) l--;
        while (r < to && has(filled, r)) r++;
        if (shortest(l, r) === Infinity) cross |= 1 << a;
        continue;
      }
      let b = a;
      while (b < to && has(filled, b)) b++;
      // Too near a wall for the run to stop where it is.
      const len = shortest(a, b);
      if (len < Infinity) fill |= span(b, Math.min(to, from + len)) | span(Math.max(from, to - len), a);
      a = b - 1;
    }
    from = to;
  }
  return { filled: fill, crossed: cross };
}

/** Careful study: which number could each run be? */
export function study(n, clue, filled, crossed) {
  const s = slide(n, clue, filled, crossed);
  const r = runsAndGaps(n, clue, filled, crossed, s.reach);
  return { filled: s.filled | r.filled, crossed: s.crossed | r.crossed };
}

// The first number, when a filled square is too near the edge to be any other.
function firstNumber(n, len, filled, crossed) {
  const near = lowest(filled);
  const block = span(0, len);
  let first = -1;
  let last = -1;
  for (let s = 0; s <= near && s + len <= n; s++) {
    if (crossed & (block << s)) continue;
    if (s + len < near) return { filled: 0, crossed: 0 }; // it could fit before
    if (has(filled, s + len)) continue;
    if (first < 0) first = s;
    last = s;
  }
  if (first < 0) return { filled: 0, crossed: 0 };
  const closed = first === last && first + len < n ? 1 << (first + len) : 0;
  return { filled: span(last, first + len), crossed: span(0, first) | closed };
}

// Moves that need no thought on a line with three or more numbers to place.
function simple(n, clue, filled, crossed) {
  const anywhere = clue.map(() => (1 << n) - 1);
  const s = slide(n, clue, 0, crossed);
  const r = runsAndGaps(n, clue, filled, crossed, anywhere);
  let fill = s.filled | r.filled;
  let cross = s.crossed | r.crossed;
  if (filled) {
    const a = firstNumber(n, clue[0], filled, crossed);
    const b = firstNumber(n, clue[clue.length - 1], mirror(filled, n), mirror(crossed, n));
    fill |= a.filled | mirror(b.filled, n);
    cross |= a.crossed | mirror(b.crossed, n);
  }
  return { filled: fill, crossed: cross };
}

// Splits a line into the parts still to work out: finished numbers at each end
// are set aside, and so are finished runs that can only be one number.
function parts(n, clue, filled, crossed) {
  const out = [];
  const add = (from, to, first, last) => {
    let a = from;
    let z = to;
    let j = first;
    let k = last;
    const closed = (p, q) => (p === a || has(crossed, p - 1)) && (q === z || has(crossed, q));
    const runFrom = (p) => { let q = p; while (q < z && has(filled, q)) q++; return q; };
    const runTo = (q) => { let p = q; while (p > a && has(filled, p - 1)) p--; return p; };
    while (a < z) {
      if (has(crossed, a)) { a++; continue; }
      const q = runFrom(a);
      if (q === a || !closed(a, q)) break;
      a = q;
      j++;
    }
    while (z > a) {
      if (has(crossed, z - 1)) { z--; continue; }
      const p = runTo(z);
      if (p === z || !closed(p, z)) break;
      z = p;
      k--;
    }
    if (a >= z) return;
    const runs = [];
    for (let p = a; p < z; p++) {
      const q = runFrom(p);
      if (q === p) continue;
      if (closed(p, q)) runs.push([p, q]);
      p = q;
    }
    for (const [p, q] of runs) {
      const same = [];
      for (let i = j; i < k; i++) if (clue[i] === q - p) same.push(i);
      const alike = runs.filter(([x, y]) => y - x === q - p);
      if (alike.length !== same.length) continue;
      const which = same[alike.findIndex(([x]) => x === p)];
      add(a, p, j, which);
      add(q, z, which + 1, k);
      return;
    }
    out.push({ from: a, to: z, clue: clue.slice(j, k) });
  };
  add(0, n, 0, clue.length);
  return out;
}

/**
 * Moves that need no thought. With one or two numbers left to place, a
 * practiced player sees everything. With more, only what stands out.
 */
export function glance(n, clue, filled, crossed, todo = parts(n, clue, filled, crossed)) {
  let fill = 0;
  let cross = 0;
  for (const part of todo) {
    const here = span(part.from, part.to);
    const got = { filled: 0, crossed: here };
    if (part.clue.length) {
      const look = part.clue.length > 2 ? simple : study;
      Object.assign(got, look(n, part.clue, filled & here, crossed | ~here));
    }
    fill |= got.filled & here;
    cross |= got.crossed & here;
  }
  return { filled: fill, crossed: cross & ~filled };
}

const price = (todo) => {
  let numbers = 0;
  for (const part of todo) numbers += part.clue.length;
  return 1 + PER_NUMBER * Math.max(0, numbers - 1);
};

// The three ways to look at a line, easiest first. Each gives what it shows and
// what the look cost.
const LOOKS = [
  (n, clue, filled, crossed) => {
    const todo = parts(n, clue, filled, crossed);
    return { ...glance(n, clue, filled, crossed, todo), cost: price(todo) };
  },
  (n, clue, filled, crossed) => {
    const todo = parts(n, clue, filled, crossed);
    const short = todo.every((p) => p.clue.length < 3);
    return { ...(short ? deduce : study)(n, clue, filled, crossed), cost: STUDY * price(todo) };
  },
  (n, clue, filled, crossed) => ({
    ...deduce(n, clue, filled, crossed), cost: EXHAUST * price(parts(n, clue, filled, crossed)),
  }),
];

// Redrawing plays thousands of puzzles that share most of their lines, so what
// each look showed is remembered: clue -> one map per way of looking.
let memory = new Map();
let remembered = 0;
function recall(n, clue) {
  let code = n;
  for (const len of clue) code = code * 21 + len;
  let maps = memory.get(code);
  if (!maps) memory.set(code, maps = LOOKS.map(() => new Map()));
  return (way, filled, crossed) => {
    const key = filled * 1048576 + crossed;
    let seen = maps[way].get(key);
    if (!seen) {
      seen = LOOKS[way](n, clue, filled, crossed);
      maps[way].set(key, seen);
      remembered++;
    }
    return seen;
  };
}

/**
 * Plays a puzzle and reports the effort, or null if it needs guessing.
 *   effort  everything looked at, added up. A glance at a short clue is 1.
 *   stuck   how many times the easy moves ran out
 *   hunt    the most effort it took to get going again
 *   open    how many lines give something away at the start
 * `tell` is called with each step that took thought, for checking the model.
 */
export function play(rows, n, tell) {
  if (remembered > 600000) { memory = new Map(); remembered = 0; }
  const clues = lineClues(rows, n);
  const look = clues.map((clue) => recall(n, clue));
  const lines = 2 * n;
  const full = (1 << n) - 1;
  const filled = new Int32Array(lines);
  const crossed = new Int32Array(lines);
  const changed = new Uint8Array(lines).fill(1);
  // How likely it is that a line still holds something not yet noticed, when
  // studied and when every arrangement is weighed up.
  const unseen = [new Float64Array(lines).fill(1), new Float64Array(lines).fill(1)];
  let left = n * n;
  const result = { effort: 0, stuck: 0, hunt: 0, open: 0 };

  const done = (i) => (filled[i] | crossed[i]) === full;
  const mark = (i, fill, cross) => {
    const f = fill & ~filled[i];
    const c = cross & ~crossed[i];
    const bit = 1 << (i % n);
    filled[i] |= f;
    crossed[i] |= c;
    const touch = (line) => { changed[line] = 1; unseen[0][line] = 1; unseen[1][line] = 1; };
    touch(i);
    for (let t = 0; t < n; t++) {
      if (!has(f | c, t)) continue;
      const other = i < n ? n + t : t;
      if (has(f, t)) filled[other] |= bit;
      else crossed[other] |= bit;
      touch(other);
      left--;
    }
  };
  const isNews = (i, r) => (r.filled & ~filled[i]) || (r.crossed & ~crossed[i]);

  let hunt = 0;
  for (let round = 0; left; round++) {
    // Easy moves, on every line that changed.
    const found = [];
    for (let i = 0; i < lines; i++) {
      if (!changed[i]) continue;
      changed[i] = 0;
      if (done(i)) continue;
      const r = look[i](0, filled[i], crossed[i]);
      result.effort += r.cost;
      if (isNews(i, r)) found.push([i, r]);
    }
    if (!round) result.open = found.length;
    if (found.length) {
      hunt = 0;
      for (const [i, r] of found) mark(i, r.filled, r.crossed);
      continue;
    }

    // Stuck. Look harder until one line gives something.
    if (!hunt) result.stuck++;
    let way = null;
    for (let level = 1; level < 3 && !way; level++) {
      const missed = unseen[level - 1];
      const misses = [];
      let wasted = 0;
      let ways = 0;
      for (let i = 0; i < lines; i++) {
        if (done(i) || !missed[i]) continue;
        const r = look[i](level, filled[i], crossed[i]);
        if (isNews(i, r)) {
          ways++;
          if (!way || r.cost < way.r.cost) way = { i, r, level };
        } else {
          wasted += r.cost * missed[i];
          misses.push(i);
        }
      }
      // Looking in no special order, each miss comes before the first way out
      // one time in (ways + 1).
      const looking = way ? way.r.cost + wasted / (ways + 1) : wasted;
      for (const i of misses) missed[i] *= ways / (ways + 1);
      hunt += looking;
      result.effort += looking;
      if (way && tell) {
        tell({ ...way, ways, looking, stuck: result.stuck, clue: clues[way.i], filled: filled[way.i], crossed: crossed[way.i] });
      }
    }
    if (!way) return null;
    result.hunt = Math.max(result.hunt, hunt);
    mark(way.i, way.r.filled, way.r.crossed);
  }
  result.effort = Math.round(result.effort);
  result.hunt = Math.round(result.hunt);
  return result;
}
