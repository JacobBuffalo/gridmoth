// Draws a color picture in black and white so that it plays at a chosen
// difficulty and still looks like itself.
//
// Each patch of color gets a style, the way a pen drawing would: filled in, left
// white, outlined, shaded from one side, or hatched. A few single squares can be
// touched up on top. The search tries thousands of combinations, plays each one
// (see difficulty.js) and keeps the best likeness that is hard enough.

import { columns, runs, solve } from '../js/engine.js';
import { aim, play } from './difficulty.js';

const SIDES = [[-1, 0], [0, -1], [1, 0], [0, 1]]; // left, top, right, bottom

// A style packs how thick the ink is on each side, two bits a side, then a
// hatch pattern from bit 8 up.
const SOLID = 0b11111111;
const WHITE = 0;
const OUTLINE = 0b01010101;
const HATCHES = [
  () => false,
  (x, y) => y % 2 === 0, (x) => x % 2 === 0, (x, y) => y % 3 === 0, (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0, (x, y) => (x - y + 60) % 3 === 0,
  (x, y) => (x + y) % 4 === 0, (x, y) => (x - y + 60) % 4 === 0,
];
const SMALL = 5; // patches below this many squares are only ever filled or white
const MAX_CLUES = 7; // more numbers on one line won't fit beside the board
const TOUCH_UPS = 0.06; // at most this share of the squares
const UNSOLVABLE = 130; // enough that the search only visits on its way somewhere

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const contrast = (a, b) => Math.min(1, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 200);
const brightness = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;

function randomFrom(seed) {
  let s = (seed * 7919 + 13) >>> 0;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

// Places where an edge turns a corner. A ragged drawing has many.
function corners(n, at) {
  let count = 0;
  for (let y = -1; y < n; y++) {
    for (let x = -1; x < n; x++) {
      const a = at(x, y);
      const b = at(x + 1, y);
      const c = at(x, y + 1);
      const d = at(x + 1, y + 1);
      if ((a === b && c === d) || (a === c && b === d)) continue;
      count += a === d && b === c ? 2 : 1;
    }
  }
  return count;
}

/** Works out a puzzle record's patches, edges and tones, once, for `redraw`. */
export function sketch({ n, pal, cells }) {
  const size = n * n;
  const colors = pal.map(rgb);
  const color = [...cells].map((c) => (c === '.' ? -1 : c.charCodeAt(0) - 97));
  const inside = (x, y) => x >= 0 && y >= 0 && x < n && y < n;

  const patchOf = new Int16Array(size).fill(-1);
  const patches = [];
  for (let i = 0; i < size; i++) {
    if (color[i] < 0 || patchOf[i] >= 0) continue;
    const patch = [i];
    patchOf[i] = patches.length;
    for (const at of patch) {
      for (const [dx, dy] of SIDES) {
        const x = (at % n) + dx;
        const y = ((at / n) | 0) + dy;
        const next = y * n + x;
        if (!inside(x, y) || patchOf[next] >= 0 || color[next] !== color[i]) continue;
        patchOf[next] = patches.length;
        patch.push(next);
      }
    }
    patches.push(patch);
  }

  // How many squares in from each side of its patch a square is, starting at 1.
  const depth = SIDES.map(([dx, dy]) => {
    const d = new Uint8Array(size);
    for (let i = 0; i < size; i++) {
      if (color[i] < 0) continue;
      let x = i % n;
      let y = (i / n) | 0;
      while (inside(x, y) && patchOf[y * n + x] === patchOf[i]) { d[i]++; x += dx; y += dy; }
    }
    return d;
  });

  const outer = []; // squares along the outline, once for each open side
  const inner = []; // borders between two colors: [square, square, contrast]
  for (let i = 0; i < size; i++) {
    if (color[i] < 0) continue;
    for (const [dx, dy] of SIDES) {
      const x = (i % n) + dx;
      const y = ((i / n) | 0) + dy;
      if (!inside(x, y)) continue;
      const next = y * n + x;
      if (color[next] < 0) outer.push(i);
      else if (next > i && color[next] !== color[i]) {
        const c = contrast(colors[color[i]], colors[color[next]]);
        if (c > 0.15) inner.push([i, next, c]);
      }
    }
  }
  const tones = patches.map((p) => {
    const b = brightness(colors[color[p[0]]]);
    return b < 0.35 ? 1 : b > 0.75 ? -1 : 0; // dark, light, or in between
  });
  const squares = [...color.keys()].filter((i) => color[i] >= 0);
  return {
    n, color, patchOf, patches, depth, outer, inner, tones, squares,
    innerTotal: inner.reduce((a, e) => a + e[2], 0),
    bends: corners(n, (x, y) => (inside(x, y) ? color[y * n + x] : -1)),
  };
}

function draw({ n, color, patchOf, depth }, styles, touched) {
  const ink = new Uint8Array(n * n);
  const [left, top, right, bottom] = depth;
  for (let i = 0; i < ink.length; i++) {
    if (color[i] < 0) continue;
    const s = styles[patchOf[i]];
    if ((s & 255) === SOLID || left[i] <= (s & 3) || top[i] <= ((s >> 2) & 3)
      || right[i] <= ((s >> 4) & 3) || bottom[i] <= ((s >> 6) & 3)
      || HATCHES[s >> 8](i % n, (i / n) | 0)) ink[i] = 1;
  }
  for (const i of touched) ink[i] ^= 1;
  return ink;
}

/** How far a drawing strays from its picture. Under 30 reads well. */
function damage(pic, ink, styles, touches) {
  const { n, color, patches, outer, inner, innerTotal, tones, squares, bends } = pic;
  const at = (x, y) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : ink[y * n + x]);

  let gaps = 0; // missing outline
  for (const i of outer) if (!ink[i]) gaps++;
  let lost = 0; // borders between colors that don't show
  for (const [a, b, c] of inner) if (ink[a] === ink[b]) lost += c;

  let specks = 0; // single squares unlike all their neighbors
  let pieces = 0; // separate bits of ink
  const seen = new Uint8Array(n * n);
  const stack = [];
  for (const i of squares) {
    const x = i % n;
    const y = (i / n) | 0;
    const v = ink[i];
    if (at(x - 1, y) !== v && at(x, y - 1) !== v && at(x + 1, y) !== v && at(x, y + 1) !== v) specks++;
    if (!v || seen[i]) continue;
    pieces++;
    seen[i] = 1;
    stack.push(i);
    while (stack.length) {
      const here = stack.pop();
      for (let dy = -1; dy < 2; dy++) {
        for (let dx = -1; dx < 2; dx++) {
          const X = (here % n) + dx;
          const Y = ((here / n) | 0) + dy;
          if (!at(X, Y) || seen[Y * n + X]) continue;
          seen[Y * n + X] = 1;
          stack.push(Y * n + X);
        }
      }
    }
  }

  let offTone = 0; // dark patches left white, and light ones filled in
  let hatched = 0;
  patches.forEach((patch, k) => {
    if (styles[k] >> 8) hatched += patch.length;
    if (!tones[k] || patch.length < 3) return;
    let filled = 0;
    for (const i of patch) filled += ink[i];
    offTone += tones[k] > 0 ? patch.length - filled : Math.max(0, filled - patch.length / 2);
  });

  const perSquare = 20 / n; // a slip shows more on a small board
  return 90 * Math.max(0, gaps / Math.max(1, outer.length) - 0.03)
    + 42 * (innerTotal > 2 ? lost / innerTotal : 0)
    + 14 * (offTone / squares.length)
    + 8 * (hatched / squares.length)
    + perSquare * (1.6 * specks + 0.6 * touches
      + 2.2 * Math.max(0, pieces - 1 - patches.length / 4)
      + 0.35 * Math.max(0, corners(n, at) - 1.5 * bends));
}

// Rules every puzzle follows, as a cost so the search can climb out of trouble.
function broken(rows, n) {
  const lines = [...rows, ...columns(rows, n)].map((m) => runs(m, n));
  const longest = Math.max(...lines.map((l) => l.length));
  const blank = lines.filter((l) => !l.length).length;
  const filled = rows.reduce((a, m) => a + runs(m, n).reduce((b, v) => b + v, 0), 0) / (n * n);
  return 25 * Math.max(0, longest - MAX_CLUES) + 10 * Math.max(0, blank - (n === 15 ? 3 : 4))
    + 300 * (Math.max(0, 0.25 - filled) + Math.max(0, filled - 0.68));
}

/**
 * Searches for the best-looking drawing that takes an effort between `low` and
 * `high` and gets a player stuck between `least` and `most` times. Returns null
 * if it finds none. Try other seeds for other drawings.
 */
export function redraw(pic, { low, high = Infinity, least = 0, most = Infinity }, { seed = 1, steps = 8000 } = {}) {
  const { n, patches, tones, squares } = pic;
  const random = randomFrom(seed);
  const any = (count) => Math.floor(random() * count);
  const maxTouches = Math.floor(n * n * TOUCH_UPS);
  const shading = () => any(4) | (any(4) << 2) | (any(4) << 4) | (any(4) << 6);
  const pickStyle = () => {
    const r = random();
    if (r < 0.25) return SOLID;
    if (r < 0.4) return WHITE;
    if (r < 0.6) return OUTLINE;
    if (r < 0.75) return (random() < 0.7 ? OUTLINE : WHITE) | ((1 + any(HATCHES.length - 1)) << 8);
    return shading();
  };

  // Plays a drawing only if it could still come in under `limit`.
  const judge = (styles, touched, limit) => {
    const ink = draw(pic, styles, touched);
    const likeness = damage(pic, ink, styles, touched.size);
    const rows = Array(n).fill(0);
    for (const i of squares) if (ink[i]) rows[(i / n) | 0] |= 1 << (i % n);
    const rules = broken(rows, n);
    let total = likeness + rules;
    if (total >= limit) return null;
    // Checking that it solves at all is much quicker than playing it.
    if (!solve(rows, n).solved) return total + UNSOLVABLE < limit ? { total: total + UNSOLVABLE } : null;
    const result = play(rows, n);
    const { effort, stuck } = result;
    const off = 70 * (Math.max(0, Math.log(low / effort)) + Math.max(0, Math.log(effort / high)))
      + 6 * (Math.max(0, least - stuck) + Math.max(0, stuck - most));
    total += off;
    return { total, rows, ...result, damage: likeness, fits: !off && !rules };
  };

  let styles = patches.map((p, k) => {
    if (p.length >= SMALL) return pickStyle();
    return tones[k] > 0 || (!tones[k] && random() < 0.5) ? SOLID : WHITE;
  });
  let touched = new Set();
  let now = judge(styles, touched, Infinity);
  let best = null;
  for (let step = 0; step < steps; step++) {
    const warmth = 9 * (1 - step / steps) ** 1.5 + 0.25;
    const nextStyles = styles.slice();
    const nextTouched = new Set(touched);
    const r = random();
    const k = any(patches.length);
    if (r < 0.3) {
      if (patches[k].length >= SMALL) nextStyles[k] = pickStyle();
      else nextStyles[k] = styles[k] === SOLID ? WHITE : SOLID;
    } else if (r < 0.45) {
      if (patches[k].length < SMALL) continue;
      const side = any(4) * 2;
      nextStyles[k] = (styles[k] & ~(3 << side)) | (any(4) << side);
    } else if (r < 0.55 && touched.size) {
      nextTouched.delete([...touched][any(touched.size)]);
    } else {
      const i = squares[any(squares.length)];
      if (touched.has(i)) nextTouched.delete(i);
      else {
        if (touched.size >= maxTouches) nextTouched.delete([...touched][any(touched.size)]);
        nextTouched.add(i);
      }
    }
    // Annealing: a worse drawing is sometimes kept, less often as it cools.
    const limit = now.total - warmth * Math.log(random() + 1e-12);
    const next = judge(nextStyles, nextTouched, limit);
    if (!next || next.total >= limit) continue;
    now = next;
    styles = nextStyles;
    touched = nextTouched;
    if (next.fits && (!best || next.total < best.total)) best = next;
  }
  return best;
}

/**
 * Redraws a puzzle record for a level, keeping the best of several searches.
 * Returns the new `rows` with how they play, or null if nothing fits.
 */
export function redrawFor(p, level, { tries = 3, steps = 8000 } = {}) {
  const { tier, effort } = aim(p.n, level);
  const [least, most] = tier.stuck;
  const want = { low: effort * 0.97, high: effort * 1.05, least, most };
  const pic = sketch(p);
  let best = null;
  for (let seed = 1; seed <= tries; seed++) {
    const found = redraw(pic, want, { seed, steps });
    if (found && (!best || found.total < best.total)) best = found;
  }
  return best;
}
