// Plays puzzles from the home screen using only the D-pad and Fill, the way two
// thumbs would. By default it plays the first, middle and last level of every
// ladder. Set window.playAll to play every puzzle. Used by the WebKit and
// offline checks.
localStorage.clear();
const q = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { puzzles, categories } = await (await fetch('data/puzzles.json')).json();
let solved = 0;
let presses = 0;

const event = (el, type, id, x = 0, y = 0) => el.dispatchEvent(new PointerEvent(type, {
  bubbles: true, cancelable: true, pointerId: id, clientX: x, clientY: y, pointerType: 'touch',
}));
const tap = (direction) => {
  const pad = q('.pad');
  const r = pad.getBoundingClientRect();
  const [cx, cy, k] = [r.left + r.width / 2, r.top + r.height / 2, r.width / 3];
  const [x, y] = { up: [cx, cy - k], down: [cx, cy + k], left: [cx - k, cy], right: [cx + k, cy] }[direction];
  event(pad, 'pointerdown', 1, x, y);
  event(pad, 'pointerup', 1, x, y);
  presses++;
};

async function play(p) {
  const board = q('.board');
  const fill = q('.mark.fill');
  const cells = [...document.querySelectorAll('.cells .c')];
  const { n } = p;
  const on = (x, y) => x < n && (p.fill[y] >> x) & 1 && !cells[y * n + x].classList.contains('f');
  const go = (x, y) => {
    for (let guard = 0; guard < 60; guard++) {
      const cx = Number(board.style.getPropertyValue('--x'));
      const cy = Number(board.style.getPropertyValue('--y'));
      if (cx !== x) tap((x - cx + n) % n <= n / 2 ? 'right' : 'left');
      else if (cy !== y) tap((y - cy + n) % n <= n / 2 ? 'down' : 'up');
      else return;
    }
    throw new Error(`${p.id}: couldn't reach ${x},${y}`);
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (!on(x, y)) continue;
      go(x, y);
      event(fill, 'pointerdown', 2);
      while (on(x + 1, y)) { tap('right'); x++; }
      event(fill, 'pointerup', 2);
    }
  }
  await sleep(10);
  if (!board.classList.contains('reveal')) throw new Error(`${p.id} did not finish`);
  if (q('.finish h2').textContent !== p.name) throw new Error(`${p.id} showed the wrong name`);
  solved++;
}

const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith(text));
const home = () => { for (let i = 0; i < 4 && !q('.masthead'); i++) q('.bar button').click(); };
home();
for (const [c, category] of categories.entries()) {
  document.querySelectorAll('.category')[c].click();
  for (const [s, size] of [15, 20].entries()) {
    const ladder = puzzles.filter((p) => p.cat === category.id && p.n === size);
    const levels = window.playAll ? ladder
      : [...new Set([ladder[0], ladder[ladder.length >> 1], ladder[ladder.length - 1]])];
    document.querySelectorAll('.choice button')[s].click();
    if (document.querySelectorAll('.level').length !== ladder.length) throw new Error(`${category.id} ${size}: wrong number of levels`);
    for (const p of levels) {
      document.querySelectorAll('.level')[p.level - 1].click();
      await play(p);
      button('Back to levels').click();
      if (!q(`.level[aria-label$=": ${CSS.escape(p.name)}"]`)) throw new Error(`${p.id} isn't shown as solved`);
    }
  }
  home();
}
await sleep(400); // long enough for a stray D-pad timer to show itself
if (!q('.masthead p').textContent.startsWith(`${solved} of ${puzzles.length} `)) throw new Error('the home screen count is wrong');
return `solved ${solved} of ${puzzles.length} puzzles in ${presses} D-pad presses`;
