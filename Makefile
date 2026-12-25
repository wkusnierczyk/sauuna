# Build and checks for the Sauuna typeface. `make setup` once, then `make check`; `make font` builds the
# font, `make spec` exports its spec, `make logo` redraws the logo's files, `make site` the product page's pictures.
# macOS and Linux (CI runs Linux); see CLAUDE.md, *Build*.

.PHONY: setup check check-lab check-spec check-font check-logo check-site font spec logo site clean

# Node packages from the lockfile, and the headless Chromium the checks drive. Where apt-get exists
# (Debian, Ubuntu, CI's runner) also the system libraries Chromium needs, which Playwright installs with
# it (asks for sudo); other Linux distributions install them themselves, and macOS needs none.
HAVE_APT := $(and $(filter Linux,$(shell uname -s)),$(shell command -v apt-get))

setup: node_modules/.package-lock.json .venv/.requirements
	npx playwright install --only-shell chromium
	$(if $(HAVE_APT),npx playwright install-deps chromium)

node_modules/.package-lock.json: package.json package-lock.json
	npm ci

# The generator's Python packages, pinned with their hashes, in an environment of its own: never the system's. Any
# Python from 3.9 on makes it (`make PYTHON=python3.13 font` picks one); Debian and Ubuntu want the package python3-venv.
PYTHON ?= python3

.venv/.requirements: tools/generator/requirements.txt
	$(PYTHON) -m venv --clear .venv
	.venv/bin/python -m pip install --quiet --disable-pip-version-check --require-hashes --only-binary :all: -r $<
	touch $@

# Every check. For now the lab (check-lab), the font's spec (check-spec), the font's generator (check-font), the logo (check-logo) and the product page's pictures (check-site); #5
# adds the font against the lab's drawing.
check: check-lab check-spec check-font check-logo check-site

# The glyph lab loads in headless Chromium with no error and draws its glyph sheet.
check-lab: node_modules/.package-lock.json
	node tools/check-lab.mjs

# The font, build/Sauuna-Regular.ttf and .woff2, from its spec, font/sauuna.json, alone, with VERSION's version
# (tools/generator/build.py): no lab, no browser, no Node.
font: .venv/.requirements
	.venv/bin/python tools/generator/build.py

# The generator: the font it builds is the ink of the spec, to a tolerance; its outlines, heights, metrics, names and
# characters are right; the same input gives the same bytes; a spec it does not know is refused.
check-font: .venv/.requirements
	.venv/bin/python tools/generator/check.py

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

# The product page's pictures, drawn by the glyph lab in Take A (tools/specimen.mjs): the specimen SVGs, the
# logo (by logo/logo.js), the favicons and the link preview, into site/; site/index.html takes the specimens' sizes and alt
# texts. Run it after a change to the lab's shapes, and commit what it writes.
site: node_modules/.package-lock.json
	node tools/specimen.mjs

# The committed site/ is what the lab draws now: redrawn into build/site-check/ and compared, the SVGs, the
# page and the PNG favicons byte for byte; the JPEG preview only decoded at its size (its bytes differ by
# platform).
check-site: node_modules/.package-lock.json
	node tools/specimen.mjs --check

# What `make font` and the checks write. The packages (.venv, node_modules) stay.
clean:
	rm -rf build
