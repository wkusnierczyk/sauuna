#!/usr/bin/env node
// Writes the font's spec, font/sauuna.json: every character of the 0.1.0 set as strokes, the pen, the metrics and the
// settings, all the generator needs (the format: font/README.md). The shapes are the glyph lab's
// (design/mocks/glyphs.html, opened from disk in headless Chromium, `window.sauunaLab.spec`), in a take's settings.
//
//   node tools/font-spec.mjs            `make spec`: write it, after a change to the shapes or to Take A
//   node tools/font-spec.mjs --check    `make check`: exporting again gives the committed file, byte for byte; its
//                                       numbers are the lab's as the lab gives them elsewhere than in the export
//                                       (`window.sauunaGeometry`), in the take's settings; and the file alone, inked by
//                                       tools/render-spec.mjs, which shares no code with the lab, is what the lab's glyph
//                                       sheet shows, character by character. So a fault in the export cannot vouch for
//                                       itself. Nothing is written
//   --take FILE    another take (default design/takes/take-a.json)
//   --spec FILE    another spec to write or check (default font/sauuna.json)
//
// The export refuses settings that draw with a pen the format does not have: taper, flat terminals, heat waves.
//
// The file is the same on macOS and Linux: numbers are rounded to 6 decimals, from their value at 10, so a difference in
// the last bits of the arithmetic cannot decide which way half a unit goes.
//
// Like tools/check-lab.mjs it needs no network: the lab's Google Fonts stylesheet is answered with an empty one, any
// other request that is not a local file fails the run, and Chromium resolves no host names. Any page error or console
// error fails it too.
//
// Exit status: 0 when the file is written (with --check, when it is right), 1 when it is not, 2 when the tool cannot run.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { inkCoverage, readSpec } from './render-spec.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LAB = resolve(ROOT, 'design/mocks/glyphs.html');
const LICENCE = 'Copyright 2026 Wacław Kuśnierczyk. Font Software under the SIL Open Font License 1.1 with Reserved Font Name "Sauuna": OFL.txt.';
// How far the ink's share of a pixel of the sheet may be from the spec's. Up to 0.32 is the canvas's own (macOS and Linux):
// where two strokes share an edge it lays one half-covered pixel over the other, and it samples a pixel in few rows. An
// edge moved by 0.4 of a pixel, 0.004 of the cap height in the sheet's cells, shows. This is what tells whether the file
// says everything the pen does; its numbers are compared with the lab's as numbers.
const INK_TOLERANCE = 0.4;
// How far a number of the spec, or a point, may be from the lab's, in cap heights: what the rounding to 6 decimals moves.
const ROUNDING = 1e-6;
// Until #34 lands, Take A still has heat waves on its umlauts, which the font will not: plain dots instead.
const UNTIL_34 = { steam: 0 };

let args;
try {
  args = parseArgs({ options: { check: { type: 'boolean' }, take: { type: 'string' }, spec: { type: 'string' } } }).values;
} catch (e) {
  console.error(`font-spec: ${e.message}\nusage: node tools/font-spec.mjs [--check] [--take FILE] [--spec FILE]`);
  process.exit(2);
}
const takeFile = resolve(args.take ?? resolve(ROOT, 'design/takes/take-a.json'));
const specFile = resolve(args.spec ?? resolve(ROOT, 'font/sauuna.json'));
const name = (f) => relative(process.cwd(), f);
const firstLine = (e) => String(e?.message ?? e).split('\n')[0];

let take, committed;
try {
  take = { ...JSON.parse(readFileSync(takeFile, 'utf8')), ...(args.take ? {} : UNTIL_34) };
  if (args.check) committed = readFileSync(specFile, 'utf8');
} catch (e) {
  console.error(`font-spec: ${firstLine(e)}`);
  process.exit(2);
}

