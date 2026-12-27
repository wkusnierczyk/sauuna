#!/usr/bin/env node
// Writes the parts of the product page, and the picture at the README's head, that come from the font and the logo, so none of
// them is kept by hand:
//
//   site/fonts/Sauuna-Regular.woff2   the font just built (build/, `make font`), and its licence beside it
//   site/fonts/Sauuna-OFL.txt
//   site/index.html                   the diagrams of its design section, between `<!-- drawn: <name> -->` and
//                                     `<!-- /drawn -->`, from the font's spec, font/sauuna.json
//   site/img/sauuna-logo.svg          logo/sauuna-logo.svg, its colours following the page's scheme
//   site/img/favicon-32.png, -180.png the logo's three waves, by logo/logo.html
//   site/img/og-preview.jpg           the link preview, 1200 x 630: the logo, and two lines set in the font
//   docs/img/hero.png                 the README's picture, 1280 x 520 at twice the pixels: the logo, a line set in the font,
//                                     and the page's watch, fogged
//
//   node tools/specimen.mjs           `make site`
//   node tools/specimen.mjs --check   `make check-site`: writes them into build/site-check/ instead, and fails unless
//                                     the same is there, byte for byte. The preview and the README's picture are compared
//                                     as pictures, since their bytes and the edges of their letters differ between platforms. Then the
//                                     page is opened from disk, light and dark, scrolled and its slider moved: no error,
//                                     no request or hint to another site, no sideways scrolling on a phone, the font's
//                                     whole set shown, the fog moving, and every link of its own leading somewhere.
//
// It needs no network: the glyph lab's Google Fonts stylesheet (logo.html opens the lab) is answered with an empty
// one, any other request that is not a local file fails the run, and Chromium resolves no host names.
//
// Exit status: 0 when the files are written (with --check, when they match), 1 when they cannot be drawn or differ, 2
// when the tool cannot run.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), check = args[0] === '--check';
if (args.length > (check ? 1 : 0)) {
  console.error('usage: node tools/specimen.mjs [--check]');
  process.exit(2);
}
const read = (f) => readFileSync(resolve(ROOT, f));
const text = (f) => read(f).toString('utf8');
const PREVIEW = 'site/img/og-preview.jpg', HERO = 'docs/img/hero.png';
const PICTURES = { [PREVIEW]: [1200, 630], [HERO]: [2560, 1040] };
// How far a picture may be off, 0 to 255, after both are shrunk 8 times, which evens out how a platform draws edges.
// Measured: 0 to the same platform's, 7 (the preview) and 6 (the README's) between macOS and Linux; 25 for 0.01 of the cap height more between the letters.
const TOLERANCE = 15;

// The page's ink and heat, light and dark (its --ink and --heat; the logo's colours too).
const SCHEME = { light: { ink: '#1e1a16', heat: '#d2541a' }, dark: { ink: '#efe9e2', heat: '#f2803f' } };

// ---- The diagrams, from the spec: lengths there are in cap heights, y up from the baseline ----

const spec = JSON.parse(text('font/sauuna.json'));
const glyph = (ch) => spec.glyphs.find((g) => g.char === ch);
const EM = 1 / 0.7; // the em, in cap heights (design.md section 8)
const n = (v) => `${+v.toFixed(1)}`;
// Where each character of a text starts, and where the last ends, in cap heights.
const starts = (t) => [...t].reduce((xs, ch) => [...xs, xs.at(-1) + glyph(ch).advance], [0]);
const setText = (t, x, y, cap, attrs = 'class="letters"') => `<text x="${n(x)}" y="${n(y)}" font-size="${n(cap * EM)}" ${attrs}>${t}</text>`;
const svg = (w, h, label, body) => `<svg viewBox="0 0 ${n(w)} ${n(h)}" role="img" aria-label="${label}">${body}</svg>`;

