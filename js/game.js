// One puzzle in play: the cursor, the marks, painting runs, and undo.
// Nothing here touches the page, so the tests can play it directly.
//
// Methods that change squares return a list of [index, before, after].

import { CROSS, EMPTY, FILL, columns, mistakes, nextStep, runs } from './engine.js';

export class Game {
  constructor(puzzle, marks) {
    this.puzzle = puzzle;
    this.n = puzzle.n;
    this.marks = marks ? Array.from(marks, Number) : Array(this.n ** 2).fill(EMPTY);
    this.answer = [...puzzle.fill, ...columns(puzzle.fill, this.n)];
    this.clues = this.answer.map((m) => runs(m, this.n));
    // Starting in the middle keeps every square close.
    this.x = this.n >> 1;
    this.y = this.n >> 1;
    this.sideways = true;
    this.stroke = null;
    this.past = [];
    this.future = [];
  }

  get at() { return this.y * this.n + this.x; }

  /** Marks along line i. Lines count rows first, then columns. */
  line(i) {
    const { n, marks } = this;
    return Array.from({ length: n }, (_, k) => (i < n ? marks[i * n + k] : marks[k * n + i - n]));
  }

  filledMask(i) {
    return this.line(i).reduce((m, v, k) => (v === FILL ? m | (1 << k) : m), 0);
  }

  /** True when the filled squares on a line read the same as its clue. */
  lineMatches(i) {
    return runs(this.filledMask(i), this.n).join() === this.clues[i].join();
  }

  get solved() {
    for (let y = 0; y < this.n; y++) if (this.filledMask(y) !== this.answer[y]) return false;
    return true;
  }

  /**
   * Which clue numbers are finished. A number counts once its run is closed
   * off and everything between it and the edge is settled.
   */
  doneClues(i) {
    const clue = this.clues[i];
    if (this.lineMatches(i)) return clue.map(() => true);
    const line = this.line(i);
    const done = clue.map(() => false);
    const walk = (squares, order) => {
      let pos = 0;
      for (const k of order) {
        while (squares[pos] === CROSS) pos++;
        let run = 0;
        while (squares[pos] === FILL) { run++; pos++; }
        const closed = pos === this.n || squares[pos] === CROSS;
        if (!run || !closed || run !== clue[k]) return;
        done[k] = true;
      }
    };
    const order = [...clue.keys()];
    walk(line, order);
    walk(line.slice().reverse(), order.slice().reverse());
    return done;
  }

  /**
   * Moves the cursor one square. A fresh press wraps around the edge. A held
   * press or a painting run stops there, so it can't overshoot.
   */
  move(dx, dy, held = false) {
    const { n } = this;
    let x = this.x + dx;
    let y = this.y + dy;
    if (x < 0 || y < 0 || x >= n || y >= n) {
      if (held || this.stroke) return { moved: false, changes: [] };
      x = (x + n) % n;
      y = (y + n) % n;
    }
    this.x = x;
    this.y = y;
    this.sideways = dx !== 0;
    return { moved: true, changes: this.stroke ? this.#paint() : [] };
  }

  jump(x, y) {
    this.x = Math.max(0, Math.min(this.n - 1, x));
    this.y = Math.max(0, Math.min(this.n - 1, y));
  }

  /** Marks the current square, or erases it if it already has that mark. */
  press(mark) {
    this.release();
    const from = this.marks[this.at];
    this.stroke = { from, to: from === mark ? EMPTY : mark, changes: [] };
    return this.#paint();
  }

  // A run only changes squares that match the one it started on.
  #paint() {
    const { stroke, at } = this;
    if (this.marks[at] !== stroke.from) return [];
    this.marks[at] = stroke.to;
    const change = [at, stroke.from, stroke.to];
    stroke.changes.push(change);
    return [change];
  }

  release() {
    if (this.stroke && this.stroke.changes.length) {
      this.past.push(this.stroke.changes);
      this.future = [];
    }
    this.stroke = null;
  }

  /** Length of the run being painted, along the direction of travel. */
  get runLength() {
    if (!this.stroke || this.stroke.to === EMPTY) return 0;
    const line = this.line(this.sideways ? this.y : this.n + this.x);
    const here = this.sideways ? this.x : this.y;
    if (line[here] !== this.stroke.to) return 0;
    let a = here;
    let b = here;
    while (a > 0 && line[a - 1] === this.stroke.to) a--;
    while (b < this.n - 1 && line[b + 1] === this.stroke.to) b++;
    return b - a + 1;
  }

  undo() {
    this.release();
    const changes = this.past.pop();
    if (!changes) return [];
    this.future.push(changes);
    const back = changes.map(([i, before, after]) => [i, after, before]).reverse();
    back.forEach(([i, , v]) => { this.marks[i] = v; });
    this.#goTo(changes[0][0]);
    return back;
  }

  redo() {
    this.release();
    const changes = this.future.pop();
    if (!changes) return [];
    this.past.push(changes);
    changes.forEach(([i, , v]) => { this.marks[i] = v; });
    this.#goTo(changes[changes.length - 1][0]);
    return changes;
  }

  #goTo(i) { this.jump(i % this.n, (i / this.n) | 0); }

  get mistakes() { return mistakes(this.puzzle.fill, this.n, this.marks); }

  get hint() { return nextStep(this.puzzle.fill, this.n, this.marks); }

  isWrong(i) {
    const on = (this.puzzle.fill[(i / this.n) | 0] >> (i % this.n)) & 1;
    return (this.marks[i] === FILL && !on) || (this.marks[i] === CROSS && !!on);
  }
}
