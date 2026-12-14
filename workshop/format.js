// Puzzles as text, one file per category in workshop/puzzles/. The format:
//
//   # a comment
//   == toaster | 15 | Toaster | drawn
//   c #8f563b fill      a color; "fill" means all its squares are filled in
//   b #e8be84
//   --
//   ..ccccccccccc..     one character per square, "." for background
//   ...
//
// A capital letter also means filled, whatever its color says. Pictures made
// from Twemoji use capitals, because touch-ups can change single squares.

const LETTERS = 'abcdefghijklmnopqrstuvwxyz';

/** Reads a category file into puzzle records. Throws on anything malformed. */
export function parse(text, cat) {
  return text.split(/^== /m).slice(1).map((block) => {
    const lines = block.split('\n').map((l) => l.trimEnd()).filter((l) => l && !l.startsWith('# '));
    const [slug, size, name, src = 'drawn'] = lines[0].split('|').map((s) => s.trim());
    const id = `${cat}/${slug}`;
    const fail = (why) => { throw new Error(`${id}: ${why}`); };
    const n = Number(size);
    const split = lines.indexOf('--');
    if (split < 0) fail('no "--" line before the picture');

    const colors = new Map();
    for (const l of lines.slice(1, split)) {
      const m = l.match(/^([a-z]) (#[0-9a-f]{6})( fill)?$/i);
      if (!m) fail(`can't read color "${l}"`);
      colors.set(m[1].toLowerCase(), { hex: m[2].toLowerCase(), fill: Boolean(m[3]) });
    }
    const rows = lines.slice(split + 1);
    if (rows.length !== n) fail(`${rows.length} rows, expected ${n}`);

    const used = [];
    let cells = '';
    const fill = rows.map((row, y) => {
      if (row.length !== n) fail(`row ${y + 1} has ${row.length} squares, expected ${n}`);
      let mask = 0;
      [...row].forEach((ch, x) => {
        if (ch === '.') { cells += '.'; return; }
        const key = ch.toLowerCase();
        const color = colors.get(key);
        if (!color) fail(`unknown color "${ch}" in row ${y + 1}`);
        if (!used.includes(key)) used.push(key);
        cells += LETTERS[used.indexOf(key)];
        if (color.fill || ch !== key) mask |= 1 << x;
      });
      return mask;
    });
    return { id, cat, n, name, src, pal: used.map((k) => colors.get(k).hex), cells, fill };
  });
}

/** Writes one puzzle record as text, using capitals for filled squares. */
export function print(p) {
  const rows = p.fill.map((mask, y) => [...p.cells.slice(y * p.n, (y + 1) * p.n)]
    .map((c, x) => ((mask >> x) & 1 ? c.toUpperCase() : c)).join(''));
  return [
    `== ${p.id.split('/')[1]} | ${p.n} | ${p.name} | ${p.src}`,
    ...p.pal.map((hex, i) => `${LETTERS[i]} ${hex}`),
    '--',
    ...rows,
  ].join('\n');
}