// One word, with lines over it: `over` gets the scale (px to a cap height), x and y in px from cap heights, and the width.
function word(t, label, over) {
  const cap = 130, left = 14, base = 155, w = starts(t).at(-1) * cap + 2 * left;
  return svg(w, 180, label, setText(t, left, base, cap) + over({ cap, x: (v) => left + v * cap, y: (v) => base - v * cap, w }));
}
const line = ({ y, w }, at, cls) => `<line class="${cls}" x1="4" x2="${n(w - 4)}" y1="${n(y(at))}" y2="${n(y(at))}"/>`;

// The pen's path through a text: every stroke of the spec, without the points closer to the last one drawn than 1.2 px.
function penPath(t, { x, y }) {
  const xs = starts(t);
  return [...t].flatMap((ch, i) => {
    const { open, closed } = glyph(ch);
    return [...open.map((s) => [s, '']), ...closed.map((s) => [s, 'Z'])].map(([stroke, end]) => {
      let last = null;
      const kept = stroke.map(([u, v]) => [x(xs[i] + u), y(v)]).filter((p, k) => {
        const keep = !last || k === stroke.length - 1 || Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) > 1.2;
        if (keep) last = p;
        return keep;
      });
      return `M${kept.map((p) => p.map(n).join(' ')).join('L')}${end}`;
    });
  }).join('');
}

function figures() {
  const cap = 92, left = 20, rows = [['10:48', 112, '#fff'], ['11:11', 232, SCHEME.dark.heat]];
  const columns = starts(rows[0][0]).map((v) => n(left + v * cap));
  return svg(+columns.at(-1) + left, 252, '10:48 above 11:11 in Sauuna: every figure stands in a column of the same width',
    columns.map((x) => `<line class="column" x1="${x}" x2="${x}" y1="8" y2="246"/>`).join('') +
    rows.map(([t, y, colour]) => setText(t, left, y, cap, `fill="${colour}"`)).join(''));
}

const DIAGRAMS = {
  curves: () => word('OoS8D', 'O, o, S, 8 and D in Sauuna, with a circle drawn over the O', ({ cap, x, y }) =>
    `<circle class="guide" cx="${n(x(glyph('O').advance / 2))}" cy="${n(y(0.5))}" r="${n(cap / 2)}"/>`),
  pen: () => word('Hamc5', 'H, a, m, c and 5 in Sauuna, with the path of the pen drawn inside the strokes', (at) =>
    `<path class="pen" d="${penPath('Hamc5', at)}"/>`),
  // the waist: the height of the H's bar, its one level stroke
  waist: () => word('BEHS89', 'B, E, H, S, 8 and 9 in Sauuna, with a line through the middles of all but the 9, above the half-way line', (at) =>
    line(at, glyph('H').open.find(([a, b]) => a[1] === b[1])[0][1], 'guide') + line(at, 0.5, 'guide quiet')),
  lowercase: () => word('Hxoen', 'H, x, o, e and n in Sauuna, with a line on top of the lowercase, at four fifths of the capital', (at) =>
    line(at, spec.metrics.xHeight, 'guide') + line(at, 1, 'guide quiet') + line(at, 0, 'guide quiet')),
  figures,
  pairs: () => svg(500, 226, 'Pairs that are easily confused, in Sauuna: capital I and small l; O and 0; 6 and b; c l and d',
    [['Il', 130, 95], ['O0', 370, 95], ['6b', 130, 209], ['cld', 370, 209]]
      .map(([t, middle, y]) => setText(t, middle - starts(t).at(-1) * 78 / 2, y, 78)).join('')),
};

function pageWithDiagrams() {
  let html = text('site/index.html');
  for (const [name, draw] of Object.entries(DIAGRAMS)) {
    const place = new RegExp(`(<!-- drawn: ${name} -->)[^]*?(<!-- /drawn -->)`, 'g');
    if (html.match(place)?.length !== 1) throw new Error(`site/index.html has no single place for the diagram "${name}"`);
    html = html.replace(place, (_, open, close) => open + draw() + close);
  }
  return html;
}

