// The app's screens: home, levels, play and settings.

import { CROSS, FILL } from './engine.js';
import { Game } from './game.js';
import { Board } from './board.js';
import { SPEEDS, attachKeyboard, createMarkButton, createPad } from './controls.js';
import { categoryPicture, colorAt, moth, pixelCanvas, symbol } from './art.js';
import { store } from './store.js';

const app = document.getElementById('app');
const TIERS = [
  ['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard'],
  // Only Monsters and magic has these. See workshop/difficulty.js.
  ['expert', 'Expert', "You'll get stuck a few times"],
  ['master', 'Master', "You'll get stuck again and again"],
  ['legend', 'Legend', 'Good luck'],
];
const THEMES = [['moth', 'Moth'], ['handheld', 'Handheld'], ['berry', 'Berry'], ['forest', 'Forest'], ['midnight', 'Midnight'], ['classic', 'Classic']];

let categories = [];
let puzzles = [];
let leave = () => {};
let updateReady = false;

const html = (markup) => {
  const t = document.createElement('template');
  t.innerHTML = markup;
  return t.content.firstElementChild;
};
function h(tag, attrs, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'onclick') e.addEventListener('click', v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
  return e;
}
const icon = (name) => html(symbol(name));

// Screens replace each other in place. They don't use browser history, because
// then a thumb sliding in from the left edge would go "back" mid-puzzle.
function show(element, onLeave = () => {}) {
  leave();
  leave = onLeave;
  app.replaceChildren(element);
}

const ladder = (cat, n) => puzzles.filter((p) => p.cat === cat && p.n === n);
const solvedIn = (list) => list.filter((p) => store.done[p.id]).length;
const categoryName = (id) => categories.find((c) => c.id === id).name;
const sizeName = (n) => `${n}×${n}`;
const clock = (ms) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** The next unsolved puzzle: same ladder first, then nearby ones. */
function nextAfter(p) {
  const open = (q) => !store.done[q.id] && q !== p;
  const same = ladder(p.cat, p.n);
  const at = categories.findIndex((c) => c.id === p.cat);
  const others = [...categories.slice(at + 1), ...categories.slice(0, at)];
  return [
    ...same.filter((q) => q.level > p.level),
    ...same,
    ...ladder(p.cat, p.n === 15 ? 20 : 15),
    ...others.flatMap((c) => ladder(c.id, p.n)),
    ...puzzles,
  ].find(open);
}

// Themes

const darkMode = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const { theme, matchDark } = store.settings;
  document.documentElement.dataset.theme = matchDark && darkMode.matches ? 'midnight' : theme;
  const frame = getComputedStyle(document.documentElement).getPropertyValue('--frame').trim();
  document.querySelector('meta[name="theme-color"]').content = frame;
}
darkMode.addEventListener('change', applyTheme);

// Home

function homeScreen() {
  const last = store.last && puzzles.find((p) => p.id === store.last);
  const play = last && store.play(last.id);
  show(h('main', { class: 'screen' },
    h('header', { class: 'masthead' },
      html(`<span class="logo">${moth()}</span>`),
      h('div', null, h('h1', null, 'GridMoth'), h('p', null, `${solvedIn(puzzles)} of ${puzzles.length} solved`)),
      h('button', { 'aria-label': 'Settings', onclick: () => settingsScreen(homeScreen) }, icon('settings'))),
    h('div', { class: 'scroll' },
      updateReady && h('button', { class: 'update', onclick: () => location.reload() }, 'A new version is ready. Tap to update.'),
      play && h('button', { class: 'continue', onclick: () => playScreen(last) },
        pixelCanvas(last.n, (i) => (play.marks[i] === '1' ? getComputedStyle(document.documentElement).getPropertyValue('--ink') : null)),
        h('span', null, h('strong', null, 'Continue'), h('span', null, `${categoryName(last.cat)}, ${sizeName(last.n)} level ${last.level}`)),
        icon('next')),
      categories.map((c) => {
        const all = puzzles.filter((p) => p.cat === c.id);
        const done = solvedIn(all);
        return h('button', { class: 'category', onclick: () => levelsScreen(c.id) },
          html(categoryPicture(c.id)),
          h('span', null,
            h('span', { class: 'count' }, `${done} of ${all.length}`),
            h('strong', null, c.name),
            h('span', { class: 'meter' }, h('i', { style: `width:${all.length ? (done / all.length) * 100 : 0}%` }))),
          icon('next'));
      }))));
}

// Levels

