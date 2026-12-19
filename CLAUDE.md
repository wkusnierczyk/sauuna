# sauuna

A typeface for the sauna watch app (wkusnierczyk/garmin-sauna-app), and a project of its own. Release
0.1.0 is planned: `design.md` §12, the milestone `0.1.0`, and its issues.

## First session in Claude Code

Do these before any issue, once; the planning session could not (it had no GraphQL):

1. Create the project board: `gh project create --owner wkusnierczyk --title Sauuna`.
2. Convert its Status field to `Pending` / `Parked` / `Progressing` / `Done`, as the playbook's
   `reference/tracking.md` shows (one `updateProjectV2Field` mutation, colours as its table gives).
3. Add every issue of this repository to it, and wkusnierczyk/garmin-sauna-app#33, which waits on this
   release. Set each card's Status from its `progress:` label (all `Pending` at the start).
4. Link the board to the repository, and remove this section in the PR that does it.

## Rules

- `design/design.md` is authoritative. A change of direction goes there first.
- `design/mocks/glyphs.html` is the parametric mock, the glyph lab. It also exists as an artifact published
  for the owner (link in `design.md`'s header); change both in one step, republishing the same artifact so
  its link stays. From a Claude Code session without the artifact tools, commit the file and say in the PR
  that the artifact needs republishing.
- **The lab is the source of the shapes.** The generator reads the skeletons from the lab
  (`window.sauunaModel`, `design.md` §8), so a shape is changed in the lab, never in the generator. Keep
  the lab's parameter names and the generator's the same, so a setting copied from the lab is a valid
  input.
- Saved takes (`design/takes/`) must keep reproducing: a new parameter defaults to the look before it,
  and a fix to a glyph's drawing is listed in `design/takes/README.md`.
- The default logo is in `logo/`, drawn by the lab from Take A; regenerate it only when the logo is meant
  to change. The logo is artwork, not text: its three waves are not the umlauts' waves.
- Legibility comes first (`design.md` §4): no decoration on the figures; `u` is always plain; the heat
  waves are on `ä ö ü` only (§5).
- Sizes as shares of the cap height, never pixels; pixel sizes appear only in previews.
- Fonts are rasterised for the watch by the app, with the Garmin playbook's pipeline
  (`wkusnierczyk/garmin-playbook`, `reference/fonts.md`). This repository ships TTF and WOFF2.
- Licences: the fonts under the OFL 1.1 with "Sauuna" reserved (`OFL.txt`); the code under MIT.
- `Co-Authored-By:` trailers in commits; **no Claude session links** in commits, PRs or comments: the
  repository goes public at 0.1.0.
- Design document headings stay valid anchors: no em or en dashes, slashes or colons. Keep the two
  trailing spaces on the metadata lines.

## Tracking

The playbook's `reference/tracking.md` applies, adapted to a font, which has no editions:

- **Labels:** `category:`, `urgency:`, `importance:`, `progress:` as in the playbook, plus the type labels
  (`enhancement`, `bug`, `documentation`). No `edition:` labels.
- **Milestones:** one per release (`0.1.0`), holding the work that release ships, its release PR
  included, closed when the release is out; and `Backlog`, for work wanted but not scheduled.
- **Issues:** one per branch, one at a time, in the order the milestone's issues give (their bodies name
  what they depend on). Title prefixes `[FEATURE]`, `[BUG]`, `[CLEANUP]`, `[DOCS]`.
- **Project board:** "Sauuna", Status `Pending` / `Parked` / `Progressing` / `Done`, with every issue and PR
  on it, set together with the `progress:` label. Created in the first session (above).
- **PRs:** every change goes through a PR from now on, even while `main` is unprotected: the playbook's
  steps (title prefix, labels, `Closes #N`, Copilot's review, then Codex locally with
  `~/dev/garmin/playbook/tools/codex-review.sh`, then the independent review). The owner merges.

## Build

Planned by the 0.1.0 issues; none of it exists yet:

- `make font`: export the skeletons from the lab (headless Chromium, Take A) and generate
  `build/Sauuna-Regular.ttf` and `.woff2`.
- `make check`: character set, outline validity, and the font compared with the lab's drawing.
- `make bundle`: `build/Sauuna-<version>.zip` as `design.md` §12.2 lists.
- CI builds and checks every PR, and a tag `v<version>` attaches the bundle to its GitHub release.
