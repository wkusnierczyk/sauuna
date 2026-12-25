# Sauuna

[![Fonts: OFL 1.1](https://img.shields.io/badge/fonts-OFL%201.1-blue)](OFL.txt)
[![Code: MIT](https://img.shields.io/badge/code-MIT-blue)](LICENSE)

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="logo/sauuna-logo-on-dark.svg">
    <img src="logo/sauuna-logo.svg" alt="The Sauuna logo" width="360">
  </picture>
</p>

A typeface for reading a watch in the sauna: through a fogged screen, without glasses, at a glance.
Made first for the sauna watch app, [garmin-sauna-app](https://github.com/wkusnierczyk/garmin-sauna-app),
and free for anyone to use under the SIL Open Font License.

The logo above is artwork, drawn once: its steaming u's are the logo's, not the font's. In the font,
`u` is always plain, and the steam is on `ä ö ü`.

## Status

**Release 0.1.0 is in progress; there is nothing to download yet.** The glyph lab draws the whole character
set of the release and exports it to the font's spec, and `make font` builds the font files from that
([Build](#build)). Their shapes may still change before the release.

Release 0.1.0 is planned to ship one Regular weight, as `Sauuna-Regular.ttf` (for apps, and for
converting to a watch's bitmap fonts) and `Sauuna-Regular.woff2` (for the web), with `A`–`Z`, `a`–`z`,
`ä ö ü` with heat waves, `0`–`9`, the space, and the punctuation the sauna app shows (`: · - + / % °` and
thirteen more; the full list is in [`design/design.md`](design/design.md#121-release-010) §12.1). Not in it:
the capital umlauts `Ä Ö Ü`, a Bold, kerning.

- **Download:** once it is out, from the repository's
  [releases](https://github.com/wkusnierczyk/sauuna/releases), as `Sauuna-0.1.0.zip`: the two fonts,
  the licence, a changelog, a README on installing and using the font, and a specimen.
- **Product page:** planned, at `wkusnierczyk.github.io/sauuna`.

## What makes it legible

Every choice answers to small, blurred text read in a hurry ([`design.md`](design/design.md) §4):

- a tall x-height; wide apertures (`c e s a`, `2 3 5 6 9`) and roomy counters, which blur and fog
  close last;
- even strokes, with nothing thin enough to vanish on a small screen;
- look-alikes kept apart: `I l 1`, `O 0`, `5 S`, `6 b`, `8 B`;
- all ten figures one width, so a ticking timer never shifts;
- squarish rounds, which sit well on a pixel grid, and soft corners;
- shared heights that line up exactly, by rule: the middles of `a e s`, of the capitals and of the
  figures, every round on the baseline and the x-height without overshoot.

## Heat waves on ä ö ü

The umlauts always carry two short heat waves where the dots would be, rising no higher than the
ascenders ([`design.md`](design/design.md) §5). Small, they read as a diaeresis, which is what they
stand for; large, they read as steam, so "löyly" carries its steam. The plain `u` never has waves, and
neither do the figures. An app asks for a steamy letter by writing the umlaut: no OpenType feature is
involved, so the waves survive conversion to the bitmap fonts a watch draws.

## Try the shapes

[`design/mocks/glyphs.html`](design/mocks/glyphs.html) is the glyph lab, a single HTML file: download
it or clone the repository, open it in a browser and move the controls (weight, width, x-height,
squareness, apertures, figure details, the heat waves on `ä ö ü`, fog and pixel previews at watch
sizes). Its glyph sheet shows the whole 0.1.0 character set. The font's shapes are
drawn there and exported to the font's spec, [`font/sauuna.json`](font/README.md), which the font is built from.
[`design/takes/`](design/takes/) holds saved settings, also presets in the lab; Take A is
the one 0.1.0 is built from.

## Build

On macOS or Linux. The font needs only Python 3.9 or newer (on Debian and Ubuntu with the package `python3-venv`):

```sh
make font    # build/Sauuna-Regular.ttf and .woff2, from the font's spec, font/sauuna.json, alone
make bundle  # build/Sauuna-<version>.zip, the release's download: the font, its licence and notes, a specimen
make clean   # remove what was built
```

The first run puts the pinned Python packages into `.venv/`, away from the system's; `make PYTHON=python3.13 font` picks another Python. The same sources give the same files,
byte for byte. The font's version is in [`VERSION`](VERSION).

The checks, and the tools that draw, also need Node 22 or newer. On Debian and Ubuntu, `make setup` also installs the
system libraries Chromium needs (with sudo); on other distributions, install them yourself.

```sh
make setup   # once: npm ci, Playwright's headless Chromium and the Python packages
make check   # the checks: that the glyph lab loads and draws every glyph of the release,
             # that its marks and shared heights sit where design.md says, to 1e-9,
             # that font/sauuna.json is what the lab exports now, and is complete,
             # that the font built from it is its ink, to 0.0015 of the cap height, and is sound,
             # that the bundle holds what it should, and its texts are true to it,
             # that logo/ is what the logo's code and settings draw now,
             # and that the product page's pictures in site/ are what the lab and the logo draw now;
             # characters that differ are drawn in build/differences/
make spec    # export the font's spec, font/sauuna.json, from the lab, after a change to the shapes
make logo    # redraw the logo's files, after a deliberate change to the logo; then make site
make site    # redraw the product page's pictures from the lab, after a change to the shapes
```

A tag `v<version>` on `main` publishes the release: GitHub Actions run every check, and attach the bundle, with the version's entry in
[`FONTLOG.txt`](FONTLOG.txt) as the notes. `make release-dry-run` shows both, and publishes nothing.

## Repository layout

| Path | What |
|:--|:--|
| [`design/`](design/) | the design ([`design.md`](design/design.md), authoritative on the font), the glyph lab (`mocks/glyphs.html`) and its saved takes (`takes/`) |
| [`font/`](font/) | the font's spec (`sauuna.json`), everything the font is built from, exported from the lab, and its format |
| [`logo/`](logo/) | the logo, as SVG and PNG, also on dark; its page with the controls (`logo.html`, opened in a browser), its drawing code (`logo.js`) and its settings (`take-a-logo.json`) |
| [`tools/`](tools/) | scripts the build runs: the lab check, the font's spec (`font-spec.mjs`), the logo's files (`logo.mjs`) and the product page's pictures (`specimen.mjs`); in [`generator/`](tools/generator/), the generator that builds the font from its spec, its check and its pinned packages; in [`bundle/`](tools/bundle/), what packs the release's zip and writes its notes |
| [`site/`](site/) | the product page, deployed to GitHub Pages; its pictures drawn by the lab and the logo's code (`make site`) |
| [`bundle/`](bundle/) | the README that ships in the release's zip (`README.txt`) |
| `.github/workflows/` | CI: `make font check` on every pull request, with the fonts and the bundle it builds as artifacts; the release, on a tag; the product page's deployment |
| `Makefile`, `package.json` | the build: `make setup`, `make font`, `make bundle`, `make check`, `make spec`, `make logo`, `make site`, `make clean` |
| `VERSION` | the font's version, the one place it is written |
| `OFL.txt`, `FONTLOG.txt`, `LICENSE` | the licences and the font's log |
| `CLAUDE.md` | instructions for the AI assistant that works on this repository |

## Licence

Copyright 2026 Wacław Kuśnierczyk.

- **The fonts** (the release's TTF and WOFF2), **the text files that ship with them** (`OFL.txt`,
  `FONTLOG.txt`, `bundle/`), **their sources** (`design/`: the glyph lab, the takes; `font/`: the
  spec the font is built from) and **anything generated from them** are under the SIL Open Font License 1.1, with
  "Sauuna" as a Reserved Font Name: [`OFL.txt`](OFL.txt). Anyone may use the fonts, embed them in apps,
  paid ones included, change them and redistribute them, but not sell them by themselves; a changed
  version must take another name. [`FONTLOG.txt`](FONTLOG.txt) tells what the font is and what changed.
- **All other code, wherever it lives** (`tools/`, the generator in it, the `Makefile`, the workflows), and
  **everything else** (the rest of `site/`, this README, `CLAUDE.md`, ...) are under the MIT licence:
  [`LICENSE`](LICENSE).
- **Except the logo, wherever it appears** (`logo/`, the product page, the copy the glyph lab shows), with
  its drawing code and settings (`logo/`): all rights reserved, under neither licence.
- **Under `site/`**, the product page: `site/specimen/`, drawn from `design/` by `tools/specimen.mjs`,
  under the OFL; `site/fonts/`, Atkinson Hyperlegible, Copyright 2020 Braille Institute of America,
  Inc., under its own OFL ([`site/fonts/AtkinsonHyperlegible-OFL.txt`](site/fonts/AtkinsonHyperlegible-OFL.txt));
  the logo's files in `site/img/` (the logo, the favicons, the link preview) all rights reserved; the
  rest of `site/` under MIT.