function levelsScreen(cat, size = store.settings.size || 15) {
  const n = ladder(cat, size).length ? size : 15;
  const list = ladder(cat, n);
  const next = list.find((p) => !store.done[p.id]);
  const chooseSize = (s) => {
    store.set('size', s);
    levelsScreen(cat, s);
  };
  const tile = (p) => {
    const done = store.done[p.id];
    const started = !done && store.play(p.id);
    const label = done ? `Level ${p.level}, solved: ${p.name}` : `Level ${p.level}${started ? ', started' : ''}`;
    return h('button', {
      class: `level${p === next ? ' up-next' : ''}${started ? ' started' : ''}`,
      'aria-label': label,
      onclick: () => playScreen(p),
    }, done ? pixelCanvas(p.n, (i) => colorAt(p, i)) : String(p.level));
  };
  show(h('main', { class: 'screen' },
    h('header', { class: 'bar' },
      h('button', { 'aria-label': 'Home', onclick: homeScreen }, icon('back')),
      h('h1', null, categoryName(cat)), h('span')),
    h('div', { class: 'scroll' },
      h('div', { class: 'choice', role: 'group', 'aria-label': 'Puzzle size' },
        [15, 20].map((s) => h('button', { 'aria-pressed': String(s === n), onclick: () => chooseSize(s) },
          sizeName(s), h('small', null, `${solvedIn(ladder(cat, s))} of ${ladder(cat, s).length}`)))),
      TIERS.map(([id, name, note]) => {
        const inTier = list.filter((p) => p.tier === id);
        return inTier.length > 0 && [
          h('h2', { class: 'tier' }, name, h('span', null, `${solvedIn(inTier)} of ${inTier.length}`), note && h('small', null, note)),
          h('div', { class: 'levels' }, inTier.map(tile)),
        ];
      }).flat()),
    next && h('div', { class: 'footer' },
      h('button', { class: 'primary', onclick: () => playScreen(next) },
        store.play(next.id) ? `Continue level ${next.level}` : `Play level ${next.level}`))));
}

// Play

