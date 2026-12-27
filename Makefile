# Build and checks for the Sauuna typeface. `make setup` once, then `make check`; `make font` builds the
# font, `make spec` exports its spec, `make logo` redraws the logo's files, `make site` brings the product page up to date.
# macOS and Linux (CI runs Linux); see CLAUDE.md, *Build*.

.PHONY: setup venv check check-lab check-spec check-font check-bundle check-logo check-site font bundle release-dry-run spec logo site clean

# Node packages from the lockfile, and the headless Chromium the checks drive. Where apt-get exists
# (Debian, Ubuntu, CI's runner) also the system libraries Chromium needs, which Playwright installs with
# it (asks for sudo); other Linux distributions install them themselves, and macOS needs none.
HAVE_APT := $(and $(filter Linux,$(shell uname -s)),$(shell command -v apt-get))

setup: node_modules/.package-lock.json venv
	npx playwright install --only-shell chromium
	$(if $(HAVE_APT),npx playwright install-deps chromium)

node_modules/.package-lock.json: package.json package-lock.json
	npm ci

# Python for the generator, with its pinned packages in .venv/ (tools/generator/python.sh, which makes the environment that
# PYTHON and the pins ask for where there is none). Any Python from 3.9 on: `make PYTHON=python3.13 font` picks one.
PYTHON ?= python3
GENERATOR := PYTHON="$(PYTHON)" tools/generator/python.sh

venv:
	$(GENERATOR) -c ''

# Every check: the lab (check-lab), the font's spec against the lab's drawing (check-spec), the font against its spec
# (check-font), so the font against the lab too, the release's bundle (check-bundle), the logo (check-logo) and the product page (check-site). With
# -k all of them run, whichever fails. The characters that differ are drawn in build/differences/.
check: check-lab check-spec check-font check-bundle check-logo check-site

# The glyph lab loads in headless Chromium with no error and draws its glyph sheet.
check-lab: node_modules/.package-lock.json
	node tools/check-lab.mjs

# The font, build/Sauuna-Regular.ttf and .woff2, from its spec, font/sauuna.json, alone, with VERSION's version
# (tools/generator/build.py): no lab, no browser, no Node.
font: venv
	$(GENERATOR) tools/generator/build.py

# The generator: the font it builds is the ink of the spec, to a tolerance; its outlines, heights, metrics, names and
# characters are right; the same input gives the same bytes; a spec it does not know is refused.
check-font: venv
	$(GENERATOR) tools/generator/check.py

# The release's bundle, build/Sauuna-<version>.zip, as design.md section 12.2 lists it (tools/bundle/bundle.py), with a specimen drawn
# from the font just built.
bundle: font
	$(GENERATOR) tools/bundle/bundle.py

# The bundle is what it should be, with the fonts check-font has checked.
check-bundle: bundle check-font
	$(GENERATOR) tools/bundle/bundle.py --check

# What a release of this commit would publish, and what its tag would be refused for (tools/bundle/release.py). Nothing leaves here.
release-dry-run: bundle
	$(GENERATOR) tools/bundle/release.py

# The font's spec, font/sauuna.json, exported from the glyph lab in Take A (tools/font-spec.mjs; the format is
# font/README.md's). Run it after a change to the shapes, and commit what it writes.
spec: node_modules/.package-lock.json
	node tools/font-spec.mjs

# The committed spec is what the lab exports now, byte for byte; its numbers are the lab's own; and it is complete: inked from the file alone, every
# character is what the lab draws.
check-spec: node_modules/.package-lock.json
	node tools/font-spec.mjs --check

# The logo's files, drawn by logo/logo.html from logo/take-a-logo.json and the glyph lab's letters (tools/logo.mjs):
# logo/'s SVGs and PNGs, the page's copy of the settings and the lab's copy of the logo. Run it after a deliberate
# change to the logo, then `make site`, and commit what they write.
logo: node_modules/.package-lock.json
	node tools/logo.mjs

# The committed logo is what logo/ draws now, byte for byte, so it cannot drift from its code, its settings or the lab's
# letters; the page opens from disk and its controls work.
check-logo: node_modules/.package-lock.json
	node tools/logo.mjs --check

# The product page's parts that come from the font and the logo (tools/specimen.mjs): the font just built, with its licence, the
# diagrams in site/index.html, from the spec, the logo, the favicons and the link preview; and the README's picture, docs/img/hero.png. Run it after any change to the font,
# its spec or the logo, and commit what it writes.
site: node_modules/.package-lock.json font
	node tools/specimen.mjs

# The committed site/ holds the font as built now, byte for byte, and the diagrams, the logo and the favicons as they are drawn
# now; the link preview and the README's picture are compared as pictures (their bytes differ by platform). And the page opens from disk, needs nothing
# from other sites, fits a phone and shows the font's whole set.
check-site: node_modules/.package-lock.json font
	node tools/specimen.mjs --check

# What `make font` and the checks write. The packages (.venv, node_modules) stay.
clean:
	rm -rf build
