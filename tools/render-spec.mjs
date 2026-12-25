// Reads the font's spec (font/sauuna.json) and inks its glyphs, from the format's description in font/README.md and
// nothing else: no code of the glyph lab's, no browser, no canvas. tools/font-spec.mjs compares what it draws with the
// lab's glyph sheet, which shows that the file is complete.

const fail = (what) => { throw new Error(what); };
// An object with exactly these keys: one more would be something this reader does not draw.
const keys = (o, names, where) => {
  if (o === null || typeof o !== 'object' || Array.isArray(o)) fail(`${where} is not an object`);
  for (const k of names) if (!(k in o)) fail(`${where} lacks "${k}"`);
  for (const k of Object.keys(o)) if (!names.includes(k)) fail(`${where} has "${k}", which the format does not know`);
};
const number = (v, where) => { if (!Number.isFinite(v)) fail(`${where} is not a number`); };
const lists = (v, least, size, where) => {
  if (!Array.isArray(v) || v.length < least) fail(`${where} is not a list of at least ${least}`);
  for (const p of v) {
    if (!Array.isArray(p) || p.length !== size) fail(`${where} holds something else than ${size} numbers`);
    for (const n of p) number(n, where);
  }
};

/** The spec from its text; throws where it is not what the format says. */
export function readSpec(text) {
  const s = JSON.parse(text);
  keys(s, ['format', 'licence', 'pen', 'metrics', 'glyphs', 'parameters'], 'the spec');
  if (s.format !== 1) fail(`the spec's format is ${s.format}, not 1`);
  keys(s.pen, ['weight', 'cap', 'join'], 'the pen');
  number(s.pen.weight, "the pen's weight");
  if (s.pen.weight <= 0) fail("the pen's weight is not above 0");
  if (s.pen.cap !== 'round' || s.pen.join !== 'round') fail(`the pen's cap and join are ${s.pen.cap} and ${s.pen.join}, not round`);
  keys(s.metrics, ['capHeight', 'xHeight', 'ascender', 'descender'], 'the metrics');
  for (const [k, v] of Object.entries(s.metrics)) number(v, `the metrics' ${k}`);
  const { capHeight, xHeight, ascender, descender } = s.metrics;
  if (capHeight !== 1) fail('the cap height is not 1');
  if (!(descender < 0 && 0 < xHeight && xHeight <= capHeight && capHeight <= ascender)) {
    fail(`the metrics are out of order: descender ${descender}, baseline 0, x-height ${xHeight}, cap height ${capHeight}, ascender ${ascender}`);
  }
  if (!Array.isArray(s.glyphs)) fail('the glyphs are not a list');
  const seen = new Set();
  for (const g of s.glyphs) {
    const name = `the glyph "${g?.char}"`;
    keys(g, ['char', 'code', 'advance', 'open', 'closed', 'dots'], name);
    if (!/^U\+[0-9A-F]{4,6}$/.test(g.code) || String.fromCodePoint(parseInt(g.code.slice(2), 16)) !== g.char) fail(`${name} has the code ${g.code}`);
    if (seen.has(g.code)) fail(`${name} is there twice`);
    seen.add(g.code);
    number(g.advance, `${name}'s advance`);
    if (g.advance <= 0) fail(`${name}'s advance is not above 0`);
    for (const [kind, least] of [['open', 2], ['closed', 3]]) {
      if (!Array.isArray(g[kind])) fail(`${name}'s "${kind}" is not a list`);
      for (const l of g[kind]) {
        lists(l, least, 2, `${name}, a stroke of "${kind}"`);
        const next = kind === 'closed' ? [...l.slice(1), l[0]] : l.slice(1);
        if (next.some(([x, y], i) => x === l[i][0] && y === l[i][1])) fail(`${name} repeats a point in "${kind}"`);
      }
    }
    lists(g.dots, 0, 3, `${name}'s dots`);
    if (g.dots.some(([, , r]) => r <= 0)) fail(`${name} has a dot whose radius is not above 0`);
  }
  return s;
}

/** How much of each pixel a glyph's ink covers, 0 to 1, row by row from the top: in a picture `width` by `height`
 *  pixels, `scale` pixels to the cap height, the glyph's origin at (x0, y0) from the picture's top left corner. */
export function inkCoverage(glyph, pen, { width, height, scale, x0, y0 }) {
  const X = (x) => x0 + x * scale, Y = (y) => y0 - y * scale;
  // every shape of ink: a segment (a point, for a dot) and the reach of ink around it
  const shapes = glyph.dots.map(([x, y, r]) => [X(x), Y(y), 0, 0, r * scale]);
  const segment = ([ax, ay], [bx, by]) => shapes.push([X(ax), Y(ay), X(bx) - X(ax), Y(by) - Y(ay), pen.weight / 2 * scale]);
  for (const l of glyph.open) for (let i = 1; i < l.length; i++) segment(l[i - 1], l[i]);
  for (const l of glyph.closed) l.forEach((p, i) => segment(p, l[(i + 1) % l.length]));
  // how far a point lies outside a shape's ink (below 0: inside)
  const outside = ([ax, ay, dx, dy, r], x, y) => {
    const n = dx * dx + dy * dy, t = n ? Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / n)) : 0;
    const ex = x - ax - t * dx, ey = y - ay - t * dy;
    return Math.sqrt(ex * ex + ey * ey) - r;
  };
  const N = 8, HALF = Math.SQRT1_2, out = new Float64Array(width * height);
  for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) {
    const near = [];
    let full = false;
    for (const s of shapes) {
      const d = outside(s, i + 0.5, j + 0.5);
      if (d <= -HALF) { full = true; break; }
      if (d < HALF) near.push(s);
    }
    // an edge crosses the pixel: count its N × N sample points in the ink
    let hits = 0;
    if (!full && near.length) for (let k = 0; k < N * N; k++) {
      const x = i + ((k % N) + 0.5) / N, y = j + (Math.floor(k / N) + 0.5) / N;
      if (near.some((s) => outside(s, x, y) <= 0)) hits++;
    }
    out[j * width + i] = full ? 1 : hits / (N * N);
  }
  return out;
}
