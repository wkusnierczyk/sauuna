#!/usr/bin/env node
// Draws the product page's pictures from the glyph lab, so the page never holds hand-made glyph art:
// opens design/mocks/glyphs.html from disk in headless Chromium, loads the Take A preset (the settings
// the font is exported from), and has the lab's own drawing code, and the logo's (logo/logo.js, given the
// lab's shapes and logo/take-a-logo.json), write
//
//   site/specimen/*.svg        the specimen: the capitals, the lowercase, the figures and marks, the
//                              heat waves on ä ö ü, and a sample at watch sizes on black
//   site/img/sauuna-logo.svg   the logo, as logo/sauuna-logo.svg, its colours following the page's scheme
//   site/img/favicon-32.png    the logo's three waves in its heat on white (logo.js's favicon), at 32 and 180 px
//   site/img/favicon-180.png
//   site/img/og-preview.jpg    the link preview, 1200 x 630: the logo and a line set in Sauuna
//
// and writes site/index.html with each specimen's <img> given the SVG's width, height and title as its
// alt text, and each specimen's caption the characters the lab does not draw yet.
//
//   node tools/specimen.mjs                      `make site`: the repository's lab, into site/
//   node tools/specimen.mjs --check              `make check`: into build/site-check/, then compared with
//                                                site/ (SVG, HTML and PNG byte for byte, the JPEG only
//                                                decoded at its size); fails if they differ
//   node tools/specimen.mjs --out DIR [LAB]      another lab (default design/mocks/glyphs.html), into DIR
//
// The page it writes is site/index.html as committed, with those attributes and captions brought up to
// date, so the check fails when the lab gains or changes a glyph and `make site` was not run. The JPEG
// preview's bytes differ between platforms (Chromium's JPEG encoder on macOS and on Linux amd64), so the
// check only decodes it, and a `make site` that rewrites it with the drawing unchanged is not committed.
//
// The specimen is drawn with the lab's drawText through a recording context (as the logo's export
// records its own), so each SVG holds the lab's strokes as paths. It is generated from the lab, so it is under
// the OFL (OFL.txt), as each specimen SVG says in a comment; the logo, the favicons and the preview show
// the logo, all rights reserved (logo/README.md), as the logo SVG says.
//
// A character of a specimen row that the lab does not draw yet is left out of the row and reported; the
// watch sample must be drawn whole. The site's logo must be the drawing logo/sauuna-logo.svg holds, byte for byte (only its colours become classes), so the logo cannot change on the page alone.
//
// Like tools/check-lab.mjs it needs no network: the lab's Google Fonts stylesheet is answered with an
// empty one, any other request that is not a local file fails the run, and Chromium resolves no host
// names. Any page error or console error fails it too.
//
// Exit status: 0 when every file is written (and, with --check, site/ matches), 1 when the lab cannot draw
// them or site/ differs, 2 when the tool cannot run.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = resolve(ROOT, 'site');
const PAGE = resolve(SITE, 'index.html');
const DEFAULT_LAB = resolve(ROOT, 'design/mocks/glyphs.html');
const CHECK_DIR = resolve(ROOT, 'build/site-check');
const LOGO_CODE = resolve(ROOT, 'logo/logo.js');
const LOGO_SETTINGS = resolve(ROOT, 'logo/take-a-logo.json');
const LOGO_FILE = resolve(ROOT, 'logo/sauuna-logo.svg');
const LOGO_DARK_FILE = resolve(ROOT, 'logo/sauuna-logo-on-dark.svg');

const usage = () => {
  console.error('usage: node tools/specimen.mjs [--check | --out DIR] [path/to/glyphs.html]');
  process.exit(2);
};
const args = process.argv.slice(2);
let outArg = null, check = false, labArg = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--check') check = true;
  else if (args[i] === '--out') { if (!args[i + 1]) usage(); outArg = args[++i]; }
  else if (args[i].startsWith('-') || labArg) usage();
  else labArg = args[i];
}
if (check && outArg) usage();
const labPath = resolve(labArg ?? DEFAULT_LAB);
// Another lab never writes over the repository's site/: it needs --out.
if (labPath !== DEFAULT_LAB && !outArg && !check) {
  console.error('specimen: another lab writes elsewhere: give --out DIR');
  process.exit(2);
}
const OUT = check ? CHECK_DIR : resolve(outArg ?? SITE);
const TAKE = 'Take A';
const TAKE_FILE = resolve(ROOT, 'design/takes/take-a.json');
const SETTLE_MS = 1500;

