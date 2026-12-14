// Draws a game: clues, squares, cursor and animations. It reads the game but
// never changes it.

import { CROSS, FILL } from './engine.js';
import { colorAt } from './art.js';

const make = (className, parent, tag = 'div') => {
  const e = document.createElement(tag);
  e.className = className;
  if (parent) parent.append(e);
  return e;
};
const svgNode = (tag, attrs, parent) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.append(e);
  return e;
};

const MARK_CLASS = { [FILL]: ' f', [CROSS]: ' x' };

export class Board {
  constructor(game) {
    this.game = game;
    const { n, clues } = game;
    this.root = make('board');
    this.root.style.setProperty('--n', n);
    make('paper', this.root);
    this.rowBand = make('band row', this.root);
    this.colBand = make('band col', this.root);
    this.clues = clues.map((clue, i) => {
      const line = make(`clue ${i < n ? 'row' : 'col'}`, this.root);
      line.style.setProperty('--i', i % n);
      (clue.length ? clue : [0]).forEach((v) => { make(v > 9 ? 'wide' : '', line, 'span').textContent = v; });
      return line;
    });
    // The whole picture so far, small. The play screen decides where it goes.
    this.mini = make('mini', null, 'canvas');
    this.mini.width = this.mini.height = n;
    this.mini.setAttribute('role', 'img');
    this.mini.setAttribute('aria-label', 'Your picture so far');
    const cells = make('cells', this.root);
    this.cells = Array.from({ length: n * n }, () => make('c', cells, 'i'));
    this.lines = svgNode('svg', { class: 'lines', 'aria-hidden': 'true' }, this.root);
    this.cursor = make('cursor', this.root);
    this.bubble = make('bubble', this.root);
    this.bubble.hidden = true;
    this.matched = new Set();
    this.refresh();
  }

  /**
   * Picks the largest squares that fit the space, in whole screen pixels so
   * every line stays sharp. Returns the height used.
   */
  fit(width, height) {
    const { n, clues } = this.game;
    const dpr = window.devicePixelRatio || 1;
    const rows = clues.slice(0, n);
    const tallest = Math.max(1, ...clues.slice(n).map((c) => c.length));
    const sizes = (cell) => {
      const font = Math.max(11, Math.min(14, cell * 0.62));
      // Digits are about 0.62 of the font size wide, with 0.34 between numbers.
      const gutter = Math.max(...rows.map((c) => (c.length
        ? c.join('').length * 0.62 + (c.length - 1) * 0.34 : 0.62))) * font + 8;
      // Even sizes, because the finish slides the picture by half of each.
      const even = (v) => Math.ceil(v / 2) * 2;
      return { font, gw: even(gutter), gh: even(tallest * font * 1.12 + 7) };
    };
    let cell = 34;
    let s = sizes(cell);
    while (cell > 8 && (s.gw + n * cell > width || s.gh + n * cell > height)) {
      cell = Math.round(cell * dpr - 1) / dpr;
      s = sizes(cell);
    }
    this.cell = cell;
    const { style } = this.root;
    style.setProperty('--cell', `${cell}px`);
    style.setProperty('--gw', `${s.gw}px`);
    style.setProperty('--gh', `${s.gh}px`);
    style.setProperty('--clue-size', `${s.font}px`);

    const size = n * cell;
    this.lines.setAttribute('viewBox', `0 0 ${size} ${size}`);
    this.lines.replaceChildren();
    const draw = (cls, list) => svgNode('path', {
      class: cls,
      d: list.map((i) => `M${i * cell} 0V${size}M0 ${i * cell}H${size}`).join(''),
    }, this.lines);
    const all = Array.from({ length: n + 1 }, (_, i) => i);
    draw('thin', all.filter((i) => i % 5));
    draw('thick', all.filter((i) => i % 5 === 0));
    // Faint dividers between clues, so 16 next to 15 doesn't read as 1615.
    const inner = all.slice(1, -1);
    svgNode('path', {
      class: 'gutter',
      d: inner.map((i) => `M${i * cell} ${-s.gh + 2}V0M${-s.gw + 2} ${i * cell}H0`).join(''),
    }, this.lines);
    this.moveCursor(true);
    return s.gh + size;
  }

