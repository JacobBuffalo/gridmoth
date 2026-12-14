// The puzzle workshop: see how each source picture converts, and copy the good
// ones as text into workshop/puzzles/. Runs on this Mac only.

import { candidates, loadArt, problems, toPicture } from './convert.js';
import { CATEGORIES } from './assemble.js';
import { parse, print } from './format.js';

const $ = (id) => document.getElementById(id);
const status = (text) => { $('status').textContent = text; };

const index = await (await fetch('art/index.json')).json();
const used = new Map(); // source picture -> the puzzle made from it
for (const [cat] of CATEGORIES) {
  for (const p of parse(await (await fetch(`puzzles/${cat}.txt`)).text(), cat)) used.set(p.src, p);
}

const loaded = new Map();
const converted = new Map();
const art = (code) => {
  if (!loaded.has(code)) loaded.set(code, loadArt(`art/${code}.svg`));
  return loaded.get(code);
};
async function convert(code, n) {
  const key = `${code}:${n}`;
  if (!converted.has(key)) converted.set(key, candidates(await art(code), n, 8));
  return converted.get(key);
}

const niceName = (slug) => {
  const s = slug.replace(/-/g, ' ');
  return s[0].toUpperCase() + s.slice(1);
};
const record = (entry, n, picture, result, option) => ({
  id: `${entry.cat}/${entry.slug}`, cat: entry.cat, n, name: niceName(entry.slug), src: `twemoji:${entry.code}`,
  ...toPicture(picture, result.squares, option.rows, n),
});

function paint(canvas, n, color) {
  canvas.width = canvas.height = n * 10;
  const g = canvas.getContext('2d');
  for (let i = 0; i < n * n; i++) {
    const c = color(i);
    if (!c) continue;
    g.fillStyle = c;
    g.fillRect((i % n) * 10, ((i / n) | 0) * 10, 10, 10);
  }
}

function card(entry, n, picture, result, version = 0) {
  const el = document.createElement('article');
  const puzzle = used.get(`twemoji:${entry.code}`);
  el.className = `card${puzzle ? ' used' : ''}`;
  const pictures = document.createElement('div');
  pictures.className = 'pictures';
  const [original, color, bw] = [0, 1, 2].map(() => pictures.appendChild(document.createElement('canvas')));
  original.width = original.height = 200;
  const scale = 190 / Math.max(picture.w, picture.h);
  original.getContext('2d').drawImage(picture.canvas, picture.x0, picture.y0, picture.w, picture.h,
    100 - (picture.w * scale) / 2, 100 - (picture.h * scale) / 2, picture.w * scale, picture.h * scale);
  paint(color, n, (i) => (result.squares[i] < 0 ? null : `rgb(${picture.palette[result.squares[i]]})`));

  const option = result.options[version];
  if (option) paint(bw, n, (i) => ((option.rows[(i / n) | 0] >> (i % n)) & 1 ? '#1f2933' : null));
  const line = document.createElement('p');
  const name = document.createElement('span');
  name.textContent = `${niceName(entry.slug)}${option ? ` · ${option.score}` : ''}`;
  const note = document.createElement('small');
  note.textContent = puzzle ? `used: ${puzzle.name}, ${puzzle.n}×${puzzle.n}`
    : option ? problems(option, n).join(', ') : 'not solvable';
  line.append(name, note);

  const menu = document.createElement('menu');
  const button = (label, act) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = act;
    menu.append(b);
    return b;
  };
  if (result.options.length > 1) {
    button(`Version ${version + 1}/${result.options.length}`, () => {
      el.replaceWith(card(entry, n, picture, result, (version + 1) % result.options.length));
    });
  }
  if (option) {
    const copy = button('Copy as text', async () => {
      await navigator.clipboard.writeText(`${print(record(entry, n, picture, result, option))}\n`);
      copy.textContent = 'Copied';
    });
  }
  el.append(pictures, line, menu);
  return el;
}

async function show() {
  const cat = $('cat').value;
  const n = Number($('size').value);
  const filter = $('show').value;
  const list = index.art.filter((a) => cat === 'all' || a.cat === cat);
  status('Converting…');
  const cards = [];
  for (const entry of list) {
    const result = await convert(entry.code, n);
    const option = result.options[0];
    const puzzle = used.get(`twemoji:${entry.code}`);
    if (filter === 'good' && (puzzle || !option || problems(option, n).length)) continue;
    if (filter === 'used' && !(puzzle && puzzle.n === n)) continue;
    cards.push(card(entry, n, await art(entry.code), result));
  }
  $('cards').replaceChildren(...cards);
  status(`${cards.length} of ${list.length} pictures`);
}

/** Saves every conversion at both sizes to workshop/candidates.json. */
async function exportAll() {
  const out = [];
  for (const entry of index.art) {
    for (const n of [15, 20]) {
      const picture = await art(entry.code);
      const result = await convert(entry.code, n);
      out.push({
        code: entry.code, slug: entry.slug, cat: entry.cat, sub: entry.sub, n,
        pal: picture.palette, squares: result.squares,
        options: result.options.map((o) => ({
          ...toPicture(picture, result.squares, o.rows, n), flips: o.flipped.length, score: o.score, problems: problems(o, n),
        })),
      });
    }
    if (out.length % 80 === 0) await new Promise((r) => { setTimeout(r); });
  }
  const r = await fetch('/workshop/candidates.json', { method: 'POST', headers: { 'X-GridMoth': 'save' }, body: JSON.stringify(out) });
  if (!r.ok) throw new Error(`Couldn't save: ${r.status}`);
  return out.length;
}

$('cat').append(...CATEGORIES.map(([id, name]) => new Option(name, id)), new Option('All categories', 'all'));
for (const id of ['cat', 'size', 'show']) $(id).onchange = show;
$('export').onclick = async () => status(`Saved ${await exportAll()} conversions`);
window.workshop = { index, art, convert, exportAll };
await show();