// ---- The logo ----

// Its two colours become classes, which an SVG shown by <img> takes from the scheme of the page.
const logo = text('logo/sauuna-logo.svg');
const colours = ({ ink, heat }) => `.ink{stroke:${ink}}.heat{stroke:${heat}}`;
const siteLogo = logo.replaceAll(`stroke="${SCHEME.light.ink}"`, 'class="ink"').replaceAll(`stroke="${SCHEME.light.heat}"`, 'class="heat"')
  .replace('<title>', '<!-- The Sauuna logo. Copyright 2026 Wacław Kuśnierczyk. All rights reserved, under neither the OFL nor the MIT ' +
    'licence: https://github.com/wkusnierczyk/sauuna/blob/main/logo/README.md -->\n' +
    `<style>${colours(SCHEME.light)}@media (prefers-color-scheme:dark){${colours(SCHEME.dark)}}</style>\n<title>`);

// The logo's SVG in a place of its own in a picture.
function placed(svg, x, y, width, height) {
  const size = / width="\d+" height="\d+"/;
  if (!size.test(svg)) throw new Error("the logo's SVG does not begin with its width and height");
  return svg.replace(size, ` x="${x}" y="${y}" width="${width}" height="${height}"`);
}

// The link preview: on the page's light ground the logo, and two lines in the font under it.
function preview(font) {
  const lines = ['A typeface for reading a watch in the sauna', 'löyly · 86° · 12:47'];
  const cap = 1000 / starts(lines[0]).at(-1);
  const middle = (t, y, colour) => setText(t, 600 - starts(t).at(-1) * cap / 2, y, cap, `fill="${colour}"`);
  return `<style>@font-face{font-family:Sauuna;src:url(data:font/woff2;base64,${font.toString('base64')})}body{margin:0;background:#f5f3f0}` +
    'svg{display:block}text{font-family:Sauuna;text-rendering:geometricPrecision}</style><svg width="1200" height="630">' +
    placed(logo, 247, 78, 706, 330) +
    `${middle(lines[0], 500, SCHEME.light.ink)}${middle(lines[1], 572, '#6b6259')}</svg>`;
}

// The README's picture: on the logo's dark ground, which suits a light page and a dark one, the logo, a line in the font and
// the watch of the page's head, fogged.
function hero(font) {
  const { ink } = SCHEME.dark, dial = text('site/index.html').match(/<div class="dial">\s*<svg[^>]*>([^]*?)<\/svg>/)?.[1];
  if (!dial) throw new Error('site/index.html has no watch, <div class="dial"> with an <svg> in it, for the README\'s picture');
  return `<style>@font-face{font-family:Sauuna;src:url(data:font/woff2;base64,${font.toString('base64')})}body{margin:0}` +
    'svg{display:block}text{font-family:Sauuna;text-rendering:geometricPrecision}</style><svg width="1280" height="520"><defs>' +
    '<clipPath id="glass"><circle cx="208" cy="208" r="208"/></clipPath>' +
    '<filter id="blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.8"/></filter>' +
    '<radialGradient id="haze" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".16"/>' +
    '<stop offset="1" stop-color="#dce4eb" stop-opacity=".09"/></radialGradient></defs>' +
    '<rect width="1280" height="520" rx="24" fill="#1b1815"/>' +
    placed(text('logo/sauuna-logo-on-dark.svg'), 80, 92, 520, 243) +
    setText('For reading a watch in the sauna', 86, 418, 26.6, `fill="${ink}"`) +
    '<g transform="translate(784 64) scale(.9423)"><circle cx="208" cy="208" r="222" fill="#4a443d"/>' +
    '<circle cx="208" cy="208" r="220" fill="#2a2622"/><circle cx="208" cy="208" r="208"/>' +
    `<g clip-path="url(#glass)"><g filter="url(#blur)">${dial}</g><circle cx="208" cy="208" r="208" fill="url(#haze)"/></g></g></svg>`;
}