if (!existsSync(labPath)) {
  console.error(`specimen: no such file: ${labPath}`);
  process.exit(2);
}

// The page's palette, the lab's light and dark tokens (--ink, --heat): the colours the pictures take in
// each scheme. The watch sample keeps the lab's watch colours whatever the scheme, since a watch is black.
const SCHEME = {
  light: { ink: '#1e1a16', heat: '#d2541a' },
  dark: { ink: '#efe9e2', heat: '#f2803f' },
};

// The specimen, in cap heights of CSS px (the page shows each SVG at its own size, smaller only where the
// screen is narrower). The character set is design.md §12.1's; what the lab lacks is left out and listed.
// A row's text goes into the picture's title, and so into the page's alt text, spelt out character by
// character, unless the row is marked a word.
const ROWS = {
  capitals: { label: 'The capitals', rows: [['ABCDEFGHIJKLM', 56], ['NOPQRSTUVWXYZ', 56]] },
  lowercase: { label: 'The lowercase', rows: [['abcdefghijklm', 56], ['nopqrstuvwxyz', 56]] },
  figures: {
    label: 'The figures and marks',
    rows: [['0123456789', 56], [': · - + / % ° . , ; ! ? \' " ( ) ′ × … –', 56]],
  },
  waves: { label: 'The heat waves on ä ö ü', rows: [['ä ö ü', 150], ['löyly', 72, 'word']] },
};

// The same colours as classes, for the SVGs whose colours follow the page's scheme: s/f for stroke and
// fill, i/h for ink and heat. An SVG shown by <img> takes the scheme of the page that shows it.
const SCHEME_STYLE = `<style>.si{stroke:${SCHEME.light.ink}}.fi{fill:${SCHEME.light.ink}}` +
  `.sh{stroke:${SCHEME.light.heat}}.fh{fill:${SCHEME.light.heat}}@media (prefers-color-scheme:dark){` +
  `.si{stroke:${SCHEME.dark.ink}}.fi{fill:${SCHEME.dark.ink}}.sh{stroke:${SCHEME.dark.heat}}.fh{fill:${SCHEME.dark.heat}}}</style>`;

const REPO = 'https://github.com/wkusnierczyk/sauuna/blob/main';
const LICENCE_OFL = `Drawn by the Sauuna glyph lab (${REPO}/design/mocks/glyphs.html) in Take A, by tools/specimen.mjs. ` +
  `Copyright 2026 Wacław Kuśnierczyk. SIL Open Font License 1.1, Reserved Font Name "Sauuna": ${REPO}/OFL.txt`;
// (Its words are in site/img/sauuna-logo.svg as committed; the lab gives the logo its letters and pen, logo/ draws it.)
const LICENCE_LOGO = `The Sauuna logo, drawn by the glyph lab in Take A (${REPO}/logo/sauuna-logo.svg). ` +
  `Copyright 2026 Wacław Kuśnierczyk. All rights reserved, under neither the OFL nor the MIT licence: ${REPO}/logo/README.md`;

// How the picture titles, the page's alt texts and its captions name a character: letters and figures
// as themselves, marks by name, since a screen reader says little of a bare mark.
const MARK_NAMES = {
  ':': 'colon', '·': 'middle dot', '-': 'hyphen', '+': 'plus', '/': 'slash', '%': 'percent', '°': 'degree',
  '.': 'full stop', ',': 'comma', ';': 'semicolon', '!': 'exclamation mark', '?': 'question mark',
  "'": 'apostrophe', '"': 'quotation mark', '(': 'opening parenthesis', ')': 'closing parenthesis',
  '′': 'prime', '×': 'multiplication sign', '…': 'ellipsis', '–': 'en dash',
};
// A list of characters: letters and figures spaced, marks by name and comma-separated.
const spell = (chars) => chars.some((c) => MARK_NAMES[c]) ? chars.map((c) => MARK_NAMES[c] ?? c).join(', ') : chars.join(' ');

