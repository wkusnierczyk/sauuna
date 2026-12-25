# Sauuna. Design

Status: Draft  
Version: 0.5  
Date: 2026-12-25  
Owner: Wacek  
Repository: https://github.com/wkusnierczyk/sauuna  
First user: the sauna app, wkusnierczyk/garmin-sauna-app  
Glyph mock: [mocks/glyphs.html](mocks/glyphs.html)

## Contents

1. [Purpose](#1-purpose)
2. [The name](#2-the-name)
3. [Scope](#3-scope)
4. [Design considerations](#4-design-considerations)
5. [Heat waves on the umlauts](#5-heat-waves-on-the-umlauts)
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
| 2. Capitals | `A C D E G H I L M N O P R S T U X Z` and the rest of `A`–`Z` | labels: SAUNA, COLD, REST, HIGH HEART RATE, NEXT | weeks |
| 3. Lowercase | `a`–`z`, `ä ö ü`, punctuation | program names, step details, menus | weeks to months |

Release 0.1.0 holds all three tiers (§12.1), so the sauna app needs no second face.

Every glyph the app draws must be in the set: the degree sign, `ö` of löyly and the `·` separator are easy to forget.

## 4. Design considerations

Roughly in order of effect on reading small, blurred text:

1. **x-height.** A tall lowercase relative to the capitals: bigger shapes in the same line height. The largest single gain at small sizes.
2. **Apertures.** Wide openings in `c e s a` and `2 3 5 6 9`. Blur and fog close gaps first; an open `e` stays an `e`, a tight one becomes an `o`.
3. **Counters.** Room inside `o d b p 0 8 6 9`. Heavier strokes add contrast but eat counters, so the weight is chosen per size, slightly heavier at the smallest.
4. **Even strokes.** Monolinear, or nearly: thin parts disappear on a small or blurred screen.
5. **Distinct look-alikes.** `I l 1`, `O 0`, `5 S`, `6 b`, `8 B`, `rn m`, `cl d`. For figures: `1` with a flag and a foot, `7` with a straight stem, `0` narrower than `O`, `4` open at the top, and `8` and `9` apart in proportion (a small top bowl on `8`, a large bowl on `9`).
6. **Width and spacing.** Normal to slightly wide, not condensed; generous spacing at small sizes, since touching letters merge when blurred. **All figures one width** (tabular), so ticking numbers never shift.
7. **Roundness.** Below about one pixel a corner radius disappears, so roundness shows through rounded terminals and soft corners, and through superelliptic curves (squarish rounds, as in DIN or B612). Squarish rounds also sit better on the pixel grid than circles. A fully geometric face (circular `o`, single-storey `a`) looks calm but has a small x-height and ambiguous shapes; humanist faces read best small.
8. **Terminals.** Horizontal or rounded stroke ends stay crisp; angled cuts become jagged in a bitmap.
9. **Pixel fit.** Below about 20 px the automatic conversion turns muddy; those sizes are tuned by hand. On MIP displays, check with few colours and little antialiasing.
10. **Character.** Warmth comes from the soft corners and the steam (§5), not from quirks in the letters: legibility first. Tapered stroke ends are an experiment that works against even strokes (4): a thinned end is the first part blur and small pixels lose, so taper belongs at display sizes, if anywhere. The umlauts' waves do thin toward the top (§5): they are a mark beside the letter, not a part of it, and keep their full weight at the foot.
11. **Shared heights** (owner, 2026-12-23, #26). Features a reader compares line up exactly, by rule, not by eye: each family computes its height from one value, for every setting, and `make check` holds it to 1e-9 of the cap height under every preset.
    - **Lowercase middles:** the bar that closes `a`'s bowl and `e`'s bar lie on the centre line of the `s`'s middle stroke (`s` leads; Waists, "s middle").
    - **The lines, without overshoot:** every round and arch (`o c e s a d b p q g`, the bowls of `u y`, the arches of `n m h r`, and the capitals and figures likewise) has its ink exactly on the baseline, the x-height or the cap height. No round overshoots: squarish rounds have long flat tops and bottoms, which need none (7), and at watch sizes an overshoot is a fraction of a pixel that only blurs the line (9). `a`'s bowl sits on the baseline. Their stroke's centre line lies half a weight inside the line, so an untapered pen with round ends and joins draws its ink exactly on it (with flat terminals the mitred joins of a sampled curve pass it by under 3e-7; flat terminals are out of scope, below). With taper (10), an open stroke thins toward its free ends, and where the taper reaches a round's top or bottom its ink stops short of the line, by at most taper × half a weight, never past it; closed rounds are never tapered and stay on the line.
    - **Capital middles:** `B`'s waist, the bars of `E F G H`, `K`'s junction, `M`'s vertex, `S`'s waist, `X`'s crossing and `Y`'s fork on the 8's waist.
    - **Figures:** the 2's hook (the bottom of the superellipse its hook is drawn on, as the 3's upper bowl bottoms there; the drawn hook turns into the diagonal at −32° on it, above the waist: 0.036 above in Take A, the 2's look), the 3's middle, the bowls of `5` and `6`, and `- – + × ·` on the 8's waist; the colon's dots at the centres of its bowls (§12.1).
    - **`P` and `R`** (owner, 2026-12-24): their bowls deliberately larger than `B`'s lower bowl, and not like its upper bowl either; `R` draws `P`'s bowl (one setting, Waists' "P R bowl"). `P` takes its height from Waists, but its bowl is never less than 0.01 of the cap height taller than the larger of `B`'s two bowls: a continuous floor, which holds it at a high waist with `P` low (Take A at a waist of 0.66) or at a low waist with `P` at Match (0.46), and never lets it close at the baseline. Take A's and the presets' bowls lie above the floor (Heavy's nearest: 0.016 taller than `B`'s lower bowl). The margin, 0.01, can be changed.
    - **Springs:** the arches of `n h m r` and the bowls of `u y` leave their stems at one height, half the x-height.
    - **Under the baseline:** the comma's ink ends at the parentheses' depth (−0.16 with round ends).
    - **Dots** (owner, 2026-12-24): the umlauts' dots, where they replace the waves (Waves: None), and the dot of `j` sit at the height of the `i`'s dot: the x-height plus 1.6 weights plus 0.03.

    Apart on purpose: the `9`'s bowl, the `6`'s turned, so it is large (5) and its bottom is not on the waist; the `4`'s bar, low under its open top (5); `A`'s crossbar, low, so the triangle above it stays a counter (3); `W`'s middle vertex, a point, not a bar. `t` has no rule: it need not reach the ascender. Flat terminals are not aligned: their stems end half a weight short of the lines, and nothing ships with them.

## 5. Heat waves on the umlauts

The heat waves live on the umlauts, not on the `u` (owner, 2026-12-19).

- **`u` is always plain.** Text that needs a `u` gets the ordinary letter, at every size.
- **`ä ö ü` carry heat waves in place of the diaeresis**: always two short waves, where the two dots would be, drawn with the steam parameters (§7). Small, they read as a diaeresis, which is what they stand for; large, they read as steam. The double reading is the point: "löyly" carries its steam.
- **The waves thin toward the top** (owner, 2026-12-23, #28), as the logo's steam does: the pen is at its full weight, 0.6 of the letters' stroke, at the foot, just above the letter, and at the tip a share of that, falling evenly with the height between them (at a share t of the wave's height, 0.6 × weight × (1 − (1 − tip) × t)). The tip share is 0.35, the logo's, as a starting value; it and the choice between even and tapered waves are settings of the umlauts' own (§7: End, Tip), so the logo and the umlauts never move each other. A tapered wave's ends and joins are round, whatever the terminals, as every tapered stroke's are. Take A's waves are tapered; the other presets, and every state saved before the setting, keep even ones. At watch sizes the tip dims before the foot does: on AMOLED it stays visible down to the smallest text (16 px of cap height); on MIP at 11 px the whole wave is about half as bright as an even one, and a tip of 0.5 brings back about 40 % of that loss.
- **The waves end at the ascender at most** (owner, 2026-12-19): at the ascenders' ink, whose strokes may be tapered or not, for round and flat terminals alike, whatever the steam height and gap say; below it, the height control shapes them. A wave is never shorter than the dots it replaces (owner, 2026-12-20), and never reaches into the letter. The ink at each end counts at the pen's width there, so a tapered wave's thinner tip reaches the same line as an even one's, and its path ends higher by the difference. Where the room between the letter and the ascender is too small for a wave a dot long (a dot's diameter plus half the wave's pen at the foot and half at the tip), the ascender and the letter win and the wave fills the room. Where not even the wave's pen at the foot fits (flat terminals, or a strong taper on the upper ends, with the largest weights and x-heights), the letter still wins: the wave lies flat, or nearly, on the letter's top, as tall as that pen, and passes the ascender by the shortfall only.
- **An app asks for a steamy letter by writing the umlaut.** The sauna app writes `ü` where it wants the waves, and `u` everywhere else. No OpenType feature is involved, so the waves survive Garmin's bitmap pipeline, which keeps no features.
- **No stylistic set, no ligature.** The `ss01` alternate and the `uu` ligature of version 0.2 are dropped: an alternate is invisible until the rendering software asks for it, and the watch's bitmaps cannot ask.
- **The waves never switch off by size.** They are the letter's mark, as the dots are. The steam threshold of the mock (`steamMinPx`) no longer applies to them.
- **Capital umlauts are not in 0.1.0.** Above a capital there is almost no room before the next line; `Ä Ö Ü` wait for a design of their own (§11).
- **No waves on the figures.** They stay plain for legibility.
- **The logo keeps its own steam:** three waves over the pair of u's, drawn as artwork (§6), not as text. Its waves have parameters of their own (number, height, amplitude, cycles, weight, end), so tuning the umlauts' waves never changes the logo.

## 6. The logo

The wordmark "sauuna" is drawn once, as an image, so it can do what text cannot. Its two u's are shaped by logo parameters of their own, each independent of the others, so treatments combine (a raised and lowered pair can also overlap):

- **Rise and drop:** the first u raised, the second lowered.
- **Overlap:** the second u slid into the first, from touching, through sharing a stem, to starting inside the first u's opening.
- **Flip:** the second u mirrored, so its stem is on the left and the pair is symmetric.
- **Steam:** none, one or two waves per u, each u with its own, or one group shared over both (one wave more than per u, at least two: Take A's three); aligned at one height above the higher u, or each wave at a constant distance above its own u; the waves' height, amplitude and cycles, independent of the umlauts' waves.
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
| Aperture | how far `c e s 2 3 5 6 9` open |
| Waists | the waist of `8` (where its bowls meet), and the height of the middle part of `2 3 4 5 6 9`, `A B E F G H K M P R S W X Y` and `a e s` (bar, bowl, junction, fork or vertex), each its own, following the waist with its own offset, or matching it; `6 9` and `a` can also match the 8's top bowl; `a` and `e` can follow the `s`'s middle, as the presets do; `P` and `R` share one row, which the floor of §4.11 holds above `B`'s bowls; and the marks between figures (§12.1): `- – + × ·` on the waist, the dots of `:` and the upper dot of `;` at the centres of the 8's bowls, the ink of `° ′ ' "` ending at the cap height as drawn, whatever the terminals and taper, each matching by default or at a height of its own |
| a bowl to stem | how far the bowl of `a` stops short of its stem; 0 puts the bowl's side on the stem |
| Terminals | round or flat stroke ends |
| Spacing | the space around each glyph |
| Joins | where a curve meets a stem in `a b d g h m n p q r u y`: from a notch on the outside (the crotch, 1) to closed (0) |
| Figure details | `1` flag and foot, `0` plain or dotted, `4` open or closed and the slant of its arm, `7` straight or curved |
| Taper | how far the free ends of strokes thin, over what length, at both ends or the upper or lower only (§4.10); a tip is (1 − taper) of the weight |
| Steam | the heat waves on `ä ö ü` (§5): two waves or none (the dots), amplitude, wavelength, height (to the ascender at most), gap, and end: even, or tapered to a tip that is a share (Tip) of the pen at the foot; the logo's steam has parameters of its own (the logo's row) |
| The logo's, in `logo/` | rise and drop, overlap, flip, own or shared steam, how many waves (none, one or two per u; shared, one more than per u and at least two), their height, amplitude and cycles, steam aligned or with its u, u width, stem or cup, handle, steam weight, gap and end; the wordmark only (§6) |

Settings kept for reference are saved as takes in `takes/`, one complete JSON file each in the mock's parameter names, and appear as presets in the mock: Take A (2026-12-19). A take holds no logo settings: Take A's are in `logo/take-a-logo.json`. `takes/README.md` lists the rules that keep a take reproducible.

Once the parameters settle, the generator writes the font with `fontTools`, and hand refinement starts where it pays: the smallest sizes and the most common figures.

## 8. Pipeline

The glyph lab is the source of the shapes. The generator reads them from it, so the lab and the font cannot drift.

1. **Export** the skeletons: the lab, opened headless with a take loaded (Take A for 0.1.0), writes every glyph's skeleton as JSON: its advance, open and closed polylines, dots, the heat waves of `ä ö ü` (§5) as polylines of their own, and the pens: the stroke's (weight, terminals) and the waves'. A wave is exported as its points, from the foot to the tip, and the pen's width at each point (`{points: [[x, y], …], widths: [w, …]}`, in cap heights), so the export carries the taper itself and the generator needs no rule for it: tapered, the widths fall from 0.6 of the weight at the first point to Tip × 0.6 of the weight at the last, in equal steps, as the points rise in equal steps; even, they are all 0.6 of the weight. The export also says whether the waves' pen is round (tapered waves always; even ones as the terminals say). One function on the page does this (`window.sauunaModel`), and its output format is versioned with the font.
2. **Generate** the outlines (Python): each stroke is expanded by its pen into an outline round or flat at the ends and the joins as the terminals say. A wave is expanded by its own pen, whose width changes evenly between one point and the next: with a round pen, its outline is the union, over each pair of consecutive points, of the convex hull of the two discs centred on them with the widths there as diameters (in `shapely`, `unary_union` of `convex_hull`s; never one buffer of one width). Where one disc holds the other whole, that hull is the larger disc. An even wave under flat terminals is stroked like a letter's stroke, at its one width. Then the outlines of a glyph are merged, overlaps removed, and the contours wound as TrueType wants them. Units: 1000 to the em, the cap height at 700, the x-height and the descender from the take.
3. **Build** `Sauuna-Regular.ttf` and `Sauuna-Regular.woff2` with `fontTools`: names (family Sauuna, style Regular, the version), the licence and its URL in the name table, OS/2 metrics, tabular figures (all ten one width), no kerning in 0.1.0.
4. **Check**: every character of the 0.1.0 set present (§12.1); the outlines valid; each glyph rendered from the font compared with the lab's own drawing at the same size.
5. **Bundle and release** (§12): the font files, the licence, the notes and a specimen, in one zip on the GitHub release.
6. **On the watch**, the app rasterises the release's TTF with the Garmin playbook's font pipeline: `ttf2bmp` and `garmin-font-scaler`, sizes per display resolution, the owner's epix Pro (Gen 2) 47 mm as the reference, and a check of fits by ink. Hand-tuning the smallest bitmaps comes after 0.1.0.

## 9. Testing

- **The mock**, for shapes and parameters: watch sizes, a fog filter, pixel previews at 416 and 280 px, the comparison faces.
- **Confusion tests:** the look-alike pairs (§4.5) blurred until they fail; the face should fail later than the comparison faces.
- **In the sauna:** a sideloaded build that shows a few variants of the figures. The owner wears the watch in the sauna, so the real test is cheap.
- **Both kinds of display:** AMOLED (epix Pro) and MIP (fēnix 7X Solar, 280 px).

## 10. Licence

The **SIL Open Font License 1.1**, with **"Sauuna" as a Reserved Font Name** (owner, 2026-12-19). Anyone may use the font, embed it in apps, paid ones included, change it and redistribute it; a changed version must take another name, so "Sauuna" always means this face. The licence text, with the copyright line and the reserved name, is `OFL.txt` at the repository's root and in every bundle.

The repository is licensed in three parts (owner, 2026-12-20):

- **The fonts** (the release's TTF and WOFF2), **the text files that ship with them** (`OFL.txt`, `FONTLOG.txt`, `bundle/`) **their sources** (`design/`: the lab, the takes) and **anything generated from them** (such as `build/skeletons.json`) under the OFL, as above.
- **All other code, wherever it lives** (`tools/`, the generator, the `Makefile`, the workflows), and **everything else** (the rest of `site/`, `README.md`, `CLAUDE.md`, ...) under the MIT licence, as the owner's tools are: `LICENSE` at the repository's root.
- **Except the logo, wherever it appears** (`logo/`, the product page, the copy of the SVG the lab shows), with its drawing code and settings (`logo/`): all rights reserved, under neither licence.

Under `site/`, the product page: `site/specimen/`, drawn from `design/` by `tools/specimen.mjs`, under the OFL; `site/fonts/`, Atkinson Hyperlegible, Copyright 2020 Braille Institute of America, Inc., under its own OFL (`site/fonts/AtkinsonHyperlegible-OFL.txt`); the logo's files in `site/img/` (the logo, the favicons, the link preview) all rights reserved; the rest of `site/` under MIT.

## 11. Open questions

| Question | Notes |
|---|---|
| Trademark | A search in IGE and EUIPO before registering or selling under the name. The OFL release itself sells nothing. |
| Capital umlauts | `Ä Ö Ü` with waves need room above the capitals; a design of their own, after 0.1.0. |
| Characters beyond the app's | Latin accents, more punctuation, symbols: wanted, not scheduled. |
| Weights | One Regular in 0.1.0; a Bold, or a weight per size, later. |
| Text and display | Whether the face splits into a text style for the watch (even strokes) and a display style for the logo and large sizes (taper), drawn from the same skeletons. |
| Hand-tuned bitmaps | The smallest watch sizes, after 0.1.0, in the app's font pipeline. |

## 12. Release and distribution

### 12.1 Release 0.1.0

The first release, for the sauna app first and for anyone else under the OFL.

- **Shapes:** Take A (`design/takes/take-a.json`), with the umlauts of §5.
- **Characters:** `A`–`Z`; `a`–`z`; `ä ö ü` with heat waves; `0`–`9`; and what the sauna app shows: space `: · - + / % °` and `. , ; ! ? ' " ( ) ′ × … –`.
- **Punctuation off the baseline follows the waist and the bowls** (owner, 2026-12-19), so it sits in the same geometry as the figures it stands between (`12:45`, `2× 3:00`, `-5°`):
  - the dashes, `+`, `×` and `·` are centred on the 8's waist (§7, Waists);
  - the colon's dots sit at the centres of the 8's two bowls; the semicolon's upper dot sits like the colon's;
  - `°`, `′`, `'` and `"` hang from the cap height, where the figures' tops are.
  
  Each of these marks gets a row in the lab's Waists, matching the waist by default. A mark can still be given its own height, which matters most for the hyphen inside lowercase words.
- **Files:** `Sauuna-Regular.ttf` (for apps and the watch pipeline) and `Sauuna-Regular.woff2` (for the web).
- **Not in it:** capital umlauts, a Bold, kerning, the `ss01` alternate and the `uu` ligature (§5).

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

The text files come from the repository: `OFL.txt` and `FONTLOG.txt` from its root, `README.txt` from `bundle/README.txt` (kept apart from the repository's `README.md`, which is for the repository, not the font). `LICENSE` (MIT, §10) stays out of the bundle: the bundle holds no code. A release's FONTLOG entry is written while its work goes on, marked unreleased, and dated in the release PR; the GitHub release takes the entry as its notes.

The version is semantic: 0.x while the shapes may still change; a change to a shape is a minor version, a fix to a file that leaves the shapes alone a patch. The sauna app pins a release, as it would pin a face from `google/fonts`.

### 12.3 The product page

A page for the font, not for the app, on GitHub Pages (`wkusnierczyk.github.io/sauuna`), built from `site/` in the repository:

- what Sauuna is for: reading a watch in the sauna, through fog, without glasses;
- a specimen set in the font itself: the alphabet, the figures, the umlauts' heat waves, a sample at watch sizes, the logo;
- what makes it legible (§4), briefly;
- **Download**, pointing at the latest release's bundle;
- the licence, and a link to the repository.

The page loads the release's WOFF2, so what it shows is the released font.

### 12.4 Going public

The repository is private until 0.1.0 and public from its release (owner, 2026-12-19): GitHub Pages and public release downloads need it. Before the switch: no secrets, no Claude session links in the history (none on 2026-12-19), the licence files in place, and `main` protected once the plan allows it.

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
