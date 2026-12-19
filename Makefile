# Build and checks for the Sauuna typeface. `make setup` once, then `make check`.
# macOS and Linux (CI runs Linux); see CLAUDE.md, *Build*.

.PHONY: setup check check-lab

# Node packages from the lockfile, and the headless Chromium the checks drive.
setup: node_modules/.package-lock.json
	npx playwright install --only-shell chromium

node_modules/.package-lock.json: package.json package-lock.json
	npm ci

# Every check. For now only the lab; #5 adds the font's.
check: check-lab

# The glyph lab loads in headless Chromium with no error and draws its glyph sheet.
check-lab: node_modules/.package-lock.json
	node tools/check-lab.mjs
