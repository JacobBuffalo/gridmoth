// Puzzle engine: clues, line logic and solving. Difficulty is in
// workshop/difficulty.js.
//
// A line is a bitmask: bit 0 is the leftmost square of a row or the top square
// of a column. This file is shared by the app, the workshop and the tests, so
// it never touches the page.

export const EMPTY = 0;
export const FILL = 1;
export const CROSS = 2;

/** Lengths of the filled runs in a line. A blank line gives []. */
export function runs(mask, n) {
  const out = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    if ((mask >> i) & 1) run++;
    else if (run) { out.push(run); run = 0; }
  }
  if (run) out.push(run);
  return out;
}

/** Column masks for a grid given as row masks. */
export function columns(rows, n) {
  const cols = Array(n).fill(0);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) if ((rows[y] >> x) & 1) cols[x] |= 1 << y;
  }
  return cols;
}

/** Clues for all 2n lines: rows first, then columns. */
export function lineClues(rows, n) {
  return [...rows, ...columns(rows, n)].map((m) => runs(m, n));
}

// Places along a line are bitmasks too, so a whole line is worked out at once.
// Boundary i sits just before square i. Boundary n is the far edge.

// Every square covered by blocks of one length starting at `starts`.
const cover = (starts, len) => {
  let m = starts;
  for (let have = 1; have < len; have *= 2) m |= m << Math.min(have, len - have);
  return m;
};
// Where a block of one length can start without touching a cross.
const roomFor = (n, len, crossed) => {
  let m = crossed;
  for (let have = 1; have < len; have *= 2) m |= m >> Math.min(have, len - have);
  return ~m & ((1 << Math.max(0, n - len + 1)) - 1);
};
// Boundaries that can be reached by leaving squares blank.
const slideRight = (from, blank) => {
  let m = from;
  let b = blank;
  for (let s = 1; s < 32; s *= 2) { m |= (m & b) << s; b &= b >> s; }
  return m;
};
const slideLeft = (from, blank) => {
  let m = from;
  let b = blank;
  for (let s = 1; s < 32; s *= 2) { m |= (m >> s) & b; b &= b >> s; }
  return m;
};

/**
 * Where each block of a clue can still start, given the squares already known
 * to be filled or crossed. Returns null if nothing fits.
 */
export function placements(n, clue, filled, crossed) {
  const k = clue.length;
  const blank = ((1 << n) - 1) & ~filled;
  const room = Array(k);
  // before[j]: boundaries with exactly the first j blocks behind them.
  // ready[j]: the same, where the next block may start right away.
  const ready = Array(k + 1);
  const before = Array(k + 1);
  ready[0] = before[0] = slideRight(1, blank);
  for (let j = 0; j < k; j++) {
    room[j] = roomFor(n, clue[j], crossed);
    const ends = (ready[j] & room[j]) << clue[j];
    ready[j + 1] = slideRight((ends & blank) << 1, blank);
    before[j + 1] = ends | ready[j + 1];
  }
  if (!((before[k] >> n) & 1)) return null;

  // after[j]: boundaries with exactly the blocks from j onward ahead of them.
  const after = Array(k + 1);
  const starts = Array(k);
  let closed = slideLeft(1 << n, blank);
  after[k] = closed;
  for (let j = k - 1; j >= 0; j--) {
    const from = (closed >> clue[j]) & room[j];
    starts[j] = from & ready[j];
    closed = slideLeft((from >> 1) & blank, blank);
    after[j] = from | closed;
  }
  return { before, after, starts };
}

/** Everything that can be known about a line: the strongest line logic. */
export function deduce(n, clue, filled, crossed) {
  const p = placements(n, clue, filled, crossed);
  if (!p) return null;
  let canFill = 0;
  let canBlank = 0;
  for (let j = 0; j < clue.length; j++) canFill |= cover(p.starts[j], clue[j]);
  for (let j = 0; j <= clue.length; j++) canBlank |= p.before[j] & (p.after[j] >> 1);
  canBlank &= ((1 << n) - 1) & ~filled;
  return { filled: canFill & ~canBlank, crossed: canBlank & ~canFill };
}

// Known squares, kept for rows (0..n-1) and columns (n..2n-1) at once.
class Known {
  constructor(n) {
    this.n = n;
    this.full = (1 << n) - 1;
    this.filled = Array(2 * n).fill(0);
    this.crossed = Array(2 * n).fill(0);
  }

  // Adds squares to line i and to the lines crossing it. Returns those lines.
  add(i, fill, cross) {
    const { n } = this;
    const touched = [];
    this.filled[i] |= fill;
    this.crossed[i] |= cross;
    const bit = 1 << (i < n ? i : i - n);
    for (let t = 0; t < n; t++) {
      const other = i < n ? n + t : t;
      if ((fill >> t) & 1) { this.filled[other] |= bit; touched.push(other); }
      else if ((cross >> t) & 1) { this.crossed[other] |= bit; touched.push(other); }
    }
    return touched;
  }

  lineDone(i) { return (this.filled[i] | this.crossed[i]) === this.full; }

  get done() {
    for (let i = 0; i < this.n; i++) if (!this.lineDone(i)) return false;
    return true;
  }
}

/**
 * Solves a picture from its clues with line logic only. `solved` means a
 * person can finish it without guessing, and that the answer is unique.
 */
export function solve(rows, n) {
  const clues = lineClues(rows, n);
  const known = new Known(n);
  let todo = new Set(clues.keys());
  while (todo.size) {
    const next = new Set();
    for (const i of todo) {
      if (known.lineDone(i)) continue;
      const r = deduce(n, clues[i], known.filled[i], known.crossed[i]);
      known.add(i, r.filled & ~known.filled[i], r.crossed & ~known.crossed[i])
        .forEach((t) => next.add(t));
    }
    todo = next;
  }
  const stuck = [];
  for (let y = 0; y < n; y++) {
    const open = known.full & ~(known.filled[y] | known.crossed[y]);
    for (let x = 0; x < n; x++) if ((open >> x) & 1) stuck.push([y, x]);
  }
  return { solved: !stuck.length, stuck, clues, answer: known.filled.slice(0, n) };
}
