// Run by webkit.swift. See the note there for the format.
//# home
window.q = (s) => document.querySelector(s);
window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
window.must = (ok, what) => { if (!ok) throw new Error(what); };
must(document.querySelectorAll('.category').length === 7, 'seven categories');
return 'seven categories';
//# painting
q('.category').click();
document.querySelectorAll('.choice button')[1].click();
q('.primary').click();
await sleep(300);
window.event = (el, type, id, x = 0, y = 0) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, clientX: x, clientY: y, pointerType: 'touch' }));
window.at = (d) => { const r = q('.pad').getBoundingClientRect(); const [cx, cy, k] = [r.left + r.width / 2, r.top + r.height / 2, r.width / 3]; return { up: [cx, cy - k], down: [cx, cy + k], left: [cx - k, cy], right: [cx + k, cy] }[d]; };
window.tap = (d) => { event(q('.pad'), 'pointerdown', 1, ...at(d)); event(q('.pad'), 'pointerup', 1, ...at(d)); };
window.cursor = () => ['--x', '--y'].map((v) => Number(q('.board').style.getPropertyValue(v)));
const start = cursor();
event(q('.mark.fill'), 'pointerdown', 2);
for (let i = 0; i < 4; i++) tap('left');
await sleep(400);
must(cursor()[0] === start[0] - 4, 'cursor moved four left');
must(q('.bubble').textContent === '5' && !q('.bubble').hidden, 'run counter says 5');
const box = q('.cursor').getBoundingClientRect();
const grid = q('.cells').getBoundingClientRect();
const cell = grid.width / 20;
must(Math.abs((box.left + box.width / 2 - grid.left) / cell - 0.5 - cursor()[0]) < 0.05, 'cursor drawn on its square');
event(q('.mark.fill'), 'pointerup', 2);
return 'run of five, cursor on its square';
//# holding
const before = cursor();
event(q('.pad'), 'pointerdown', 1, ...at('down'));
await sleep(520);
event(q('.pad'), 'pointermove', 1, ...at('right'));
await sleep(30);
event(q('.pad'), 'pointerup', 1, ...at('right'));
const after = cursor();
await sleep(400);
must(after[1] - before[1] >= 3, 'holding repeats');
must(after[0] === before[0] + 1, 'rolling the thumb turns');
must(cursor().join() === after.join(), 'letting go stops');
return `moved ${after[1] - before[1]} down while held, then turned`;
//# clicks
window.filled = () => document.querySelectorAll('.c.f:not(.gone)').length;
const fill = q('.mark.fill');
tap('down');
const had = filled();
event(fill, 'pointerdown', 2);
event(fill, 'pointerup', 2);
fill.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 0 }));
must(filled() === had + 1, 'a tap and its click count once');
await sleep(800);
fill.click();
must(filled() === had, 'a click alone still works, for keyboards and VoiceOver');
const was = cursor();
tap('left');
q('.arm.left').click();
must(cursor()[0] === was[0] - 1, 'a tap on the pad and its click count once');
await sleep(800);
q('.arm.left').click();
must(cursor()[0] === was[0] - 2, 'the pad answers a click alone');
return 'taps count once, plain clicks work';
//# layout
const rect = (s) => q(s).getBoundingClientRect();
const apart = (a, b) => Math.hypot(Math.max(0, b.left - a.right, a.left - b.right), Math.max(0, b.top - a.bottom, a.top - b.bottom));
for (const control of ['.pad', '.mark.fill', '.mark.cross']) {
  must(apart(rect('[aria-label="Undo"]'), rect(control)) > 250, `undo is far from ${control}`);
}
must(q('.bar h1').scrollWidth <= q('.bar h1').clientWidth, 'the title fits');
const mini = q('.mini');
must(rect('.mini').width >= 80, 'the small picture is big enough');
must(rect('.mini').left < 16 && rect('.mini').top < 16, 'the small picture is in the top left corner');
must(rect('.mini').bottom <= rect('.board').top && rect('.mini').right <= rect('.heading').left, 'nothing overlaps the small picture');
const middle = (rect('.pad').top + rect('.pad').bottom) / 2;
if (innerHeight > 700) must(Math.abs(middle - (innerHeight + 124 + rect('.board').height) / 2) < 2, 'the D-pad is where the owner likes it');
const pixels = mini.getContext('2d').getImageData(0, 0, 20, 20).data;
const cells20 = [...document.querySelectorAll('.cells .c')];
must(cells20.every((c, i) => (pixels[i * 4 + 3] > 0) === (c.classList.contains('f') && !c.classList.contains('gone'))), 'the small picture matches the board');
return `small picture ${Math.round(rect('.mini').width)} wide, undo ${Math.round(apart(rect('[aria-label="Undo"]'), rect('.pad')))} from the D-pad`;
//# undo-after-settings
const held = filled();
q('[aria-label="Settings"]').click();
q('[aria-label="Back"]').click();
await sleep(200);
must(filled() === held, 'marks survive a trip to settings');
q('[aria-label="Undo"]').click();
must(filled() !== held, 'undo still works after settings');
q('[aria-label="Redo"]').click();
must(filled() === held, 'redo puts it back');
return 'undo history survives a trip to settings';
//# reload
const marks = filled();
q('.bar button').click();
q('.bar button').click();
must(q('.continue'), 'Continue is offered');
q('.continue').click();
await sleep(200);
must(filled() === marks, 'marks came back');
must(!document.querySelector('.c.in'), 'loaded marks stay still');
return `${marks} marks restored`;
//# every-puzzle
const source = await (await fetch('tests/browser/play.js')).text();
return await new Function(`return (async () => {${source}})()`)();
//# settings
await sleep(300);
must(q('.masthead p').textContent.startsWith('14 of 14') || /^(\d+) of \1 /.test(q('.masthead p').textContent), 'all solved');
q('.masthead button').click();
for (const theme of document.querySelectorAll('.theme')) {
  theme.click();
  must(document.documentElement.dataset.theme === theme.dataset.theme, `theme ${theme.dataset.theme}`);
}
document.querySelectorAll('.theme')[4].click();
await sleep(400);
return 'six themes switch';
//# solved-level
q('.bar button').click();
q('.category').click();
q('.level').click();
await sleep(300);
must(q('.board.reveal') && q('.finish'), 'solved picture opens');
return q('.finish h2').textContent;