// ---- Drawing, writing, checking ----

const firstLine = (e) => String(e?.message ?? e).split('\n')[0];
let browser;
try {
  const { chromium } = await import('playwright');
  browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND'] });
} catch (e) {
  console.error(`specimen: cannot start Playwright's headless Chromium (${firstLine(e)}).`);
  console.error('specimen: run `make setup` first.');
  process.exit(2);
}

const problems = [];
async function open(options) {
  const page = await (await browser.newContext({ colorScheme: 'light', ...options })).newPage();
  await page.route(/^(?!file:|data:)/, (route) => {
    const url = route.request().url();
    if (url.startsWith('https://fonts.googleapis.com/') && page.url().endsWith('/logo/logo.html')) {
      return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    }
    problems.push(`request to the network refused: ${url}`);
    return route.abort('blockedbyclient');
  });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  page.on('requestfailed', (r) => { if (r.url().startsWith('file:')) problems.push(`not found: ${relative(ROOT, fileURLToPath(r.url()))}`); });
  return page;
}

async function favicons() {
  const page = await open();
  await page.goto(pathToFileURL(resolve(ROOT, 'logo/logo.html')).href);
  await page.waitForFunction(() => document.documentElement.dataset.drawn, null, { timeout: 30000 });
  const urls = await page.evaluate(async (settings) => {
    window.sauunaLogo.load(settings);
    const logo = await window.sauunaLogo.current();
    return [32, 180].map((size) => {
      const canvas = Object.assign(document.createElement('canvas'), { width: size, height: size });
      logo.favicon(canvas);
      return canvas.toDataURL('image/png');
    });
  }, JSON.parse(text('logo/take-a-logo.json')));
  return urls.map((u) => Buffer.from(u.slice(u.indexOf(',') + 1), 'base64'));
}

async function picture(content, width, height, scale, options) {
  const page = await open({ viewport: { width, height }, deviceScaleFactor: scale });
  await page.setContent(content);
  await page.evaluate(() => Promise.all([...document.fonts].map((face) => face.load())));
  return page.screenshot(options);
}

// The largest difference between two pictures of one size, each shrunk 8 times; Infinity when one is no picture, or of another size.
async function difference(a, b, [width, height]) {
  const page = await open();
  return page.evaluate(async ({ pictures, width, height }) => {
    const w = Math.floor(width / 8), h = Math.floor(height / 8);
    const [p, q] = await Promise.all(pictures.map(async (b64) => {
      const bitmap = await createImageBitmap(await (await fetch(`data:;base64,${b64}`)).blob()).catch(() => null);
      if (bitmap?.width !== width || bitmap.height !== height) return null;
      const context = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(bitmap, 0, 0, w, h);
      return context.getImageData(0, 0, w, h).data;
    }));
    return !p || !q ? Infinity : p.reduce((most, v, i) => Math.max(most, Math.abs(v - q[i])), 0);
  }, { pictures: [a, b].map((data) => data.toString('base64')), width, height });
}

// Where the page points: no `<link>` to another site but the canonical one, and everything of its own is there.
function links({ canonical, preview, linked, refs, ids }) {
  const other = (ref) => /^([a-z]+:|\/\/)/i.test(ref);
  for (const ref of linked.filter(other)) problems.push(`the page's head points to another site: ${ref}`);
  if (!preview.startsWith(canonical)) problems.push(`og:image is not under ${canonical}: ${preview}`);
  for (const ref of [...refs.filter((r) => !other(r)), preview.replace(canonical, '')]) {
    const there = ref.startsWith('#') ? ids.includes(ref.slice(1)) : existsSync(resolve(ROOT, 'site', ref));
    if (!there) problems.push(`the page points to what is not there: ${ref}`);
  }
}

