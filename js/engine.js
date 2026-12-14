// Puzzle engine: clues, line logic, solving, difficulty and hints.
//
// A line is a bitmask: bit 0 is the leftmost square of a row or the top square
// of a column. This file is shared by the app, the workshop and the tests, so
// it never touches the page.

export const EMPTY = 0;
export const FILL = 1;
export const CROSS = 2;

const bits = (m) => {
  let c = 0;
  while (m) { m &= m - 1; c++; }
  return c;
};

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

// Works out where each block of a clue can still start, given the squares
// already known to be filled or crossed. Returns null if nothing fits.
function placements(n, clue, filled, crossed) {
  const k = clue.length;
  const w = k + 1;
  const size = (n + 1) * w;
  // before[i*w+j]: the first i squares can hold exactly the first j blocks.
  // after[i*w+j]:  squares i onward can hold exactly the blocks from j onward.
  // The *Gap versions also need a blank (or the edge) at that boundary.
  const before = new Uint8Array(size);
  const beforeGap = new Uint8Array(size);
  const after = new Uint8Array(size);
  const afterGap = new Uint8Array(size);
  const fits = (s, len) => ((crossed >> s) & ((1 << len) - 1)) === 0;

  before[0] = beforeGap[0] = 1;
  for (let i = 1; i <= n; i++) {
    for (let j = 0; j <= k; j++) {
      const at = i * w + j;
      if (!((filled >> (i - 1)) & 1) && before[at - w]) before[at] = beforeGap[at] = 1;
      if (j) {
        const len = clue[j - 1];
        const s = i - len;
        if (s >= 0 && (j > 1 ? beforeGap : before)[s * w + j - 1] && fits(s, len)) before[at] = 1;
      }
    }
  }
  if (!before[n * w + k]) return null;

  after[n * w + k] = afterGap[n * w + k] = 1;
  for (let i = n - 1; i >= 0; i--) {
    for (let j = k; j >= 0; j--) {
      const at = i * w + j;
      if (!((filled >> i) & 1) && after[at + w]) after[at] = afterGap[at] = 1;
      if (j < k) {
        const len = clue[j];
        const e = i + len;
        if (e <= n && (j < k - 1 ? afterGap : after)[e * w + j + 1] && fits(i, len)) after[at] = 1;
      }
    }
  }

  const starts = clue.map((len, j) => {
    let m = 0;
    for (let s = 0; s + len <= n; s++) {
      if ((j ? beforeGap : before)[s * w + j]
        && (j < k - 1 ? afterGap : after)[(s + len) * w + j + 1]
        && fits(s, len)) m |= 1 << s;
    }
    return m;
  });
  return { before, after, starts, w };
}

/** Everything that can be known about a line: the strongest line logic. */
export function deduce(n, clue, filled, crossed) {
  const p = placements(n, clue, filled, crossed);
  if (!p) return null;
  let canFill = 0;
  let canCross = 0;
  clue.forEach((len, j) => {
    for (let s = 0; s + len <= n; s++) if ((p.starts[j] >> s) & 1) canFill |= ((1 << len) - 1) << s;
  });
  for (let i = 0; i < n; i++) {
    if ((filled >> i) & 1) continue;
    for (let j = 0; j <= clue.length; j++) {
      if (p.before[i * p.w + j] && p.after[(i + 1) * p.w + j]) { canCross |= 1 << i; break; }
    }
  }
  return { filled: canFill & ~canCross, crossed: canCross & ~canFill };
}

/**
 * What a person usually spots: slide each block as far left and right as it
 * goes, fill where the two positions overlap, cross what no block can reach.
 */
