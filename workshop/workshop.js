// The puzzle workshop: review converted pictures, pick the good ones, and build
// data/puzzles.json. Runs on this Mac only and is never part of the app.

import { rate, solve } from '../js/engine.js';
import { candidates, loadArt, problems, toPicture } from './convert.js';
import { parseDrawn } from './drawn.js';

export const CATEGORIES = [
  ['household', 'Household'],
  ['vehicles', 'Vehicles'],
  ['travel', 'Travel and places'],
  ['nature', 'Animals and nature'],
  ['food', 'Food and drink'],
  ['play', 'Sports, games and music'],
  ['things', 'Clothes, tech and tools'],
];

const $ = (id) => document.getElementById(id);
const readJson = async (url, fallback) => {
  const r = await fetch(url);
  return r.ok ? r.json() : fallback;
};
const save = async (path, text) => {
  const r = await fetch(`/${path}`, { method: 'POST', headers: { 'X-GridMoth': 'save' }, body: text });
  if (!r.ok) throw new Error(`Couldn't save ${path}: ${r.status}`);
};
const status = (text) => { $('status').textContent = text; };

const index = await readJson('art/index.json');
// picks: puzzle id -> {art, n, name, version}. rejected: art codes to hide.
const decisions = await readJson('decisions.json', { picks: {}, rejected: [] });
const artByCode = new Map(index.art.map((a) => [a.code, a]));
const loaded = new Map();
const converted = new Map();

const art = (code) => {
  if (!loaded.has(code)) loaded.set(code, loadArt(`art/${code}.svg`));
  return loaded.get(code);
};
async function convert(code, n) {
  const key = `${code}:${n}`;
  if (!converted.has(key)) converted.set(key, candidates(await art(code), n));
  return converted.get(key);
}

const niceName = (slug) => {
  const s = slug.replace(/-/g, ' ');
  return s[0].toUpperCase() + s.slice(1);
};
const pickFor = (code) => Object.entries(decisions.picks).find(([, p]) => p.art === code);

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

function card(entry, n, picture, result, version) {
  const el = document.createElement('article');
  const picked = pickFor(entry.code);
  el.className = `card${picked ? ' picked' : ''}${decisions.rejected.includes(entry.code) ? ' rejected' : ''}`;
  const pictures = document.createElement('div');
  pictures.className = 'pictures';
  const [original, color, bw] = [0, 1, 2].map(() => pictures.appendChild(document.createElement('canvas')));
  original.width = original.height = 200;
  const scale = 190 / Math.max(picture.w, picture.h);
  original.getContext('2d').drawImage(picture.canvas, picture.x0, picture.y0, picture.w, picture.h,
    100 - (picture.w * scale) / 2, 100 - (picture.h * scale) / 2, picture.w * scale, picture.h * scale);
  paint(color, n, (i) => (result.squares[i] < 0 ? null : `rgb(${picture.palette[result.squares[i]]})`));

  const option = result.options[version];
  const issues = option ? problems(option, n) : ['not solvable'];
  if (option) paint(bw, n, (i) => ((option.rows[(i / n) | 0] >> (i % n)) & 1 ? '#1f2933' : null));
  const line = document.createElement('p');
  const name = document.createElement('span');
  name.textContent = `${picked ? picked[1].name : niceName(entry.slug)}${option ? ` · ${option.score}` : ''}`;
  const note = document.createElement('small');
  note.textContent = issues.join(', ') || (picked ? `picked at ${picked[1].n}` : '');
  line.append(name, note);

  const menu = document.createElement('menu');
  const button = (label, act) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = act;
    menu.append(b);
  };
  if (result.options.length > 1) {
    button(`Version ${version + 1}/${result.options.length}`, () => {
      el.replaceWith(card(entry, n, picture, result, (version + 1) % result.options.length));
    });
  }
  if (option) button(picked ? 'Unpick' : 'Pick', () => togglePick(entry, n, version));
  button(decisions.rejected.includes(entry.code) ? 'Restore' : 'Reject', () => toggleReject(entry.code));
  el.append(pictures, line, menu);
  return el;
}

const saveDecisions = () => save('workshop/decisions.json', `${JSON.stringify(decisions, null, 1)}\n`);