// The page as a visitor opens it, on a phone, in one scheme: scrolled to its end, the fog moved.
async function visit(colorScheme) {
  const page = await open({ viewport: { width: 360, height: 740 }, colorScheme });
  await page.goto(pathToFileURL(resolve(ROOT, 'site/index.html')).href);
  const { wide, shown, font } = await page.evaluate(async () => {
    await document.fonts.ready;
    document.body.style.overflowX = 'visible';
    return {
      wide: document.documentElement.scrollWidth,
      shown: [...document.querySelectorAll('#characters .sa')].map((e) => e.textContent).join(''),
      font: [...document.fonts].some((f) => /Sauuna/.test(f.family) && f.status === 'loaded'),
    };
  });
  if (wide > 360) problems.push(`the page is ${wide} px wide on a phone of 360`);
  if (!font) problems.push('the page does not load the font');
  const set = (s) => [...s.replace(/\s/g, '')].sort().join('');
  if (set(shown) !== set(spec.glyphs.map((g) => g.char).join(''))) problems.push("the page's rows of characters are not the font's set");
  const blur = () => page.evaluate(() => getComputedStyle(document.querySelector('.dial svg')).filter);
  const before = await blur();
  await page.locator('#fog').press('End');
  if (await blur() === before) problems.push('the slider does not move the fog');
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(300); // for a request made late
  links(await page.evaluate(() => {
    const all = (selector, name) => [...document.querySelectorAll(selector)].map((e) => e.getAttribute(name));
    return {
      canonical: all('link[rel=canonical]', 'href')[0],
      preview: all('meta[property="og:image"]', 'content')[0],
      linked: all('link:not([rel=canonical])', 'href'),
      refs: [...all('[href]', 'href'), ...all('[src]', 'src')],
      ids: all('[id]', 'id'),
    };
  }));
}

const OUT = check ? 'build/site-check' : '.';
try {
  const font = read('build/Sauuna-Regular.woff2');
  const [small, large] = await favicons();
  const files = {
    'site/fonts/Sauuna-Regular.woff2': font,
    'site/fonts/Sauuna-OFL.txt': read('OFL.txt'),
    'site/index.html': Buffer.from(pageWithDiagrams()),
    'site/img/sauuna-logo.svg': Buffer.from(siteLogo),
    'site/img/favicon-32.png': small,
    'site/img/favicon-180.png': large,
    [PREVIEW]: await picture(preview(font), 1200, 630, 1, { type: 'jpeg', quality: 88 }),
    [HERO]: await picture(hero(font), 1280, 520, 2, { omitBackground: true }),
  };
  if (problems.length) throw new Error('nothing is written');
  for (const [f, data] of Object.entries(files)) {
    const committed = resolve(ROOT, f), had = existsSync(committed) ? readFileSync(committed) : null;
    const same = had?.equals(data);
    if (same && !check) continue;
    if (check && !same && !(had && PICTURES[f] && await difference(had, data, PICTURES[f]) <= TOLERANCE)) {
      problems.push(`${f} is not what the font and the logo give now`);
    }
    mkdirSync(dirname(resolve(ROOT, OUT, f)), { recursive: true });
    writeFileSync(resolve(ROOT, OUT, f), data);
    if (!check) console.log(`specimen: wrote ${f} (${data.length} bytes)`);
  }
  if (problems.length) problems.push('run `make site` and commit what it writes (what it gives now is in build/site-check/)');
  for (const scheme of ['light', 'dark']) await visit(scheme);
} catch (e) {
  problems.push(`the run stopped: ${firstLine(e)}`);
} finally {
  await browser.close().catch(() => {});
}

for (const p of new Set(problems)) console.error(`specimen: FAIL ${p}`);
if (problems.length) process.exit(1);
console.log(check ? 'specimen: site/ and docs/img/hero.png are what the font and the logo give now, and the page opens from disk' : 'specimen: OK');
