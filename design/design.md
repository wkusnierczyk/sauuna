# Sauuna. Design

Status: Released as 0.1.0  
Version: 0.6  
Date: 2026-12-27  
Owner: Wacek  
Repository: https://github.com/wkusnierczyk/sauuna  
First user: the sauna app, wkusnierczyk/garmin-sauna-app  
Glyph mock: [mocks/glyphs.html](mocks/glyphs.html)

## Contents

1. [Purpose](#1-purpose)
2. [The name](#2-the-name)
3. [Scope](#3-scope)
4. [Design considerations](#4-design-considerations)
5. [The umlauts](#5-the-umlauts)
6. [The logo](#6-the-logo)
7. [Parameters](#7-parameters)
8. [Pipeline](#8-pipeline)
9. [Testing](#9-testing)
10. [Licence](#10-licence)
11. [Open questions](#11-open-questions)
12. [Release and distribution](#12-release-and-distribution)
13. [References](#13-references)

## 1. Purpose

A typeface designed for reading a watch in the sauna: through a fogged screen, without glasses, at a glance, with eyes stinging from sweat and heat. Every design choice answers to that situation.

It is made for the sauna app first, and it is a project of its own, so other apps and people can use it.

## 2. The name

**Sauuna**: in the logo, the two u's are cups, with steam rising from them (§6).

"Sauna" is taken as a typeface name twice:

- **Sauna Pro** and **Sauna Mono Pro** by Underware (2002, 2013), sold through MyFonts, Type Network and Adobe Fonts. MyFonts states "Sauna™ Pro is a trademark of Underware". A display-leaning text family with round, heavy, playful forms; not suited to this use, and not freely licensed.
- **Sauna** by Minimalist Art Studio, a free-for-personal-use sans serif on FontSpace and Creative Fabrica.

"Sauna" cannot be protected for saunas, being the generic word for them, but it can be for fonts, where it is arbitrary. A search on 2026-12-19 found no font, app or product called Sauuna. It is distinctive as a name for the app and its wordmark. As a font name it still sounds close to Underware's; the practical risk is low (an OFL face of a few glyphs inside an app does not compete with a commercial text family), and a trademark search in the Swiss IGE and EUIPO databases settles it before any registration or sale. Not legal advice.

## 3. Scope

The glyphs are needed in tiers. Each tier is usable on its own.

| Tier | Glyphs | Used for | Effort |
|---|---|---|---|
| 1. Figures | `0`–`9` `:` `-` `%` `°` `/` `Z` `+` | timers, clock, heart rate, zone badge, temperatures | days to a first version, a week or so of refining |
| 2. Capitals | `A C D E G H I L M N O P R S T U X Z` and the rest of `A`–`Z`, `Ä Ö Ü` | labels: SAUNA, COLD, REST, HIGH HEART RATE, NEXT | weeks |
| 3. Lowercase | `a`–`z`, `ä ö ü`, punctuation | program names, step details, menus | weeks to months |

Release 0.1.0 holds all three tiers (§12.1), so the sauna app needs no second face.

Every glyph the app draws must be in the set: the degree sign, `ö` of löyly and the `·` separator are easy to forget.

## 4. Design considerations

Roughly in order of effect on reading small, blurred text:

1. **x-height.** A tall lowercase relative to the capitals: bigger shapes in the same line height. The largest single gain at small sizes.
2. **Apertures.** Wide openings in `c e s a` and `2 3 5 6 9`. Blur and fog close gaps first; an open `e` stays an `e`, a tight one becomes an `o`. This is the aim: Take A's present settings are on the closed side, with `c` and `e` open, but `a`, the right of `s`, `6` and `9` fairly closed.
3. **Counters.** Room inside `o d b p 0 8 6 9`. Heavier strokes add contrast but eat counters, so the weight is chosen per size, slightly heavier at the smallest.
4. **Even strokes.** Monolinear, or nearly: thin parts disappear on a small or blurred screen.
5. **Distinct look-alikes.** `I l 1`, `O 0`, `5 S`, `6 b`, `8 B`, `rn m`, `cl d`. For figures, as Take A draws them: `1` with a flag and no foot, `7` with a curved stem, `0` narrower than `O`, `4` open at the top, and `8` and `9` apart in proportion (a small top bowl on `8`, a large bowl on `9`).
6. **Width and spacing.** Normal to slightly wide, not condensed; generous spacing at small sizes, since touching letters merge when blurred: 0.16 of the cap height between two stems (Take A, owner, 2026-12-25; it was 0.10, where common sans serifs have 0.18 to 0.24). **All figures one width** (tabular), so ticking numbers never shift.
7. **Roundness.** Below about one pixel a corner radius disappears, so roundness shows through rounded terminals and soft corners, and through superelliptic curves (squarish rounds, as in DIN or B612). Squarish rounds also sit better on the pixel grid than circles. A fully geometric face (circular `o`, single-storey `a`) looks calm but has a small x-height and ambiguous shapes; humanist faces read best small.
8. **Terminals.** Horizontal or rounded stroke ends stay crisp; angled cuts become jagged in a bitmap.
9. **Pixel fit.** Below about 20 px the automatic conversion turns muddy; those sizes are tuned by hand. On MIP displays, check with few colours and little antialiasing.
10. **Character.** Warmth comes from the soft corners, not from quirks in the letters: legibility first. Tapered stroke ends are an experiment that works against even strokes (4): a thinned end is the first part blur and small pixels lose, so taper belongs at display sizes, if anywhere.
11. **Shared heights** (owner, 2026-12-23, #26). Features a reader compares line up exactly, by rule, not by eye: each family computes its height from one value, for every setting, and `make check` holds it to 1e-9 of the cap height under every preset.
    - **Lowercase middles:** the bar that closes `a`'s bowl and `e`'s bar lie on the centre line of the `s`'s middle stroke (`s` leads; Waists, "s middle").
    - **The lines, without overshoot:** every round and arch (`o c e s a d b p q g`, the bowls of `u y`, the arches of `n m h r`, and the capitals and figures likewise) has its ink exactly on the baseline, the x-height or the cap height. No round overshoots: squarish rounds have long flat tops and bottoms, which need none (7), and at watch sizes an overshoot is a fraction of a pixel that only blurs the line (9). `a`'s bowl sits on the baseline. Their stroke's centre line lies half a weight inside the line, so an untapered pen with round ends and joins draws its ink exactly on it (with flat terminals the mitred joins of a sampled curve pass it by under 3e-7; flat terminals are out of scope, below). With taper (10), an open stroke thins toward its free ends, and where the taper reaches a round's top or bottom its ink stops short of the line, by at most taper × half a weight, never past it; closed rounds are never tapered and stay on the line.
    - **Capital middles:** `B`'s waist, the bars of `E F G H`, `K`'s junction, `M`'s vertex, `S`'s waist, `X`'s crossing and `Y`'s fork on the 8's waist.
    - **Figures:** the 2's hook (the bottom of the superellipse its hook is drawn on, as the 3's upper bowl bottoms there; the drawn hook turns into the diagonal at −32° on it, above the waist: 0.036 above in Take A, the 2's look), the 3's middle, the bowls of `5` and `6`, and `- – + × ·` on the 8's waist; the colon's dots at the centres of its bowls (§12.1).
    - **`P` and `R`** (owner, 2026-12-24; the bowl's height 2026-12-25): their bowls deliberately larger than `B`'s lower bowl, and not like its upper bowl either; `R` draws `P`'s bowl (one setting, Waists' "P R bowl"). `P` takes its height from Waists, but its bowl is never less than 0.01 of the cap height taller than the larger of `B`'s two bowls: a continuous floor, which holds it at a high waist with `P` low (the Proposal at a waist of 0.66) or at a low waist with `P` at Match (0.46), and never lets it close at the baseline. Take A's bowl has a height of its own (Own, 0.245), as the owner saved it on 2026-12-25: 0.680 tall, 0.140 taller than `B`'s lower bowl, deeper than the 0.626 (Follow) kept the day before. It and the presets' bowls lie above the floor (Heavy's nearest: 0.016 taller than `B`'s lower bowl). The margin, 0.01, can be changed.
    - **Springs:** the arches of `n h m` and the bowls of `u y` leave their stems at one height, half the x-height.
    - **`r` on its own** (owner, 2026-12-25, #38), out of the springs on purpose. Its arm was a piece of `n`'s arch and ran on into the next letter, past the advance in Take A, so `rn` read as `m` (5). The arm is now an arc of its own that turns down at its end, as the ends of `a c s` do. It turns within 0.22 of the x-height (between the strokes' centres), about as deep as the `s`'s upper bowl, so it springs higher than `n`'s arch, and the space under it stays open: that keeps `r` apart from `n`, and `rn` from `m`. Its top is on the x-height as every arch's is. Its ink stays inside `r`'s own width, and the arm's end a quarter of a weight clear of the stem: where a heavy or narrow setting would bring it closer (Softer and Heavy among the presets), `r` is just that much wider, but never wider than `n`. An `r` as wide as `n` may have its arm's end nearer to the stem than that, but clear of it by at least half of `n`'s counter, turned further down if need be (a low squareness with a wide aperture turns it down a little in a narrower `r` too); only where `n`'s own counter is closed (a weight of 0.46 of the width or more) does `r`'s close too. No preset is that heavy. Take A needs none of this: its arm's end is two weights clear.
    - **Inside the advance** (#38): no glyph's ink passes its advance, left or right, in Take A or any preset, so no letter runs into the next.
    - **Clean joints** (#47): where a stem's round end meets the arch or bowl that leaves it (`a b d g m n p q r u ä ü`), the edge runs flat along the x-height or the baseline into the end, so the outline has one round corner there and no dip beside it. The curve alone came short of the line there by 0.0015 of the cap height in Take A, so a flat line in the skeleton, from the stem's end to the curve's middle, fills it. That holds with Joins (§7) at 0.5 and below, as in Take A; above, Joins opens the notch on purpose. Two like marks went with it: `k`'s leg starts on the middle line of its arm, and the comma's tail leaves its dot along a line that touches both.
    - **Under the baseline:** the comma's ink ends at the parentheses' depth (−0.16 with round ends).
    - **Dots** (owner, 2026-12-24): the umlauts' dots (§5) and the dot of `j` sit at the height of the `i`'s dot: the x-height plus 1.6 weights plus 0.03. Over a capital (`Ä Ö Ü`, #11) they sit as high above the cap height: 1 plus 1.6 weights plus 0.03, their ink's top at 1.252 in Take A, the highest ink of the face.

    Apart on purpose: the `9`'s bowl, the `6`'s turned, so it is large (5) and its bottom is not on the waist; the `4`'s bar, low under its open top (5); `A`'s crossbar, low, so the triangle above it stays a counter (3); `W`'s middle vertex, a point, not a bar. `t` has no rule: it need not reach the ascender. Flat terminals are not aligned: their stems end half a weight short of the lines, and nothing ships with them.

## 5. The umlauts

`ä ö ü` and `Ä Ö Ü` carry two plain dots (owner, 2026-12-25, #34, #11).

- **The dots** are round, as the `i`'s is, and over the lowercase sit at its height (§4.11), apart and centred over the letter, at every size.
- **No heat waves in the font.** From 2026-12-19 the umlauts were to carry two short heat waves in place of the dots, small a diaeresis, large steam. The owner chose plain dots in the lab.
- **The lab keeps the waves as an option** (Steam, §7), off in Take A, for trying and for settings saved with them: always two, ending at the ascenders' ink at most, and never reaching into the letter. Only at extreme settings, where not even the waves' pen fits between the letter and the ascenders (flat terminals, or a strong taper on the upper ends, with the largest weights and x-heights), do they pass the ascenders, by the shortfall.
- **`u` is always plain**, at every size.
- **No stylistic set, no ligature.** The `ss01` alternate and the `uu` ligature of version 0.2 are dropped: an alternate is invisible until the rendering software asks for it, and the watch's bitmaps, which keep no OpenType features, cannot ask.
- **The capitals** `Ä Ö Ü` are `A O U` with their lowercase's two dots: the same size and distance apart, centred on the letter, and as high above the cap height as the `i`'s dot is above the x-height (§4.11). They were first left out of 0.1.0, for want of room for heat waves above a capital; dots need less, and `LÖYLY` needs its `Ö`. They carry dots whatever Steam says: over a capital a wave would have no ascender to end at.
- **The steam is the logo's:** three waves over the pair of u's, drawn as artwork (§6), not as text, with parameters of their own.

## 6. The logo

The wordmark "sauuna" is drawn once, as an image, so it can do what text cannot. Its two u's are shaped by logo parameters of their own, each independent of the others, so treatments combine (a raised and lowered pair can also overlap):

- **Rise and drop:** the first u raised, the second lowered.
- **Overlap:** the second u slid into the first, from touching, through sharing a stem, to starting inside the first u's opening.
- **Flip:** the second u mirrored, so its stem is on the left and the pair is symmetric.
- **Steam:** none, one or two waves per u, each u with its own, or one group shared over both (one wave more than per u, at least two: Take A's three); aligned at one height above the higher u, or each wave at a constant distance above its own u; the waves' height, amplitude and cycles.
- **Vessel:** the u's width, a plain stem or a round cup, and a handle.
- **Steam weight, gap and end:** how heavy the waves are, how far above the rim they start, and whether they taper.

The vessel and the steam decide what the pair reads as. Narrow u's with a stem, and heavy waves starting at the rim, read as two chimneys; wide round cups with a handle, and light tapered waves starting above the rim, read as two mugs. Both suit a sauna, since a wood-fired one has a chimney.

**The default logo** is Take A's (§7): the two u's raised and lowered and overlapped, three tapered waves of steam aligned above them, in ink and heat. It is in `logo/` as SVG and PNG, with the code that draws it and its settings (`logo/take-a-logo.json`), for the typeface and the sauna app alike, and so is its variant for dark backgrounds, the same drawing in ink `#efe9e2` and heat `#f2803f` (the lab's dark-theme colours), also as SVG and PNG. Other colour variants follow as they are needed.

The logo is drawn in `logo/`, not in the glyph lab (#21), so that the artwork, all rights reserved (§10), stays apart from the font's sources: `logo/logo.html`, opened from disk, has the logo's controls, and takes the letters `s a n` and the pen from the lab, so they have one source. The lab only shows the finished logo, from a copy of the SVG, on its dials and at its head, whatever its own settings. `make check` fails when the drawing and the files in `logo/` differ, whether the logo's settings changed or the letters.

The logo parameters change only the wordmark: text set in Sauuna keeps the `u` of §5. The font needs no launcher icon (the sauna app has its own). The product page's favicon is the logo's three waves alone, in the logo's heat (`#d2541a`) on white (owner, 2026-12-25): the two u's without waves, the first choice (2026-12-23), looked crowded at 16 px. The waves' gap above the u's (Steam gap) may go below 0, bringing them closer, down to touching the u's but never into them (where a setting already has them touching at 0, as a handle can with Attached waves, they come no closer).

## 7. Parameters

The face is generated from code: each glyph is a skeleton of lines and superelliptic arcs, stroked with a round or flat pen. A few numbers shape every glyph at once, which makes "a little more open" one change and keeps fog comparisons cheap. The mock exposes them, and the logo's page (`logo/logo.html`) the last row's:

| Parameter | What it changes |
|---|---|
| Weight | stroke width, as a share of the cap height |
| Width | glyph width, as a share of the cap height; figures share one width |
| x-height | lowercase height, as a share of the cap height |
| Squareness | the superellipse exponent of every round: 2 is a circle, higher is squarer |
| Aperture | how far `c e s 2 3 5 6 9` open, and how far the end of `r`'s arm turns down |
| Waists | the waist of `8` (where its bowls meet), and the height of the middle part of `2 3 4 5 6 9`, `A B E F G H K M P R S W X Y` and `a e s` (bar, bowl, junction, fork or vertex), each its own, following the waist with its own offset, or matching it; `6 9` and `a` can also match the 8's top bowl; `a` and `e` can follow the `s`'s middle, as the presets do; `P` and `R` share one row, which the floor of §4.11 holds above `B`'s bowls; and the marks between figures (§12.1): `- – + × ·` on the waist, the dots of `:` and the upper dot of `;` at the centres of the 8's bowls, the ink of `° ′ ' "` ending at the cap height as drawn, whatever the terminals and taper, each matching by default or at a height of its own |
| a bowl to stem | how far the bowl of `a` stops short of its stem; 0 puts the bowl's side on the stem |
| Terminals | round or flat stroke ends |
| Spacing | the space around each glyph |
| Joins | where a curve meets a stem in `a b d g h m n p q r u y`: from a notch on the outside (the crotch, 1) to closed (0.5 and below), where the outline runs straight into the stem's round end (§4.11) |
| Figure details | `1` flag and foot, `0` plain or dotted, `4` open or closed and the slant of its arm, `7` straight or curved |
| Taper | how far the free ends of strokes thin, over what length, at both ends or the upper or lower only (§4.10); a tip is (1 − taper) of the weight |
| Steam | what `ä ö ü` carry (§5): dots, as in Take A and the font, or, in the lab only, two heat waves, with their amplitude, wavelength, height (to the ascender at most) and gap; the logo's steam has parameters of its own (the logo's row) |
| The logo's, in `logo/` | letter spacing (its own, so the font's does not move it), rise and drop, overlap, flip, own or shared steam, how many waves (none, one or two per u; shared, one more than per u and at least two), their height, amplitude and cycles, steam aligned or with its u, u width, stem or cup, handle, steam weight, gap and end; the wordmark only (§6) |

Settings kept for reference are saved as takes in `takes/`, one complete JSON file each in the mock's parameter names, and appear as presets in the mock: Take A (2026-12-19). A take holds no logo settings: Take A's are in `logo/take-a-logo.json`. `takes/README.md` lists the rules that keep a take reproducible.

**The owner's choices** (owner, 2026-12-25, #33). In the published lab, *Save my choices* sends the parameters as they stand to the artifact's database, for Claude to read before any work on the shapes. Auto-save, a switch, does it after every change; it is off at first, so that experiments are not taken for choices. Opened from disk, the lab hides the bar, and *Copy settings* gives the same parameters.

The generator writes the font from them (§8). Tuning the smallest bitmaps by hand comes after 0.1.0 (§11).

## 8. Pipeline

The font is built from its spec, `font/sauuna.json`; the glyph lab makes the spec (owner, 2026-12-25). The lab is a tool and the spec is its outcome, and they are kept apart: the spec is complete and committed, so building the font needs neither the lab nor a browser. A shape is changed in the lab, or by a setting of Take A, and exported again, never edited in the spec or in the generator.

1. **Export** the spec (`make spec`): the lab, opened headless with a take loaded (Take A for 0.1.0), gives every character of the set as its code point, advance and strokes (open and closed polylines, dots), with the pen, the metrics and the settings they came from (`window.sauunaLab.spec`), and `tools/font-spec.mjs` writes them to `font/sauuna.json`. Its format, versioned by a number in the file, is documented in [`font/README.md`](../font/README.md). The pen is round and of one width, the only one the font uses: settings that draw with another (taper, flat terminals, heat waves) are refused. `make check` exports again and fails unless the committed file comes out byte for byte; and, so that a fault in the export cannot vouch for itself, it compares the file's metrics, pen, advances and points with the lab's own, taken past the export, and inks every character from the file alone, by code that shares nothing with the lab, and compares it with the lab's drawing.
2. **Generate** the outlines (`make font`; Python, `tools/generator/`), from the spec alone. A format, a pen or a key it does not know is refused, and so is a spec whose characters are not exactly §12.1's, in its order (`tools/generator/characters.py`, the one list of them the generator and its check share).
   - **One shape per glyph.** The generator follows the edge of the ink that the spec's rule describes ([`font/README.md`](../font/README.md)), so strokes and dots that meet or cross are one outline from the start and no overlap is left to remove. Every edge is found, those of holes included; strokes that only just share a side are one shape. Outer contours run clockwise and holes anticlockwise, as TrueType wants.
   - **Curves:** the spec gives a curve as points joined by straight segments; the outline follows the smooth curve through them, so no facet of the spec shows at any size. It is quadratic, cut where a type designer puts points: at the corners, at the extremes, at the ends of straight lines, and at both ends of the flats, the long tops, bottoms and sides of the rounds, which are drawn as the straight lines they are but for a tenth of a unit. Between two cuts, a curve has off-curve points only, so rounding puts no kink in it, and it leaves a flat in the flat's direction.
   - **Smoothness:** the curves are fitted to the direction of the ink's edge as well as to its place, the direction counting most: at a large size the eye sees half a degree long before half a unit. What the design has twice, mirrored (`O o 0 8 ( )`, dots, stems' ends), has mirrored points.
   - **Tolerance:** an outline is nowhere further than 0.0007 of the cap height (one unit) from the ink of the spec, the rounding to whole units included; in nearly every glyph it stays within 0.0005. `make check` measures it, and the smoothness by itself.
   - **What it refuses**, naming the glyph: ink that whole units cannot draw, such as a dot with a radius below 0.004 of the cap height, a pen thinner than 0.03, or parts joined by a neck less than about a unit wide. What it still draws wrong, `make check` finds. A hole up to about one unit across is filled, which is within the tolerance; one of three units or more is drawn; one between may be refused, as too small to draw and too large to fill.
   - **Units:** 2000 to the em, the cap height at 1400. At 1000 to the em, a font's usual, rounding a point by half a unit turns the edge beside it by half a degree or more in the tight corners of this face, which shows as facets at large sizes; 2000 halves that. Sizes are given in px to the em, so nothing that uses the font depends on it. Heights are rounded together over the whole font, so those equal in the spec (§4.11) are equal in the font.
3. **Build** `Sauuna-Regular.ttf` and `Sauuna-Regular.woff2` with `fontTools`:
   - **Vertical metrics** are the ink's: the ascent is the highest point of any glyph (the dots of `Ä Ö Ü`, 1.252 of the cap height in Take A; the ascenders end at 1.04), the descent the lowest, the same in `hhea` and in both sets of `OS/2`. Nothing is clipped, and a watch's line holds the ink and nothing more; the dots of `Ä Ö Ü` make it 0.2 of the cap height taller than those of `i j ä ö ü` would (1.51, not 1.31). The space between lines is a line gap apart from them, which makes a line 1.2 em.
   - **Advances** are the spec's, rounded; all ten figures are one width.
   - **Names:** family Sauuna, style Regular, the copyright with the reserved name, the OFL and its URL; embedding is unrestricted. The version is the file `VERSION`'s at the repository's root, the one place it is written, for the bundle and the release too; the font says it as `Version 0.0100; 0.1.0`, the number first being the one in its `head` table, which grows with every release (0.1.1 is 0.0101).
   - **Characters:** exactly §12.1's, the no-break space, which has the space's glyph, and `.notdef`, a box as tall as the capitals, which stands for any other character. No kerning, no features.
   - **No hinting, but dropout control:** drawn in one bit a pixel, without greys, a stroke thinner than a pixel can fall between the pixels' centres and vanish, as in `8` and `A` at 9 to 12 px to the em. The font's only program (`prep`, seven bytes, the usual one for unhinted fonts) turns on the filling of such gaps at every size. It moves no point.
   - **Reproducible:** the same spec, version and pinned packages (`tools/generator/requirements.txt`) give the same bytes on macOS and Linux. The dates in the font are fixed, not the build's.
4. **Check** (`make check`): the font the generator builds is compared with the ink of the spec, by code apart from the generator's, along both their edges and on rows a unit apart over the whole glyph, on which the separate parts and the holes are counted too; its outlines do not cross and are wound right; they run in the direction of the ink's edge, to a degree or two in the tight bends and less than one along the sides, with no kink and no wave of their own, and mirror each other where the ink does (`tools/generator/smoothness.py`; the font drawn at 1000 to the em, before this check, fails it in 68 of its 85 glyphs); its heights, metrics, names and characters are right; building twice gives the same bytes; and OpenType Sanitizer, the check browsers make, takes both files (where it is to be had: not on Linux arm64). With step 1's check this holds the font to the lab's drawing: the spec is what the lab draws, to about 0.002 of the cap height, and the font is the ink of the spec, to 0.0007 and as smooth, each by code that shares nothing with what it checks, the reading of the spec included. A third comparison, of the font with the lab, would see nothing those two miss, so there is none. The characters that differ are drawn in `build/differences/`, both drawings laid over each other, and CI keeps those pictures.
5. **Bundle and release** (§12; `make bundle`, `tools/bundle/`): the font files, the licence, the notes and a specimen, in one zip on the GitHub release. The specimen is set in the TTF itself, by FreeType. The same sources give the same zip, byte for byte, on macOS and Linux.
6. **On the watch**, the app rasterises the release's TTF with the Garmin playbook's font pipeline: `ttf2bmp` and `garmin-font-scaler`, sizes per display resolution, the owner's epix Pro (Gen 2) 47 mm as the reference, and a check of fits by ink. Hand-tuning the smallest bitmaps comes after 0.1.0.

## 9. Testing

- **The mock**, for shapes and parameters: watch sizes, a fog filter, pixel previews at 416 and 280 px, the comparison faces.
- **Confusion tests:** the look-alike pairs (§4.5) blurred until they fail; the face should fail later than the comparison faces.
- **In the sauna:** a sideloaded build that shows a few variants of the figures. The owner wears the watch in the sauna, so the real test is cheap.
- **Both kinds of display:** AMOLED (epix Pro) and MIP (fēnix 7X Solar, 280 px).

## 10. Licence

The **SIL Open Font License 1.1**, with **"Sauuna" as a Reserved Font Name** (owner, 2026-12-19). Anyone may use the font, embed it in apps, paid ones included, change it and redistribute it; a changed version must take another name, so "Sauuna" always means this face. The licence text, with the copyright line and the reserved name, is `OFL.txt` at the repository's root and in every bundle.

The repository is licensed in three parts (owner, 2026-12-20):

- **The fonts** (the release's TTF and WOFF2), **the text files that ship with them** (`OFL.txt`, `FONTLOG.txt`, `bundle/`), **their sources** (`design/`: the lab, the takes; `font/`: the spec the font is built from, §8) and **anything generated from them** under the OFL, as above.
- **All other code, wherever it lives** (`tools/`, the generator, the `Makefile`, the workflows), and **everything else** (the rest of `site/`, `README.md`, `CLAUDE.md`, ...) under the MIT licence, as the owner's tools are: `LICENSE` at the repository's root.
- **Except the logo, wherever it appears** (`logo/`, the product page, the README's picture `docs/img/hero.png`, the copy of the SVG the lab shows), with its drawing code and settings (`logo/`): all rights reserved, under neither licence.

Under `site/`, the product page: `site/fonts/` holds Sauuna, under the OFL (`site/fonts/Sauuna-OFL.txt`), and Noto Sans SemiCondensed, Copyright 2022 The Noto Project Authors, under its own OFL (`site/fonts/NotoSans-OFL.txt`); the diagrams in `site/index.html`, generated from the spec by `tools/specimen.mjs`, under the OFL; the logo's files in `site/img/` (the logo, the favicons, the link preview) all rights reserved; the rest of `site/` under MIT.

## 11. Open questions

| Question | Notes |
|---|---|
| Trademark | A search in IGE and EUIPO before registering or selling under the name. The OFL release itself sells nothing. |
| Characters beyond the app's | Latin accents, more punctuation, symbols: wanted, not scheduled. |
| Weights | One Regular in 0.1.0; a Bold, or a weight per size, later. |
| Text and display | Whether the face splits into a text style for the watch (even strokes) and a display style for the logo and large sizes (taper), drawn from the same skeletons. |
| Hand-tuned bitmaps | The smallest watch sizes, after 0.1.0, in the app's font pipeline. |

## 12. Release and distribution

### 12.1 Release 0.1.0

Released on 2026-12-27: the first release, for the sauna app first and for anyone else under the OFL.

- **Shapes:** Take A (`design/takes/take-a.json`), with the umlauts of §5.
- **Characters:** `A`–`Z`; `a`–`z`; `Ä Ö Ü`; `ä ö ü`; `0`–`9`; and what the sauna app shows: space `: · - + / % °` and `. , ; ! ? ' " ( ) ′ × … –`. The no-break space (U+00A0) is mapped to the space's glyph; it is not a character of the lab or the spec.
- **Punctuation off the baseline follows the waist and the bowls** (owner, 2026-12-19), so it sits in the same geometry as the figures it stands between (`12:45`, `2× 3:00`, `-5°`):
  - the dashes, `+`, `×` and `·` are centred on the 8's waist (§7, Waists);
  - the colon's dots sit at the centres of the 8's two bowls; the semicolon's upper dot sits like the colon's;
  - `°`, `′`, `'` and `"` hang from the cap height, where the figures' tops are.
  
  Each of these marks gets a row in the lab's Waists, matching the waist by default. A mark can still be given its own height, which matters most for the hyphen inside lowercase words.
- **Files:** `Sauuna-Regular.ttf` (for apps and the watch pipeline) and `Sauuna-Regular.woff2` (for the web).
- **Not in it:** a Bold, kerning, the `ss01` alternate and the `uu` ligature (§5).

### 12.2 The bundle

Each release attaches `Sauuna-<version>.zip` to its GitHub release:

```
Sauuna-0.1.0/
  fonts/ttf/Sauuna-Regular.ttf
  fonts/webfonts/Sauuna-Regular.woff2
  OFL.txt
  FONTLOG.txt        what changed, release by release
  README.txt         what the font is, how to install it, how an app uses it
  specimen.png       every character, and a sample at watch sizes
```

The text files come from the repository: `OFL.txt` and `FONTLOG.txt` from its root, `README.txt` from `bundle/README.txt` (kept apart from the repository's `README.md`, its front page on GitHub). `LICENSE` (MIT, §10) stays out of the bundle: the bundle holds no code. A release's FONTLOG entry is written while its work goes on, marked unreleased, and dated in the release PR; the GitHub release takes the entry as its notes. These texts are for anyone who downloads the font: they do not speak of the sauna app or of the tools the font is made with (the owner's wish).

A tag `v<version>` on `main` publishes the release (`.github/workflows/release.yml`), after every check has passed on it. A tag that is not the file `VERSION`'s or not on `main`, or an entry not yet dated, is refused.

The version is semantic: 0.x while the shapes may still change; a change to a shape is a minor version, a fix to a file that leaves the shapes alone a patch. The sauna app pins a release, as it would pin a face from `google/fonts`.

### 12.3 The product page

A page for the font, not for the app, on GitHub Pages (`wkusnierczyk.github.io/sauuna`), built from `site/` in the repository:

- the logo, what Sauuna is for (reading a watch in the sauna, through fog, without glasses), and a watch screen set in it, with fog the visitor moves;
- **Legibility:** what research says of type read through fog, blur and at a glance, each finding with its source, also what speaks against the design; and that Sauuna itself has not been tested;
- **Design:** the six ideas behind the shapes (§4), each with a diagram;
- **Characters:** the whole set, and a line to type in;
- **Download**, pointing at the latest release, the licence, and links to the repository.

The page is about the font alone: no app, no word of how or with what tools the font is made (owner, 2026-12-25).

Its titles are set in Sauuna, its running text in Noto Sans SemiCondensed, since Sauuna is not made for paragraphs (owner, 2026-12-27). It loads the font as built from the spec, the same bytes as the release's WOFF2, so what it shows is the released font. The font on the page, its diagrams (from the spec's advances, heights and strokes), the logo, the favicons, the link preview and the README's picture (`docs/img/hero.png`) are written by `make site`, and `make check` fails while any of them is not what the font and the logo give now. The rest of the page is written by hand. It asks nothing of other sites, works opened from disk, and keeps no record of its visitors.

### 12.4 Going public

The repository was private until 0.1.0 and is public from its release (owner, 2026-12-19): GitHub Pages and public release downloads need it. Before the switch: no secrets, no Claude session links in the history (none on 2026-12-27), the licence files in place. After it: `main` protected, which the plan allows for a public repository only.

## 13. References

Faces to learn from, all under the OFL:

- **Atkinson Hyperlegible** (Braille Institute): designed for low vision; distinct look-alikes. https://fonts.google.com/specimen/Atkinson+Hyperlegible
- **B612** (Airbus, Intactile): designed for cockpit displays; squarish rounds, open shapes. https://fonts.google.com/specimen/B612
- **Source Sans 3** (Adobe): a humanist sans that reads well small. https://fonts.google.com/specimen/Source+Sans+3

Also: Frutiger and DIN 1451, for the humanist and the squarish approach (commercial; for study only).

The name:

- Underware, Sauna: https://underware.nl/fonts/sauna/
- MyFonts, Sauna Pro: https://www.myfonts.com/collections/sauna-font-underware
- Adobe Fonts, Sauna Pro: https://fonts.adobe.com/fonts/sauna-pro
- FontSpace, Sauna by Minimalist Art Studio: https://www.fontspace.com/sauna-font-f149646

Tools:

- fontTools: https://github.com/fonttools/fonttools
- The Garmin playbook's font pipeline, the owner's notes on rasterising a TTF for the watch (not public).