async function togglePick(entry, n, version) {
  const picked = pickFor(entry.code);
  if (picked) delete decisions.picks[picked[0]];
  else decisions.picks[`${entry.cat}/${entry.slug}`] = { art: entry.code, n, name: niceName(entry.slug), version };
  await saveDecisions();
  await show();
}

async function toggleReject(code) {
  const at = decisions.rejected.indexOf(code);
  if (at >= 0) decisions.rejected.splice(at, 1);
  else decisions.rejected.push(code);
  await saveDecisions();
  await show();
}

async function show() {
  const cat = $('cat').value;
  const n = Number($('size').value);
  const filter = $('show').value;
  const list = index.art.filter((a) => cat === 'all' || a.cat === cat);
  status('Converting…');
  const cards = [];
  for (const entry of list) {
    const picture = await art(entry.code);
    const result = await convert(entry.code, n);
    const picked = pickFor(entry.code);
    const version = picked && picked[1].n === n ? picked[1].version : 0;
    const option = result.options[version];
    const good = option && !problems(option, n).length && !decisions.rejected.includes(entry.code);
    if (filter === 'good' && !good) continue;
    if (filter === 'picked' && !(picked && picked[1].n === n)) continue;
    cards.push(card(entry, n, picture, result, version));
  }
  $('cards').replaceChildren(...cards);
  status(`${cards.length} of ${list.length} pictures`);
  return cards.length;
}

const TIERS = ['easy', 'medium', 'hard'];
// 15, 14 and 14 of the 43 levels. Shorter ladders keep the same proportions.
const tierAt = (i, count) => TIERS[i < count * 0.349 ? 0 : i < count * 0.675 ? 1 : 2];

/** Every picked and drawn puzzle, ranked from easy to hard within its size. */
async function build() {
  const all = [];
  for (const [id, p] of Object.entries(decisions.picks)) {
    const entry = artByCode.get(p.art);
    const picture = await art(p.art);
    const result = await convert(p.art, p.n);
    const option = result.options[p.version];
    if (!option) throw new Error(`${id}: version ${p.version} isn't available`);
    all.push({
      id, cat: entry.cat, n: p.n, name: p.name,
      ...toPicture(picture, result.squares, option.rows, p.n),
      src: `twemoji:${p.art}`,
    });
  }
  for (const [cat] of CATEGORIES) {
    const r = await fetch(`drawn/${cat}.txt`);
    if (r.ok) all.push(...parseDrawn(await r.text(), cat));
  }

  const ids = new Set();
  for (const p of all) {
    if (ids.has(p.id)) throw new Error(`${p.id} appears twice`);
    ids.add(p.id);
    if (!solve(p.fill, p.n).solved) throw new Error(`${p.id} can't be solved by logic`);
    p.score = rate(p.fill, p.n).score;
  }

  const puzzles = [];
  for (const [cat] of CATEGORIES) {
    for (const n of [15, 20]) {
      const ladder = all.filter((p) => p.cat === cat && p.n === n)
        .sort((a, b) => a.score - b.score || a.id.localeCompare(b.id));
      ladder.forEach((p, i) => puzzles.push({ ...p, level: i + 1, tier: tierAt(i, ladder.length) }));
    }
  }
  const order = ['id', 'cat', 'n', 'level', 'tier', 'score', 'name', 'src', 'pal', 'cells', 'fill'];
  const text = `{"categories":${JSON.stringify(CATEGORIES.map(([id, name]) => ({ id, name })))},"puzzles":[\n${
    puzzles.map((p) => JSON.stringify(p, order)).join(',\n')}\n]}\n`;
  await save('data/puzzles.json', text);
  status(`Built ${puzzles.length} puzzles`);
  return puzzles.map(({ id, n, level, tier, score }) => ({ id, n, level, tier, score }));
}

$('cat').append(...CATEGORIES.map(([id, name]) => new Option(name, id)), new Option('All categories', 'all'));
for (const id of ['cat', 'size', 'show']) $(id).onchange = show;
$('build').onclick = () => build().catch((e) => status(e.message));
window.workshop = { index, decisions, saveDecisions, art, convert, problems, show, build };
await show();
