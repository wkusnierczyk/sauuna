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
// Every failure is reported, never thrown: whatever goes wrong inside the page or the check, the
// problems found so far print as FAIL lines and the exit status is 1.
//
// Exit status: 0 when the lab passes, 1 when it fails, 2 when the check itself cannot run.

import { existsSync, readFileSync } from 'node:fs';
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
// The preset of the second pass: the owner's take, the one the font is generated from, and its saved
// settings, which the lab's preset reproduces (CLAUDE.md, saved takes).
const TAKE = 'Take A';
const TAKE_FILE = new URL('../design/takes/take-a.json', import.meta.url);
// After the load, how long to keep listening for errors: past the first tick of the dials' timer (1 s)
// and the redraw once the web fonts settle.
const SETTLE_MS = 1500;
// How long the Take A pass waits: for the click, for the sheet to change, and for it to settle.
const CLICK_MS = 2000;
const REDRAW_MS = 5000;
const POLL_MS = 100;

const problems = [];
const report = [];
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
    ? 'check-lab: run `make setup` first (on Debian and Ubuntu it installs Chromium\'s system libraries too, with sudo).'
    : 'check-lab: run `make setup` first.');
  process.exit(2);
}

const firstLine = (e) => String(e?.message ?? e).split('\n')[0];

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

  // Two helpers in the page, under one name of ours. `cells` reads every canvas the selector finds: its
  // label, its count of ink-coloured pixels, a hash of its pixels, and whether it can be read at all
  // (a canvas of zero size, or one without a 2D context, is a problem of its own, not an exception).
  await page.evaluate(() => {
    const parse = (css) => (css.match(/\d+(\.\d+)?/g) || []).slice(0, 3).map(Number);
    const cells = (selector) => {
      const ink = parse(getComputedStyle(document.body).color);
      return [...document.querySelectorAll(selector)].map((cv, k) => {
        const glyph = cv.getAttribute('aria-label') ?? `#${k + 1}`;
        if (!cv.width || !cv.height) return { glyph, ink: 0, hash: 'empty', bad: `has a canvas of ${cv.width}×${cv.height}` };
        const ctx = cv.getContext('2d');
        if (!ctx) return { glyph, ink: 0, hash: 'none', bad: 'has no 2D context' };
        const { data } = ctx.getImageData(0, 0, cv.width, cv.height);
        let n = 0, h = 2166136261;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] > 200 && Math.abs(data[i] - ink[0]) + Math.abs(data[i + 1] - ink[1]) + Math.abs(data[i + 2] - ink[2]) < 60) n++;
          h = Math.imul(h ^ (data[i] | (data[i + 1] << 8) | (data[i + 2] << 16) | (data[i + 3] << 24)), 16777619);
        }
        return { glyph, ink: n, hash: (h >>> 0).toString(16) };
      });
    };
    window.__sauunaCheck = { cells, fingerprint: () => cells('#sheet canvas').map((c) => c.hash).join(' ') };
  });
  const cellsOf = (selector) => page.evaluate((s) => window.__sauunaCheck.cells(s), selector);

  // Checks one set of cells and reports it; `figures` also asks for 0 to 9 among them.
  const check = (name, cells, { figures = false } = {}) => {
    if (cells.length === 0) problems.push(`${name} has no cells`);
    if (figures) {
      const have = new Set(cells.map((c) => c.glyph));
      const missing = REQUIRED.filter((g) => !have.has(g));
      if (missing.length) problems.push(`${name} lacks ${missing.join(' ')}`);
    }
    for (const c of cells.filter((c) => c.bad)) problems.push(`${name}: cell "${c.glyph}" ${c.bad}`);
    const blank = cells.filter((c) => !c.bad && c.ink < MIN_INK_PIXELS);
    for (const c of blank) problems.push(`${name}: cell "${c.glyph}" is blank (${c.ink} ink pixels)`);
    const drawn = cells.filter((c) => !c.bad && c.ink >= MIN_INK_PIXELS);
    const least = cells.filter((c) => !c.bad).reduce((a, c) => (!a || c.ink < a.ink ? c : a), null);
    report.push(`${name}: ${drawn.length}/${cells.length} cells drawn` +
      (least ? ` (least ink: "${least.glyph}", ${least.ink} px)` : ''));
  };

  check('glyph sheet', await cellsOf('#sheet canvas'), { figures: true });
  // Every alternate, whatever the row holds: its labels change with the lab (#19).
  check('alternates', await cellsOf('#alts canvas'));

  // The second pass: Take A, through its preset button, as the owner loads it. The sheet must change
  // (however the lab schedules its redraw), then hold still for two reads in a row, before it is read;
  // and the controls must show Take A's saved settings.
  await (async () => {
    const take = page.locator(`#presets button[data-preset="${TAKE}"]`);
    const found = await take.count();
    if (found !== 1) return problems.push(`found ${found} "${TAKE}" preset buttons, not one`);
    const before = await page.evaluate(() => window.__sauunaCheck.fingerprint());
    try {
      await take.click({ timeout: CLICK_MS });
    } catch (e) {
      return problems.push(`could not click the "${TAKE}" preset: ${firstLine(e)}`);
    }
    try {
      await page.waitForFunction((b) => window.__sauunaCheck.fingerprint() !== b, before, { timeout: REDRAW_MS, polling: POLL_MS });
    } catch {
      return problems.push(`the glyph sheet did not change after loading ${TAKE} (waited ${REDRAW_MS / 1000} s)`);
    }
    try {
      await page.waitForFunction(() => {
        const now = window.__sauunaCheck.fingerprint(), same = now === window.__sauunaCheck.last;
        window.__sauunaCheck.last = now;
        return same;
      }, null, { timeout: REDRAW_MS, polling: POLL_MS });
    } catch {
      return problems.push(`the glyph sheet did not settle after loading ${TAKE} (waited ${REDRAW_MS / 1000} s)`);
    }
    check(`glyph sheet in ${TAKE}`, await cellsOf('#sheet canvas'), { figures: true });

    // Each slider whose id is a setting of the saved take shows that setting, within half its step.
    const saved = JSON.parse(readFileSync(TAKE_FILE, 'utf8'));
    const sliders = await page.evaluate((keys) => keys.map((k) => {
      const el = document.getElementById(k);
      return el && el.type === 'range' ? { k, v: +el.value, step: +el.step || 0.001 } : null;
    }).filter(Boolean), Object.keys(saved).filter((k) => typeof saved[k] === 'number'));
    const off = sliders.filter(({ k, v, step }) => Math.abs(v - saved[k]) > step / 2 + 1e-9);
    if (sliders.length === 0) problems.push(`no slider of the lab matches a setting of ${TAKE}`);
    for (const { k, v } of off) problems.push(`the controls do not show ${TAKE}: ${k} is ${v}, ${TAKE} has ${saved[k]}`);
    report.push(`controls in ${TAKE}: ${sliders.length - off.length}/${sliders.length} sliders match design/takes/take-a.json`);
  })();
  for (const url of external) problems.push(`request to the network refused: ${url}`);
} catch (e) {
  problems.push(`the check stopped: ${firstLine(e)}`);
} finally {
  await browser.close().catch(() => {});
}

console.log(`check-lab: ${labPath}`);
for (const line of report) console.log(`check-lab: ${line}`);
if (problems.length) {
  for (const p of problems) console.error(`check-lab: FAIL ${p}`);
  process.exit(1);
}
console.log('check-lab: OK');
