#!/usr/bin/env node
// Checks that the glyph lab loads and draws: opens it from disk in headless Chromium, fails on any page
// error, console error or failed request, and checks that every cell of the glyph sheet has ink in it.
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

import { chromium } from 'playwright';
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
// many of them: the smallest glyph (the middle dot, in a 172 px cell) has about 250.
const MIN_INK_PIXELS = 30;
// After the load, how long to keep listening for errors: past the first tick of the dials' timer (1 s)
// and the redraw once the web fonts settle.
const SETTLE_MS = 1500;

const problems = [];
const external = new Set();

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

  const sheet = await page.evaluate(({ minInk }) => {
    const parse = (css) => (css.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
    const ink = parse(getComputedStyle(document.body).color);
    const cells = [...document.querySelectorAll('#sheet canvas')].map((cv) => {
      const { data } = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      let n = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] > 200 && Math.abs(data[i] - ink[0]) + Math.abs(data[i + 1] - ink[1]) + Math.abs(data[i + 2] - ink[2]) < 60) n++;
      }
      return { glyph: cv.getAttribute('aria-label'), ink: n };
    });
    return { cells, blank: cells.filter((c) => c.ink < minInk) };
  }, { minInk: MIN_INK_PIXELS });

  if (sheet.cells.length === 0) problems.push('the glyph sheet (#sheet) has no cells');
  const have = new Set(sheet.cells.map((c) => c.glyph));
  const missing = REQUIRED.filter((g) => !have.has(g));
  if (missing.length) problems.push(`the glyph sheet lacks ${missing.join(' ')}`);
  for (const c of sheet.blank) problems.push(`glyph sheet cell "${c.glyph}" is blank (${c.ink} ink pixels)`);
  for (const url of external) problems.push(`request to the network refused: ${url}`);

  const inked = sheet.cells.length - sheet.blank.length;
  console.log(`check-lab: ${labPath}`);
  const least = sheet.cells.reduce((a, c) => (!a || c.ink < a.ink ? c : a), null);
  console.log(`check-lab: glyph sheet ${inked}/${sheet.cells.length} cells drawn` +
    (least ? ` (least ink: "${least.glyph}", ${least.ink} px)` : ''));
} finally {
  await browser.close();
}

if (problems.length) {
  for (const p of problems) console.error(`check-lab: FAIL ${p}`);
  process.exit(1);
}
console.log('check-lab: OK');