/** Plays a puzzle. `game` picks up one already in progress, undo and all. */
function playScreen(p, again = false, game = null) {
  const saved = store.play(p.id);
  if (store.done[p.id] && !saved && !again) return finishedScreen(p);

  if (!game) {
    game = new Game(p, saved && saved.marks);
    if (saved) game.jump(saved.x, saved.y);
  }
  const board = new Board(game);
  const back = () => levelsScreen(p.cat, p.n);

  // Time only runs while the puzzle is on screen.
  let before = saved ? saved.ms : 0;
  let since = document.hidden ? null : performance.now();
  const elapsed = () => Math.round(before + (since === null ? 0 : performance.now() - since));

  const save = () => {
    if (game.marks.some((v) => v)) {
      store.savePlay(p.id, { marks: game.marks.join(''), ms: elapsed(), x: game.x, y: game.y });
      if (!store.working) say("Progress can't be saved on this device");
    } else if (store.play(p.id)) store.forgetPlay(p.id);
  };

  const status = h('p', { class: 'status', role: 'status' });
  let quiet = 0;
  function say(text, ms = 5000) {
    clearTimeout(quiet);
    status.textContent = text;
    quiet = setTimeout(() => { status.textContent = ''; }, ms);
  }

  // These sit in the top bar, as far from both thumbs as they can be.
  const undoButton = h('button', { 'aria-label': 'Undo', onclick: () => step(game.undo()) }, icon('undo'));
  const redoButton = h('button', { 'aria-label': 'Redo', onclick: () => step(game.redo()) }, icon('redo'));
  const refreshTools = () => {
    undoButton.setAttribute('aria-disabled', String(!game.past.length));
    redoButton.setAttribute('aria-disabled', String(!game.future.length));
  };

  function changed(changes) {
    board.apply(changes);
    board.showCount(game.runLength);
    if (!changes.length) return;
    if (game.solved) { finish(); return; }
    if (store.settings.flagMistakes) board.flagWrong(changes.map(([i]) => i).filter((i) => game.isWrong(i)));
    save();
  }
  function step(changes) {
    changed(changes);
    board.moveCursor(true);
    refreshTools();
  }

  const actions = {
    onMove(dx, dy, held) {
      const from = [game.x, game.y];
      const { moved, changes } = game.move(dx, dy, held);
      if (!moved) return;
      const far = Math.abs(game.x - from[0]) > 1 || Math.abs(game.y - from[1]) > 1;
      board.moveCursor(far);
      changed(changes);
    },
    onPress(mark) { changed(game.press(mark)); },
    onRelease() {
      game.release();
      board.showCount(0);
      refreshTools();
    },
    onKey(key, shift) {
      if (key === 'z') step(shift ? game.redo() : game.undo());
      else if (key === 'Escape') back();
      else return false;
      return true;
    },
  };

  const pad = createPad({
    onMove: actions.onMove,
    getSpeed: () => SPEEDS[store.settings.speed],
    isPainting: () => Boolean(game.stroke),
  });
  const buttons = [
    createMarkButton({ mark: CROSS, label: 'X', name: 'Mark with an X', ...actions }),
    createMarkButton({ mark: FILL, label: 'Fill', name: 'Fill square', ...actions }),
  ];
  const controls = h('div', { class: `controls${store.settings.lefty ? ' lefty' : ''}` },
    pad.element, h('div', { class: 'marks' }, buttons.map((b) => b.element)));
  const stage = h('div', { class: 'stage' }, board.root);
  const openSettings = () => {
    // Leaving the screen ends this round, so note now whether to come back to it.
    const unfinished = over ? null : game;
    settingsScreen(() => playScreen(p, again, unfinished));
  };
  // The small picture fills the top left corner, with two rows beside it.
  const bar = h('header', { class: 'bar playing' },
    board.mini,
    h('div', { class: 'heading' },
      h('button', { 'aria-label': 'Levels', onclick: back }, icon('back')),
      h('h1', null, categoryName(p.cat), h('small', null, `${sizeName(p.n)} level ${p.level}`))),
    h('div', { class: 'tools' }, undoButton, redoButton,
      h('button', { 'aria-label': 'Settings', onclick: openSettings }, icon('settings'))));
  const screen = h('main', { class: 'screen play' }, bar, stage, status, controls);

  // Tapping the grid moves the cursor there. It never marks anything.
  board.root.addEventListener('pointerdown', (e) => {
    if (game.stroke || board.root.classList.contains('reveal')) return;
    const box = board.root.querySelector('.cells').getBoundingClientRect();
    const x = Math.floor((e.clientX - box.left) / board.cell);
    const y = Math.floor((e.clientY - box.top) / board.cell);
    if (x < 0 || y < 0 || x >= p.n || y >= p.n) return;
    game.jump(x, y);
    board.moveCursor(true);
  });

  const detach = attachKeyboard(actions);
  const onHide = () => {
    if (document.hidden) {
      before = elapsed();
      since = null;
      pad.stop();
      buttons.forEach((b) => b.stop());
      save();
    } else since = performance.now();
  };
  document.addEventListener('visibilitychange', onHide);

  const layout = () => {
    const style = getComputedStyle(screen);
    const width = screen.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const height = screen.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
    if (!width || !height) return;

    // The D-pad comes first. This sum gives the size and place that feel right
    // in the hand, so changes elsewhere must not alter it.
    let boardHeight = board.fit(width - 12, height - 274);
    const room = height - 124 - boardHeight;
    const key = Math.floor(Math.max(38, Math.min(66, (room - 16) / 3, (width - 52) / 5.6)));
    const padTop = height - room / 2 - key * 1.5;

    // The top bar gets whatever is left above the board, for the small picture.
    const message = 24;
    const spare = () => padTop - message - boardHeight;
    if (spare() < 92) boardHeight = board.fit(width - 12, padTop - message - 92);
    const top = Math.floor(Math.min(116, spare()));
    // Whole screen pixels per square keep the small picture sharp.
    const dpr = window.devicePixelRatio || 1;
    const frame = 10;
    const square = Math.floor(((top - 8 - frame) * dpr) / p.n) / dpr;
    for (const [name, value] of Object.entries({
      top, key, button: Math.round(Math.max(56, key * 1.3)), gap: spare() - top, mini: square * p.n + frame,
    })) screen.style.setProperty(`--${name}`, `${value}px`);
  };
  const watcher = new ResizeObserver(layout);

  let over = false;
  const stopPlaying = () => {
    over = true;
    detach();
    document.removeEventListener('visibilitychange', onHide);
    watcher.disconnect();
    clearTimeout(quiet);
    pad.stop();
    buttons.forEach((b) => b.stop());
  };
  function finish() {
    const ms = elapsed();
    stopPlaying();
    store.finish(p.id, { ms, at: Date.now() });
    board.reveal();
    status.remove();
    undoButton.remove();
    redoButton.remove();
    controls.replaceWith(finishPanel(p, ms));
  }

  show(screen, () => {
    if (over) return;
    stopPlaying();
    save();
  });
  watcher.observe(screen);
  layout();
  board.refresh();
  refreshTools();
  if (!Object.keys(store.done).length && !saved) say('Hold Fill or X while moving to paint a run', 12000);
}

