# sauuna

A typeface for the sauna watch app (wkusnierczyk/garmin-sauna-app), and a project of its own. Release
0.1.0 is planned: `design.md` §12, the milestone `0.1.0`, and its issues.

## Rules

- `design/design.md` is authoritative. A change of direction goes there first.
- `design/mocks/glyphs.html` is the parametric mock, the glyph lab. It also exists as an artifact published
  for the owner, https://claude.ai/artifact/G7GPKQhjvM3BMLvQ395N4n; change both in one step, republishing
  the same artifact so its link stays. From a Claude Code session without the artifact tools, commit the
  file and say in the PR that the artifact needs republishing.
- **Read the owner's saved choices before any work on the shapes** (#33): list the collection `picks` in the
  published lab's database with the `ArtifactData` tool. Each press of *Save my choices* is a document of its own,
  Auto-save one per opened page; the latest `saved` counts, and the earlier ones are history.
- **The font is built from its spec, `font/sauuna.json`; the lab makes the spec** (owner, 2026-12-25; `design.md`
  §8). The spec is complete and committed, and the generator reads nothing else: no lab, no browser. A shape is
  changed in the lab, or by a setting of Take A, then exported (`make spec`) and committed with that change, never edited in
  the spec or in the generator. What the file says is documented in `font/README.md`, and only there; a change to what it can say
  changes its `format` number.
- Saved takes (`design/takes/`) must keep reproducing: a new parameter defaults to the look before it,
  and a fix to a glyph's drawing is listed in `design/takes/README.md`.
- The logo is drawn in `logo/` (`logo.js`, its page `logo.html`, its settings `take-a-logo.json`), with the
  letters and the pen asked of the lab (`window.sauunaLab`); no logo drawing code or `logo*` setting goes
  under `design/`, where the lab only shows a copy of the finished SVG. Regenerate it (`make logo`, then
  `make site`) only when the logo is meant to change, or a shape of `s a n` was. The logo is artwork, not
  text: its three waves of steam are its own, not the font's.
- Legibility comes first (`design.md` §4): no decoration on the figures; `u` is always plain; `ä ö ü`
  and `Ä Ö Ü` carry plain dots, and the font has no heat waves, which are an option of the lab only (§5).
- Sizes as shares of the cap height, never pixels; pixel sizes appear only in previews.
- Fonts are rasterised for the watch by the app, with the Garmin playbook's pipeline
  (`wkusnierczyk/garmin-playbook`, `reference/fonts.md`). This repository ships TTF and WOFF2.
- Licences, in three parts (`design.md` §10): the fonts, the text files that ship with them (`OFL.txt`,
  `FONTLOG.txt`, `bundle/`), their sources (`design/`: the lab, the takes; `font/`: the spec) and
  anything generated from them under the OFL 1.1 with "Sauuna" reserved (`OFL.txt`); all other
  code, wherever it lives (`tools/`, the generator in it, `Makefile`, workflows), and everything else (the rest
  of `site/`, `README.md`, `CLAUDE.md`, ...) under MIT (`LICENSE`); except the logo, wherever it appears
  (`logo/`, the product page, the README's picture, the copy in the lab's block `wordmark`), with its drawing code and settings
  (`logo/`): all rights reserved. Under `site/`: in `site/fonts/`, Sauuna under the OFL and
  Atkinson Hyperlegible, © Braille Institute, under its own OFL (each with its licence file beside it); the diagrams in
  `site/index.html`, generated from the spec, under the OFL; the logo's files in `site/img/` all rights reserved; the rest MIT.
- `Co-Authored-By:` trailers in commits; **no Claude session links** in commits, PRs or comments: the
  repository goes public at 0.1.0.
- Design document headings stay valid anchors: no em or en dashes, slashes or colons. Keep the two
  trailing spaces on the metadata lines.

## Tracking

The playbook's `reference/tracking.md` applies, adapted to a font, which has no editions:

- **Labels:** `category:`, `urgency:`, `importance:`, `progress:` as in the playbook, plus the type labels
  (`enhancement`, `bug`, `documentation`). No `edition:` labels.
