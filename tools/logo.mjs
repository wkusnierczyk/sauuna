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
// Either way the logo's edges must be smooth (#49, `smoothness` below), every setting must have its control on the page, and every canvas of the page ink on it.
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
const PAGE = 'logo/logo.html', SETTINGS = 'logo/take-a-logo.json', LETTERS = 'design/takes/take-a.json', LAB = 'design/mocks/glyphs.html';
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

// What is not smooth in the logo's SVG, in words (#49), and how close it is. Its lengths are the SVG's units, 742 to the
// logo's width.
// - Where a path goes on from one line or curve to the next it turns by less than KINK degrees (and the rounding), but at the lab's corners:
//   where the lab's lines turn by more than CORNER, a right angle in the logo's letters. Lines through points of a curve
//   turned by up to 5.5 there, by up to about 45 in the tightest round the settings allow.
// - A letter's middle lines are the lab's, and the pen is the lab's: every point the lab gives lies on them, to NEAR, and
//   they are nowhere further from the lab's lines than a curve through its points swells between two of them.
// - Each wave is one filled outline, and that of its pen: every place along it is NEAR the edge of the discs that a sine
//   carries from the wave's foot to its top, thinning evenly, and it passes wherever a disc touches that edge. The sine and the discs are
//   reckoned here, apart from logo.js.
// - All the letters' strokes are one path, and all the waves one: as paths of their own, strokes that overlap paint the soft
//   pixels of an edge they share twice, and it looks heavier there.
const KINK = 1, CORNER = 65, NEAR = 1.5e-4; // NEAR in cap heights: 0.03 of the SVG's 742
function smoothness(svg, { gs, xs, dy, waves, frame }, S, heat) {
  const { cap, x, y, width } = frame, ox = x - width / 2, near = NEAR * cap;
  const wrong = [], far = { letters: 0, waves: 0, turn: 0 };
  const drawn = [...svg.matchAll(/<path d="([^"]*)"([^>]*)>/g)];
  if (drawn.length !== (waves.length ? 2 : 1)) wrong.push(`the logo is ${drawn.length} paths, not one for its letters and one for its steam`);
  const paths = drawn.flatMap(([, d, rest]) => d.split(/(?=M)/).map((sub) => [sub, rest])).map(([d, rest]) => {
    const segments = [], numbers = (a) => a.trim().split(/[\s,]+/).map(Number);
    let at = null, start = null, closed = false;
    for (const [, kind, args] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
      const v = kind === 'Z' ? [] : numbers(args), pairs = Array.from({ length: v.length / 2 }, (_, i) => [v[2 * i], v[2 * i + 1]]);
      if (kind === 'M') [at] = [start] = pairs;
      else if (kind === 'L' || kind === 'C') { segments.push([at, ...pairs]); at = pairs[pairs.length - 1]; }
      else if (kind === 'Z') { closed = true; if (Math.hypot(at[0] - start[0], at[1] - start[1]) > 1e-9) segments.push([at, start]); } else throw new Error(`the logo's SVG has the path command ${kind}`);
    }
    const flat = segments.flatMap((s) => { const n = Math.max(16, Math.ceil(2 * s.slice(1).reduce((sum, q, k) => sum + Math.hypot(q[0] - s[k][0], q[1] - s[k][1]), 0))); return Array.from({ length: n }, (_, i) => {
      let p = s;
      while (p.length > 1) p = p.slice(1).map((q, k) => [0, 1].map((c) => p[k][c] + (q[c] - p[k][c]) * i / n));
      return p[0];
    }); });
    flat.push(segments.at(-1).at(-1));
    return { segments, closed, flat, attr: (k) => rest.match(new RegExp(` ${k}="([^"]*)"`))?.[1] };
  });
  // The lab's lines, in the SVG's units, each with its corners and how far a curve may swell between two of its points.
  const angle = (a, b, c) => { const d = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
  const lines = gs.flatMap((g, i) => [...g.d.map((l) => [l, false]), ...g.c.map((l) => [l, true])].map(([l, ring]) => {
    const p = [...l, ...(ring ? [l[0]] : [])].map(([a, b]) => [ox + (xs[i] + a) * cap, y - (b + dy[i]) * cap]).filter((q, k, all) => !k || Math.hypot(q[0] - all[k - 1][0], q[1] - all[k - 1][1]) > 1e-6);
    const turn = p.map((q, k) => { const [a, c] = [p[k - 1] ?? (ring ? p.at(-2) : null), p[k + 1] ?? (ring ? p[1] : null)]; return a && c ? angle(a, q, c) : 0; });
    const corner = turn.map((t) => t > CORNER * Math.PI / 180);
    return { p, corners: p.filter((_, k) => corner[k]), swell: p.slice(1).map((q, k) => near + Math.hypot(q[0] - p[k][0], q[1] - p[k][1]) * Math.tan(Math.max(corner[k] ? 0 : turn[k], corner[k + 1] ? 0 : turn[k + 1]) / 3)) };
  }));
  for (const [i, { segments, closed }] of paths.entries()) {
    const meant = (q) => lines[i]?.corners.some((c) => Math.hypot(c[0] - q[0], c[1] - q[1]) <= near);
    const way = ([a, b]) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI;
    for (let k = closed ? 0 : 1; k < segments.length; k++) {
      // what the rounding to 3 decimals may turn a short end of a curve by
      const slack = [segments[k].slice(0, 2), segments.at(k - 1).slice(-2)].reduce((sum, [a, b]) => sum + 0.07 / Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
      const turn = Math.abs((way(segments[k].slice(0, 2)) - way(segments.at(k - 1).slice(-2)) + 540) % 360 - 180);
      if (turn > KINK + slack && !(turn > CORNER && meant(segments[k][0]))) wrong.push(`path ${i + 1} of the logo has an angle of ${turn.toFixed(1)} degrees near ${segments[k][0].map((v) => v.toFixed(1))}`);
      else if (turn <= CORNER) far.turn = Math.max(far.turn, turn);
    }
  }
  // How far q is from a line of points, less what each of its pieces is allowed.
  const beyond = ([qx, qy], line, allowed) => {
    let least = Infinity;
    for (let k = 1; k < line.length; k++) {
      const ax = line[k - 1][0], ay = line[k - 1][1], dx = line[k][0] - ax, dy = line[k][1] - ay, l = dx * dx + dy * dy;
      const t = l ? Math.min(1, Math.max(0, ((qx - ax) * dx + (qy - ay) * dy) / l)) : 0, ex = qx - ax - t * dx, ey = qy - ay - t * dy;
      least = Math.min(least, Math.sqrt(ex * ex + ey * ey) - (allowed ? allowed[k - 1] : 0));
    }
    return least;
  };
  let next = 0;
  for (const { p, swell } of lines) {
    const path = paths[next++], { flat } = path;
    const off = Math.max(...p.map((q) => beyond(q, flat)));
    far.letters = Math.max(far.letters, off);
    if (!(off <= near)) wrong.push(`path ${next} of the logo is ${off.toFixed(3)} off the lab's letter`);
    const astray = flat.find((q) => beyond(q, p, swell) > 0);
    if (astray) wrong.push(`path ${next} of the logo strays from the lab's letter, at ${astray.map((v) => v.toFixed(1))}`);
    if (!(Math.abs(path.attr('stroke-width') - S.weight * cap) < 0.006)) wrong.push(`path ${next} of the logo is not as heavy as the lab's letter`);
  }
  const steam = paths.slice(next), w = S.weight * S.logoSteamWeight, tip = S.logoSteamEnd === 'taper' ? 1 - 0.65 * 23 / 24 : 1;
  // The swing as set, but held where the first bend would come tighter than the pen there (logo.js, `wave`).
  const turn = 2 * Math.PI * S.logoSteamCycles, bend = w * (1 - (1 - tip) * 0.25 / S.logoSteamCycles) / 2, amp = Math.min(S.logoSteamAmp, 0.95 * S.logoSteamHeight ** 2 / turn ** 2 / bend);
  const disc = (i, t) => [ox + (waves[i][0] + amp * Math.sin(turn * t)) * cap, y - (waves[i][1] + S.logoSteamHeight * t) * cap, w * (1 - (1 - tip) * t) / 2 * cap];
  if (steam.length !== waves.length || steam.some((p) => !p.closed || p.attr('fill') !== heat)) wrong.push(`the steam is ${steam.length} outlines, not ${waves.length} filled ones, one a wave`);
  else for (const [i, { flat }] of steam.entries()) {
    const discs = Array.from({ length: 401 }, (_, k) => disc(i, k / 400));
    for (const [a, b] of flat) {
      const past = (t) => { const [cx, cy, r] = disc(i, t); return Math.hypot(a - cx, b - cy) - r; };
      let best = 0, least = Infinity;
      for (const [k, [cx, cy, r]] of discs.entries()) { const v = Math.hypot(a - cx, b - cy) - r; if (v < least) [best, least] = [k / 400, v]; }
      for (let step = 1 / 800; step > 1e-7; step /= 2) for (const t of [best - step, best + step]) if (t >= 0 && t <= 1) { const v = past(t); if (v < least) [best, least] = [t, v]; }
      far.waves = Math.max(far.waves, Math.abs(least));
    }
    // and the other way: where each disc's edge touches the outline, on either side, the outline passes
    const missed = Array.from({ length: 82 }, (_, k) => [Math.floor(k / 2) / 40, k % 2 ? 1 : -1]).some(([t, side]) => {
      const [cx, cy, r] = disc(i, t), [ex, ey, er] = disc(i, t + 1e-5), l = Math.hypot(ex - cx, ey - cy), u = [(ex - cx) / l, (ey - cy) / l], c = (r - er) / l, m = side * Math.sqrt(1 - c * c);
      return !(beyond([cx + r * (c * u[0] - m * u[1]), cy + r * (c * u[1] + m * u[0])], flat) <= near);
    });
    if (missed) wrong.push(`wave ${i + 1} of the steam is not drawn all along both its sides`);
  }
  if (!(far.waves <= near)) wrong.push(`the steam's edge is ${far.waves.toFixed(3)} off that of a pen that thins evenly along a sine`);
  return { wrong, far };
}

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
let files = null, smooth = null;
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
    return { blank, svg: logo.svg(), png: await logo.png(PNG_WIDTH), darkSvg: logo.svg(...DARK), darkPng: await logo.png(PNG_WIDTH, ...DARK), frame: logo.frame(),
      drawn: (({ gs, xs, dyOf, waves }) => ({ gs: gs.map(({ d, c }) => ({ d, c })), xs, dy: gs.map((_, i) => dyOf(i)), waves }))(logo.layout('sauuna')) };
  }, { take, DARK, PNG_WIDTH });
  noBlank(out.blank, `in ${SETTINGS}`);
  smooth = smoothness(out.svg, { ...out.drawn, frame: out.frame }, { ...JSON.parse(text(LETTERS)), ...take }, out.frame.heat);
  problems.push(...smooth.wrong.slice(0, 8), ...(smooth.wrong.length > 8 ? [`${smooth.wrong.length - 8} more places where the logo is not smooth`] : []));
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

    // The edges at the ends of the controls too: the logo's one by one, its steam's in every combination, with
    // the heaviest letters too, and the lab's that
    // shape the letters, with the u's as stems and as cups.
    const letters = JSON.parse(text(LETTERS)), lab = text(LAB);
    const range = (id) => { const m = lab.match(new RegExp(`\\['${id}','[^']*',([\\d.]+),([\\d.]+),`)); if (!m) throw new Error(`${LAB} has no slider ${id}`); return [+m[1], +m[2]]; };
    const ends = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('#logo input')].map((el) => [el.type === 'range' ? el.id : el.name, el.type === 'range' ? [+el.min, +el.max]
      : [...document.getElementsByName(el.name)].map((r) => (/^\d+$/.test(r.value) ? +r.value : r.value))])));
    const every = (sides) => Object.entries(sides).reduce((all, [k, vs]) => all.flatMap((o) => vs.map((v) => ({ ...o, [k]: v }))), [{}]);
    const pick = (...ks) => Object.fromEntries(ks.map((k) => [k, ends[k]]));
    const cases = [
      ...Object.entries(ends).flatMap(([k, vs]) => vs.map((v) => [{}, { [k]: v }])),
      ...every(pick('logoSteamHeight', 'logoSteamAmp', 'logoSteamCycles', 'logoSteamWeight', 'logoSteamEnd')).flatMap((o) => [[{}, o], [{ weight: range('weight')[1] }, o]]),
      ...every(Object.fromEntries(['weight', 'width', 'xheight', 'squareness', 'join'].map((k) => [k, range(k)]))).flatMap((s) => ends.logoBowl.map((logoBowl) => [s, { logoBowl, logoCup: ends.logoCup[0], logoHandle: 'on' }])),
    ];
    for (const [s, o] of cases) {
      const S = { ...letters, ...s }, L = { ...take, ...o };
      const got = await page.evaluate(async ([S, L]) => {
        const logo = await logoIn(S, L), { gs, xs, dyOf, waves } = logo.layout('sauuna');
        return { svg: logo.svg(), drawn: { gs: gs.map(({ d, c }) => ({ d, c })), xs, dy: gs.map((_, i) => dyOf(i)), waves, frame: logo.frame() } };
      }, [S, L]);
      const { wrong } = smoothness(got.svg, got.drawn, { ...S, ...L }, got.drawn.frame.heat);
      if (wrong.length) problems.push(`with ${JSON.stringify({ ...s, ...o })}: ${wrong[0]}${wrong.length > 1 ? `, and ${wrong.length - 1} more` : ''}`);
    }
    // And the check sees what it is for: a square put on the s, a corner cut into a wave, a wave a little too wide.
    const drawn = { ...out.drawn, frame: out.frame }, S = { ...letters, ...take };
    const [, end] = out.svg.match(/<path d="M[^M]*?([\d.]+ [\d.]+)M/), [ex, ey] = end.split(' ').map(Number);
    const wave = out.svg.lastIndexOf('M'), foot = out.svg.slice(wave).match(/M([\d.]+) ([\d.]+)/);
    for (const [what, broken, says] of [
      ['a square on the s', out.svg.replace(`${end}M`, `${end}L${ex + 100} ${ey}L${ex + 100} ${ey + 100}L${ex} ${ey + 100}L${end}M`), 'strays'],
      ['a corner in a wave', `${out.svg.slice(0, wave)}${out.svg.slice(wave).replace(foot[0], `${foot[0]}L${+foot[1] + 3} ${foot[2]}L${foot[1]} ${foot[2]}`)}`, 'an angle of'],
      ['a stroke painted twice', out.svg.replace(/<path d="(M[^M]*)[^>]*>/, (m, s) => `${m}\n${m.replace(/d="[^"]*"/, `d="${s}"`)}`), 'not one for its letters'],
      ['waves too wide', out.svg, "the steam's edge", { logoSteamWeight: take.logoSteamWeight + 0.01 }],
    ].map(([what, svg, says, o]) => [what, smoothness(svg, drawn, { ...S, ...o }, out.frame.heat).wrong, says])) if (!broken.some((w) => w.includes(says))) problems.push(`the check does not see ${what}`);
    if (!problems.length) console.log(`logo: its edges are as smooth in ${cases.length} other settings, at the ends of the controls`);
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
console.log(`logo: its edges are smooth: no path turns by more than ${smooth.far.turn.toFixed(2)} degrees but at a corner; the letters are the lab's to ${smooth.far.letters.toFixed(3)}, the steam's edge its pen's to ${smooth.far.waves.toFixed(3)} (742 wide)`);
if (check) console.log(`logo: ${PAGE} draws logo/ byte for byte, the lab shows the same drawing, and every control changes it`);
else for (const [f, data] of files) {
  writeFileSync(resolve(ROOT, f), data);
  console.log(`logo: wrote ${f} (${data.length} bytes)`);
}
console.log('logo: OK');
