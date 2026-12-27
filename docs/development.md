# Development

How Sauuna is drawn, built, checked and released, and what is where. The design itself is in
[`design/design.md`](../design/design.md).

- [Try the shapes](#try-the-shapes)
- [Build](#build)
- [Repository layout](#repository-layout)
- [Licences](#licences)

## Try the shapes

[`design/mocks/glyphs.html`](../design/mocks/glyphs.html) is the glyph lab, a single HTML file: download
it or clone the repository, open it in a browser and move the controls (weight, width, x-height,
squareness, apertures, figure details, fog and pixel previews at watch sizes; also heat waves in place
of the dots on `ä ö ü`, which the font does not have). Its glyph sheet shows the whole 0.1.0 character
set. The font's shapes are drawn there and exported to the font's spec, [`font/sauuna.json`](../font/README.md),
which the font is built from. [`design/takes/`](../design/takes/) holds saved settings, also presets in the lab; Take A is
the one 0.1.0 is built from.

## Build

On macOS or Linux. The font needs only Python 3.9 or newer (on Debian and Ubuntu with the package `python3-venv`):

```sh
make font    # build/Sauuna-Regular.ttf and .woff2, from the font's spec, font/sauuna.json, alone
make bundle  # build/Sauuna-<version>.zip, the release's download: the font, its licence and notes, a specimen
make clean   # remove what was built
```

The first run puts the pinned Python packages into `.venv/`, away from the system's; `make PYTHON=python3.13 font` picks another Python. The same sources give the same files,
byte for byte. The font's version is in [`VERSION`](../VERSION).

The checks, and the tools that draw, also need Node 22 or newer. On Debian and Ubuntu, `make setup` also installs the
system libraries Chromium needs (with sudo); on other distributions, install them yourself.

```sh
make setup   # once: npm ci, Playwright's headless Chromium and the Python packages
make check   # the checks: that the glyph lab loads and draws every glyph of the release,
             # that its marks and shared heights sit where design.md says, to 1e-9,
             # that font/sauuna.json is what the lab exports now, and is complete,
             # that the font built from it is its ink, to 0.0007 of the cap height, as smooth, and is sound,
             # that the bundle holds what it should, and its texts are true to it,
             # that logo/ is what the logo's code and settings draw now,
             # and that the product page in site/ has the font as built, its diagrams and the logo as they are now,
             # and opens with nothing from other sites,
             # and that the README's picture is what the font, the logo and the page's watch give now;
             # characters that differ are drawn in build/differences/
make spec    # export the font's spec, font/sauuna.json, from the lab, after a change to the shapes
make logo    # redraw the logo's files, after a deliberate change to the logo; then make site
make site    # bring the product page up to date, after a change to the font or the logo: the font, the diagrams, the pictures, the README's too
```

A tag `v<version>` on `main` publishes the release: GitHub Actions run every check, and attach the bundle, with the version's entry in
[`FONTLOG.txt`](../FONTLOG.txt) as the notes. `make release-dry-run` shows both, and publishes nothing.

## Repository layout

| Path | What |
|:--|:--|
| [`design/`](../design/) | the design ([`design.md`](../design/design.md), authoritative on the font), the glyph lab (`mocks/glyphs.html`) and its saved takes (`takes/`) |
| [`font/`](../font/) | the font's spec (`sauuna.json`), everything the font is built from, exported from the lab, and its format |
| [`logo/`](../logo/) | the logo, as SVG and PNG, also on dark; its page with the controls (`logo.html`, opened in a browser), its drawing code (`logo.js`) and its settings (`take-a-logo.json`) |
| [`tools/`](../tools/) | scripts the build runs: the lab check, the font's spec (`font-spec.mjs`), the logo's files (`logo.mjs`) and what the product page takes from the font and the logo (`specimen.mjs`); in [`generator/`](../tools/generator/), the generator that builds the font from its spec, its check and its pinned packages; in [`bundle/`](../tools/bundle/), what packs the release's zip and writes its notes |
| `docs/` | this page, and the picture at the README's head (`img/hero.png`) |
| [`site/`](../site/) | the product page, deployed to GitHub Pages, set in the font as built, with diagrams drawn from its spec (`make site`) |
| [`bundle/`](../bundle/) | the README that ships in the release's zip (`README.txt`) |
| `.github/workflows/` | CI: `make font check` on every pull request, with the fonts and the bundle it builds as artifacts; the release, on a tag; the product page's deployment |
| `Makefile`, `package.json` | the build: `make setup`, `make font`, `make bundle`, `make check`, `make spec`, `make logo`, `make site`, `make clean` |
| `VERSION` | the font's version, the one place it is written |
| `OFL.txt`, `FONTLOG.txt`, `LICENSE` | the licences and the font's log |
| `CLAUDE.md` | instructions for the AI assistant that works on this repository |

## Licences

- **The fonts** (the release's TTF and WOFF2), **the text files that ship with them** (`OFL.txt`,
  `FONTLOG.txt`, `bundle/`), **their sources** (`design/`: the glyph lab, the takes; `font/`: the
  spec the font is built from) and **anything generated from them** are under the SIL Open Font License 1.1, with
  "Sauuna" as a Reserved Font Name: [`OFL.txt`](../OFL.txt). Anyone may use the fonts, embed them in apps,
  paid ones included, change them and redistribute them, but not sell them by themselves; a changed
  version must take another name and stay under the OFL. [`FONTLOG.txt`](../FONTLOG.txt) tells what the font is and what changed.
- **All other code, wherever it lives** (`tools/`, the generator in it, the `Makefile`, the workflows), and
  **everything else** (the rest of `site/`, the README, this page, `CLAUDE.md`, ...) are under the MIT licence:
  [`LICENSE`](../LICENSE).
- **Except the logo, wherever it appears** (`logo/`, the product page, the picture at the README's head, the copy the glyph lab shows), with
  its drawing code and settings (`logo/`): all rights reserved, under neither licence.
- **Under `site/`**, the product page: `site/fonts/` holds Sauuna, under the OFL
  ([`site/fonts/Sauuna-OFL.txt`](../site/fonts/Sauuna-OFL.txt)), and Atkinson Hyperlegible, Copyright 2020 Braille Institute of
  America, Inc., under its own OFL ([`site/fonts/AtkinsonHyperlegible-OFL.txt`](../site/fonts/AtkinsonHyperlegible-OFL.txt));
  the diagrams in `site/index.html`, generated from the font's spec, are under the OFL;
  the logo's files in `site/img/` (the logo, the favicons, the link preview) all rights reserved; the
  rest of `site/` under MIT.
