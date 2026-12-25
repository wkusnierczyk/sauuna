#!/usr/bin/env node
// Writes the font's spec, font/sauuna.json: every character of the 0.1.0 set as strokes, the pen, the metrics and the
// settings, all the generator needs (the format: font/README.md). The shapes are the glyph lab's
// (design/mocks/glyphs.html, opened from disk in headless Chromium, `window.sauunaLab.spec`), in a take's settings.
//
//   node tools/font-spec.mjs            `make spec`: write it, after a change to the shapes or to Take A
//   node tools/font-spec.mjs --check    `make check`: exporting again gives the committed file, byte for byte; its
//                                       numbers are the lab's as the lab gives them elsewhere than in the export
//                                       (`window.sauunaGeometry`), in the take's settings; and the file alone, inked by
//                                       tools/render-spec.mjs, which shares no code with the lab, is what the lab draws,
//                                       character by character. So a fault in the export cannot vouch for itself.
//                                       Nothing is written, but a picture of each character that differs, in
//                                       build/differences/spec/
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

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { inkCoverage, readSpec } from './render-spec.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LAB = resolve(ROOT, 'design/mocks/glyphs.html');
const LICENCE = 'Copyright 2026 Wacław Kuśnierczyk. Font Software under the SIL Open Font License 1.1 with Reserved Font Name "Sauuna": OFL.txt.';
// The two drawings the check compares: their pixels to the cap height, and how many times finer the lab's is drawn before
// it is averaged down, so that what the canvas does at its edges (it lays one half-covered pixel over another where two
// strokes meet, and samples a pixel in few rows) hardly counts.
const SCALE = 100, FINER = 8;
// Where the check puts a picture of every character whose two drawings differ.
const DIFFERENCES = resolve(ROOT, 'build/differences/spec');
// How far the ink's share of a pixel may be from the spec's. What is left between two right drawings is under 0.1, in Take
// A and in 40 variants of it (weight, width, squareness, waist and more); an edge 0.002 of the cap height off adds 0.2.
const INK_TOLERANCE = 0.15;
// What font/README.md says of the curves' points: between two segments shorter than SHORT a stroke turns by less than
// CURVE_TURN degrees, or it is a corner, of more than CORNER_TURN.
const SHORT = 0.1, CURVE_TURN = 8, CORNER_TURN = 45;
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
  const json = readFileSync(takeFile, 'utf8');
  try { take = JSON.parse(json); } catch (e) { throw new Error(`${name(takeFile)} is not JSON: ${firstLine(e)}`); }
  if (take === null || typeof take !== 'object' || Array.isArray(take)) throw new Error(`${name(takeFile)} is not a take: it holds no settings`);
  if (!args.take) take = { ...take, ...UNTIL_34 };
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
let text, stale = false, count = 0, worst = { off: 0 };
const pictures = []; // [file, PNG]
if (args.check) rmSync(DIFFERENCES, { recursive: true, force: true });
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
    stale = text !== undefined && committed !== text;
    if (stale) problems.push(`${name(specFile)} is not what the lab exports from ${name(takeFile)}: ${difference(committed, text)}`);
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

// A stroke's points against the lab's `theirs`, one after the other: every point of either is the other's, in the same
// order. The lab may give a point twice running, or a closed stroke's first point again at its end; the spec does not.
function sameStroke(mine, theirs, closed) {
  const near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) <= ROUNDING, all = closed ? [...mine, mine[0]] : mine;
  if (!theirs.length || !near(all[0], theirs[0])) return false;
  let i = 0;
  for (const p of theirs) {
    if (i + 1 < all.length && near(all[i + 1], p)) i++;
    else if (!near(all[i], p)) return false;
  }
  return i >= mine.length - 1;
}

// The points of a stroke where it turns by more than a curve does, and is no corner: [the turn in degrees, the point].
function coarse(l, closed) {
  return l.flatMap((p, i) => {
    if (!closed && (i === 0 || i === l.length - 1)) return [];
    const a = l.at(i - 1), b = l[(i + 1) % l.length], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]];
    const turn = Math.abs(Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1])) * 180 / Math.PI;
    return Math.hypot(...u) < SHORT && Math.hypot(...v) < SHORT && turn >= CURVE_TURN && turn <= CORNER_TURN ? [[turn, p]] : [];
  });
}

