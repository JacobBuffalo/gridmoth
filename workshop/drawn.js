// Reads hand-drawn puzzles from a text file. The format:
//
//   # a comment
//   == toaster | 15 | Toaster
//   c #8f563b fill      a color; "fill" means its squares are filled in
//   b #e8be84
//   --
//   ..ccccccccccc..     one character per square, "." for background
//   ...

export function parseDrawn(text, cat) {
  const puzzles = [];
  for (const block of text.split(/^== /m).slice(1)) {
    const lines = block.split('\n').map((l) => l.trimEnd()).filter((l) => l && !l.startsWith('# '));
    const [slug, size, name] = lines[0].split('|').map((s) => s.trim());
    const where = `${cat}/${slug}`;
    const n = Number(size);
    const split = lines.indexOf('--');
    if (split < 0) throw new Error(`${where}: no "--" line before the picture`);

    const pal = [];
    const letters = [];
    const filled = new Set();
    for (const l of lines.slice(1, split)) {
      const m = l.match(/^(\S) (#[0-9a-f]{6})( fill)?$/i);
      if (!m) throw new Error(`${where}: can't read color "${l}"`);
      if (m[3]) filled.add(m[1]);
      letters.push(m[1]);
      pal.push(m[2].toLowerCase());
    }
    const rows = lines.slice(split + 1);
    if (rows.length !== n) throw new Error(`${where}: ${rows.length} rows, expected ${n}`);
    let cells = '';
    const fill = rows.map((r, y) => {
      if (r.length !== n) throw new Error(`${where}: row ${y + 1} has ${r.length} squares, expected ${n}`);
      let mask = 0;
      [...r].forEach((ch, x) => {
        if (ch !== '.' && !letters.includes(ch)) throw new Error(`${where}: unknown color "${ch}" in row ${y + 1}`);
        cells += ch === '.' ? '.' : String.fromCharCode(97 + letters.indexOf(ch));
        if (filled.has(ch)) mask |= 1 << x;
      });
      return mask;
    });
    puzzles.push({ id: where, cat, n, name, pal, cells, fill, src: 'drawn' });
  }
  return puzzles;
}