// The spec's text: one stroke, dot, parameter or other value to a line.
const round = (v) => Number(Number(v.toFixed(10)).toFixed(6)) + 0; // + 0: no -0
const points = (l, closed) => {
  const out = l.map((p) => p.map(round)).filter(([x, y], i, all) => !i || x !== all[i - 1][0] || y !== all[i - 1][1]);
  while (closed && out.length > 1 && out[0][0] === out.at(-1)[0] && out[0][1] === out.at(-1)[1]) out.pop();
  return out;
};
const list = (rows, pad) => (rows.length ? `[\n${rows.map((r) => `${pad}  ${JSON.stringify(r)}`).join(',\n')}\n${pad}]` : '[]');
const object = (o, pad) => `{\n${Object.entries(o).map(([k, v]) => `${pad}  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n${pad}}`;
const rounded = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? round(v) : v]));
const code = (char) => `U+${char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}`;
const textOf = ({ pen, metrics, glyphs, parameters }) => `{
  "format": 1,
  "licence": ${JSON.stringify(LICENCE)},
  "pen": ${object(rounded(pen), '  ')},
  "metrics": ${object(rounded(metrics), '  ')},
  "glyphs": [
${glyphs.map((g) => `    {
      "char": ${JSON.stringify(g.char)}, "code": "${code(g.char)}", "advance": ${round(g.advance)},
      "open": ${list(g.open.map((l) => points(l, false)), '      ')},
      "closed": ${list(g.closed.map((l) => points(l, true)), '      ')},
      "dots": ${list(g.dots.map((d) => d.map(round)), '      ')}
    }`).join(',\n')}
  ],
  "parameters": ${object(parameters, '  ')}
}
`;

let browser;
try {
  const { chromium } = await import('playwright');
  browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND'] });
} catch (e) {
  console.error(`font-spec: cannot start Playwright's headless Chromium (${firstLine(e)}).`);
  console.error('font-spec: run `make setup` first.');
  process.exit(2);
}

