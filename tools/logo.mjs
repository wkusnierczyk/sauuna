#!/usr/bin/env node
// Writes the logo's files from its page, logo/logo.html (the drawing code is logo/logo.js, the settings
// logo/take-a-logo.json, the letters' shapes the glyph lab's), opened from disk in headless Chromium:
//
//   logo/sauuna-logo.svg, .png           the logo, ink and heat; the PNG 2048 px wide
//   logo/sauuna-logo-on-dark.svg, .png   the same for dark backgrounds
//   logo/logo.html                       its copy of take-a-logo.json, which a page opened from disk cannot fetch
//   design/mocks/glyphs.html             its copy of sauuna-logo.svg (the block "wordmark"), which the lab's dials
//                                        and head show, and where the wordmark lies in it
//
//   node tools/logo.mjs            `make logo`: write them, after a deliberate change to the logo; all are drawn
//                                  first, and none is written when anything failed
//   node tools/logo.mjs --check    `make check`: the page as committed draws the committed files, byte for byte,
//                                  and its controls still change the drawing; nothing is written
//
// Either way every setting must have its control on the page, and every canvas of the page ink on it.
//
// Like tools/check-lab.mjs it needs no network: the lab's Google Fonts stylesheet is answered with an empty one, any
// other request that is not a local file fails the run, and Chromium resolves no host names. Any page error or console
// error, on the page or in the lab it embeds, fails it too, and so does anything on the page's problem line.
//
// Exit status: 0 when the files are written (with --check, when they match), 1 when the page cannot draw them or they
// differ, 2 when the tool cannot run.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PAGE = 'logo/logo.html', SETTINGS = 'logo/take-a-logo.json', LAB = 'design/mocks/glyphs.html';
const DARK = ['#efe9e2', '#f2803f']; // the lab's dark-theme --ink and --heat
const PNG_WIDTH = 2048;

const args = process.argv.slice(2);
const check = args[0] === '--check';
if (args.length > (check ? 1 : 0)) {
  console.error('usage: node tools/logo.mjs [--check]');
  process.exit(2);
}

const read = (f) => readFileSync(resolve(ROOT, f));
const text = (f) => read(f).toString('utf8');
const firstLine = (e) => String(e?.message ?? e).split('\n')[0];

// The two copies: a page's block, `<script type=".." id="..">` to its end tag, as it must be.
const block = (html, id, tag, body) => {
  const re = new RegExp(`<script [^>]*id="${id}"[^>]*>[^]*?</script>`, 'g');
  if (html.match(re)?.length !== 1) throw new Error(`no single block "${id}"`);
  if (body.includes('</script')) throw new Error(`the block "${id}" cannot hold </script`);
  return html.replace(re, () => `${tag}\n${body}</script>`);
};
const withTake = (html) => block(html, 'take', '<script type="application/json" id="take">', text(SETTINGS));
const withWordmark = (html, svg, f) => {
  const n = (v) => +v.toFixed(4);
  return block(html, 'wordmark', `<script type="image/svg+xml" id="wordmark" data-x="${n(f.x)}" data-y="${n(f.y)}" ` +
    `data-cap="${n(f.cap)}" data-width="${n(f.width)}" data-heat="${f.heat}">`, svg);
};

let chromium, browser;
try {
  ({ chromium } = await import('playwright'));
  browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND'] });
} catch (e) {
  console.error(`logo: cannot start Playwright's headless Chromium (${firstLine(e)}).`);
  console.error('logo: run `make setup` first.');
  process.exit(2);
}

