# Build and checks for the Sauuna typeface. `make setup` once, then `make check`; `make site` redraws the
# product page's pictures.
# macOS and Linux (CI runs Linux); see CLAUDE.md, *Build*.

.PHONY: setup check check-lab site

# Node packages from the lockfile, and the headless Chromium the checks drive. Where apt-get exists
# (Debian, Ubuntu, CI's runner) also the system libraries Chromium needs, which Playwright installs with
# it (asks for sudo); other Linux distributions install them themselves, and macOS needs none.
HAVE_APT := $(and $(filter Linux,$(shell uname -s)),$(shell command -v apt-get))

setup: node_modules/.package-lock.json
	npx playwright install --only-shell chromium
	$(if $(HAVE_APT),npx playwright install-deps chromium)

node_modules/.package-lock.json: package.json package-lock.json
	npm ci

# Every check. For now only the lab; #5 adds the font's.
check: check-lab

# The glyph lab loads in headless Chromium with no error and draws its glyph sheet.
check-lab: node_modules/.package-lock.json
	node tools/check-lab.mjs

# The product page's pictures, drawn by the glyph lab in Take A (tools/specimen.mjs): the specimen SVGs, the
# logo, the favicons and the link preview, into site/; site/index.html takes the specimens' sizes and alt
# texts. Run it after a change to the lab's shapes, and commit what it writes.
site: node_modules/.package-lock.json
	node tools/specimen.mjs