const problems = [];
const external = new Set();
const firstLine = (e) => String(e?.message ?? e).split('\n')[0];

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (e) {
  console.error(`specimen: cannot load Playwright (${firstLine(e)}).`);
  console.error('specimen: run `make setup` first.');
  process.exit(2);
}

let browser;
try {
  browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND'] });
} catch (e) {
  console.error(`specimen: cannot start headless Chromium (${firstLine(e)}).`);
  console.error('specimen: run `make setup` first.');
  process.exit(2);
}

// The rasters the tool writes, with their sizes. The check decodes the committed ones, compares the PNGs
// byte for byte (Chromium's PNG encoder gave the same bytes on macOS, Linux arm64 and Linux amd64), and
// skips comparing the JPEG, whose bytes differ between them (measured on PR #25).
const RASTERS = [['img/favicon-32.png', 32, 32, 'compare'], ['img/favicon-180.png', 180, 180, 'compare'],
  ['img/og-preview.jpg', 1200, 630, 'decode only']];
let rasterSizes = {};

let out = null;
try {
  const context = await browser.newContext({ colorScheme: 'light', viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();
  await page.route(/^(?!file:)/, (route) => {
    const url = route.request().url();
    if (url.startsWith('https://fonts.googleapis.com/')) {
      return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    }
    external.add(url);
    return route.abort('blockedbyclient');
  });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });

  await page.goto(pathToFileURL(labPath).href, { waitUntil: 'load' });
  await page.waitForTimeout(SETTLE_MS);

  // Take A through its preset button, as the owner loads it; then each slider whose id is a setting of the
  // saved take must show it, within half its step, as tools/check-lab.mjs checks. (The lab's settings live
  // inside its script's block, out of reach; its drawing functions are global.)
  const take = page.locator(`#presets button[data-preset="${TAKE}"]`);
  if (await take.count() !== 1) throw new Error(`the lab has no single "${TAKE}" preset button`);
  await take.click();
  const saved = JSON.parse(readFileSync(TAKE_FILE, 'utf8'));
  const sliders = await page.evaluate((keys) => keys.map((k) => {
    const el = document.getElementById(k);
    return el && el.type === 'range' ? { k, v: +el.value, step: +el.step || 0.001 } : null;
  }).filter(Boolean), Object.keys(saved).filter((k) => typeof saved[k] === 'number'));
  if (sliders.length === 0) problems.push(`no slider of the lab matches a setting of ${TAKE}`);
  for (const { k, v, step } of sliders) {
    if (Math.abs(v - saved[k]) > step / 2 + 1e-9) problems.push(`the controls do not show ${TAKE}: ${k} is ${v}, ${TAKE} has ${saved[k]}`);
  }

  // The logo's drawing code, beside the lab's.
  await page.addScriptTag({ path: LOGO_CODE });
  const logoSettings = JSON.parse(readFileSync(LOGO_SETTINGS, 'utf8'));

  out = await page.evaluate(({ logoSettings, TAKE, ROWS, SCHEME, SCHEME_STYLE, LICENCE_OFL, LICENCE_LOGO, MARK_NAMES }) => {
    const spell = (chars) => chars.some((c) => MARK_NAMES[c]) ? chars.map((c) => MARK_NAMES[c] ?? c).join(', ') : chars.join(' ');
    const missing = {};
    const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const num = (v) => { const s = v.toFixed(1); return s === '-0.0' ? '0' : s.replace(/\.0$/, ''); };
    // Paint: the class names below stand for the scheme's colours; anything else is a literal colour.
    const PAINT = { ink: 'i', heat: 'h' };
    const paint = (kind, c) => (PAINT[c] ? `class="${kind}${PAINT[c]}"` : `${kind === 's' ? 'stroke' : 'fill'}="${c}"`);
    // A glyph the lab does not draw comes back from its layout() as the space, which has no ink.
    const has = (ch) => { const [g] = layout(ch); return g.d.length + g.c.length + g.dots.length + g.waves.length > 0; };

    // A recording context for the few canvas calls the lab's drawText makes (as SvgCtx in
    // logo/logo.js records the logo's; that class is inside its function, out of reach):
    // points transformed, so the SVG has no transforms; one decimal of a CSS px, repeated points dropped,
    // the round caps and joins of the pen on the group, and the scheme's colours as classes.
    class Spec {
      constructor() {
        this.m = [1, 0, 0, 1, 0, 0]; this.st = []; this.out = []; this.d = ''; this.pts = [];
        this.lineWidth = 1; this.strokeStyle = '#000'; this.fillStyle = '#000';
        this.lineCap = 'butt'; this.lineJoin = 'miter'; this.miterLimit = 10;
        this.box = [Infinity, Infinity, -Infinity, -Infinity];
      }
      setTransform(a, b, c, d, e, f) { this.m = [a, b, c, d, e, f]; }
      save() { this.st.push({ m: [...this.m], lw: this.lineWidth, ss: this.strokeStyle, fs: this.fillStyle, lc: this.lineCap, lj: this.lineJoin }); }
      restore() { const t = this.st.pop(); if (!t) return; ({ m: this.m, lw: this.lineWidth, ss: this.strokeStyle, fs: this.fillStyle, lc: this.lineCap, lj: this.lineJoin } = t); }
      translate(x, y) { const [a, b, c, d, e, f] = this.m; this.m = [a, b, c, d, e + a * x + c * y, f + b * x + d * y]; }
      scale(x, y) { const [a, b, c, d, e, f] = this.m; this.m = [a * x, b * x, c * y, d * y, e, f]; }
      k() { return Math.hypot(this.m[0], this.m[1]); }
      tp(x, y) { const [a, b, c, d, e, f] = this.m; return [a * x + c * y + e, b * x + d * y + f]; }
      pt(x, y) { const [u, v] = this.tp(x, y); this.pts.push([u, v]); return `${num(u)} ${num(v)}`; }
      beginPath() { this.d = ''; this.pts = []; this.last = null; }
      moveTo(x, y) { const p = this.pt(x, y); this.d += 'M' + p; this.last = p; }
      lineTo(x, y) { const p = this.pt(x, y); if (p !== this.last) this.d += 'L' + p; this.last = p; }
      closePath() { this.d += 'Z'; }
      arc(x, y, r, a0, a1) {
        const n = 48, end = Math.min(a1, a0 + 2 * Math.PI);
        for (let i = 0; i <= n; i++) {
          const a = a0 + (end - a0) * i / n;
          (i === 0 && !this.d ? this.moveTo : this.lineTo).call(this, x + r * Math.cos(a), y + r * Math.sin(a));
        }
      }
      rect(x, y, w, h) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
      clearRect() {}
      grow(pad) {
        for (const [u, v] of this.pts) {
          this.box = [Math.min(this.box[0], u - pad), Math.min(this.box[1], v - pad), Math.max(this.box[2], u + pad), Math.max(this.box[3], v + pad)];
        }
      }
      stroke() {
        const w = this.lineWidth * this.k();
        this.grow(w / 2);
        const cap = this.lineCap === 'round' ? '' : ` stroke-linecap="${this.lineCap}"`;
        const join = this.lineJoin === 'round' ? '' : ` stroke-linejoin="${this.lineJoin}"`;
        this.out.push(`<path d="${this.d}" ${paint('s', this.strokeStyle)} stroke-width="${+w.toFixed(2)}"${cap}${join}/>`);
      }
      fill() { this.grow(0); this.out.push(`<path d="${this.d}" ${paint('f', this.fillStyle)}/>`); }
      file(label, { margin = 6, scheme = true } = {}) {
        const [x0, y0, x1, y1] = this.box, x = Math.floor(x0 - margin), y = Math.floor(y0 - margin);
        const w = Math.ceil(x1 + margin) - x, h = Math.ceil(y1 + margin) - y;
        const style = scheme ? `${SCHEME_STYLE}\n` : '';
        return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${xml(label)}">\n` +
          `<!-- ${LICENCE_OFL} -->\n<title>${xml(label)}</title>\n${style}` +
          `<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-miterlimit="3">\n${this.out.join('\n')}\n</g>\n</svg>\n`;
      }
    }

    // A specimen: its rows left-aligned, one under the other, each with its own cap height; a character
    // the lab does not draw is left out of its row (with the space after it) and listed.
    const specimen = (name, { label, rows }) => {
      const c = new Spec();
      let y = 0;
      const drawn = [];
      rows.forEach(([text, cap, kind], i) => {
        const lack = [...text].filter((ch) => ch !== ' ' && !has(ch));
        if (lack.length) missing[name] = [...(missing[name] ?? []), ...lack];
        const kept = [...text].filter((ch, k, a) => ch === ' ' ? k > 0 && has(a[k - 1]) : has(ch)).join('').trim();
        y += i === 0 ? cap * 1.05 : cap * 1.6;
        drawText(c, kept, 0, y, cap, 'ink');
        drawn.push(kind === 'word' ? kept : spell([...kept.replace(/ /g, '')]));
      });
      return c.file(`${label} in Sauuna: ${drawn.join(', then ')}`);
    };

    const files = {};
    for (const [name, spec] of Object.entries(ROWS)) files[`specimen/${name}.svg`] = specimen(name, spec);

    // The watch sample, after the lab's 416 px running screen (drawDial): its kinds of text, at sizes and
    // places like its own, without the logo, the ring and the heart, which are not type. Every character
    // must be drawn.
    {
      const c = new Spec(), white = '#F3F5F7', grey = '#8E98A2', orange = '#FF8A3D', zone = '#FF9F2E';
      c.fillStyle = '#000'; c.beginPath(); c.arc(208, 208, 208, 0, 2 * Math.PI); c.closePath(); c.fill();
      const lines = [['SAUNA', 98, 34, orange], ['Löyly · 86°', 134, 18, grey], ['12:47', 238, 92, white],
        ['Round 2 of 3', 276, 18, grey], ['148', 336, 40, zone], ['Next: cold 2:00', 370, 16, grey]];
      for (const [text, y, cap, col] of lines) {
        const lack = [...text].filter((ch) => ch !== ' ' && !has(ch));
        if (lack.length) missing.watch = [...(missing.watch ?? []), ...lack];
        drawText(c, text, 208, y, cap, col, { align: 'center' });
      }
      files['specimen/watch.svg'] = c.file('A running screen of the sauna app, as on a 416 px watch, set in Sauuna: ' +
        lines.map(([t]) => t).join(', then '), { margin: 0, scheme: false });
    }

    // The logo, in Take A: the drawing logo/ holds, its two colours later turned into the scheme's classes.
    const S = window.sauunaLab.settings().presets[TAKE];
    const theLogo = SauunaLogo(S, logoSettings, window.sauunaLab.shapes(S, SauunaLogo.parts(S, logoSettings)));
    const logo = theLogo.svg(SCHEME.light.ink, SCHEME.light.heat);
    const logoDark = theLogo.svg(SCHEME.dark.ink, SCHEME.dark.heat);

    // The favicons: the logo's three waves alone, in its heat on white, at 32 and 180 px.
    const png = (n) => { const cv = cellCanvas(n, n); theLogo.favicon(cv, 'heat', 'waves'); return cv.toDataURL('image/png'); };

    // The link preview: the page's light ground, the logo, and a line set in Sauuna under it.
    const og = (() => {
      const W = 1200, H = 630, cv = cellCanvas(W, H), ctx = cv.getContext('2d');
      ctx.fillStyle = '#f5f3f0'; ctx.fillRect(0, 0, W, H);
      const lg = cellCanvas(W, 400);
      theLogo.draw(lg.getContext('2d'), W, 400, SCHEME.light.ink, SCHEME.light.heat);
      ctx.drawImage(lg, 0, 40);
      const line = 'A typeface for reading a watch in the sauna', second = 'löyly · 86° · 12:47', cap = fitCap(line, 1000, 40);
      // Like the watch sample, the preview must be drawn whole.
      const lack = [...line + second].filter((ch) => ch !== ' ' && !has(ch));
      if (lack.length) missing.preview = lack;
      drawText(ctx, line, W / 2, 500, cap, SCHEME.light.ink, { align: 'center' });
      drawText(ctx, second, W / 2, 572, cap, '#6b6259', { align: 'center' });
      return cv.toDataURL('image/jpeg', 0.88);
    })();

    return { files, logo, logoDark, png32: png(32), png180: png(180), og, missing, LICENCE_LOGO };
  }, { logoSettings, TAKE, ROWS, SCHEME, SCHEME_STYLE, LICENCE_OFL, LICENCE_LOGO, MARK_NAMES });
  // The check also needs each committed raster to decode at its size; Chromium decodes them.
  if (check) {
    const committed = Object.fromEntries(RASTERS.filter(([f]) => existsSync(resolve(SITE, f)))
      .map(([f]) => [f, readFileSync(resolve(SITE, f)).toString('base64')]));
    rasterSizes = await page.evaluate(async (files) => {
      const sizes = {};
      for (const [f, b64] of Object.entries(files)) {
        try {
          const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const bm = await createImageBitmap(new Blob([bytes]));
          sizes[f] = [bm.width, bm.height];
        } catch { sizes[f] = null; }
      }
      return sizes;
    }, committed);
  }
  for (const url of external) problems.push(`request to the network refused: ${url}`);
} catch (e) {
  problems.push(`the run stopped: ${firstLine(e)}`);
} finally {
  await browser.close().catch(() => {});
}

