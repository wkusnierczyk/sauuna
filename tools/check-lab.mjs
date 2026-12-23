#!/usr/bin/env node
// Checks that the glyph lab loads and draws: opens it from disk in headless Chromium, fails on any page
// error, console error or failed request, checks that the glyph sheet holds the 0.1.0 character set in
// the order of design.md §12.1, and that every cell of the sheet and of the alternates has ink in it. Then
// it loads the Take A preset, the settings the font is exported from, and checks the glyph sheet again, so
// a glyph that only Take A draws (the curved 7, say) cannot break unseen. Last, under every preset and three
// settings made through the controls, it checks the rules of §12.1 for the punctuation off the baseline,
// numerically, from the lab's skeletons and its drawn ink.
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

// The glyphs the sheet must hold, in this order: the 0.1.0 character set of design.md §12.1 (capitals,
// lowercase, the umlauts, the figures, then the space and the marks the sauna app shows). A cell is named
// by its canvas's label, the character itself, except the space's, "space".
const REQUIRED = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzäöü0123456789', 'space',
  ...':·-+/%°.,;!?\'"()′×…–'];
// A cell holds the three guide lines whatever happens, so "drawn" means ink-coloured pixels, and this
// many of them: the smallest glyphs (the period and the middle dot, in a 172 px cell) have about 250,
// and about 150 in Take A. The space has no ink: its cell draws a bracket for its width, so it counts as
// drawn but is left out of the least-ink report, which names the smallest real glyph.
const MIN_INK_PIXELS = 30;
// The punctuation rules' positions in the skeletons hold to this, in cap-height units: they are exact, so
// this only allows for floating point.
const EPS = 1e-9;
// The ink, as the lab draws it at 2000 px a cap height, holds to a pixel (and a little for rounding).
const INK_EPS = 1 / 2000 + 1e-9;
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

  // Checks one set of cells and reports it; `set` also asks for the character set, in its order.
  const check = (name, cells, { set = false } = {}) => {
    if (cells.length === 0) problems.push(`${name} has no cells`);
    if (set) {
      const have = cells.map((c) => c.glyph);
      const missing = REQUIRED.filter((g) => !have.includes(g));
      const extra = have.filter((g) => !REQUIRED.includes(g));
      if (missing.length) problems.push(`${name} lacks ${missing.join(' ')}`);
      if (extra.length) problems.push(`${name} has cells outside the set: ${extra.join(' ')}`);
      if (!missing.length && !extra.length && have.join('\u0000') !== REQUIRED.join('\u0000')) {
        const i = have.findIndex((g, k) => g !== REQUIRED[k]);
        problems.push(`${name} is out of the order of design.md §12.1: cell ${i + 1} is "${have[i]}", not "${REQUIRED[i]}"`);
      }
    }
    for (const c of cells.filter((c) => c.bad)) problems.push(`${name}: cell "${c.glyph}" ${c.bad}`);
    const blank = cells.filter((c) => !c.bad && c.ink < MIN_INK_PIXELS);
    for (const c of blank) problems.push(`${name}: cell "${c.glyph}" is blank (${c.ink} ink pixels)`);
    const drawn = cells.filter((c) => !c.bad && c.ink >= MIN_INK_PIXELS);
    const least = cells.filter((c) => !c.bad && c.glyph !== 'space').reduce((a, c) => (!a || c.ink < a.ink ? c : a), null);
    report.push(`${name}: ${drawn.length}/${cells.length} cells drawn` +
      (least ? ` (least ink: "${least.glyph}", ${least.ink} px)` : ''));
  };

  check('glyph sheet', await cellsOf('#sheet canvas'), { set: true });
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
    check(`glyph sheet in ${TAKE}`, await cellsOf('#sheet canvas'), { set: true });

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
  // The punctuation off the baseline (design.md §12.1), from the lab's skeletons and its drawn ink, exposed read-only
  // as window.sauunaGeometry. A mark at Match: the colon's dots and the semicolon's upper dot at the centres of the
  // 8's bowls, - – + × · centred on the 8's waist, the ink of ° ′ ' " ending at the cap height (1). A mark at Own or
  // Follow: the same at the height of its own share (Follow: moved as far as the 8's waist from 0.54), read from the
  // controls; for ° ′ ' " the share's height plus half a weight. Positions in the skeletons hold to EPS; the ink, as
  // drawn at 2000 px a cap height, to a pixel. Under every preset, and three settings made through the controls: Heavy
  // with a strong short taper on the upper ends, and Take A with flat terminals, and with marks at Own and Follow.
  await (async () => {
    const presets = await page.locator('#presets button[data-preset]').evaluateAll((bs) => bs.map((b) => b.dataset.preset));
    if (!presets.length) return problems.push('found no presets for the punctuation rules');
    if (!(await page.evaluate(() => typeof window.sauunaGeometry?.ink === 'function'))) return problems.push('the lab exposes no window.sauunaGeometry');
    const slider = (id, v) => page.evaluate(([id, v]) => {
      const el = document.getElementById(id);
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, [id, v]);
    const radio = (id) => page.locator(`label[for="${id}"]`).click({ timeout: CLICK_MS });
    const preset = (name) => page.locator(`#presets button[data-preset="${name}"]`).click({ timeout: CLICK_MS });
    const settings = [
      ...presets.map((name) => [name, () => preset(name)]),
      // Heavy's weight with a short strong taper: the stroke's body rises above its thinned tip (taper × w/2 > length)
      ['Heavy, taper 0.85 over 0.05 on the upper ends', async () => { await preset('Heavy'); await slider('taper', 0.85); await slider('taperLength', 0.05); await radio('taperAt_top'); }],
      [`${TAKE}, flat terminals`, async () => { await preset(TAKE); await radio('terminals_flat'); }],
      [`${TAKE}, marks at Own and Follow`, async () => {
        await preset(TAKE);
        for (const k of ['hyphen', 'colon', 'quote', 'degree']) await radio(`waistFrom_${k}_own`);
        for (const k of ['times', 'middot', 'prime']) await radio(`waistFrom_${k}_follow`);
        await slider('waist_quote', 0.9);
        await slider('waist_colon', 0.4);
      }],
    ];
    let rules = 0;
    for (const [name, apply] of settings) {
      try {
        await apply();
      } catch (e) {
        problems.push(`could not set "${name}": ${firstLine(e)}`);
        continue;
      }
      const out = await page.evaluate(() => {
        const G = window.sauunaGeometry, num = (id) => +document.getElementById(id).value;
        const from = (k) => document.querySelector(`input[name="waistFrom_${k}"]:checked`)?.value;
        const w = num('weight'), figY = (s) => w / 2 + (1 - w) * s, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
        const share = (k, hung) => { const v = num(`waist_${k}`), r = from(k) === 'own' ? v : v + (num('waist') - 0.54); return hung ? clamp(r, 0.5, 1) : clamp(r, 0.1, 0.9); };
        const ys = (l) => l.map((p) => p[1]), mean = (a, b) => (a + b) / 2;
        const [top, bot] = G.glyph('8').c, waist = Math.min(...ys(top));
        const bowls = [mean(Math.min(...ys(bot)), Math.max(...ys(bot))), mean(Math.min(...ys(top)), Math.max(...ys(top)))];
        const res = [], at = (glyph, rule, ink, pairs) => res.push({ glyph, rule, ink, dev: Math.max(...pairs.map(([g, v]) => Math.abs(g - v))), pairs });
        // the colon's dots, and the semicolon's upper dot like the colon's upper dot
        const cm = figY(share('colon', false)), dots = from('colon') === 'match' ? bowls : [(w / 2 + cm) / 2, (cm + 1 - w / 2) / 2];
        const where = from('colon') === 'match' ? "at the 8's bowl centres" : `at its own waist's half centres (share ${share('colon', false).toFixed(3)})`;
        at(':', `dots ${where}`, false, G.glyph(':').dots.map((d) => d[1]).sort((a, b) => a - b).map((y, i) => [y, dots[i]]));
        at(';', `upper dot ${where}`, false, [[Math.max(...G.glyph(';').dots.map((d) => d[1])), dots[1]]]);
        // centred marks
        const centre = (k) => (from(k) === 'match' ? [waist, "on the 8's waist"] : [figY(share(k, false)), `at its own share (${from(k)}, ${share(k, false).toFixed(3)})`]);
        for (const [ch, k] of [['-', 'hyphen'], ['–', 'endash']]) { const [y, r] = centre(k); at(ch, r, false, G.glyph(ch).d[0].map((p) => [p[1], y])); }
        { const [y, r] = centre('plus'), d = G.glyph('+').d; at('+', r, false, [[mean(...ys(d[0])), y], [mean(...ys(d[1])), y]]); }
        { const [y, r] = centre('times'); at('×', r, false, G.glyph('×').d.map((l) => [mean(...ys(l)), y])); }
        { const [y, r] = centre('middot'); at('·', r, false, [[G.glyph('·').dots[0][1], y]]); }
        // hanging marks, by their drawn ink
        for (const [ch, k] of [['°', 'degree'], ['′', 'prime'], ["'", 'quote'], ['"', 'dquote']]) {
          const m = from(k) === 'match', want = m ? 1 : figY(share(k, true)) + w / 2;
          at(ch, m ? 'ink top at the cap height' : `ink top at its own share (${from(k)}, ${share(k, true).toFixed(3)}) plus half a weight`, true, [[G.ink(ch)[3], want]]);
        }
        return res;
      });
      for (const { glyph, rule, ink, dev, pairs } of out) {
        rules++;
        if (!(dev <= (ink ? INK_EPS : EPS))) problems.push(`in ${name}, ${glyph} ${rule}: ${pairs.map(([g, v]) => `${g} against ${v}`).join(', ')}`);
      }
    }
    report.push(`punctuation off the baseline: ${rules} rules checked in ${settings.length} settings (${settings.map((s) => s[0]).join('; ')})`);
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