const problems = [];
let text, count = 0, worst = { off: 0 };
try {
  const page = await (await browser.newContext({ colorScheme: 'light' })).newPage();
  await page.route(/^(?!file:)/, (route) => {
    const url = route.request().url();
    if (url.startsWith('https://fonts.googleapis.com/')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    problems.push(`request to the network refused: ${url}`);
    return route.abort('blockedbyclient');
  });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  await page.goto(pathToFileURL(LAB).href, { waitUntil: 'load' });

  // The error is brought back as a value: thrown, it would carry the browser's own words around it.
  const got = await page.evaluate((take) => { try { return { spec: window.sauunaLab.spec(take) }; } catch (e) { return { refused: e.message }; } }, take);
  if (got.refused) problems.push(`${name(takeFile)}: ${got.refused}`);
  else readSpec(text = textOf(got.spec)); // what is written must be the format

  if (args.check) {
    let spec = null;
    try { spec = readSpec(committed); } catch (e) { problems.push(`${name(specFile)} is not a spec: ${firstLine(e)}`); }
    if (text !== undefined && committed !== text) problems.push(`${name(specFile)} is not what the lab exports from ${name(takeFile)}: ${difference(committed, text)}`);
    if (spec) await compare(page, spec);
  }
} catch (e) {
  problems.push(`the run stopped: ${firstLine(e)}`);
} finally {
  await browser.close().catch(() => {});
}

// The first line that differs, and the glyph it is in.
function difference(have, want) {
  const a = have.split('\n'), b = want.split('\n'), i = b.findIndex((l, k) => l !== a[k]);
  if (i < 0) return `it goes on after the last line, ${b.length}`;
  const at = b.slice(0, i + 1).findLast((l) => /^ {6}"char"|^ {2}"/.test(l))?.match(/"char": (".*?"), "code"/)?.[1];
  return `the first difference is on line ${i + 1}${at ? `, in the glyph ${at}` : ''}`;
}

// The spec against the lab in the take's settings: its numbers against window.sauunaGeometry's, which the export does not
// use, and its glyphs, inked by render-spec.mjs into cells like the glyph sheet's, against the sheet.
async function compare(page, spec) {
  const lab = await page.evaluate(async (take) => {
    window.sauunaLab.load(take);
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame); // the lab redraws in the next frame
    const G = window.sauunaGeometry, { cap, base } = G.sheetFrame(), rgb = (css) => css.match(/\d+/g).slice(0, 3).map(Number);
    const ink = rgb(getComputedStyle(document.body).color), { xheight, spacing } = G.metrics();
    const guides = [base, base - cap * xheight, base - cap].map(Math.round);
    // the metrics are where the lab's own letters end, by their ink
    const ends = (ch) => G.strokeInk(ch).d.flat(), top = (ch) => Math.max(...ends(ch));
    const metrics = { capHeight: top('H'), xHeight: top('x'), ascender: top('l'), descender: Math.min(...ends('p')) };
    return { cap, base, spacing, metrics, weight: G.pen().weight, cells: [...document.querySelectorAll('#sheet canvas')].map((cv) => {
      const { width, height } = cv, { data } = cv.getContext('2d').getImageData(0, 0, width, height), cover = [];
      // the ink's share of a pixel: its opacity, or, on a guide line (a row of its own colour, which the ink covers), how
      // far the colour has gone from the line's, read at the row's start, to the ink's
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4, line = (y * width + 4) * 4;
        cover.push(guides.includes(y) && x >= 4 && x < width - 4 ? (data[line] - data[i]) / (data[line] - ink[0]) : data[i + 3] / 255);
      }
      const label = cv.getAttribute('aria-label'), char = label === 'space' ? ' ' : label, { w, d, c, dots } = G.glyph(char);
      return { char, width, height, cover, advance: w + 2 * spacing, open: d, closed: c, dots };
    }) };
  }, take);

  const near = (a, b) => Math.abs(a - b) <= ROUNDING, bad = (what) => problems.push(`${name(specFile)}: ${what}`);
  for (const [k, v] of Object.entries(lab.metrics)) if (!near(spec.metrics[k], v)) bad(`${k} is ${spec.metrics[k]}, the lab's letters end at ${v}`);
  if (!near(spec.pen.weight, lab.weight)) bad(`the pen's weight is ${spec.pen.weight}, the lab's ${lab.weight}`);
  for (const [k, v] of Object.entries(take)) if (spec.parameters[k] !== v) bad(`the parameter ${k} is ${spec.parameters[k]}, the take's ${v}`);
  const have = spec.glyphs.map((g) => g.char).join(''), want = lab.cells.map((c) => c.char).join('');
  if (have !== want) return bad(`it holds the characters "${have}", the glyph sheet "${want}"`);

  spec.glyphs.forEach((g, n) => {
    const cell = lab.cells[n];
    if (!near(g.advance, cell.advance)) bad(`"${g.char}" has the advance ${g.advance}, the lab's is ${cell.advance}`);
    // every point of a stroke, or dot, is one of the lab's, and the other way round (a point the lab repeats is there once)
    const at = ([x, y, ...r]) => [x + lab.spacing, y, ...r], within = (p, l) => l.some((q) => Math.hypot(...p.map((v, i) => v - q[i])) <= ROUNDING);
    const same = (a, b) => a.every((p) => within(p, b)) && b.every((p) => within(p, a));
    for (const kind of ['open', 'closed', 'dots']) {
      const [mine, theirs] = kind === 'dots' ? [[g.dots], [cell.dots]] : [g[kind], cell[kind]];
      if (mine.length !== theirs.length || !mine.every((l, i) => same(l, theirs[i].map(at)))) bad(`"${g.char}" has other points than the lab's in "${kind}"`);
    }
    // both from one origin: the sheet centres the lab's advance in the cell, whatever the spec says it is
    const { width, height, cover } = cell, scale = lab.cap, x0 = (width - cell.advance * scale) / 2;
    const mine = inkCoverage(g, spec.pen, { width, height, scale, x0, y0: lab.base });
    count++;
    if (g.char === ' ') { // the sheet shows a bracket for its width, not ink
      if (mine.some((c) => c > 0)) bad('the space has ink');
      return;
    }
    let off = 0, where = 0, differ = 0;
    mine.forEach((c, i) => { const d = Math.abs(c - cover[i]); if (d > INK_TOLERANCE) differ++; if (d > off) [off, where] = [d, i]; });
    if (off > worst.off) worst = { off, char: g.char };
    if (differ) {
      const x = (where % width + 0.5 - x0) / scale, y = (lab.base - Math.floor(where / width) - 0.5) / scale;
      problems.push(`"${g.char}" from the spec alone is not what the glyph sheet shows: ${differ} pixels differ, most (${off.toFixed(2)} of a pixel) near [${x.toFixed(2)}, ${y.toFixed(2)}]`);
    }
  });
}

if (problems.length) {
  for (const p of problems) console.error(`font-spec: FAIL ${p}`);
  if (args.check) console.error('font-spec: if the shapes are meant to change, run `make spec` and commit what it writes');
  process.exit(1);
}
if (args.check) {
  console.log(`font-spec: exporting again gives ${name(specFile)}, byte for byte`);
  console.log("font-spec: its metrics, pen, settings, advances and points are the lab's own, to 1e-6 of the cap height");
  console.log(`font-spec: ${count} characters inked from it alone match the lab's glyph sheet (no pixel off by more than ${worst.off.toFixed(3)} of its area, "${worst.char}")`);
} else {
  writeFileSync(specFile, text);
  console.log(`font-spec: wrote ${name(specFile)} (${Buffer.byteLength(text)} bytes)`);
}
console.log('font-spec: OK');