if (out) {
  if (out.missing.watch) problems.push(`the watch sample needs glyphs the lab lacks: ${out.missing.watch.join(' ')}`);
  if (out.missing.preview) problems.push(`the link preview needs glyphs the lab lacks: ${out.missing.preview.join(' ')}`);
  const onDisk = existsSync(LOGO_FILE) ? readFileSync(LOGO_FILE, 'utf8') : null;
  if (out.logo !== onDisk) {
    problems.push('the logo drawn from logo/logo.js differs from logo/sauuna-logo.svg: run `make logo` first if the logo is meant to change');
  }
  if (existsSync(LOGO_DARK_FILE) && out.logoDark !== readFileSync(LOGO_DARK_FILE, 'utf8')) {
    problems.push('the logo drawn in the dark colours differs from logo/sauuna-logo-on-dark.svg');
  }
}

// The page shows each specimen at its own size, and says what it shows: every specimen's <img> in
// site/index.html, written as `<img src="specimen/<name>.svg" width=".." height=".." alt=".."`, takes
// the SVG's width, height and title, and every row specimen's caption holds a
// `<span class="missing" data-specimen="<name>">` that lists what the lab does not draw yet, so the page
// stays true as the rows grow with the lab (#2's J and Q), and the list goes when they are all drawn.
const escHtml = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
let pageHtml = existsSync(PAGE) ? readFileSync(PAGE, 'utf8') : null;
if (out && pageHtml === null) problems.push(`no page to update: ${relative(ROOT, PAGE)}`);
if (out && pageHtml !== null) {
  for (const [path, svg] of Object.entries(out.files)) {
    const [, w, h] = svg.match(/ width="(\d+)" height="(\d+)"/);
    const [, title] = svg.match(/<title>([^<]*)<\/title>/);
    const tag = new RegExp(`<img src="${path.replace(/[.]/g, '\\.')}" width="\\d+" height="\\d+" alt="[^"]*"`, 'g');
    const found = pageHtml.match(tag)?.length ?? 0;
    if (found !== 1) problems.push(`site/index.html has ${found} <img src="${path}" width height alt> tags, not one`);
    else pageHtml = pageHtml.replace(tag, () => `<img src="${path}" width="${w}" height="${h}" alt="${title}"`);
  }
  for (const name of Object.keys(ROWS)) {
    const span = new RegExp(`<span class="missing" data-specimen="${name}">[^<]*</span>`, 'g');
    const found = pageHtml.match(span)?.length ?? 0;
    const lack = out.missing[name] ?? [];
    const text = lack.length ? ` Not drawn yet: ${spell(lack)}.` : '';
    if (found !== 1) problems.push(`site/index.html has ${found} <span class="missing" data-specimen="${name}"> tags, not one`);
    else pageHtml = pageHtml.replace(span, () => `<span class="missing" data-specimen="${name}">${escHtml(text)}</span>`);
  }
}