function finishPanel(p, ms, replay) {
  const next = nextAfter(p);
  return h('section', { class: 'finish' },
    h('h2', null, p.name),
    h('p', null, `${replay ? 'Best time' : 'Solved in'} ${clock(ms)}`),
    next && h('button', { class: 'primary', onclick: () => playScreen(next) }, 'Next puzzle'),
    replay
      ? h('button', { class: 'plain', onclick: () => playScreen(p, true) }, 'Play again')
      : h('button', { class: 'plain', onclick: () => levelsScreen(p.cat, p.n) }, 'Back to levels'));
}

/** A solved puzzle, opened again from its level. */
function finishedScreen(p) {
  const board = new Board(new Game(p));
  const screen = h('main', { class: 'screen play' },
    h('header', { class: 'bar' },
      h('button', { 'aria-label': 'Levels', onclick: () => levelsScreen(p.cat, p.n) }, icon('back')),
      h('h1', null, categoryName(p.cat), h('small', null, `${sizeName(p.n)} level ${p.level}`)), h('span')),
    h('div', { class: 'stage' }, board.root),
    finishPanel(p, store.done[p.id].ms, true));
  show(screen);
  board.fit(screen.clientWidth - 12, screen.clientHeight - 320);
  board.reveal(true);
}

// Settings

function settingsScreen(back) {
  const { settings } = store;
  const toggle = (name, label, note) => {
    const b = h('button', {
      class: 'option', role: 'switch', 'aria-checked': String(settings[name]),
      onclick: () => {
        store.set(name, !settings[name]);
        b.setAttribute('aria-checked', String(settings[name]));
        applyTheme();
      },
    }, h('span', null, label, note && h('small', null, note)), h('span', { class: 'switch' }));
    return b;
  };
  const choose = (name, value, group) => (e) => {
    store.set(name, value);
    group().forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
    applyTheme();
  };
  const themes = h('div', { class: 'themes', role: 'group', 'aria-label': 'Colors' },
    // The moth is drawn in theme colors, so each button shows its own palette.
    THEMES.map(([id, name]) => h('button', {
      class: 'theme', 'data-theme': id, 'aria-pressed': String(settings.theme === id),
      onclick: choose('theme', id, () => [...themes.children]),
    }, html(`<span class="preview">${moth()}</span>`), name)));
  const speeds = h('div', { class: 'choice', role: 'group', 'aria-label': 'D-pad speed' },
    [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']].map(([id, name]) => h('button', {
      'aria-pressed': String(settings.speed === id),
      onclick: choose('speed', id, () => [...speeds.children]),
    }, name)));

  show(h('main', { class: 'screen settings' },
    h('header', { class: 'bar' },
      h('button', { 'aria-label': 'Back', onclick: back }, icon('back')), h('h1', null, 'Settings'), h('span')),
    h('div', { class: 'scroll' },
      h('h2', null, 'Colors'), themes,
      toggle('matchDark', 'Match dark mode', 'Use Midnight when your iPhone is dark'),
      h('h2', null, 'D-pad speed'), speeds,
      h('h2', null, 'Playing'),
      toggle('lefty', 'Left-handed', 'Put the D-pad on the right'),
      toggle('flagMistakes', 'Show mistakes right away', 'Wrong squares turn red as you mark them'),
      h('h2', null, 'About'),
      html(`<div class="about">
        <p>Many pictures are adapted from <a href="https://github.com/jdecked/twemoji" target="_blank" rel="noopener">Twemoji</a> by Twitter, Jason Sofonia, Justine De Caires and contributors, used under <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a> and changed into grid pictures. The rest were drawn for GridMoth.</p>
      </div>`))));
}

// Start

async function start() {
  applyTheme();
  try {
    const response = await fetch('data/puzzles.json');
    if (!response.ok) throw new Error(response.status);
    ({ categories, puzzles } = await response.json());
  } catch {
    show(h('main', { class: 'screen' }, h('div', { class: 'message' },
      h('p', null, "The puzzles didn't load. Check your connection and try again."),
      h('button', { class: 'plain', onclick: start }, 'Try again'))));
    return;
  }
  homeScreen();
  // Ask iOS to keep this app's saved progress.
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}
// Saves a copy of the app so it opens with no connection. Skipped on this Mac,
// where it would hide changes, unless the address ends in ?offline.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.search === '?offline')) {
  const firstVisit = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (firstVisit) return;
    updateReady = true;
    if (document.querySelector('.masthead')) homeScreen();
  });
  navigator.serviceWorker.register('sw.js').then((registration) => {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration.update().catch(() => {});
    });
  }).catch(() => {});
}

// Two thumbs on the controls would otherwise zoom the page.
document.addEventListener('gesturestart', (e) => e.preventDefault());
document.addEventListener('contextmenu', (e) => e.preventDefault());
start();
