#!/usr/bin/env node
// Checks that the glyph lab loads and draws: opens it from disk in headless Chromium, fails on any page
// error, console error or failed request, and checks that every cell of the glyph sheet and of the
// alternates has ink in it. Then it loads the Take A preset, the settings the font is exported from, and
// checks the glyph sheet again, so a glyph that only Take A draws (the curved 7, say) cannot break unseen.
//
//   node tools/check-lab.mjs [path/to/glyphs.html]    (default: design/mocks/glyphs.html)
//
// The check never touches the network, at two levels. Requests: the lab's stylesheet from Google Fonts is
// answered with an empty one, so the page falls back to system fonts (the fog ladder's comparison faces
// are the only users); any other request that is not a local file is refused and fails the check, so a
// new dependency on the network shows here rather than as a flaky run. Below the requests: Chromium
// resolves no host name at all (`--host-resolver-rules`), so nothing the routing does not see, such as
// the lab's two `<link rel="preconnect">` hints, can open a connection either. A file:// page needs no
// resolution, and a request answered by the routing never reaches the resolver.
//
// Exit status: 0 when the lab passes, 1 when it fails, 2 when the check itself cannot run.

import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const labPath = resolve(process.argv[2] ?? 'design/mocks/glyphs.html');
if (!existsSync(labPath)) {
  console.error(`check-lab: no such file: ${labPath}`);
  process.exit(2);
}

// Glyphs the sheet must hold. The figures are what the sauna app needs first, so their absence is a
// failure even if the sheet is otherwise drawn. The full set grows with the lab (#2), so it is not pinned.
const REQUIRED = [...'0123456789'];
// A cell holds the three guide lines whatever happens, so "drawn" means ink-coloured pixels, and this
// many of them: the smallest glyph (the middle dot, in a 172 px cell) has about 250, and about 150 in
// Take A.
const MIN_INK_PIXELS = 30;
// The preset of the second pass: the owner's take, the one the font is generated from.
const TAKE = 'Take A';
// After the load, how long to keep listening for errors: past the first tick of the dials' timer (1 s)
// and the redraw once the web fonts settle.
const SETTLE_MS = 1500;

const problems = [];
const external = new Set();

// Imported here rather than at the top, so that a missing `node_modules` gets the hint, not a stack trace.
let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch (e) {
  console.error(`check-lab: cannot load Playwright (${e.message.split('\n')[0]}).`);
  console.error('check-lab: run `make setup` first.');
  process.exit(2);
}

let browser;
try {
  browser = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND'] });
} catch (e) {
  console.error(`check-lab: cannot start headless Chromium (${e.message.split('\n')[0]}).`);
  console.error(process.platform === 'linux'
    ? 'check-lab: run `make setup` first (it installs Chromium\'s system libraries too, with sudo).'
    : 'check-lab: run `make setup` first.');
  process.exit(2);
}

try {
  // A fixed light scheme and viewport, so the ink colour and the layout do not depend on the machine.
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
  page.on('console', (m) => {
    if (m.type() === 'error') {
      const at = m.location();
      problems.push(`console error: ${m.text()}${at?.url ? ` (${at.url.split('/').pop()}:${at.lineNumber + 1})` : ''}`);
    }
  });
  page.on('requestfailed', (r) => {
    if (!external.has(r.url())) problems.push(`request failed: ${r.url()} (${r.failure()?.errorText})`);
  });

  await page.goto(pathToFileURL(labPath).href, { waitUntil: 'load' });
  await page.waitForTimeout(SETTLE_MS);

  // Every canvas the selector finds, with its label and its count of ink-coloured pixels.
  const inkOf = (selector) => page.evaluate(({ selector }) => {
    const parse = (css) => (css.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
    const ink = parse(getComputedStyle(document.body).color);
    return [...document.querySelectorAll(selector)].map((cv) => {
      const { data } = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 200 && Math.abs(data[i] - ink[0]) + Math.abs(data[i + 1] - ink[1]) + Math.abs(data[i + 2] - ink[2]) < 60) n++;
      }
      return { glyph: cv.getAttribute('aria-label'), ink: n };
    });
  }, { selector });

  // Checks one set of cells, reports it, and returns nothing; `figures` also asks for 0 to 9 among them.
  const report = [];
  const check = (name, cells, { figures = false } = {}) => {
    if (cells.length === 0) problems.push(`${name} has no cells`);
    if (figures) {
      const have = new Set(cells.map((c) => c.glyph));
      const missing = REQUIRED.filter((g) => !have.has(g));
      if (missing.length) problems.push(`${name} lacks ${missing.join(' ')}`);
    }
    const blank = cells.filter((c) => c.ink < MIN_INK_PIXELS);
    for (const c of blank) problems.push(`${name}: cell "${c.glyph}" is blank (${c.ink} ink pixels)`);
    const least = cells.reduce((a, c) => (!a || c.ink < a.ink ? c : a), null);
    report.push(`${name}: ${cells.length - blank.length}/${cells.length} cells drawn` +
      (least ? ` (least ink: "${least.glyph}", ${least.ink} px)` : ''));
  };

  check('glyph sheet', await inkOf('#sheet canvas'), { figures: true });
  // Every alternate, whatever the row holds: its labels change with the lab (#19).
  check('alternates', await inkOf('#alts canvas'));

  // The second pass: Take A, through its preset button, as the owner loads it. The click schedules a
  // redraw for the next animation frame; two frames later it has run.
  const take = page.locator(`#presets button[data-preset="${TAKE}"]`);
  if (await take.count() === 1) {
    await take.click();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    check(`glyph sheet in ${TAKE}`, await inkOf('#sheet canvas'), { figures: true });
  } else {
    problems.push(`no "${TAKE}" preset button (#presets button[data-preset="${TAKE}"])`);
  }
  for (const url of external) problems.push(`request to the network refused: ${url}`);

  console.log(`check-lab: ${labPath}`);
  for (const line of report) console.log(`check-lab: ${line}`);
} finally {
  await browser.close();
}

if (problems.length) {
  for (const p of problems) console.error(`check-lab: FAIL ${p}`);
  process.exit(1);
}
console.log('check-lab: OK');
