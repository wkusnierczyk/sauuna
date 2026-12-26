#!/usr/bin/env node
// Checks that the glyph lab loads and draws: opens it from disk in headless Chromium, fails on any page
// error, console error or failed request, checks that the glyph sheet holds the 0.1.0 character set in
// the order of design.md §12.1, and that every cell of the sheet and of the alternates has ink in it. Then
// it loads the Take A preset, the settings the font is exported from, checks that every setting is the saved take's
// and that the controls show it, and checks the glyph sheet again, so a glyph that only Take A draws (the curved 7,
// say) cannot break unseen. Last, under every preset and three
// settings made through the controls, it checks the rules of §12.1 for the punctuation off the baseline,
// numerically, from the lab's skeletons and its drawn ink; and under every preset and one more setting, the
// families of shared heights of design.md §4 and §7 (#26): lowercase, capital and figure middles, the rounds on the
// baseline and the x-height, P's and R's bowls, the comma's depth, the springs of arches and bowls, the dots. Under
// every preset, and Take A with flat terminals and with taper, no glyph's drawn ink passes its advance, and at the ends
// of the controls the r is sound by rules of its own (#38), and the joints of stems and curves are clean (#47). And
// a saved state from before the logo left the lab (#21) loads with its logo settings dropped, and one with a Waists mode
// its row does not offer loads it as Own (#34). And the bar that saves
// the owner's choices (#33) sends them when asked, and only then, to a stand-in for the artifact's database.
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

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const labPath = resolve(process.argv[2] ?? 'design/mocks/glyphs.html');
if (!existsSync(labPath)) {
  console.error(`check-lab: no such file: ${labPath}`);
  process.exit(2);
}

