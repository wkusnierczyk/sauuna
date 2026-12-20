# Sauuna

A typeface for reading a watch in the sauna: through a fogged screen, without glasses, at a glance.
The two u's are cups with steam rising from them.

**Status: design, release 0.1.0 planned.** No font files yet; the plan is `design/design.md` §12 and the
milestone 0.1.0.

- [`design/design.md`](design/design.md): the design, its considerations and references.
- [`design/mocks/glyphs.html`](design/mocks/glyphs.html): a parametric glyph mock. Open it in a
  browser and move the controls: weight, width, x-height, squareness, apertures, figure details, the
  heat waves, fog and pixel previews at watch sizes. It is also the source of the shapes the font is built from.
- [`design/takes/`](design/takes/): settings of the mock kept for reference, also presets in the mock.
- [`logo/`](logo/): the default logo, as SVG and PNG.

Made first for the sauna watch app, [garmin-sauna-app](https://github.com/wkusnierczyk/garmin-sauna-app).

## Licence

Copyright 2026 Wacław Kuśnierczyk.

- **The fonts and their sources** (`design/`: the glyph lab and the takes) are under the SIL Open Font
  License 1.1, with "Sauuna" as a Reserved Font Name: [`OFL.txt`](OFL.txt). Anyone may use them, embed
  them in apps, paid ones included, change them and redistribute them, but not sell them by
  themselves; a changed version must take another name. [`FONTLOG.txt`](FONTLOG.txt) tells what the
  font is and what changed.
- **The tools** (`tools/`, the generator, the `Makefile`, the workflows) are under the MIT licence:
  [`LICENSE`](LICENSE).
- **The logo** (`logo/`) is under neither: all rights reserved.