export function overlap(n, clue, filled, crossed) {
  const full = (1 << n) - 1;
  if (!clue.length) return filled ? null : { filled: 0, crossed: full };
  const p = placements(n, clue, filled, crossed);
  if (!p) return null;
  let sure = 0;
  let reach = 0;
  clue.forEach((len, j) => {
    const first = 31 - Math.clz32(p.starts[j] & -p.starts[j]);
    const last = 31 - Math.clz32(p.starts[j]);
    for (let i = last; i < first + len; i++) sure |= 1 << i;
    for (let i = first; i < last + len; i++) reach |= 1 << i;
  });
  return { filled: filled | sure, crossed: (crossed | ~reach) & full };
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

/**
 * Scores how hard a puzzle is for a person by solving it in rounds. Each round
 * looks at every line at once. The fewer lines that offer a next step, the
 * longer the search, so the more the round costs. Rounds where simple overlap
 * finds nothing cost double. Returns null if the puzzle needs guessing.
 */
export function rate(rows, n) {
  const clues = lineClues(rows, n);
  const known = new Known(n);
  let score = 0;
  let rounds = 0;
  let tricky = 0;
  while (!known.done) {
    let found = [];
    for (const logic of [overlap, deduce]) {
      for (let i = 0; i < 2 * n; i++) {
        if (known.lineDone(i)) continue;
        const r = logic(n, clues[i], known.filled[i], known.crossed[i]);
        const fill = r.filled & ~known.filled[i];
        const cross = r.crossed & ~known.crossed[i];
        if (fill || cross) found.push([i, fill, cross]);
      }
      if (found.length) {
        if (logic === deduce) tricky++;
        score += Math.log2(1 + (2 * n) / found.length) * (logic === deduce ? 2 : 1);
        break;
      }
    }
    if (!found.length) return null;
    found.forEach(([i, fill, cross]) => known.add(i, fill, cross));
    rounds++;
  }
  return { score: Math.round(score * 10) / 10, rounds, tricky };
}

/** Squares that disagree with the picture: wrong fills and wrong crosses. */
export function mistakes(rows, n, marks) {
  const out = [];
  for (let i = 0; i < n * n; i++) {
    const on = (rows[(i / n) | 0] >> (i % n)) & 1;
    if ((marks[i] === FILL && !on) || (marks[i] === CROSS && on)) out.push(i);
  }
  return out;
}

/**
 * Points at a line worth looking at, without giving the answer away.
 * Returns {kind: 'mistake' | 'step', line, ...} or {kind: 'done'}. `line`
 * counts rows first, then columns.
 */
export function nextStep(rows, n, marks) {
  const answer = [...rows, ...columns(rows, n)];
  const clues = answer.map((m) => runs(m, n));
  const wrong = mistakes(rows, n, marks);
  if (wrong.length) return { kind: 'mistake', line: (wrong[0] / n) | 0, squares: wrong.length };

  const known = new Known(n);
  for (let y = 0; y < n; y++) {
    let fill = 0;
    let cross = 0;
    for (let x = 0; x < n; x++) {
      if (marks[y * n + x] === FILL) fill |= 1 << x;
      else if (marks[y * n + x] === CROSS) cross |= 1 << x;
    }
    known.add(y, fill, cross);
  }
  if (rows.every((r, y) => known.filled[y] === r)) return { kind: 'done' };

  // Many people never cross out the blanks of a finished line. They still
  // know those squares are blank, so the hint should too.
  answer.forEach((m, i) => {
    if (known.filled[i] === m) known.add(i, 0, known.full & ~m & ~known.crossed[i]);
  });

  for (const logic of [overlap, deduce]) {
    let best = null;
    for (let i = 0; i < 2 * n; i++) {
      if (known.lineDone(i)) continue;
      const r = logic(n, clues[i], known.filled[i], known.crossed[i]);
      const fills = bits(r.filled & ~known.filled[i]);
      const crosses = bits(r.crossed & ~known.crossed[i]);
      const gain = fills * 10 + crosses;
      if (gain && (!best || gain > best.gain)) best = { kind: 'step', line: i, fills, crosses, gain };
    }
    if (best) return best;
  }
  return null;
}