// The glyphs the sheet must hold, in this order: the 0.1.0 character set of design.md §12.1 (capitals,
// lowercase, the umlauts, capital and lowercase, the figures, then the space and the marks the sauna app shows). A cell is named
// by its canvas's label, the character itself, except the space's, "space".
const REQUIRED = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÄÖÜäöü0123456789', 'space',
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
// Past the lab's delay before an auto-save (800 ms), so that what it would send has been sent.
const QUIET_MS = 1000;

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
  const newContext = () => browser.newContext({ colorScheme: 'light', viewport: { width: 1280, height: 900 } });
  // A page of a context, with the network refused and every error reported.
  const newPage = async (context) => {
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
    return page;
  };
  const page = await newPage(await newContext());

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

    // Every setting the lab now has, but for those that only change the view, is the saved take's: none differs, none
    // is missing from either. And each control of a setting shows it: a slider within half its step, a choice by its
    // checked button.
    const saved = JSON.parse(readFileSync(TAKE_FILE, 'utf8'));
    const { fog, dialPixels, dialPage, ...now } = await page.evaluate(() => JSON.parse(localStorage.getItem('sauuna-lab-v1')));
    const keys = [...new Set([...Object.keys(saved), ...Object.keys(now)])];
    const differ = keys.filter((k) => !isDeepStrictEqual(now[k], saved[k]));
    for (const k of differ) problems.push(`the ${TAKE} preset is not design/takes/take-a.json: ${k} is ${now[k]}, the file has ${saved[k]}`);
    const controls = await page.evaluate((keys) => keys.map((k) => {
      const el = document.getElementById(k);
      if (el?.type === 'range') return { k, v: +el.value, step: +el.step || 0.001 };
      const radios = [...document.getElementsByName(k)];
      return radios.length ? { k, v: radios.find((r) => r.checked)?.value } : null;
    }).filter(Boolean), Object.keys(saved));
    const off = controls.filter(({ k, v, step }) => (step ? !(Math.abs(v - saved[k]) <= step / 2 + 1e-9) : v !== String(saved[k])));
    if (controls.length === 0) problems.push(`no control of the lab matches a setting of ${TAKE}`);
    for (const { k, v } of off) problems.push(`the controls do not show ${TAKE}: ${k} is ${v}, ${TAKE} has ${saved[k]}`);
    report.push(`settings in ${TAKE}: ${keys.length - differ.length}/${keys.length} are design/takes/take-a.json's, and ${controls.length - off.length}/${controls.length} controls show them`);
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
  // The families of shared heights (#26, design.md §4 and §7, Waists), from the skeletons (window.sauunaGeometry),
  // to EPS, under every preset and one setting made through the controls far from them all. Each rule compares
  // stroke centre lines (all strokes are one weight, so their ink lines up too), except the lines, which compare ink:
  // - lowercase middles: the bar closing a's bowl (its top) and e's bar on the centre line of the s's middle (where
  //   its two bowls meet, on its vertical centre line);
  // - rounds on the baseline, the x-height and the cap height, no overshoot: the centre lines of o c e s a d b p q g, of
  //   the bowls of u y, of the arches of n m h r, and of O Q C G D J U S B P R 0 2 3 5 6 8 9 half a weight inside the
  //   lines, and their ink as drawn (strokeInk, round joins) exactly on them, but where a taper thins an open stroke
  //   there: then short of the line by taper × w/2 at most (flat terminals: the centre lines only);
  // - capital middles: B's waist, the bars of E F G H, K's junction, M's vertex, S's waist, X's crossing and Y's fork
  //   on the 8's waist;
  // - figures: the 2's hook (the bottom of the ellipse it is drawn on; its drawn turn into the diagonal above), the 3's middle,
  //   the tops of the bowls of 5 and 6, and - – + · on the 8's waist;
  // - P's and R's bowls deliberately larger than B's lower bowl, and R's as tall as P's;
  // - the comma's ink ends at the parentheses' depth, both as drawn (strokeInk), with any terminals and taper;
  // - the arches of n h m and the bowls of u y spring from their stems at one height (r's arm is not of this family: it
  //   springs higher, by rules of its own, below, #38);
  // - the dots: j's, and the umlauts', at the height of the i's dot: in Take A as it loads, two dots and no waves
  //   (design.md §5), and in every other setting with Waves set to None; the umlauts' two with clear space between their
  //   ink, and centred on their letter as the i's is on its stem. The capitals' (#11): their lowercase's dots, the same
  //   size and distance apart, as high above the cap height as the i's is above the x-height, clear of the letter's ink,
  //   and dots whatever Waves says.
  await (async () => {
    const presets = await page.locator('#presets button[data-preset]').evaluateAll((bs) => bs.map((b) => b.dataset.preset));
    if (!(await page.evaluate(() => typeof window.sauunaGeometry?.metrics === 'function'))) return problems.push('the lab exposes no window.sauunaGeometry.metrics');
    const slider = (id, v) => page.evaluate(([id, v]) => {
      const el = document.getElementById(id);
      el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, [id, v]);
    const preset = (name) => page.locator(`#presets button[data-preset="${name}"]`).click({ timeout: CLICK_MS });
    // Take A's saved settings with some changed, through the lab's loader: for values the sliders' steps cannot hold
    const take = JSON.parse(readFileSync(TAKE_FILE, 'utf8'));
    const load = (o) => page.evaluate((o) => window.sauunaLab.load(o), { ...take, ...o });
    const settings = [
      ...presets.map((name) => [name, () => preset(name)]),
      [`${TAKE} at weight 0.2, x-height 0.6, squareness 2.5, waist 0.5`, async () => {
        await preset(TAKE);
        for (const [id, v] of [['weight', 0.2], ['xheight', 0.6], ['squareness', 2.5], ['waist', 0.5]]) await slider(id, v);
      }],
      // taper: Codex's case on #29 (c's ink about [0.024, 0.776] at Take A's x-height 0.8), and a short strong one
      [`${TAKE}, taper 0.85 over 0.8 at both ends`, () => load({ taper: 0.85, taperLength: 0.8, taperAt: 'both' })],
      // Codex's second case on #29: a short strong taper, where the body above a thinned tip is the lowest ink
      [`${TAKE}, taper 0.85 over 0.05 at both ends`, () => load({ taper: 0.85, taperLength: 0.05, taperAt: 'both' })],
      [`${TAKE}, taper 0.85 over 0.05 on the lower ends`, () => load({ taper: 0.85, taperLength: 0.05, taperAt: 'bottom' })],
      ['Heavy, taper 0.85 over 0.05 on the upper ends', async () => { await preset('Heavy'); await slider('taper', 0.85); await slider('taperLength', 0.05); await page.locator('label[for="taperAt_top"]').click({ timeout: CLICK_MS }); }],
      // the waist's range ends: at 0.66, the Proposal's P (Own 0.44) would leave its bowl smaller than B's lower bowl,
      // so the floor holds it 0.01 taller than it (Take A's, at Own 0.245, stays above the floor)
      ...[0.46, 0.66].map((v) => [`${TAKE} at waist ${v}`, async () => { await preset(TAKE); await slider('waist', v); }]),
      ['Proposal at waist 0.66', async () => { await preset('Proposal'); await slider('waist', 0.66); }],
      // P at Match at the waist's ends (its bowl like B's upper bowl at 0.46, like its lower at 0.66), and the
      // heaviest weight at the highest waist, P at Follow, where a fixed fallback once closed its bowl at the baseline
      ...[0.46, 0.66].map((v) => [`${TAKE} at waist ${v}, P at Match`, () => load({ waist: v, waistFrom_P: 'match' })]),
      [`${TAKE} at weight 0.26, waist 0.66, P at Follow`, () => load({ weight: 0.26, waist: 0.66, waistFrom_P: 'follow' })],
      ['Proposal at weight 0.26, waist 0.66', async () => { await preset('Proposal'); await slider('weight', 0.26); await slider('waist', 0.66); }],
      // R's retired row set apart from P's: R still draws P's bowl
      [`${TAKE}, R's retired row at Own 0.1`, () => load({ waistFrom_R: 'own', waist_R: 0.1 })],
      // the floor's boundary: P at Own exactly the floor's share (waist 0.57, Take A's weight), where rounding decides
      // whether the floor or P's own share draws it; either way the bowl is 0.01 taller than B's lower bowl
      [`${TAKE} at waist 0.57, P at Own on the floor`, () => { const h = (1 - take.weight / 2) - take.weight / 2; return load({ waist: 0.57, waistFrom_P: 'own', waist_P: 1 - (0.57 * h + 0.01) / h }); }],
      // the s's middle a hair off the x-height box's middle, where e's bar is found through a tiny sin (Codex, #29)
      ...[0.49999, 0.5, 0.50001].map((v) => [`${TAKE}, squareness 6, s at Own ${v}`, () => load({ squareness: 6, waistFrom_s: 'own', waist_s: v })]),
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
        const G = window.sauunaGeometry, pen = G.pen(), w = pen.weight, { xheight: X, ascender: ASC } = G.metrics();
        const g = (ch) => G.glyph(ch), ys = (l) => l.map((p) => p[1]), lo = (l) => Math.min(...ys(l)), hi = (l) => Math.max(...ys(l));
        const last = (l) => l[l.length - 1];
        const res = [], at = (family, rule, got, want) => res.push({ family, rule, got, want });
        // where a path crosses its glyph's vertical centre line, between its top and bottom: the middle of s and S
        const middle = (ch) => {
          const gl = g(ch), l = gl.d[0], c = gl.w / 2, top = hi(l), bot = lo(l);
          const m = l.filter((p) => Math.abs(p[0] - c) < 1e-9 && p[1] < top - 1e-9 && p[1] > bot + 1e-9).map((p) => p[1]);
          return m.length ? m.reduce((a, b) => a + b) / m.length : NaN;
        };

        // lowercase middles
        const ms = middle('s'), e = g('e').d[0];
        at('lowercase middles', "a's bowl top on the s's middle", hi(g('a').c[0]), ms);
        at('lowercase middles', "e's bar (left end) on the s's middle", e[0][1], ms);
        at('lowercase middles', "e's bar (right end) on the s's middle", e[1][1], ms);
        // and the bar meets the round at both ends: each end on the e's superellipse (its box rebuilt from the glyph's
        // width, the weight and the x-height), |x'|^n + |y'|^n = 1 to 1e-9
        {
          const ge = g('e'), n = G.metrics().squareness, L = w / 2, R = ge.w - w / 2, B = w / 2, T = X - w / 2;
          const cx = (L + R) / 2, cy = (B + T) / 2, rx = (R - L) / 2, ry = (T - B) / 2;
          for (const [k, side] of [[0, 'left'], [1, 'right']]) {
            const [x, y] = e[k];
            at('lowercase middles', `e's bar (${side} end) on its round`, Math.abs((x - cx) / rx) ** n + Math.abs((y - cy) / ry) ** n, 1);
          }
          // and across it: the ends on opposite sides of the round, mirrored about its centre
          at('lowercase middles', `e's bar ends (${e[0][0]}, ${e[1][0]}) on opposite sides of the centre (${cx}): 1 if so`, e[0][0] < cx - 1e-9 && e[1][0] > cx + 1e-9 ? 1 : 0, 1);
          at('lowercase middles', "e's bar ends mirrored about the round's centre", e[0][0] + e[1][0], 2 * cx);
        }
        // the baseline, the x-height and the cap height, no overshoot: the stroke's centre line half a weight inside the
        // line, and its ink as drawn (G.strokeInk, exact with round joins) on the line; a tapered open stroke thins
        // toward its free ends, so where a taper reaches the round's top or bottom its ink may stop short of the line,
        // by taper × w/2 at most, never past it. Flat terminals draw mitred joins, which strokeInk does not model, and
        // are out of scope (design.md §4.11): for them only the centre line is asserted.
        const shortBy = pen.taper * w / 2, inkToo = pen.terminals !== 'flat';
        const line = (ch, kind, i, side, what, top = X) => {
          const l = g(ch)[kind][i], ink = G.strokeInk(ch)[kind][i][side === 'top' ? 1 : 0];
          const [fam, edge] = side === 'top' ? [top === X ? 'rounds at the x-height' : 'rounds at the cap height', top] : ['rounds on the baseline', 0];
          at(fam, `${ch}'s ${what} centre line half a weight inside the line`, side === 'top' ? hi(l) : lo(l), side === 'top' ? top - w / 2 : w / 2);
          if (!inkToo) return;
          const [a, b] = kind === 'c' ? [edge, edge] : side === 'top' ? [edge - shortBy, edge] : [edge, edge + shortBy];
          at(fam, `${ch}'s ${what} ink ${kind === 'c' ? `on the line (${edge})` : `between ${a} and ${b}`}`, ink, Math.min(b, Math.max(a, ink)));
        };
        for (const [ch, kind] of [['o', 'c'], ['c', 'd'], ['e', 'd'], ['s', 'd'], ['d', 'c'], ['b', 'c'], ['p', 'c'], ['q', 'c'], ['g', 'c']]) {
          line(ch, kind, 0, 'top', 'round');
          line(ch, kind, 0, 'bot', 'round');
        }
        line('a', 'c', 0, 'bot', 'bowl');
        line('a', 'd', 0, 'top', 'shoulder');
        for (const ch of 'uy') line(ch, 'd', 0, 'bot', 'bowl');
        for (const [ch, is] of [['n', [1]], ['h', [1]], ['m', [1, 2]], ['r', [1]]]) for (const i of is) line(ch, 'd', i, 'top', 'arch');
        // the capitals and figures with rounds, on the baseline and the cap height: [glyph, kind, index, sides]
        for (const [ch, kind, i, sides] of [['O', 'c', 0, 'tb'], ['Q', 'c', 0, 'tb'], ['C', 'd', 0, 'tb'], ['G', 'd', 0, 'tb'], ['D', 'c', 0, 'tb'],
          ['J', 'd', 0, 'b'], ['U', 'd', 0, 'b'], ['S', 'd', 0, 'tb'], ['B', 'd', 0, 't'], ['B', 'd', 1, 'b'], ['P', 'd', 0, 't'], ['R', 'd', 0, 't'],
          ['0', 'c', 0, 'tb'], ['2', 'd', 0, 'tb'], ['3', 'd', 0, 't'], ['3', 'd', 1, 'b'], ['5', 'd', 0, 'tb'], ['6', 'd', 0, 't'], ['6', 'c', 0, 'b'],
          ['8', 'c', 0, 't'], ['8', 'c', 1, 'b'], ['9', 'c', 0, 't'], ['9', 'd', 0, 'b']])
          for (const sd of sides) line(ch, kind, i, sd === 't' ? 'top' : 'bot', `${kind === 'c' ? 'ring' : 'stroke'} ${i}`, 1);
        // capital middles, on the 8's waist
        const waist = lo(g('8').c[0]);
        at('figures on the waist', "8's lower bowl top (the waist)", hi(g('8').c[1]), waist);
        const B = g('B');
        const caps = [['B', 'waist', B.d[1][0][1]], ['E', 'middle bar', g('E').d[1][0][1]], ['F', 'bar', g('F').d[1][0][1]], ['G', 'bar', g('G').d[1][0][1]],
          ['H', 'crossbar', g('H').d[2][0][1]], ['K', 'junction', last(g('K').d[1])[1]], ['M', 'vertex', g('M').d[0][2][1]], ['S', 'waist', middle('S')],
          ['X', 'crossing', g('X').d[0][1][1]], ['Y', 'fork', g('Y').d[0][1][1]]];
        for (const [ch, what, y] of caps) at('capital middles', `${ch}'s ${what} on the 8's waist`, y, waist);
        for (const [ch, l] of [['E', g('E').d[1]], ['H', g('H').d[2]]]) at('capital middles', `${ch}'s bar level`, l[1][1], l[0][1]);
        // figures, on the 8's waist
        const two = g('2').d[0].slice(0, -2), right = two.reduce((p, q) => (q[0] > p[0] ? q : p));
        // the 2's waist is the bottom of the superellipse its hook is drawn on, measured from the drawn hook: its top is
        // the ellipse's top, its rightmost point (0°) the ellipse's centre. The hook leaves it for the diagonal at −32°,
        // before that bottom, so the drawn turn sits above the waist (Take A: 0.626 against 0.590), design.md §4.11
        at('figures on the waist', "2's hook ellipse bottoms at the waist", 2 * right[1] - hi(two), waist);
        at('figures on the waist', `2's drawn hook turns into its diagonal (${lo(two)}) above the waist: 1 if so`, lo(two) > waist + 1e-9 ? 1 : 0, 1);
        at('figures on the waist', "3's middle", g('3').d[1][0][1], waist);
        at('figures on the waist', "5's bowl top", hi(g('5').d[0].slice(2)), waist);
        at('figures on the waist', "6's bowl top", hi(g('6').c[0]), waist);
        for (const ch of '-–') at('figures on the waist', `${ch} on the waist`, g(ch).d[0][0][1], waist);
        at('figures on the waist', '+ bar on the waist', g('+').d[0][0][1], waist);
        at('figures on the waist', '· on the waist', g('·').dots[0][1], waist);
        // P and R: their bowls larger than B's lower bowl, and not like its upper bowl either: at least 0.01 of the cap
        // height taller than both (the lab's PR_MARGIN); R's as tall as P's
        const lower = hi(B.d[1]) - lo(B.d[1]), upper = hi(B.d[0]) - last(B.d[0])[1], bowl = (ch) => { const l = g(ch).d[0]; return hi(l) - last(l)[1]; };
        at('P R bowls', `P's bowl (${bowl('P')}) at least 0.01 taller than B's lower bowl (${lower}): 1 if so`, bowl('P') >= lower + 0.01 - 1e-9 ? 1 : 0, 1);
        at('P R bowls', `P's bowl (${bowl('P')}) at least 0.01 taller than B's upper bowl (${upper}): 1 if so`, bowl('P') >= upper + 0.01 - 1e-9 ? 1 : 0, 1);
        at('P R bowls', `P's bowl closes (${last(g('P').d[0])[1]}) above the baseline's stroke centre: 1 if so`, last(g('P').d[0])[1] > w / 2 + 1e-9 ? 1 : 0, 1);
        at('P R bowls', "R's bowl as tall as P's", bowl('R'), bowl('P'));
        // the comma at the parentheses' depth
        // (the whole stroke's drawn ink, G.strokeInk: under a short strong taper the body above a thinned tip is lowest)
        const paren = G.strokeInk('(').d[0][0];
        at('comma depth', "the comma's ink bottom at the parentheses'", G.strokeInk(',').d[0][0], paren);
        at('comma depth', "the semicolon's ink bottom at the parentheses'", G.strokeInk(';').d[0][0], paren);
        if (pen.terminals === 'round' && pen.taper === 0) at('comma depth', "the parentheses' ink bottom at -0.16", paren, -0.16);
        // arches and bowls spring at one height
        const spring = g('n').d[1][0][1];
        for (const [ch, y] of [['h', g('h').d[1][0][1]], ['m', g('m').d[1][0][1]], ['m (second arch)', g('m').d[2][0][1]], ['u', g('u').d[0][1][1]], ['y', g('y').d[0][1][1]]])
          at('springs', `${ch} springs at n's height`, y, spring);
        // and each arch or bowl springs at one height on both sides: its arc's ends at 180° and at 0° (or 360°)
        for (const [ch, l, k] of [['n', g('n').d[1], -2], ['h', g('h').d[1], -2], ['m', g('m').d[1], -2], ['m (second arch)', g('m').d[2], -2], ['u', g('u').d[0], -1], ['y', g('y').d[0], -1]])
          at('springs', `${ch} springs at one height on both sides`, l[l.length + k][1], l[k === -2 ? 0 : 1][1]);
        // the dot of j at the i's
        at('dots', "j's dot at the i's height", g('j').dots[0][1], g('i').dots[0][1]);
        // Ä Ö Ü: two dots and no waves whatever Waves says (two, in every preset but Take A)
        for (const ch of 'ÄÖÜ') at('dots', `${ch} carries two dots and no waves with Waves at ${document.querySelector('input[name="steam"]:checked')?.value}: 1 if so`, g(ch).dots.length === 2 && g(ch).waves.length === 0 ? 1 : 0, 1);
        return res;
      });
      // the umlauts' dots at the i's dot: Take A's as it loads, since the font carries them; elsewhere with Waves set to
      // None, the same setting otherwise
      try {
        if (name !== TAKE) await page.locator('label[for="steam_0"]').click({ timeout: CLICK_MS });
        out.push(...await page.evaluate(() => {
          const G = window.sauunaGeometry, i = G.glyph('i').dots[0][1], over = i - G.metrics().xheight, res = [];
          // the middle of a glyph's dots, and of its letter (all its strokes), across
          const middle = (v) => (Math.min(...v) + Math.max(...v)) / 2;
          const centred = (ch) => { const { d, c, dots } = G.glyph(ch); return { got: middle(dots.map((p) => p[0])), want: middle([...d, ...c].flat().map((p) => p[0])) }; };
          for (const ch of 'iäöüÄÖÜ') res.push({ family: 'dots', rule: `${ch}'s dots centred on its letter`, ...centred(ch) });
          for (const ch of 'äöüÄÖÜ') {
            const capital = ch !== ch.toLowerCase(), low = G.glyph(ch.toLowerCase()).dots;
            const { dots, waves } = G.glyph(ch);
            const gap = dots.length === 2 ? Math.abs(dots[1][0] - dots[0][0]) - dots[0][2] - dots[1][2] : 0;
            res.push({ family: 'dots', rule: `${ch}'s dots have clear space between their ink (${gap}): 1 if so`, got: gap > 1e-9 ? 1 : 0, want: 1 });
            res.push({ family: 'dots', rule: `${ch} carries two dots`, got: dots.length, want: 2 }, { family: 'dots', rule: `${ch} carries no waves`, got: waves.length, want: 0 });
            for (const d of dots) res.push({ family: 'dots', rule: capital ? `${ch}'s dot as high above the cap height as the i's above the x-height` : `${ch}'s dot at the i's height`, got: d[1], want: capital ? 1 + over : i });
            if (!capital) continue;
            const apart = (l) => l[1][0] - l[0][0], top = Math.max(...Object.values(G.strokeInk(ch)).flat().map((y) => y[1]));
            res.push({ family: 'dots', rule: `${ch}'s dots as far apart as ${ch.toLowerCase()}'s`, got: apart(dots), want: apart(low) });
            for (const k of [0, 1]) {
              res.push({ family: 'dots', rule: `${ch}'s dot as large as ${ch.toLowerCase()}'s`, got: dots[k][2], want: low[k][2] });
              res.push({ family: 'dots', rule: `${ch}'s dot (from ${dots[k][1] - dots[k][2]}) clear of its letter (to ${top}): 1 if so`, got: dots[k][1] - dots[k][2] > top + 1e-9 ? 1 : 0, want: 1 });
            }
          }
          return res;
        }));
      } catch (e) {
        problems.push(`in ${name}, could not set Waves None: ${firstLine(e)}`);
      }
      const fams = new Set();
      for (const { family, rule, got, want } of out) {
        rules++;
        fams.add(family);
        if (!(Math.abs(got - want) <= EPS)) problems.push(`in ${name}, ${family}: ${rule}: ${got} against ${want}`);
      }
      if (name === TAKE) report.push(`family rules: ${fams.size} families (${[...fams].join(', ')})`);
    }
    report.push(`family rules: ${rules} rules checked in ${settings.length} settings (${settings.map((s) => s[0]).join('; ')})`);
  })();
  // No glyph's ink passes its advance, left or right (#38: the arm of r did, by 0.10 in Take A, and rn read as m). The
  // advance is the glyph's width and Spacing on each side of it; the ink is as drawn, terminals and taper counted, to a
  // pixel at 2000 px a cap height. Under every preset, and Take A with flat terminals and with two tapers. KNOWN lists
  // what is known to pass it, on which side, and by how much at most: named in the report, a problem if it passes by more, or no longer
  // (then it comes off the list).
  await (async () => {
    const FLAT = `${TAKE}, flat terminals`;
    const KNOWN = {};  // { setting: { glyph: { left: 0.015 } } }; empty since Take A's wider spacing (#44)
    const take = JSON.parse(readFileSync(TAKE_FILE, 'utf8'));
    const presets = await page.evaluate(() => window.sauunaLab.settings().presets);
    const settings = [...Object.entries(presets), [FLAT, { ...take, terminals: 'flat' }],
      ...[0.05, 0.8].map((v) => [`${TAKE}, taper 0.85 over ${v}`, { ...take, taper: 0.85, taperLength: v, taperAt: 'both' }])];
    const glyphs = REQUIRED.filter((c) => c !== 'space'), known = [];
    for (const [name, o] of settings) {
      const over = await page.evaluate(([o, glyphs]) => {
        window.sauunaLab.load(o);
        const G = window.sauunaGeometry;
        return glyphs.map((ch) => { const [x0, , x1] = G.ink(ch); return [ch, -x0 - o.spacing, x1 - G.glyph(ch).w - o.spacing]; });
      }, [o, glyphs]);
      for (const [ch, left, right] of over) {
        for (const [side, by] of Object.entries({ left, right })) {
          const leave = KNOWN[name]?.[ch]?.[side], what = `${ch} by ${by.toFixed(4)} on the ${side}`;
          if (!(by <= (leave ?? 0) + INK_EPS)) problems.push(`in ${name}, ink passes the advance: ${what}${leave ? `, more than the ${leave} known` : ''}`);
          else if (leave && by <= INK_EPS) problems.push(`in ${name}, ${ch} no longer passes its advance on the ${side}: take it off the known list`);
          else if (leave) known.push(`${what} in ${name}`);
        }
      }
    }
    report.push(`ink inside the advance: ${glyphs.length} glyphs in ${settings.length} settings (${settings.map((s) => s[0]).join('; ')}); known to pass it: ${known.join(', ') || 'none'}`);
  })();
  // The r by its own rules (#38, design.md §4.11), from the skeletons, at both ends and the middle of every control that
  // shapes it, in every combination, and under every preset, to EPS:
  // - its arm springs from the stem 0.22 of the x-height box from the top, so higher than n's arch;
  // - its skeleton stays half a weight inside its own box, so its ink, with round joins, stays in it: it needs none of
  //   the spacing;
  // - the arm ends lower than its top (it turns down) and, ink to ink, a quarter of a weight clear of the stem, or r is as
  //   wide as n, the most it may be, and the arm's end clear by half of n's counter; only where n's counter is closed too
  //   (a weight near the width of the letter) is nothing promised;
  // - the notch where the arm meets the stem is no deeper than n's: how far the ink's upper edge, of round pens, dips
  //   under the x-height between the stem and the middle of the arch.
  await (async () => {
    const out = await page.evaluate((EPS) => {
      const { presets } = window.sauunaLab.settings(), A = presets['Take A'], sets = Object.entries(presets), bad = [];
      const range = (id) => { const { min, max } = document.getElementById(id); return [+min, (+min + +max) / 2, +max]; };
      let grid = [[]];
      for (const id of ['weight', 'width', 'xheight', 'squareness', 'aperture', 'join']) grid = grid.flatMap((g) => range(id).map((v) => [...g, [id, v]]));
      for (const g of grid) sets.push([g.map(([k, v]) => `${k} ${v}`).join(', '), { ...A, ...Object.fromEntries(g) }]);
      const notch = ({ d }, w, X) => {
        const pts = [], L = d[0][0][0], mid = d[1].reduce((a, p) => (p[1] > a[1] ? p : a))[0];
        for (const l of d) for (let i = 1; i < l.length; i++) {
          const [[x0, y0], [x1, y1]] = [l[i - 1], l[i]], n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (w / 20));
          for (let k = 0; k <= n; k++) { pts.push([x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n]); }
        }
        let low = 0;
        for (let i = 0; i <= 40; i++) {
          const x = L + (mid - L) * i / 40;
          low = Math.max(low, X - Math.max(...pts.filter((p) => Math.abs(p[0] - x) < w / 2).map((p) => p[1] + Math.sqrt(w * w / 4 - (p[0] - x) ** 2))));
        }
        return low;
      };
      let asWide = 0, closed = 0;
      for (const [name, s] of sets) {
        const [r, n] = window.sauunaLab.shapes(s, ['r', 'n']), w = s.weight, X = s.xheight, h = X - w, [stem, arm] = r.d, end = arm[arm.length - 1];
        const ok = (rule, good, got) => { if (!good) bad.push(`in ${name}: ${rule} (${got})`); };
        const spring = X - w / 2 - 0.22 * h, xs = r.d.flat().map((p) => p[0]), clear = end[0] - stem[0][0] - w, counter = n.w - 2 * w;
        ok("its arm springs from the stem, 0.22 of the x-height box from the top, higher than n's arch",
          Math.abs(arm[0][0] - stem[0][0]) <= EPS && Math.abs(arm[0][1] - spring) <= EPS && arm[0][1] > n.d[1][0][1], `${arm[0]}`);
        ok('its ink stays in its box', Math.min(...xs) >= w / 2 - EPS && Math.max(...xs) <= r.w - w / 2 + EPS, `${Math.min(...xs)} to ${Math.max(...xs)} in ${r.w}`);
        ok('its arm ends lower than its top', end[1] < X - w / 2 - EPS, `${end[1]}`);
        const wide = Math.abs(r.w - n.w) <= EPS;
        if (wide) asWide++;
        ok('it is no wider than n', r.w <= n.w + EPS, `${r.w} against ${n.w}`);
        ok("its arm's end is a quarter of a weight clear of the stem, or it is as wide as n", clear >= w / 4 - EPS || wide, `${clear}`);
        if (counter <= EPS) closed++;
        else if (wide) ok("as wide as n, its arm's end is clear of the stem by half of n's counter", clear >= counter / 2 - EPS, `${clear}, n's counter ${counter}`);
        const [a, b] = [notch(r, w, X), notch(n, w, X)];
        ok("its notch is measured, and no deeper than n's", Number.isFinite(a) && Number.isFinite(b) && a <= b + 1e-3 * w, `${a} against ${b}`);
      }
      return { bad, sets: sets.length, asWide, closed };
    }, EPS);
    for (const b of out.bad.slice(0, 10)) problems.push(`the r, ${b}`);
    if (out.bad.length > 10) problems.push(`the r: ${out.bad.length - 10} more failures of its rules`);
    report.push(`the r: its own rules checked in ${out.sets} settings, every preset and the ends of its controls (in ${out.asWide} it is as wide as n, in ${out.closed} of them n's counter is closed)`);
  })();
  // The joints of stems and curves are clean (#47): where a stem's round end meets the arch or the bowl that leaves it, the
  // ink's edge runs on the line (x-height or baseline) from the middle of the stem's end to the middle of the curve, to
  // EPS, so the outline there is a straight edge and one round corner, with no dip between them. With Joins from 0 to 0.5
  // (above, Joins opens the joint on purpose, up to the notch at 1, which must be there), under every preset, and at both ends and
  // the middle of weight, width, x-height and squareness, in every combination. a is measured with its bowl on the stem
  // (a bowl to stem at 0: more leaves a gap, as asked), in both its forms.
  // Flat terminals have no line to be on (§4.11): there the edge must not fall again once it has risen. Nor with
  // taper on the strokes' other ends, to one unit of the font; a stem's end that is itself thinned is not measured.
  // And k's leg starts on the middle line of its arm, and the comma's tail leaves its dot along a line that touches both.
  await (async () => {
    const out = await page.evaluate(([EPS, UNIT]) => {
      const { presets } = window.sauunaLab.settings(), A = presets['Take A'], bad = [], JOINS = [0, 0.25, 0.5];
      // the quadrant of the curve with the joint: 0 upper right, 1 upper left, 2 lower left, 3 lower right
      const JOINTS = { n: [1], m: [1], p: [1], r: [1], q: [0], g: [0], a: [3], d: [3], u: [3], b: [2], ä: [3], ü: [3] };
      // how far up (s 1) or down (s -1) the strokes' ink reaches at x, from the pen as the lab uses it
      const reach = (pen, x, s) => {
        let y = -Infinity;
        for (const { op, path, lineWidth, lineCap } of pen) {
          if (op !== 'stroke') continue;
          const h = lineWidth / 2, shut = path[path.length - 1][0] === 'closePath', p = path.filter((c) => c[0] !== 'closePath').map((c) => [c[1], s * c[2]]);
          if (shut) p.push(p[0]);
          for (let i = 0; i < p.length; i++) {
            let [a, b] = p[i];
            if ((shut || lineCap === 'round' || (i > 0 && i < p.length - 1)) && Math.abs(x - a) <= h) y = Math.max(y, b + Math.sqrt(h * h - (x - a) ** 2));
            if (!i) continue;
            let [a0, b0] = p[i - 1];
            if (a0 > a) [a0, b0, a, b] = [a, b, a0, b0];
            const d = Math.hypot(a - a0, b - b0), ux = (a - a0) / d, uy = (b - b0) / d, t = (x + uy * h - a0) / ux;
            if (ux > EPS && t >= 0 && t <= d) y = Math.max(y, b0 + uy * t + ux * h);
          }
        }
        return y;
      };
      // the edge's heights from the stem's end (`from` its middle: 0, or less for outside it) to the curve's middle
      const edge = (s, ch, q, from) => {
        const [g] = window.sauunaLab.shapes(s, [ch]), w = s.weight, left = q === 1 || q === 2, dir = left ? 1 : -1;
        const x = left ? w / 2 : g.w - w / 2, mid = (g.w - w) / (ch === 'm' ? 4 : 2), out = [];
        for (let i = 0; i <= 40; i++) out.push(reach(g.pen, x + dir * (from + (mid - from) * (i / 40) ** 2), q < 2 ? 1 : -1));
        return out;
      };
      const falls = (ys) => { let most = -Infinity, by = 0; for (const y of ys) { most = Math.max(most, y); by = Math.max(by, most - y); } return by; };
      let joints = 0;
      const look = (name, s, chars = Object.keys(JOINTS)) => {
        for (const ch of chars) for (const q of ch === 'a' && s.aStorey === 'single' ? [0, 3] : JOINTS[ch]) {
          joints++;
          const flat = s.terminals === 'flat', tapered = s.taper > 0, ys = edge({ ...s, aInset: 0 }, ch, q, flat ? -0.49 * s.weight : 0), line = q < 2 ? s.xheight : 0;
          const by = flat || tapered ? falls(ys) : Math.max(...ys.map((y) => Math.abs(y - line)));
          if (!(by <= (tapered ? UNIT : EPS))) bad.push(`in ${name}, ${ch}'s edge dips by ${by.toFixed(5)} beside its stem's end`);
        }
      };
      const range = (id) => { const { min, max } = document.getElementById(id); return [+min, (+min + +max) / 2, +max]; };
      let grid = [[]];
      for (const id of ['weight', 'width', 'xheight', 'squareness']) grid = grid.flatMap((g) => range(id).map((v) => [...g, [id, v]]));
      for (const join of JOINS) {
        for (const [name, s] of Object.entries(presets)) for (const aStorey of ['double', 'single']) look(`${name}, Joins ${join}, a ${aStorey}`, { ...s, join, aStorey });
        for (const g of grid) for (const terminals of ['round', 'flat']) look([...g.map((c) => c.join(' ')), `Joins ${join}`, terminals].join(', '), { ...A, ...Object.fromEntries(g), join, terminals });
        for (const taperAt of ['top', 'bottom']) for (const taper of [0.1, 0.85]) for (const taperLength of [0.05, 0.3, 0.8])
          look(`Take A, Joins ${join}, taper ${taper} over ${taperLength}, ${taperAt}`, { ...A, join, taperAt, taper, taperLength }, Object.keys(JOINTS).filter((ch) => (JOINTS[ch][0] < 2) === (taperAt === 'bottom')));
      }
      // and Joins still opens the joint: at 1 the notch is there, at 0.75 a shallower one
      for (const [name, s] of Object.entries(presets)) for (const ch of ['n', 'd']) {
        const [half, full] = [0.75, 1].map((join) => falls(edge({ ...s, join, terminals: 'round' }, ch, JOINTS[ch][0], 0)));
        if (!(half > EPS && full > half)) bad.push(`in ${name}, Joins leaves ${ch} no notch at 1 (${full}), or no shallower one at 0.75 (${half})`);
      }
      // k and the comma
      for (const [name, s] of [...Object.entries(presets), ...grid.map((g) => [g.map((c) => c.join(' ')).join(', '), { ...A, ...Object.fromEntries(g) }])]) {
        const [k, ...commas] = window.sauunaLab.shapes(s, ['k', ',', ';']), [, [[x1, y1], [x0, y0]], [[x, y]]] = k.d;
        const off = Math.abs((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / Math.hypot(x1 - x0, y1 - y0);
        if (!(off <= EPS)) bad.push(`in ${name}, k's leg starts ${off.toFixed(5)} off its arm's middle line`);
        if (s.terminals !== 'round') continue;
        for (const [i, { d: [tail], dots }] of commas.entries()) {
          const [cx, cy, r] = dots[dots.length - 1], h = s.weight / 2, at = tail.find((p) => Math.abs(p[1] - cy) <= EPS && p[0] > cx);
          if (!at) { bad.push(`in ${name}, "${',;'[i]}" has no tail beside its dot`); continue; }
          const c = (r - h) / (at[0] - cx), n = [c, Math.sqrt(1 - c * c)];
          const gap = ([px, py]) => Math.min(Math.hypot(px - cx, py - cy) - r, ...tail.slice(1).map(([bx, by], j) => {
            const [ax, ay] = tail[j], dx = bx - ax, dy = by - ay, t = Math.min(1, Math.max(0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
            return Math.hypot(px - ax - t * dx, py - ay - t * dy) - h;
          }));
          const dent = Math.max(...Array.from({ length: 21 }, (_, j) => gap([cx + r * n[0] + (at[0] - cx + (h - r) * n[0]) * j / 20, cy + r * n[1] + (h - r) * n[1] * j / 20])));
          if (!(dent <= EPS)) bad.push(`in ${name}, "${',;'[i]}" has a dent of ${dent.toFixed(5)} between its dot and its tail`);
        }
      }
      return { bad, joints };
    }, [EPS, 1 / 1400]);
    for (const b of out.bad.slice(0, 12)) problems.push(b);
    if (out.bad.length > 12) problems.push(`the joints: ${out.bad.length - 12} more that are not clean`);
    report.push(`joints: ${out.joints} of a stem's end and a curve looked at, with Joins from 0 to 0.5, in n m p r q g a d u b ä ü; the notch at Joins 1; k's leg, the comma's tail`);
  })();
  // The Waists row of P and R shows the share P is drawn at (bowlShare()), and "held" where the floor holds it.
  await (async () => {
    const take = JSON.parse(readFileSync(TAKE_FILE, 'utf8'));
    for (const [name, o, held] of [[TAKE, {}, false], [`${TAKE} at waist 0.66, P at Match`, { waist: 0.66, waistFrom_P: 'match' }, true]]) {
      const got = await page.evaluate((o) => {
        window.sauunaLab.load(o);
        const G = window.sauunaGeometry, l = G.glyph('P').d[0], ys = l.map((p) => p[1]), w = G.pen().weight;
        return { text: document.getElementById('o_waist_P')?.textContent ?? '', share: (l[l.length - 1][1] - w / 2) / (1 - w) };
      }, { ...take, ...o });
      const want = `${got.share.toFixed(2)}${held ? ' held' : ''}`;
      if (got.text !== want) problems.push(`in ${name}, the P R bowl row shows "${got.text}", not "${want}"`);
    }
    report.push('the P R bowl row: shows the share P is drawn at, held where the floor holds it');
  })();
  // A saved state or take from before #26 lacks the keys the presets now set (waistFrom_* for the middles), so it
  // must load with the modes those keys had by default then, not the presets' rules: loaded through the lab's own
  // loader (window.sauunaLab.load, as hot reload and saved states merge over the defaults), each Waists row shows
  // its old mode. (That such a state then draws as before, but for the glyph fixes design/takes/README.md lists, was
  // proved once against dev-0.1.0's lab, #26.)
  await (async () => {
    const LEGACY = { 2: 'own', 3: 'match', 4: 'own', 5: 'own', 69: 'own', A: 'own', B: 'match', E: 'own', F: 'own', G: 'own', H: 'own', K: 'own',
      M: 'own', P: 'own', S: 'match', W: 'own', X: 'own', Y: 'own', a: 'own', e: 'own', s: 'match' };
    const got = await page.evaluate((keys) => {
      if (typeof window.sauunaLab?.load !== 'function') return null;
      window.sauunaLab.load({ weight: 0.13 });
      return Object.fromEntries(keys.map((k) => [k, document.querySelector(`input[name="waistFrom_${k}"]:checked`)?.value]));
    }, Object.keys(LEGACY));
    if (!got) return problems.push('the lab exposes no window.sauunaLab.load for the legacy check');
    const off = Object.keys(LEGACY).filter((k) => got[k] !== LEGACY[k]);
    for (const k of off) problems.push(`a saved state without waistFrom_${k} loads it as ${got[k]}, not ${LEGACY[k]} as before #26`);
    report.push(`legacy states: ${Object.keys(LEGACY).length - off.length}/${Object.keys(LEGACY).length} Waists rows load with their modes from before #26`);
  })();
  // A saved state whose Waists mode its row does not offer, as `B` for P, which the lab once had (#34), loads as Own, so
  // the controls show what is drawn. (That it draws as it did before was proved once against dev-0.1.0's lab, #34.)
  await (async () => {
    const take = JSON.parse(readFileSync(TAKE_FILE, 'utf8'));
    const got = await page.evaluate((take) => {
      window.sauunaLab.load({ ...take, waistFrom_P: 'match' });
      window.sauunaLab.load({ ...take, waistFrom_P: 'B' });
      return document.querySelector('input[name="waistFrom_P"]:checked')?.value;
    }, take);
    if (got !== 'own') problems.push(`a saved state with waistFrom_P B, which its row does not offer, shows it as ${got}, not own`);
    report.push('retired Waists modes: a saved state with one its row does not offer loads it as Own');
  })();
  // The logo is not the lab's (#21, logo/): a saved state or take from before it that still carries logo* keys, or the
  // Logo panel, loads with them dropped, the rest as saved, and the lab opens on the watches. Nor does the lab's
  // source name any such key, in a preset or elsewhere (its source, since its own loader would drop them from a
  // preset), nor a take. The dials' and the head's logo is artwork (the block "wordmark"), whatever the settings: ink
  // must be in its place on both dials, on each of their pages, and at the head.
  await (async () => {
    const take = JSON.parse(readFileSync(TAKE_FILE, 'utf8'));
    await page.evaluate((o) => {
      localStorage.setItem('sauuna-lab-v1', JSON.stringify(o));
      localStorage.setItem('sauuna-lab-view', 'logo');
    }, { ...take, weight: 0.2, logoRise: 0.3, logoSteamGap: -0.2, logoWaves: 2 });
    await page.reload({ waitUntil: 'load' });
    const got = await page.evaluate(() => {
      const { saved } = window.sauunaLab.settings();
      const head = document.getElementById('heroLogo'), { data } = head.getContext('2d').getImageData(0, 0, head.width, head.height);
      return { weight: document.getElementById('weight').value, saved: saved?.weight, watch: !document.getElementById('watchView').hidden,
        ink: data.some((v, i) => i % 4 === 3 && v > 200),
        logo: Object.keys(saved ?? {}).filter((k) => k.startsWith('logo')) };
    });
    if (+got.weight !== 0.2 || got.saved !== 0.2) problems.push(`a saved state with logo* keys does not load: weight ${got.weight}, not 0.2`);
    if (got.logo.length) problems.push(`a saved state keeps its logo settings: ${got.logo.join(' ')}`);
    const named = [...new Set(readFileSync(labPath, 'utf8').match(/\blogo[A-Z]\w*/g) ?? [])];
    if (named.length) problems.push(`the lab's source names logo settings, which belong in logo/: ${named.join(' ')}`);
    if (!got.watch) problems.push('the lab saved on its former Logo panel does not open on the watches');
    if (!got.ink) problems.push('the head of the lab shows no logo');
    // Where the wordmark stands on each page of the dials, at 416 px: baseline, cap height; nothing else is drawn there.
    for (const [id, base, cap] of [['large1', 92, 26], ['large2', 132, 40], ['packed', 98, 34]]) {
      await page.locator(`label[for="dialPage_${id}"]`).click({ timeout: CLICK_MS });
      const blank = await page.evaluate(async ([base, cap]) => {
        await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); });
        return ['dialA', 'dialM'].filter((d) => {
          const cv = document.getElementById(d), k = cv.width / 416, half = cap * 1.7;
          const { data } = cv.getContext('2d').getImageData(Math.round((208 - half) * k), Math.round((base - 1.4 * cap) * k), Math.round(2 * half * k), Math.round(1.4 * cap * k));
          return !data.some((v, i) => i % 4 === 0 && v > 200);
        });
      }, [base, cap]);
      for (const d of blank) problems.push(`no logo on the ${d === 'dialA' ? 'AMOLED' : 'MIP'} dial, page ${id}`);
    }
    const takes = new URL('./', TAKE_FILE);
    for (const f of readdirSync(takes).filter((f) => f.endsWith('.json'))) {
      const kept = Object.keys(JSON.parse(readFileSync(new URL(f, takes), 'utf8'))).filter((k) => k.startsWith('logo'));
      if (kept.length) problems.push(`design/takes/${f} carries logo settings, which belong in logo/: ${kept.join(' ')}`);
    }
    report.push('logo: a saved state with logo* keys loads without them; neither the lab nor a take has any; the head and both dials, on each page, show the artwork');
  })();
  // The bar that sends the owner's choices to the published artifact's database (#33), with a stand-in for
  // `claude.use('db')` that lists each set() and, while `hold` is true, keeps it waiting as a slow save would.
  await (async () => {
    let rules = 0;
    const ok = (rule, good, got) => {
      rules++;
      if (!good) problems.push(`saving choices: ${rule}${got === undefined ? '' : ` (got ${JSON.stringify(got)})`}`);
    };
    const open = async (context, db = true) => {
      const p = await newPage(context);
      if (db) {
        await p.addInitScript(() => {
          const D = window.__db = { writes: [], hold: false, held: [] };
          const doc = (path) => ({ set: async (data) => {
            D.writes.push({ path, ...structuredClone(data) });
            if (D.hold) await new Promise((r) => { D.held.push(r); });
          } });
          window.claude = { use: async (name) => (name === 'db' ? { doc } : null) };
        });
      }
      await p.goto(pathToFileURL(labPath).href, { waitUntil: 'load' });
      return {
        p,
        quiet: () => p.waitForTimeout(QUIET_MS),
        weight: (v) => p.evaluate((v) => {
          const el = document.getElementById('weight');
          el.value = v;
          el.dispatchEvent(new Event('input', { bubbles: true }));
        }, v),
        press: () => p.locator('#savePicks').click({ timeout: CLICK_MS }),
        auto: (on) => p.locator('#auto').setChecked(on, { timeout: CLICK_MS }),
        hold: (on) => p.evaluate((on) => { window.__db.hold = on; if (!on) window.__db.held.splice(0).forEach((f) => f()); }, on),
        writes: () => p.evaluate(() => window.__db.writes),
        // what the lab keeps as its settings, without those that only change the view
        settings: () => p.evaluate(() => {
          const { fog, dialPixels, dialPage, ...s } = JSON.parse(localStorage.getItem('sauuna-lab-v1'));
          return s;
        }),
      };
    };
    const brief = (ws) => ws.map((w) => `${w.by} ${w.settings.weight}`);

    const disk = await open(await newContext(), false);
    ok('opened from disk, the bar is hidden', !(await disk.p.locator('#saver').isVisible()));

    const context = await newContext(), a = await open(context);
    await a.quiet();
    ok('Auto-save is off at first', !(await a.p.locator('#auto').isChecked()));
    ok('opening sends nothing', (await a.writes()).length === 0, brief(await a.writes()));
    await a.weight(0.12);
    await a.quiet();
    ok('trying things with Auto-save off sends nothing', (await a.writes()).length === 0, brief(await a.writes()));

    // A slow press at 0.12; then Auto-save on, sending 0.13, with 0.14 waiting for it; then Auto-save off.
    await a.hold(true);
    const atPress = await a.settings();
    await a.press();
    await a.weight(0.13);
    await a.auto(true);
    await a.weight(0.14);
    await a.quiet();
    await a.auto(false);
    await a.hold(false);
    await a.quiet();
    const ws = await a.writes(), [press, auto] = ws;
    ok('a press sends once, whatever follows it, and Auto-save switched off drops what waits', isDeepStrictEqual(brief(ws), ['button 0.12', 'auto-save 0.13']), brief(ws));
    ok('a press sends the whole settings at the press', isDeepStrictEqual(press?.settings, atPress), press?.settings);
    await a.press();
    const paths = (await a.writes()).map((w) => w.path);
    ok('each press has a document of its own', paths.length === 3 && new Set(paths).size === 3 && paths.every((x) => /^picks\/[\w.:-]+$/.test(x)), paths);
    await a.weight(0.15);
    ok('the bar says there are unsaved changes', (await a.p.locator('#shared').textContent()).startsWith('Unsaved changes'));

    // Auto-save on, and a second tab of the same browser that switches it off while the first has a change waiting.
    await a.auto(true);
    await a.quiet();
    await a.weight(0.16);
    await a.quiet();
    const autos = (await a.writes()).slice(3);
    ok('Auto-save saves each change, to one document', isDeepStrictEqual(brief(autos), ['auto-save 0.15', 'auto-save 0.16']) && autos.every((w) => w.path === auto?.path), brief(autos));
    const b = await open(context);
    await b.quiet();
    ok('opening with Auto-save on sends nothing', (await b.p.locator('#auto').isChecked()) && (await b.writes()).length === 0, brief(await b.writes()));
    await a.weight(0.17);
    await b.auto(false);
    await a.quiet();
    ok('Auto-save switched off in another tab stops this one', (await a.writes()).length === 5 && !(await a.p.locator('#auto').isChecked()), brief((await a.writes()).slice(5)));
    report.push(`saving choices: ${rules} rules checked, with a stand-in for the artifact's database`);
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