- **Milestones:** one per release (`0.1.0`), holding the work that release ships, its release PR
  included, closed when the release is out; and `Backlog`, for work wanted but not scheduled. The
  release's issues also carry the label `release:<version>` (colour `C2E0C6`, "Ships with or before
  release <version>"), as the playbook's `release.md` scopes a release.
- **Issues:** one per branch, one at a time, in the order the milestone's issues give (their bodies name
  what they depend on). Title prefixes `[FEATURE]`, `[BUG]`, `[CLEANUP]`, `[DOCS]`.
- **Project board:** [Sauuna](https://github.com/users/wkusnierczyk/projects/62) (user project 62, linked
  to this repository), Status `Pending` / `Parked` / `Progressing` / `Done`, with every issue and PR on it,
  set together with the `progress:` label. It also holds wkusnierczyk/garmin-sauna-app#33, which waits on
  release 0.1.0.
- **PRs:** every change goes through a PR, even while `main` is unprotected: the playbook's steps (title
  prefix, labels, `Closes #N`, linked with `~/dev/garmin/playbook/tools/link-pr.sh`, Codex locally with
  `~/dev/garmin/playbook/tools/codex-review.sh`, then the independent review; Copilot is never waited
  for). Claude squash-merges each PR into the release branch once it is ready, then runs the playbook's
  `tools/land.sh`.

## Releases

One integration branch per release, as the family rules and the playbook's `release.md` describe (owner,
2026-12-19):

- `dev-<version>` is cut from `origin/main` when the release's work starts (`dev-0.1.0` exists).
  Every branch starts from `origin/dev-<version>`, and every PR targets it, small fixes included: a PR
  merged straight into `main` breaks the fast-forward.
- The release PR (`[DOCS] Release as <version>`) is the branch's last. Then the owner fast-forwards
  `main` onto it (`git push origin origin/dev-<version>:main`, never a squash), Claude rehearses the release and then tags
  `v<version>` on `main`'s head, and `dev-<version>` is deleted.
- **The rehearsal**, after the fast-forward and before the tag: `gh workflow run release.yml --ref main` runs all of the release but its publishing.
  Tag only when it is green and its first job's log names nothing that a tag would be refused for. A defect found at the tag cannot be mended by
  running again, since a rerun takes the workflow and the sources of the tag's own commit.
- One release branch at a time.

## Build

