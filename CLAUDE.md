# sauuna

A typeface for the sauna watch app (wkusnierczyk/garmin-sauna-app), and a project of its own.

- `design/design.md` is authoritative. A change of direction goes there first.
- `design/mocks/glyphs.html` is the parametric mock. It also exists as an artifact published for the
  owner; change both in one step, republishing the same artifact so its link stays.
- Glyphs are generated from code (skeletons stroked with a pen, `design.md` §7). Keep the mock's
  parameter names and the generator's the same, so a setting copied from the mock is a valid input.
- Saved takes (`design/takes/`) must keep reproducing: a new parameter defaults to the look before it,
  and a fix to a glyph's drawing is listed in `design/takes/README.md`.
- The default logo is in `logo/`, drawn by the lab from Take A; regenerate it only when the logo is meant
  to change.
- Legibility comes first (`design.md` §4): no decoration on the figures; the steam on `u` stays an
  alternate, off at small sizes.
- Sizes as shares of the cap height, never pixels; pixel sizes appear only in previews.
- Fonts are rasterised for the watch with the Garmin playbook's pipeline
  (`wkusnierczyk/garmin-playbook`, `reference/fonts.md`).
- `Co-Authored-By:` trailers in commits; no Claude session links in commits, PRs or comments.
- Design document headings stay valid anchors: no em or en dashes, slashes or colons. Keep the two
  trailing spaces on the metadata lines.
