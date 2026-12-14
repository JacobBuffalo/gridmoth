// The on-screen D-pad, the Fill and X buttons, and a keyboard equivalent.

import { CROSS, FILL } from './engine.js';
import { symbol } from './art.js';

const FIRST_REPEAT = 260;
export const SPEEDS = { slow: 115, normal: 75, fast: 50 };
const PAINTING = 1.35; // runs move a little slower, so they're easier to stop
const DIRECTIONS = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] };

/**
 * Keyboards and VoiceOver press a control with a click alone. A finger sends
 * pointer events and then a click, which must not count as a second press.
 */
function onPlainClick(element, act) {
  let touched = -Infinity;
  const note = () => { touched = performance.now(); };
  element.addEventListener('pointerdown', note);
  element.addEventListener('pointerup', note);
  element.addEventListener('click', (e) => { if (performance.now() - touched > 700) act(e); });
}

/**
 * One pad, not four buttons, so a thumb can roll from one direction to the
 * next without lifting. Direction is read from the center of the pad.
 */
export function createPad({ onMove, getSpeed, isPainting }) {
  const pad = document.createElement('div');
  pad.className = 'pad';
  pad.innerHTML = `<span class="hub"></span>${Object.keys(DIRECTIONS)
    .map((d) => `<button class="arm ${d}" data-arm="${d}" aria-label="Move ${d}">${symbol('arrow')}</button>`).join('')}`;

  let pointer = null;
  let direction = null;
  let timer = 0;

  // A move can finish the puzzle and stop the pad, so check before repeating.
  const repeat = () => {
    onMove(...DIRECTIONS[direction], true);
    if (direction) timer = setTimeout(repeat, getSpeed() * (isPainting() ? PAINTING : 1));
  };
  const turn = (next) => {
    if (next === direction) return;
    direction = next;
    clearTimeout(timer);
    pad.dataset.direction = next || '';
    if (!next) return;
    onMove(...DIRECTIONS[next], false);
    if (direction) timer = setTimeout(repeat, FIRST_REPEAT);
  };
  const aim = (e) => {
    const box = pad.getBoundingClientRect();
    const dx = e.clientX - box.left - box.width / 2;
    const dy = e.clientY - box.top - box.height / 2;
    if (Math.hypot(dx, dy) < box.width * 0.12) return null;
    // Near a diagonal, keep going the way we were.
    const lean = direction === 'left' || direction === 'right' ? 1.25 : direction ? 0.8 : 1;
    return Math.abs(dx) * lean > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
  };
  const stop = () => { pointer = null; turn(null); };

  pad.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (pointer !== null) return;
    pointer = e.pointerId;
    capture(pad, e);
    turn(aim(e));
  });
  pad.addEventListener('pointermove', (e) => { if (e.pointerId === pointer) turn(aim(e)); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    pad.addEventListener(type, (e) => { if (e.pointerId === pointer) stop(); });
  }
  onPlainClick(pad, (e) => {
    const arm = e.target.closest('[data-arm]');
    if (arm) onMove(...DIRECTIONS[arm.dataset.arm], false);
  });
  return { element: pad, stop };
}

function capture(element, e) {
  try { element.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
}

export function createMarkButton({ mark, label, name, onPress, onRelease }) {
  const button = document.createElement('button');
  button.className = `mark ${mark === FILL ? 'fill' : 'cross'}`;
  button.textContent = label;
  button.setAttribute('aria-label', name);
  let pointer = null;
  const up = () => {
    if (pointer === null) return;
    pointer = null;
    button.classList.remove('down');
    onRelease();
  };
  button.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (pointer !== null) return;
    pointer = e.pointerId;
    capture(button, e);
    button.classList.add('down');
    onPress(mark);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(type, (e) => { if (e.pointerId === pointer) up(); });
  }
  onPlainClick(button, () => { onPress(mark); onRelease(); });
  return { element: button, stop: up };
}

const KEYS = { ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ArrowLeft: 'left' };
const MARK_KEYS = { f: FILL, ' ': FILL, x: CROSS };

/** Arrow keys move, F or Space fills, X crosses, Z undoes. Returns a cleanup. */
export function attachKeyboard({ onMove, onPress, onRelease, onKey }) {
  const down = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (KEYS[key]) onMove(...DIRECTIONS[KEYS[key]], e.repeat);
    else if (MARK_KEYS[key]) { if (!e.repeat) onPress(MARK_KEYS[key]); }
    else if (!onKey(key, e.shiftKey)) return;
    e.preventDefault();
  };
  const up = (e) => { if (MARK_KEYS[e.key.toLowerCase()]) onRelease(); };
  addEventListener('keydown', down);
  addEventListener('keyup', up);
  return () => {
    removeEventListener('keydown', down);
    removeEventListener('keyup', up);
  };
}