Node (22 or newer) and Playwright, pinned by `package-lock.json`; for the font Python (3.9, macOS's own, or newer) and the packages
`tools/generator/requirements.txt` pins with their hashes, in `.venv/`, which `make` creates by `tools/generator/python.sh`, one
environment for each Python and set of pins, made again when it no longer runs or was left half installed (`PYTHON=` picks the Python; Debian and Ubuntu need `python3-venv`). `make setup` once (`npm ci`, `.venv/` and Playwright's headless Chromium; on Debian and Ubuntu also its system libraries, with sudo; other Linux
distributions install them themselves), then:

- `make check`: the lab check (#17), the spec check (#3), the generator check (#4), the bundle check (#7), the logo check (#21) and the site check (#8). The spec check and the
  generator check together hold the font to the lab's drawing (#5), so there is no third comparison; each draws the characters that differ in
  `build/differences/` (`spec/`: PNGs; `font/`: SVGs). The lab check,
  `tools/check-lab.mjs`: `design/mocks/glyphs.html` opens from disk in headless Chromium with no page
  error, console error or failed request; its glyph sheet holds the 0.1.0 character set of `design.md`
  §12.1, in that order; every cell of the sheet and of its alternates has ink (the space's cell, a
  bracket for its width); and so does every cell of the sheet again after the Take A preset is loaded
  (the settings the font is exported from), once the sheet has changed and settled, every setting is
  `design/takes/take-a.json`'s and the controls show it. Under every preset, and three settings made
  through the controls (a short strong taper, flat terminals, marks at Own and Follow), the punctuation off the baseline sits
  where §12.1 says: positions in the skeletons to 1e-9 of the cap height, the hanging marks' ink as
  drawn to a pixel at 2000 px a cap height (both read through `window.sauunaGeometry`, read-only). Under
  every preset and more settings (Take A at another weight, x-height, squareness and waist, at the
  waist's range ends, with a long and a short strong taper, and with the `s`'s middle a hair off the box's
  middle), the families of shared heights hold to 1e-9 in the skeletons (#26, `design.md` §4 and §7):
  `a`'s bowl top and `e`'s bar on the `s`'s middle (the bar's ends on the round); the centre lines of the
  rounds and arches, lowercase, capitals and figures, half a weight inside the baseline, x-height and cap
  height, and their ink as drawn on them, exact with round joins (no overshoot; a taper may leave an open
  stroke's ink short of the line by taper × w/2 at most; flat terminals: the centre lines only); the middles of `B E F G H K M S X Y` and of `2 3 5 6` and `- – + ·` on the
  8's waist; `P`'s bowl at least 0.01 taller than both of `B`'s bowls and closing above the baseline, and `R`'s, drawn from `P`'s, as tall; the comma's ink at the parentheses'
  depth; the arches of `n h m` and the bowls of `u y` springing at one height; the dot of `j` and the
  umlauts' dots at the height of the `i`'s, the umlauts' two apart and centred on their letter (in Take A
  as it loads, with no waves; elsewhere with Waves set to None); the dots of `Ä Ö Ü` those of their lowercase, as large and as
  far apart, and as high above the cap height as the `i`'s is above the x-height, whatever Waves says (#11). Under every preset, and Take A with flat
  terminals and with taper, no glyph's drawn ink passes its advance (the check can name known ones; there are
  none). And `r`, whose arm springs higher than `n`'s arch on purpose, keeps rules of its own
  (#38) at the ends of every control that shapes it: its ink inside its box, its arm turned down and clear of the
  stem wherever `n`'s counter is open, its notch no deeper than `n`'s, itself no wider than `n`. And the joints of
  a stem's round end and a curve (`a b d g m n p q r u ä ü`) are clean (#47) with Joins at 0.5 and below, under every preset and
  at the ends of the controls: the ink's edge is on its line from the stem's end to the curve's middle (flat terminals: it
  never dips); Joins at 1 still leaves its notch; `k`'s leg starts on its arm's middle line; no dent between the comma's dot and
  its tail. It
  needs no network: the Google Fonts stylesheet is answered with an empty one, any other non-file request
  fails the check, and Chromium resolves no host names, so the lab's preconnect hints open no
  connection either.
  `node tools/check-lab.mjs <file>` checks another copy of the lab. It also loads a saved state that still
  carries `logo*` keys: they are dropped; neither the lab's source nor a take has any; and one with a
  Waists mode its row does not offer (`waistFrom_P` `B`, once in the lab), which must load as Own; and the logo's
  artwork is in its place at the lab's head and on both dials. And the bar that saves the
  owner's choices (#33) sends them only when asked, to a stand-in for the artifact's database. The spec check,
  `node tools/font-spec.mjs --check`: the lab, in `design/takes/take-a.json`, exports `font/sauuna.json` byte for byte (it did
  on macOS, Linux arm64 and Linux amd64), so a change to the shapes fails until `make spec` is run and its output committed; and
  so that a fault in the export cannot vouch for itself, the file's metrics, pen, settings, advances and points are those the lab
  gives elsewhere (`window.sauunaGeometry`, the take's settings loaded) to 1e-6 of the cap height, and the file alone, read and
  inked by `tools/render-spec.mjs`, which shares no code with the lab, matches the lab's drawing (its `strokeG`, 8 times finer and averaged),
  every character, to 0.15 of a pixel at 100 to the cap height, so an edge 0.002 of the cap height off shows; and the curves turn no
  more at a point than `font/README.md` says. `--spec <file>` checks
  another copy, `--take <file>` exports another take. The generator check, `make check-font` (`tools/generator/check.py`): the
  font built from `font/sauuna.json`, read back from the TTF, is the ink of the spec to 0.0007 of the cap height, by the rule of
  `font/README.md` and code apart from the generator's, its reading of the spec included, along the edges and on rows a unit apart over each glyph, with the same number
  of parts and holes; no contour crosses another or itself, each is wound right and has points at
  its extremes; the outlines are as smooth as the ink (`tools/generator/smoothness.py`, which shares no code with the generator:
  their direction against that of the ink's edge, 1.8° off at most in a bend and 0.9° along a side, no kink above 2.5°, no
  turning back, symmetrical parts drawn symmetrically, straight sides straight, and the ink's sharp corners neither rounded nor cut off; distance alone passed a font whose rounds had peaks and facets at large sizes),
  and a peak, a wave, a corner, a lean and an uneven side put into a ring of its own, a small dot drawn with eight corners, an inner corner cut off or rounded and bowed sides are seen; heights equal in the spec are equal in the font; metrics, the 1.2 em line, advances, side bearings, `.notdef`, the dropout
  control (`prep`, the only program), names and the version in both its places, licence fields (against `OFL.txt`) and
  characters (`tools/generator/characters.py`, §12.1's list) are right; two builds give the same bytes and the WOFF2 holds the TTF's font; broken specs are refused; a few hard glyphs (a small hole between dots,
  strokes that share a side) are drawn right, what cannot be drawn is refused by name, and a font that lacks a hole is caught; and
  `ots-sanitize` takes both files (no package for Linux arm64: there it says it was not run). `--spec <file>` checks the font of
  another spec: run it on a few exports far from Take A after a change to the generator. The bundle check, `make check-bundle`: the zip `make bundle` has just
  written holds §12.2's files and no other, with the very fonts the generator check read; `README.txt` lists those files, the character sets listed in it and in
  `FONTLOG.txt` are §12.1's, no more and no less; `OFL.txt` below its copyright line is the published licence, by a pinned hash; the specimen decodes to the picture drawn; and packing again gives the same bytes. The logo check,
  `node tools/logo.mjs --check`: `logo/logo.html` opens from disk with no error, its copy of
  `logo/take-a-logo.json` is that file, it draws `logo/`'s SVGs and PNGs and the lab's copy of the logo byte
  for byte (they did on macOS, Linux arm64 and Linux amd64), and each of its controls changes the drawing
  and leaves the whole page redrawn, ink on every canvas and nothing on its problem line; and the controls are
  the settings file's keys. And the logo's edges are smooth (#49): no path of the SVG turns by 1° or more but at a corner of
  the lab's, its letters' lines are the lab's, compared both ways, and each wave is one outline, that of a pen thinning evenly along a sine,
  reckoned apart from `logo.js`, both to 0.03 of a unit (742 to the
  logo's width); so too at the ends of the logo's controls and of the lab's that shape its letters; and a square put on a letter, a corner in a
  wave, a stroke painted twice and waves too wide are seen. The SVG is two paths, the letters' strokes and the steam: as paths of their own,
  strokes that overlap look heavier along an edge they share.
  The site check, `make check-site` (`node tools/specimen.mjs --check`, after `make font`): what `make site` would write now goes into
  `build/site-check/` and must equal what is committed byte for byte: the font just built, so a stale one fails, its licence,
  `site/index.html` with its diagrams, the logo's SVG and the favicons; the JPEG preview and the README's `docs/img/hero.png` are compared as pictures, shrunk 8 times,
  since their bytes and the edges of their letters differ between platforms, closely enough that another spacing or shape shows.
  Then the page opens from disk at 360 px, light and dark, is scrolled to its end and its slider moved: no error, no request or hint (`preconnect`)
  to another site, no sideways scrolling, the fog changes, the font loads, the rows under Characters hold the spec's characters, no more and no
  fewer, and its own files, its anchors and the `og:image` are there. So a change to the shapes fails `make check` until
  `make spec` and `make site` are run and their output committed. The page's words are not checked: after a change to the shapes or to
  Take A read them against the font (the stroke, the x-height, the waist, which letters share a height, which are open, how far `c` and `l` stand apart).
- `make font`: `build/Sauuna-Regular.ttf` and `.woff2`, `tools/generator/build.py` (#4), from `font/sauuna.json` alone, as
  `design.md` §8 says; `make clean` removes `build/`. The version is `VERSION`'s, for the font, the bundle and the release;
  a release changes it there only. A release that adds a character adds it to `characters.py`. **Reproducible:** the same bytes on macOS and Linux, arm64 and amd64, Python 3.9 to 3.15.
  To keep it so, the geometry (`ink.py`, `curves.py`, `fit.py`) uses only `+ - * /` and `sqrt`, which round alike everywhere: no
  `math.sin`, `hypot` or `**`, and no `sum` of floats. A new version of a package may change the bytes; the pins are the same for every Python.
- `make bundle`: `build/Sauuna-<version>.zip`, `tools/bundle/bundle.py` (#7), as `design.md` §12.2 lists it, from the font just built and the
  repository's texts, with `specimen.png` set in that TTF by FreeType (`tools/bundle/specimen.py`; the package `freetype-py`, pinned with the generator's).
  **Reproducible** like the font: the zip stores its files unpacked, with the font's own date, and the PNG is packed by code here, since zlib's versions differ.
  The texts in it are read by strangers: no mention of the sauna app or of our tools (the owner's wish).
- **A release:** the push of a tag `v<version>` runs `.github/workflows/release.yml`: it refuses a tag that is not `VERSION`'s or not on `main`, and an
  entry in `FONTLOG.txt` that is missing or not dated (`5 January 2027 (<name>) Sauuna version 0.1.0`; the release PR dates it), runs `build.yml` whole,
  and publishes the zip that run checked, with the entry as the notes, unless the tag has been moved to another commit meanwhile. A tag rule against
  updates and deletions of `v*` closes the moment that check leaves, and keeps a released tag where it is: to be set once the repository is public
  (#27 has the call). `make release-dry-run` shows the files, the notes and what a tag would be
  refused for, and publishes nothing; so does `gh workflow run release.yml --ref <branch>`, once the file is on `main`.
- `make spec`: the font's spec, `font/sauuna.json`, `tools/font-spec.mjs` (#3), after a change to the shapes or to Take A.
  It refuses settings whose pen the format does not have: taper, flat terminals, heat waves.
- `make logo`: the logo's files, `tools/logo.mjs` (#21), after a deliberate change to
  `logo/take-a-logo.json`, `logo/logo.js` or the letters: `logo/`'s SVGs and PNGs, the page's copy of the
  settings and the lab's copy of the logo (then the lab's artifact needs republishing). `make site` after it.
- `make site`: what the product page takes from the font and the logo, `tools/specimen.mjs` (#8), one command after any change to
  either: `site/fonts/Sauuna-Regular.woff2`, the font it has `make font` build, with `OFL.txt` beside it; the diagrams of the
  page's design section, drawn from `font/sauuna.json` into `site/index.html` between `<!-- drawn: <name> -->` and `<!-- /drawn -->` (edit the
  rest of the page by hand, never those); the logo, `logo/sauuna-logo.svg` with its colours following the page's scheme; the
  favicons, by `logo/logo.html`; the 1200×630 link preview, the logo and two lines set in the font; and the README's picture, `docs/img/hero.png`, the logo, a line in the font and the page's watch, fogged. It writes only the files whose bytes
  changed: commit them all, but the preview and the README's picture when a run on another platform changed nothing else. After a change to the shapes: `make spec`, `make logo` if `s a n` changed, `make site`.
- **`README.md` is the front page, and short** (owner, 2026-12-27): what the font is, its characters, how to use it. The lab, the build, the layout and the licences
  file by file are in `docs/development.md`; a change to them goes there.
- **What the page says:** the font alone. No sauna app or other app, none of our tools, no lab, no Take A (the owner's wish), and no claim that
  Sauuna was tested. Its design and words are the owner's (2026-12-25).
- The product page: `.github/workflows/pages.yml` deploys `site/` as committed, on every push to `main`
  and on demand, once Pages is enabled with the source GitHub Actions. Enable it after the switch to
  public and before the owner's fast-forward of `main`, so that push deploys the page:
  `gh api -X POST repos/wkusnierczyk/sauuna/pages -f build_type=workflow`. Enabled after the
  fast-forward, follow it with `gh workflow run pages.yml` (#27).
- CI (`.github/workflows/build.yml`) runs `make -k font check` (every check, whichever fails) on every PR and every push to `dev-*`, on Linux,
  with the packages and Playwright's Chromium cached, and keeps the fonts (`fonts`), the release's zip (`bundle`) and, on a failure, the pictures of what differs (`differences`) as artifacts. Actions are enabled, but while the repository is private GitHub
  refuses to start the job for billing (failed payments or the spending limit), so a PR's red `build`
  check is that refusal, not a check result. The owner plans to make the repository public at the
  0.1.0 release; until the refusal is resolved, every PR shows `make font check` run locally.