  /** Redraws everything without animating, such as after loading a save. */
  refresh() {
    const { game } = this;
    this.cells.forEach((c, i) => { c.className = `c${MARK_CLASS[game.marks[i]] || ''}`; });
    this.matched = new Set(game.clues.keys());
    for (const i of this.matched) if (!game.lineMatches(i)) this.matched.delete(i);
    game.clues.forEach((_, i) => this.#drawClue(i));
    this.drawMini();
    this.moveCursor(true);
  }

  drawMini() {
    const { n, marks } = this.game;
    const g = this.mini.getContext('2d');
    g.clearRect(0, 0, n, n);
    // Remembered for later squares, because looking it up is slow.
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--ink');
    marks.forEach((v, i) => { if (v === FILL) g.fillRect(i % n, (i / n) | 0, 1, 1); });
  }

  #drawClue(i) {
    const done = this.game.doneClues(i);
    [...this.clues[i].children].forEach((span, k) => {
      span.classList.toggle('done', done.length ? done[k] : this.game.lineMatches(i));
    });
  }

  /** Animates squares that just changed, and ripples any line they finish. */
  apply(changes) {
    if (!changes.length) return;
    const { game } = this;
    const { n } = game;
    const lines = new Set();
    const mini = this.mini.getContext('2d');
    for (const [i, before, after] of changes) {
      // Only fresh marks animate. An erased one keeps its shape while it shrinks.
      this.cells[i].className = after ? `c${MARK_CLASS[after]} in` : `c${MARK_CLASS[before]} gone`;
      mini[after === FILL ? 'fillRect' : 'clearRect'](i % n, (i / n) | 0, 1, 1);
      lines.add((i / n) | 0);
      lines.add(n + (i % n));
    }
    for (const i of lines) {
      this.#drawClue(i);
      const matches = game.lineMatches(i);
      if (matches && !this.matched.has(i) && game.clues[i].length) this.#ripple(i);
      if (matches) this.matched.add(i);
      else this.matched.delete(i);
    }
  }

  #ripple(i) {
    const { n, marks } = this.game;
    for (let k = 0; k < n; k++) {
      const at = i < n ? i * n + k : k * n + i - n;
      if (marks[at] !== FILL) continue;
      const cell = this.cells[at];
      cell.style.setProperty('--d', `${80 + k * 18}ms`);
      cell.classList.add('wave');
      setTimeout(() => cell.classList.remove('wave'), 500 + k * 18);
    }
  }

  moveCursor(instant = false) {
    const { x, y } = this.game;
    this.cursor.classList.toggle('instant', instant);
    // Set only on the parts that move. On the board itself, every step would
    // make the browser restyle all 400 squares.
    for (const part of [this.rowBand, this.colBand, this.cursor, this.bubble]) {
      part.style.setProperty('--x', x);
      part.style.setProperty('--y', y);
    }
    this.root.dataset.cursor = `${x},${y}`;
  }

  /** The little counter beside the cursor while painting a run. */
  showCount(length) {
    const { x, y, n } = this.game;
    this.bubble.hidden = length < 2;
    this.bubble.textContent = length;
    this.bubble.classList.toggle('below', y < 2);
    this.bubble.classList.toggle('nudge-left', x === n - 1);
  }

  flagWrong(squares) {
    for (const i of squares) {
      const c = this.cells[i];
      c.classList.remove('bad');
      void c.offsetWidth; // restart the shake
      c.classList.add('bad');
    }
  }

  /** Sweeps the picture's colors across the grid. */
  reveal(instant = false) {
    const { game, cells, root } = this;
    const { n, puzzle } = game;
    root.classList.toggle('still', instant);
    cells.forEach((c, i) => {
      const color = colorAt(puzzle, i);
      const filled = (puzzle.fill[(i / n) | 0] >> (i % n)) & 1;
      c.className = `c${filled ? ' f' : game.marks[i] === CROSS ? ' x' : ''}${color ? ' on' : ''}`;
      c.style.setProperty('--d', `${((i % n) + ((i / n) | 0)) * 25}ms`);
      if (color) c.style.setProperty('--color', color);
    });
    void root.offsetWidth; // let the plain board settle so the change animates
    root.classList.add('reveal');
  }
}
