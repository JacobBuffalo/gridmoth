// Turns a flat-color SVG picture into nonogram candidates.
//
// 1. Draw the picture large and crop it to the object.
// 2. Give each square its most common color.
// 3. Try every combination of those colors as "filled" and keep the ones that
//    look most like the picture.
// 4. Make sure each can be solved by logic, changing a few squares if needed.

import { columns, runs, solve } from '../js/engine.js';
import { play } from './difficulty.js';

const SIZE = 432;
const SAMPLES = 9;
const COVERAGE = 0.46;
const STRETCH = 1.15;
const MAX_FLIPS = 6;
export const BACKGROUND = -1;

const luminance = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 441;
const SIDES = [[1, 0], [0, 1], [-1, 0], [0, -1]];

function paletteOf(svg) {
  const found = new Set();
  for (const [, hex] of svg.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)) {
    const long = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    found.add(long.toLowerCase());
  }
  const colors = [...found].map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)));
  // Shapes with no fill color are drawn black.
  if (!colors.some((c) => c[0] + c[1] + c[2] < 30)) colors.push([0, 0, 0]);
  return colors;
}

/** Loads an SVG and draws it large. The SVG goes through <img>, so it can't run scripts. */
export async function loadArt(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const svg = await response.text();
  const sized = svg.replace('<svg ', `<svg width="${SIZE}" height="${SIZE}" `);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(sized)}`;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, 0, 0, SIZE, SIZE);
  const { data } = g.getImageData(0, 0, SIZE, SIZE);

  let x0 = SIZE; let y0 = SIZE; let x1 = -1; let y1 = -1;
  for (let y = 0; y < SIZE; y += 2) {
    for (let x = 0; x < SIZE; x += 2) {
      if (data[(y * SIZE + x) * 4 + 3] <= 127) continue;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x);
      y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
  }
  return { data, x0, y0, w: x1 - x0 + 2, h: y1 - y0 + 2, palette: paletteOf(svg), canvas };
}

/** Shrinks the picture to n×n squares. Each is a palette index or BACKGROUND. */
export function toSquares(art, n) {
  let tw = n; let th = n;
  if (art.w >= art.h) th = Math.min(n, Math.max(1, Math.round((n * art.h / art.w) * STRETCH)));
  else tw = Math.min(n, Math.max(1, Math.round((n * art.w / art.h) * STRETCH)));
  const ox = (n - tw) >> 1;
  const oy = (n - th) >> 1;

  const cache = new Map();
  const nearest = (r, g, b) => {
    const key = (r << 16) | (g << 8) | b;
    let best = cache.get(key);
    if (best === undefined) {
      let close = Infinity;
      art.palette.forEach((p, i) => {
        const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
        if (d < close) { close = d; best = i; }
      });
      cache.set(key, best);
    }
    return best;
  };

  const area = Array(art.palette.length).fill(0);
  const counts = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const count = Array(art.palette.length).fill(0);
      let covered = 0;
      const cx = x - ox;
      const cy = y - oy;
      if (cx >= 0 && cy >= 0 && cx < tw && cy < th) {
        for (let i = 0; i < SAMPLES; i++) {
          for (let j = 0; j < SAMPLES; j++) {
            const sx = Math.min(SIZE - 1, Math.floor(art.x0 + ((cx + (i + 0.5) / SAMPLES) * art.w) / tw));
            const sy = Math.min(SIZE - 1, Math.floor(art.y0 + ((cy + (j + 0.5) / SAMPLES) * art.h) / th));
            const o = (sy * SIZE + sx) * 4;
            if (art.data[o + 3] <= 127) continue;
            const c = nearest(art.data[o], art.data[o + 1], art.data[o + 2]);
            covered++; count[c]++; area[c]++;
          }
        }
      }
      counts.push({ covered: covered / SAMPLES ** 2, count });
    }
  }
  const total = area.reduce((a, b) => a + b, 0);
  return counts.map(({ covered, count }) => {
    if (covered < COVERAGE) return BACKGROUND;
    let best = 0; let most = -1;
    count.forEach((v, i) => {
      // Small details such as headlights need a push to survive.
      const weight = v * (area[i] / total < 0.08 ? 1.4 : 1);
      if (weight > most) { most = weight; best = i; }
    });
    return best;
  });
}

function rowMasks(n, isOn) {
  const rows = [];
  for (let y = 0; y < n; y++) {
    let m = 0;
    for (let x = 0; x < n; x++) if (isOn(y * n + x)) m |= 1 << x;
    rows.push(m);
  }
  return rows;
}

// Changes as few squares as possible until the puzzle needs no guessing.
function repair(rows, n, squares) {
  const fixed = rows.slice();
  const flipped = [];
  let result = solve(fixed, n);
  while (!result.solved && flipped.length < MAX_FLIPS) {
    const options = result.stuck
      .map(([y, x]) => ({ y, x, cost: squares[y * n + x] === BACKGROUND ? 1 : 0.3 }))
      .sort((a, b) => a.cost - b.cost)
      .slice(0, 16);
    let best = null;
    for (const o of options) {
      fixed[o.y] ^= 1 << o.x;
      const r = solve(fixed, n);
      fixed[o.y] ^= 1 << o.x;
      const value = r.stuck.length + o.cost * 5;
      if (!best || value < best.value) best = { ...o, value, r };
    }
    fixed[best.y] ^= 1 << best.x;
    flipped.push(best.y * n + best.x);
    result = best.r;
  }
  return result.solved ? { rows: fixed, flipped } : null;
}

/** Facts used to judge whether a puzzle is worth playing. */
export function measure(rows, n) {
  const lines = [...rows, ...columns(rows, n)].map((m) => runs(m, n));
  const busy = lines.filter((l) => l.length);
  const filled = rows.reduce((a, m) => a + runs(m, n).reduce((b, v) => b + v, 0), 0);
  return {
    blank: lines.length - busy.length,
    average: busy.reduce((a, l) => a + l.length, 0) / busy.length,
    longest: Math.max(...lines.map((l) => l.length)),
    filled: filled / (n * n),
  };
}

/** Why a candidate isn't good enough. An empty list means it passes. */
export function problems(candidate, n) {
  const m = measure(candidate.rows, n);
  const out = [];
  if (candidate.flipped.length > 3) out.push('too many changes');
  if (m.blank > (n === 15 ? 3 : 4)) out.push('blank lines');
  if (m.filled < 0.27 || m.filled > 0.74) out.push(m.filled < 0.27 ? 'too sparse' : 'too solid');
  if (m.average < 1.45) out.push('too plain');
  if (m.longest > (n === 15 ? 6 : 7)) out.push('too many clues');
  return out;
}

/** Shrinks a picture and finds its black and white versions. */
export function candidates(art, n, limit) {
  const squares = toSquares(art, n);
  return { squares, options: versions(squares, art.palette, n, limit) };
}

/** Up to `limit` black and white versions of a color grid, best likeness first. */
export function versions(squares, palette, n, limit = 5) {
  const used = [...new Set(squares)].filter((c) => c !== BACKGROUND).slice(0, 9);
  const count = new Map();
  const outline = new Map();
  const borders = new Map();
  let outlineTotal = 0;
  let borderTotal = 0;
  squares.forEach((c, i) => {
    if (c === BACKGROUND) return;
    count.set(c, (count.get(c) || 0) + 1);
    const x = i % n;
    const y = (i / n) | 0;
    for (const [dx, dy] of SIDES) {
      const X = x + dx;
      const Y = y + dy;
      const other = X < 0 || Y < 0 || X >= n || Y >= n ? BACKGROUND : squares[Y * n + X];
      if (other === BACKGROUND) {
        outline.set(c, (outline.get(c) || 0) + 1);
        outlineTotal++;
      } else if (other > c) {
        const key = c * 1000 + other;
        borders.set(key, (borders.get(key) || 0) + 1);
        borderTotal++;
      }
    }
  });
  const object = squares.filter((c) => c !== BACKGROUND).length;

  const options = [];
  for (let pick = 1; pick < 1 << used.length; pick++) {
    const on = new Set(used.filter((_, i) => (pick >> i) & 1));
    let filled = 0;
    on.forEach((c) => { filled += count.get(c); });
    if (filled / (n * n) < 0.24 || filled / object < 0.35) continue;
    let edges = 0;
    borders.forEach((v, key) => {
      const a = Math.floor(key / 1000);
      const b = key % 1000;
      if (on.has(a) !== on.has(b)) {
        edges += v * (Math.min(1, distance(palette[a], palette[b]) * 2) - 0.15);
      }
    });
    let edge = 0;
    let tone = 0;
    used.forEach((c) => {
      if (on.has(c)) edge += outline.get(c) || 0;
      const dark = 0.55 - luminance(palette[c]);
      tone += count.get(c) * (on.has(c) ? dark : -dark);
    });
    options.push({
      on,
      likeness: (borderTotal ? edges / borderTotal : 0) * 0.8
        + (edge / outlineTotal) * 1.1
        + (tone / object) * 0.5,
    });
  }
  options.sort((a, b) => b.likeness - a.likeness);

  const out = [];
  for (const o of options.slice(0, limit)) {
    const fixed = repair(rowMasks(n, (i) => o.on.has(squares[i])), n, squares);
    if (!fixed) continue;
    const { average } = measure(fixed.rows, n);
    out.push({
      ...fixed,
      score: play(fixed.rows, n).effort,
      likeness: o.likeness,
      value: o.likeness - fixed.flipped.length * 0.06 + Math.min(average, 2.2) * 0.1,
    });
  }
  return out.sort((a, b) => b.value - a.value);
}

const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** The parts of a puzzle record that come from the picture. */
export function toPicture(art, squares, rows, n) {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const colors = squares.slice();
  // A square filled in by repair() may have no color yet. Borrow a neighbor's.
  for (let i = 0; i < n * n; i++) {
    const x = i % n;
    const y = (i / n) | 0;
    if (colors[i] !== BACKGROUND || !((rows[y] >> x) & 1)) continue;
    const near = SIDES
      .map(([dx, dy]) => [x + dx, y + dy])
      .filter(([X, Y]) => X >= 0 && Y >= 0 && X < n && Y < n)
      .map(([X, Y]) => squares[Y * n + X])
      .filter((c) => c !== BACKGROUND);
    colors[i] = near.length ? near[0] : 0;
  }
  const used = [...new Set(colors)].filter((c) => c !== BACKGROUND);
  return {
    pal: used.map((c) => hex(art.palette[c])),
    cells: colors.map((c) => (c === BACKGROUND ? '.' : letters[used.indexOf(c)])).join(''),
    fill: rows,
  };
}
