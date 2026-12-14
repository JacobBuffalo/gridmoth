// Plays every puzzle from the home screen using only the D-pad and Fill, the
// way two thumbs would. Used by the WebKit and offline checks.
localStorage.clear();
const q = (s) => document.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { puzzles, categories } = await (await fetch('data/puzzles.json')).json();
const solved = [];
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
  await sleep(30);
  if (!board.classList.contains('reveal')) throw new Error(`${p.id} did not finish`);
  if (q('.finish h2').textContent !== p.name) throw new Error(`${p.id} showed the wrong name`);
  solved.push(p.id);
}

const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith(text));
for (let i = 0; i < 4 && !q('.masthead'); i++) q('.bar button').click();
q('.category').click();
q('.choice button').click();
button('Play level').click();
for (;;) {
  await sleep(20);
  const cat = categories.find((c) => c.name === q('.bar h1').firstChild.textContent).id;
  const [, size, level] = q('.bar h1 small').textContent.match(/(\d+)×\d+ level (\d+)/).map(Number);
  await play(puzzles.find((p) => p.cat === cat && p.n === size && p.level === level));
  if (!button('Next puzzle')) break;
  button('Next puzzle').click();
}
if (solved.length !== puzzles.length) throw new Error(`solved ${solved.length} of ${puzzles.length}`);
await sleep(400); // long enough for a stray D-pad timer to show itself
button('Back to levels').click();
q('.bar button').click();
return `solved all ${solved.length} puzzles in ${presses} D-pad presses`;
