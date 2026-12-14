// Small pictures the app draws itself: the moth, the category pictures and the
// button symbols. Pixel pictures are text, one character per square.

const grid = (text) => text.trim().split('\n').map((r) => r.trim());

// w wing, o wing spot, b body, a antenna
export const MOTH = grid(`
  ...a.......a...
  ....a.....a....
  .....a...a.....
  www...bbb...www
  wwwww.bbb.wwwww
  wwwwwwbbbwwwwww
  wwwoowbbbwoowww
  .wwoowbbbwooww.
  .wwwwwbbbwwwww.
  ..wwwwbbbwwww..
  ...wwwbbbwww...
  ..wwwwbbbwwww..
  ..wwow.b.woww..
  ..www..b..www..
  ...w.......w...`);
const MOTH_COLORS = { w: 'var(--ink)', a: 'var(--ink)', b: 'var(--cross)', o: 'var(--accent)' };

const CATEGORY = {
  household: `
    ..........
    .#######..
    .#######..
    .########.
    .#######.#
    .#######.#
    .########.
    .#######..
    ..#####...
    ##########`,
  vehicles: `
    ..........
    ...#####..
    ..#.#..#..
    .##.#..##.
    ##########
    ##########
    ##########
    .##....##.
    .##....##.
    ..........`,
  travel: `
    ..........
    ...####...
    ...#..#...
    ##########
    #.######.#
    #.######.#
    #.######.#
    #.######.#
    ##########
    ..........`,
  nature: `
    ..........
    ..##..##..
    ..##..##..
    ##..##..##
    ##.####.##
    ..######..
    .########.
    .########.
    .###..###.
    ..........`,
  food: `
    .....##...
    ....#.....
    ..##.###..
    .########.
    .########.
    .########.
    .########.
    ..######..
    ..######..
    ...#..#...`,
  play: `
    .########.
    ##########
    #.######.#
    #.######.#
    .########.
    ...####...
    ....##....
    ....##....
    ..######..
    ..######..`,
  things: `
    ..#....#..
    .###..###.
    ##########
    ##########
    #.######.#
    ..######..
    ..######..
    ..######..
    ..######..
    ..######..`,
};

function pixelSvg(rows, colorOf) {
  const w = rows[0].length;
  const paths = new Map();
  rows.forEach((r, y) => [...r].forEach((ch, x) => {
    const color = colorOf(ch);
    if (color) paths.set(color, `${paths.get(color) || ''}M${x} ${y}h1v1h-1z`);
  }));
  const shapes = [...paths].map(([color, d]) => `<path fill="${color}" d="${d}"/>`).join('');
  return `<svg class="pixels" viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${shapes}</svg>`;
}

export const moth = () => pixelSvg(MOTH, (c) => MOTH_COLORS[c]);
export const categoryPicture = (id) => pixelSvg(grid(CATEGORY[id]), (c) => (c === '#' ? 'currentColor' : null));

const SYMBOLS = {
  back: '<path d="M14.5 5 7.5 12l7 7"/>',
  settings: '<path d="M4 7.5h8m6 0h2M4 16.5h2m6 0h8"/><circle cx="15" cy="7.5" r="2.6"/><circle cx="9" cy="16.5" r="2.6"/>',
  undo: '<path d="M8 5 3.5 9.5 8 14"/><path d="M4 9.5h10a5.5 5.5 0 0 1 0 11H9"/>',
  redo: '<path d="m16 5 4.5 4.5L16 14"/><path d="M20 9.5H10a5.5 5.5 0 0 0 0 11h5"/>',
  hint: '<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6.2 6.2 0 0 0-3.7 11.2c.8.6 1.2 1.2 1.2 1.8h5c0-.6.4-1.2 1.2-1.8A6.2 6.2 0 0 0 12 3z"/>',
  check: '<path d="m5 12.5 4.8 4.8L19.5 7"/>',
  arrow: '<path class="solid" d="M12 8.5 17 15H7z"/>',
  next: '<path d="m9.5 5 7 7-7 7"/>',
};

export const symbol = (name) => `<svg class="symbol" viewBox="0 0 24 24" aria-hidden="true">${SYMBOLS[name]}</svg>`;

/** Draws one square per pixel. CSS scales it up without blurring. */
export function pixelCanvas(n, colorOf, label) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  canvas.className = 'pixels';
  if (label) {
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', label);
  } else canvas.setAttribute('aria-hidden', 'true');
  const g = canvas.getContext('2d');
  for (let i = 0; i < n * n; i++) {
    const color = colorOf(i);
    if (!color) continue;
    g.fillStyle = color;
    g.fillRect(i % n, (i / n) | 0, 1, 1);
  }
  return canvas;
}

export const colorAt = (puzzle, i) => {
  const c = puzzle.cells[i];
  return c === '.' ? null : puzzle.pal[c.charCodeAt(0) - 97];
};
