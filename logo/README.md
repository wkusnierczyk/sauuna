# The Sauuna logo

The default logo of the typeface and of the sauna app (wkusnierczyk/garmin-sauna-app).

Copyright 2026 Wacław Kuśnierczyk. All rights reserved: the logo, and its drawing code and settings, are
under neither the SIL Open Font License nor the MIT licence.

| File | What |
|:--|:--|
| `sauuna-logo.svg` | the wordmark, ink `#1e1a16` and heat `#d2541a`, transparent background |
| `sauuna-logo.png` | the same, 2048 px wide, rasterised from the SVG |
| `sauuna-logo-on-dark.svg` | the wordmark for dark backgrounds, ink `#efe9e2` and heat `#f2803f` (the lab's dark-theme `--ink` and `--heat`), transparent background |
| `sauuna-logo-on-dark.png` | the same, 2048 px wide, rasterised from the SVG |
| `../site/img/sauuna-logo.svg` | the product page's: the same paths, its colours following the page's light or dark scheme (`sauuna-logo.svg`'s and `sauuna-logo-on-dark.svg`'s), drawn by `tools/specimen.mjs` (`make site`), which fails if the lab's export no longer equals the two files here |

Drawn by the glyph lab (`design/mocks/glyphs.html`) from Take A (`design/takes/take-a.json`): load the take,
switch the left panel to Logo, and use Download SVG or PNG. To redraw it after a change to the lab, do the
same; the files here change only when the logo is meant to change.

The on-dark variant is the same drawing in other colours, from the same take, through the lab's own export:
with Take A loaded, `window.sauunaLogo.svg('#efe9e2', '#f2803f')` and
`window.sauunaLogo.png(2048, '#efe9e2', '#f2803f')`, run in the lab opened headless (2026-12-23). Its paths
are those of `sauuna-logo.svg` with only the two colours changed. The repository's `README.md` shows it
when it is viewed in a dark theme.

Other colour variants (one colour, the watch's orange) are made as they are needed, the same way, and added
to the table above.
