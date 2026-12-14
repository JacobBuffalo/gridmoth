// Saves progress and settings on this device. Each unfinished puzzle has its
// own entry, so saving after every move stays quick.

const STATE = 'gridmoth:state';
const PLAY = 'gridmoth:play:';

const DEFAULTS = {
  theme: 'moth',
  matchDark: false,
  lefty: false,
  flagMistakes: false,
  speed: 'normal',
};

const read = (key) => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};

class Store {
  constructor() {
    const saved = read(STATE) || {};
    /** Finished puzzles: id -> {ms, at, hints, checks}. */
    this.done = saved.done || {};
    /** The puzzle to offer under Continue. */
    this.last = saved.last || null;
    this.settings = { ...DEFAULTS, ...saved.settings };
    this.working = true;
  }

  #write(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      this.working = true;
    } catch {
      this.working = false; // full, or blocked by private browsing
    }
  }

  save() {
    const { done, last, settings } = this;
    this.#write(STATE, { done, last, settings });
  }

  set(name, value) {
    this.settings[name] = value;
    this.save();
  }

  /** An unfinished game: {marks, ms, hints, checks, x, y} or null. */
  play(id) { return read(PLAY + id); }

  savePlay(id, play) {
    this.#write(PLAY + id, play);
    if (this.last !== id) {
      this.last = id;
      this.save();
    }
  }

  forgetPlay(id) {
    localStorage.removeItem(PLAY + id);
    if (this.last === id) this.last = null;
    this.save();
  }

  finish(id, result) {
    const before = this.done[id];
    // Keep the best time when a puzzle is played again.
    this.done[id] = before && before.ms < result.ms ? { ...result, ms: before.ms } : result;
    this.forgetPlay(id);
  }
}

export const store = new Store();