// The spec against the lab in the take's settings: its numbers against window.sauunaGeometry's, which the export does not
// use, and its glyphs, inked by render-spec.mjs, against the lab's drawing of them.
async function compare(page, spec) {
  const lab = await page.evaluate(async ({ take, SCALE, FINER }) => {
    window.sauunaLab.load(take);
    const G = window.sauunaGeometry, { spacing } = G.metrics();
    // the metrics are where the lab's own letters end, by their ink
    const ends = (ch) => G.strokeInk(ch).d.flat(), top = (ch) => Math.max(...ends(ch));
    const metrics = { capHeight: top('H'), xHeight: top('x'), ascender: top('l'), descender: Math.min(...ends('p')) };
    const chars = [...document.querySelectorAll('#sheet canvas')].map((cv) => cv.getAttribute('aria-label')).map((c) => (c === 'space' ? ' ' : c));
    const pens = window.sauunaLab.shapes(take, chars).map((g) => g.pen); // what the lab's strokeG draws, stroke by stroke
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    return { spacing, metrics, weight: G.pen().weight, cells: chars.map((char, n) => {
      // the glyph's origin a quarter of a cap height from the left, its baseline 1.6 from the top, 0.5 below it
      const { w, d, c, dots } = G.glyph(char), advance = w + 2 * spacing, x0 = 0.25 * SCALE, y0 = 1.6 * SCALE;
      const width = Math.ceil((advance + 0.5) * SCALE), height = Math.ceil(2.1 * SCALE), S = SCALE * FINER;
      cv.width = width * FINER; cv.height = height * FINER; // also clears it
      ctx.setTransform(S, 0, 0, -S, (x0 + spacing * SCALE) * FINER, y0 * FINER);
      for (const { op, path, ...pen } of pens[n]) {
        Object.assign(ctx, pen);
        ctx.beginPath();
        for (const [f, ...a] of path) ctx[f](...a);
        ctx[op]();
      }
      const { data } = ctx.getImageData(0, 0, cv.width, cv.height), cover = new Array(width * height).fill(0);
      for (let y = 0, i = 3; y < cv.height; y++) for (let x = 0; x < cv.width; x++, i += 4) {
        if (data[i]) cover[Math.floor(y / FINER) * width + Math.floor(x / FINER)] += data[i];
      }
      return { char, width, height, x0, y0, cover: cover.map((v) => v / (255 * FINER * FINER)), advance, open: d, closed: c, dots };
    }) };
  }, { take, SCALE, FINER });

  const near = (a, b) => Math.abs(a - b) <= ROUNDING, bad = (what) => problems.push(`${name(specFile)}: ${what}`);
  for (const [k, v] of Object.entries(lab.metrics)) if (!near(spec.metrics[k], v)) bad(`${k} is ${spec.metrics[k]}, the lab's letters end at ${v}`);
  if (!near(spec.pen.weight, lab.weight)) bad(`the pen's weight is ${spec.pen.weight}, the lab's ${lab.weight}`);
  // a take may still carry the logo's settings, and the lab's view (the lab ignores the first, the spec leaves out both)
  for (const [k, v] of Object.entries(take)) {
    if (!/^(logo.*|fog|dialPixels|dialPage)$/.test(k) && spec.parameters[k] !== v) bad(`the parameter ${k} is ${spec.parameters[k]}, the take's ${v}`);
  }
  const have = spec.glyphs.map((g) => g.char).join(''), want = lab.cells.map((c) => c.char).join('');
  if (have !== want) return bad(`it holds the characters "${have}", the glyph sheet "${want}"`);

  for (const [n, g] of spec.glyphs.entries()) {
    const cell = lab.cells[n], at = ([x, y, ...r]) => [x + lab.spacing, y, ...r];
    if (!near(g.advance, cell.advance)) bad(`"${g.char}" has the advance ${g.advance}, the lab's is ${cell.advance}`);
    for (const kind of ['open', 'closed']) {
      const closed = kind === 'closed';
      if (g[kind].length !== cell[kind].length || !g[kind].every((l, i) => sameStroke(l, cell[kind][i].map(at), closed))) bad(`"${g.char}" has other points than the lab's in "${kind}", or in another order`);
      for (const [turn, p] of g[kind].flatMap((l) => coarse(l, closed))) bad(`"${g.char}" turns by ${turn.toFixed(1)}° at [${p}], more than font/README.md says a curve does`);
    }
    if (g.dots.length !== cell.dots.length || !g.dots.every((d, i) => at(cell.dots[i]).every((v, k) => near(v, d[k])))) bad(`"${g.char}" has other dots than the lab's`);

    // both from the lab's origin
    const { width, height, x0, y0, cover } = cell, mine = inkCoverage(g, spec.pen, { width, height, scale: SCALE, x0, y0 });
    let off = 0, where = 0, differ = 0;
    mine.forEach((c, i) => { const d = Math.abs(c - cover[i]); if (d > INK_TOLERANCE) differ++; if (d > off) [off, where] = [d, i]; });
    count++;
    if (off > worst.off) worst = { off, char: g.char };
    if (differ) {
      const x = (where % width + 0.5 - x0) / SCALE, y = (y0 - Math.floor(where / width) - 0.5) / SCALE;
      problems.push(`"${g.char}" from the spec alone is not what the lab draws: ${differ} pixels differ, most (${off.toFixed(2)} of a pixel) near [${x.toFixed(2)}, ${y.toFixed(2)}]`);
      pictures.push([`${g.code}.png`, await picture(page, { width, height, lab: cover, spec: [...mine] })]);
    }
  }
}

