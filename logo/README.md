# The Sauuna logo

The default logo of the typeface.

Copyright 2026 Wacław Kuśnierczyk. All rights reserved: the logo, and its drawing code and settings (everything
in this folder), are under neither the SIL Open Font License nor the MIT licence.

| File | What |
|:--|:--|
| `sauuna-logo.svg` | the wordmark, ink `#1e1a16` and heat `#d2541a`, transparent background |
| `sauuna-logo.png` | the same, 2048 px wide, rasterised from the SVG |
| `sauuna-logo-on-dark.svg` | the wordmark for dark backgrounds, ink `#efe9e2` and heat `#f2803f` (the lab's dark-theme `--ink` and `--heat`), transparent background; the paths of `sauuna-logo.svg` with only the two colours changed |
| `sauuna-logo-on-dark.png` | the same, 2048 px wide, rasterised from the SVG |
| `take-a-logo.json` | the logo's settings |
| `logo.js` | the drawing code: the two u's, the steam, the layout, the favicon, the SVG and PNG export |
| `logo.html` | the logo's page: its controls, previews and downloads |

Shown elsewhere: the product page's logo, favicons and link preview (`../site/img/`, drawn by
`../tools/specimen.mjs`, `make site`; its `sauuna-logo.svg` has the same paths, the colours following the page's
light or dark scheme), the picture at the README's head (`../docs/img/hero.png`, drawn by the same), and a copy of `sauuna-logo.svg` in the glyph lab (`../design/mocks/glyphs.html`), for its
dials and its head. They are the logo's too: all rights reserved.

## Try settings

Open `logo.html` in a browser, by double-click, in a clone of the repository; it needs no server. Its controls
change the logo as they move: rise, overlap, the u's shape, and the steam's gap, waves, height, taper and so on.
The browser keeps what you change; Back to the logo returns to `take-a-logo.json`.

The letters `s`, `a`, `n`, the arcs of the u's and the pen are the glyph lab's: the page loads the lab in a hidden
frame and asks it for them, so there is one source of shapes. The logo is drawn in the lab's Take A. Under Letters
the page also offers the lab's other presets and the settings the lab was last left with in the same browser.

## Change the logo

The files here change only when the logo is meant to change, or when a shape of the font's `s`, `a` or `n` was:

1. Put the settings in `take-a-logo.json` (Copy settings on the page gives the whole file).
2. `make logo` writes the SVGs and PNGs, and the two copies: of the settings in `logo.html`, which cannot fetch a
   file when opened from disk, and of the logo in the glyph lab.
3. `make site` redraws the product page's.
4. Commit what they write.

`make check` redraws the logo and fails if any of these files is not what the code and the settings draw, so
nothing drifts silently. Other colour variants (one colour, the watch's orange) are made as they are needed, by
`tools/logo.mjs`, and added to the table above.

## History

| Date | Setting | Before | After | What it changes |
|:--|:--|:--|:--|:--|
| 2026-12-24 (#26) | `logoCup` | 1 | 0.9 | the u's narrower |
| 2026-12-24 (#26) | `logoSteamGap` | 0.1 | 0.05 | the waves closer to the rim |
| 2026-12-24 (#21) | `logoSteamGap` | 0.05 | 0.06 | the waves a hair further from the rim, as the owner set it |
| 2026-12-25 (#44) | `logoSpacing` | the font's `spacing`, 0.05 | 0.05, the logo's own | nothing: the font's letters moved apart (0.08), the logo's stay |

Also on 2026-12-24 (#26) the letters changed with Take A: a new `a`, and a lighter weight and tighter spacing
(`../design/takes/README.md`). Until 2026-12-25 (#21) the lab drew the logo, and its settings were in Take A. The
steam's number, height, amplitude and cycles, which Take A then took from its umlauts' steam, are written out here
(`logoWaves`, `logoSteamHeight`, `logoSteamAmp`, `logoSteamCycles`); the drawing did not change.

On 2026-12-25 (#34) Take A's `width` went from 0.64 to 0.65: the letters `s a n` and the two
u's 1.6% wider, with the waves' places over them, and the wordmark 1.3% wider; no logo setting, height or stroke
changed.

And on 2026-12-25 (#47) the notch beside a stem's round end was closed: in the `a` and `n`, with the lab's, and in the two
u's, whose shapes `logo.js` gives the lab, now with the joint to close (`joint`). No setting, place or proportion changed.

And on 2026-12-25 (#49) every edge became a real curve. The waves were 24 straight pieces each, every one of one width, and had
angles; each is now one filled outline, that of a pen that thins evenly along the same sine, from the same width to the same
tip. The letters and the u's are cubic curves through the lab's points, not straight lines between them. No setting, place, size or
colour changed: the waves' edges moved by at most 0.00075 of the logo's height, the letters' lines by 0.0001, and the SVG is
less than half the size. All the letters' strokes are one path, and all the waves another, so an edge that two strokes share is
no heavier than the rest. On the page, a wave's swing is held where a bend would come tighter than the wave is wide, at 0.119 with the
logo's other settings (its own is 0.0962), so Steam amplitude ends at 0.12, not 0.15, and Steam height begins at 0.2, not 0.1. `make
check` holds the edges smooth.