if (problems.length) {
  for (const p of problems) console.error(`specimen: FAIL ${p}`);
  process.exit(1);
}

if (check) rmSync(CHECK_DIR, { recursive: true, force: true });
const write = (path, data) => {
  const to = resolve(OUT, path);
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, data);
  if (!check) console.log(`specimen: wrote ${relative(ROOT, to)} (${Buffer.byteLength(data)} bytes)`);
};
const fromDataUrl = (u) => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64');

for (const [path, svg] of Object.entries(out.files)) write(path, svg);
const logo = out.logo
  .replace(/(stroke|fill)="(#[0-9a-f]{6})"/gi, (m, kind, c) => {
    const k = c.toLowerCase() === SCHEME.light.ink ? 'i' : c.toLowerCase() === SCHEME.light.heat ? 'h' : null;
    return k ? `class="${kind[0]}${k}"` : m;
  })
  .replace('<title>sauuna</title>', () => `<!-- ${out.LICENCE_LOGO} -->\n<title>sauuna</title>\n${SCHEME_STYLE}`);
write('img/sauuna-logo.svg', logo);
write('img/favicon-32.png', fromDataUrl(out.png32));
write('img/favicon-180.png', fromDataUrl(out.png180));
write('img/og-preview.jpg', fromDataUrl(out.og));
write('index.html', pageHtml);
for (const [name, chars] of Object.entries(out.missing)) {
  console.log(`specimen: ${name}: not drawn by the lab yet, left out: ${chars.join(' ')}`);
}
// The check: every SVG, HTML and PNG file drawn must be in site/ as drawn; site/specimen/ must hold no
// SVG the tool does not draw (a specimen dropped from it); the JPEG must be there and decode at its size.
// Other files under site/ (the fonts, a hand-written page) are not the tool's and are left alone.
if (check) {
  const drawnFiles = readdirSync(CHECK_DIR, { recursive: true }).filter((f) => /\.(svg|html|png)$/.test(f)).sort();
  const same = (f) => existsSync(resolve(SITE, f)) && readFileSync(resolve(SITE, f)).equals(readFileSync(resolve(CHECK_DIR, f)));
  const fails = [];
  for (const f of drawnFiles) if (!same(f)) fails.push(`site/${f} is not what the lab draws now`);
  const specDir = resolve(SITE, 'specimen');
  for (const f of existsSync(specDir) ? readdirSync(specDir) : []) {
    if (!existsSync(resolve(CHECK_DIR, 'specimen', f))) fails.push(`site/specimen/${f} is not drawn by tools/specimen.mjs`);
  }
  for (const [f, w, h] of RASTERS) {
    const got = rasterSizes[f];
    if (got === undefined) fails.push(`site/${f} is missing`);
    else if (got === null) fails.push(`site/${f} does not decode`);
    else if (got[0] !== w || got[1] !== h) fails.push(`site/${f} is ${got[0]}×${got[1]}, not ${w}×${h}`);
  }
  for (const f of fails) console.error(`specimen: FAIL ${f}`);
  if (fails.length) {
    console.error('specimen: run `make site` and commit what it writes (the drawing is in build/site-check/)');
    process.exit(1);
  }
  console.log(`specimen: site/ matches the lab (${drawnFiles.length} SVG, HTML and PNG files byte for byte; ` +
    'the JPEG preview decodes at 1200×630, its bytes not compared)');
}
console.log('specimen: OK');