// Two drawings of a character, the pixels' cover each: the lab's, the spec's, and both laid over each other, side by side,
// three times as large. Laid over: grey where they agree, red where only the lab has ink, blue where only the spec has.
async function picture(page, drawings) {
  const url = await page.evaluate(({ width, height, lab, spec }) => {
    const small = document.createElement('canvas'), ctx = small.getContext('2d');
    small.width = width * 3; small.height = height;
    const image = ctx.createImageData(small.width, height), grey = (c) => 255 * (1 - c);
    const put = (x, y, rgb) => image.data.set([...rgb, 255], 4 * (y * small.width + x));
    for (let y = 0, i = 0; y < height; y++) for (let x = 0; x < width; x++, i++) {
      const a = Math.min(1, lab[i]), b = Math.min(1, spec[i]), both = Math.min(a, b) * 0.4;
      put(x, y, Array(3).fill(grey(a)));
      put(width + x, y, Array(3).fill(grey(b)));
      put(2 * width + x, y, [grey(both + Math.max(0, b - a)), grey(both + Math.abs(a - b)), grey(both + Math.max(0, a - b))]);
    }
    ctx.putImageData(image, 0, 0);
    const large = document.createElement('canvas'), to = large.getContext('2d');
    large.width = small.width * 3; large.height = small.height * 3;
    to.imageSmoothingEnabled = false;
    to.drawImage(small, 0, 0, large.width, large.height);
    return large.toDataURL('image/png');
  }, drawings);
  return Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
}

if (problems.length) {
  for (const p of problems) console.error(`font-spec: FAIL ${p}`);
  if (pictures.length) {
    mkdirSync(DIFFERENCES, { recursive: true });
    for (const [file, png] of pictures) writeFileSync(resolve(DIFFERENCES, file), png);
    console.error(`font-spec: the characters that differ are drawn in ${name(DIFFERENCES)}/: the lab's, the spec's, and both (red: only the lab's ink; blue: only the spec's)`);
  }
  if (stale) console.error('font-spec: if the shapes are meant to change, run `make spec` and commit what it writes');
  process.exit(1);
}
if (args.check) {
  console.log(`font-spec: exporting again gives ${name(specFile)}, byte for byte`);
  console.log("font-spec: its metrics, pen, settings, advances and points are the lab's own, to 1e-6 of the cap height");
  console.log(`font-spec: ${count} characters inked from it alone are what the lab draws (no pixel off by more than ${worst.off.toFixed(3)} of its area, "${worst.char}")`);
} else {
  // whole or not at all: beside it first, then in its place
  const part = `${specFile}.part`;
  try {
    writeFileSync(part, text);
    renameSync(part, specFile);
  } catch (e) {
    rmSync(part, { force: true });
    console.error(`font-spec: cannot write ${name(specFile)}: ${firstLine(e)}`);
    process.exit(2);
  }
  console.log(`font-spec: wrote ${name(specFile)} (${Buffer.byteLength(text)} bytes)`);
}
console.log('font-spec: OK');