const problems = [];
let files = null;
try {
  // The page with its copy of the settings brought up to date.
  const html = withTake(text(PAGE)), pageUrl = pathToFileURL(resolve(ROOT, PAGE)).href;
  if (check && html !== text(PAGE)) problems.push(`${PAGE}'s copy of the settings is not ${SETTINGS}`);

  const page = await (await browser.newContext({ colorScheme: 'light' })).newPage();
  await page.route(/^(?!file:)/, (route) => {
    const url = route.request().url();
    if (url.startsWith('https://fonts.googleapis.com/')) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    if (!/^(data|blob):/.test(url)) problems.push(`request to the network refused: ${url}`);
    return route.abort('blockedbyclient');
  });
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console error: ${m.text()}`); });
  // `make logo` draws from that page without writing it yet; the check opens the committed one, from disk.
  if (!check) await page.route(pageUrl, (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }));
  await page.goto(pageUrl, { waitUntil: 'load' });
  await page.waitForFunction(() => document.documentElement.dataset.drawn || !document.getElementById('problem').hidden, null, { timeout: 30000 });
  // Every picture on the page must have been drawn: a failed one is on the problem line, which stays.
  const noProblem = async () => {
    const said = await page.evaluate(() => (document.getElementById('problem').hidden ? null : document.getElementById('problem').textContent));
    if (said !== null) throw new Error(`${PAGE} says: ${said}`);
  };
  await noProblem();

  // The settings from the file, whatever the page's copy says, so a change to either shows; each with its control.
  const take = JSON.parse(text(SETTINGS));
  const controls = await page.evaluate(() => [...document.querySelectorAll('#logo input')].map((el) => (el.type === 'range' ? el.id : el.name)));
  const keys = Object.keys(take).filter((k) => k !== 'copyright');
  for (const k of keys) if (!controls.includes(k)) problems.push(`${SETTINGS} has ${k}, which has no control on ${PAGE}`);
  for (const k of new Set(controls)) if (!keys.includes(k)) problems.push(`${PAGE} has a control for ${k}, which ${SETTINGS} lacks`);

  // Every canvas must hold ink: a drawing that was never made throws nothing. Ink is any pixel unlike the canvas's
  // corner, which no drawing reaches; the watch canvas holds two wordmarks, one above the other. `redrawn` clears them
  // all first, so ink left from an earlier drawing does not count.
  await page.evaluate(() => {
    const blank = () => [...document.querySelectorAll('canvas')].flatMap((cv) => {
      const parts = cv.id === 'watch' ? [['its upper wordmark', 0, 60], ['its lower wordmark', 60, cv.height - 60]] : [['', 0, cv.height]];
      return parts.filter(([, y, h]) => {
        const px = new Uint32Array(cv.getContext('2d').getImageData(0, y, cv.width, h).data.buffer);
        return px.every((v) => v === px[0]);
      }).map(([part]) => `#${cv.id}${part && `, ${part}`}`);
    });
    const redrawn = async () => {
      for (const cv of document.querySelectorAll('canvas')) cv.width = cv.width;
      await window.sauunaLogo.drawn();
      return blank();
    };
    window.__logoCheck = { blank, redrawn };
  });
  const noBlank = (ids, when) => { if (ids.length) throw new Error(`${PAGE} leaves blank, ${when}: ${ids.join('; ')}`); };
  noBlank(await page.evaluate(() => window.__logoCheck.blank()), 'as opened');

  const out = await page.evaluate(async ({ take, DARK, PNG_WIDTH }) => {
    window.sauunaLogo.load(take);
    const blank = await window.__logoCheck.redrawn();
    const logo = await window.sauunaLogo.current();
    return { blank, svg: logo.svg(), png: await logo.png(PNG_WIDTH), darkSvg: logo.svg(...DARK), darkPng: await logo.png(PNG_WIDTH, ...DARK), frame: logo.frame() };
  }, { take, DARK, PNG_WIDTH });
  noBlank(out.blank, `in ${SETTINGS}`);
  const bytes = (dataUrl) => Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
  files = [
    ...(check ? [] : [[PAGE, Buffer.from(html)]]),
    ['logo/sauuna-logo.svg', Buffer.from(out.svg)],
    ['logo/sauuna-logo.png', bytes(out.png)],
    ['logo/sauuna-logo-on-dark.svg', Buffer.from(out.darkSvg)],
    ['logo/sauuna-logo-on-dark.png', bytes(out.darkPng)],
    [LAB, Buffer.from(withWordmark(text(LAB), out.svg, out.frame))],
  ];

  if (check) {
    for (const [f, data] of files) {
      if (!read(f).equals(data)) problems.push(f === LAB ? `${f}'s copy of the logo is not what ${PAGE} draws` : `${f} is not what ${PAGE} draws from ${SETTINGS}`);
    }
    // The controls: each slider moved to an end, each choice to another, and other letters, must change the drawing,
    // the whole page redrawing each time, no canvas blank; Back to the logo must bring it back. (Not when the drawing itself is
    // wrong, which says enough.)
    const dead = problems.length ? [] : await page.evaluate(async (svg) => {
      const dead = [];
      const now = async (at) => {
        for (const id of await window.__logoCheck.redrawn()) dead.push(`${at} leaves ${id} blank`);
        return (await window.sauunaLogo.current()).svg();
      };
      const reset = async (after) => { document.getElementById('reset').click(); if (await now(`Back to the logo, after ${after},`) !== svg) dead.push(`Back to the logo does not undo ${after}`); };
      for (const el of document.querySelectorAll('#logo input[type=range]')) {
        el.value = +el.value - el.min > el.max - el.value ? el.min : el.max;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        if (await now(`${el.id} at ${el.value}`) === svg) dead.push(`${el.id} does nothing`);
        await reset(el.id);
      }
      for (const group of document.querySelectorAll('#logo [role=radiogroup], #base')) {
        const el = group.querySelector('input:not(:checked)');
        el.click();
        if (await now(`${el.name} at ${el.value}`) === svg) dead.push(`${el.name} does nothing`);
        await reset(el.name);
      }
      return dead;
    }, out.svg);
    for (const d of dead) problems.push(`the controls of ${PAGE}: ${d}`);
  }
  await noProblem();
} catch (e) {
  problems.push(`the run stopped: ${firstLine(e)}`);
} finally {
  await browser.close().catch(() => {});
}

if (problems.length) {
  for (const p of problems) console.error(`logo: FAIL ${p}`);
  if (check) console.error('logo: if the logo is meant to change, run `make logo`, then `make site`, and commit what they write');
  process.exit(1);
}
if (check) console.log(`logo: ${PAGE} draws logo/ byte for byte, the lab shows the same drawing, and every control changes it`);
else for (const [f, data] of files) {
  writeFileSync(resolve(ROOT, f), data);
  console.log(`logo: wrote ${f} (${data.length} bytes)`);
}
console.log('logo: OK');
