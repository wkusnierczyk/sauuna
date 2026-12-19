# Sauuna. Design

Status: Draft  
Version: 0.2  
Date: 2026-12-19  
Owner: Wacek  
Repository: https://github.com/wkusnierczyk/sauuna  
First user: the sauna app, wkusnierczyk/garmin-sauna-app  
Glyph mock: [mocks/glyphs.html](mocks/glyphs.html), also published for the owner at https://claude.ai/artifact/G7GPKQhjvM3BMLvQ395N4n

## Contents

1. [Purpose](#1-purpose)
2. [The name](#2-the-name)
3. [Scope](#3-scope)
4. [Design considerations](#4-design-considerations)
5. [The steam on u](#5-the-steam-on-u)
6. [The logo](#6-the-logo)
7. [Parameters](#7-parameters)
8. [Pipeline](#8-pipeline)
9. [Testing](#9-testing)
10. [Licence](#10-licence)
11. [Open questions](#11-open-questions)
12. [References](#12-references)

## 1. Purpose

A typeface designed for reading a watch in the sauna: through a fogged screen, without glasses, at a glance, with eyes stinging from sweat and heat. Every design choice answers to that situation.

It is made for the sauna app first, and it is a project of its own, so other apps and people can use it.

## 2. The name

**Sauuna**: the two u's are cups, with steam rising from them.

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

The sauna app ships with tier 1 at least. Until tiers 2 and 3 exist, its labels use an OFL face (§12).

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
10. **Character.** Warmth comes from the soft corners and the steam (§5), not from quirks in the letters: legibility first. Tapered stroke ends are an experiment that works against even strokes (4): a thinned end is the first part blur and small pixels lose, so taper belongs at display sizes, if anywhere.

## 5. The steam on u

A wave rising above the `u`: one, at most two, never the three of a coffee mug.

- **It can read as an accent.** A mark above `u` is close to `ũ` (a letter in Vietnamese and Guaraní) and, next to `ü` and `ö` in the same text, to a diaeresis. At small sizes the wave is one or two pixels and looks exactly like one.
- **Capitals have no room.** Above lowercase `u` there is space up to the ascender; above capital `U` there is almost none before the next line.
- **So:** the plain `u` is the default glyph, and the steamy `u` a stylistic alternate (`ss01`) and an `uu` ligature, used at display sizes. The watch's bitmaps are made per size, so the wave can be on at large sizes and off below a threshold, which the mock decides.
- **No steam on the figures.** They stay plain for legibility.

## 6. The logo

The wordmark "sauuna" is drawn once, as an image, so it can do what text cannot. Its two u's are shaped by logo parameters of their own, each independent of the others, so treatments combine (a raised and lowered pair can also overlap):

- **Rise and drop:** the first u raised, the second lowered.
- **Overlap:** the second u slid into the first, from touching, through sharing a stem, to starting inside the first u's opening.
- **Flip:** the second u mirrored, so its stem is on the left and the pair is symmetric.
- **Steam:** one wave per u, or one group shared over both; aligned at one height above the higher u, or each wave at a constant distance above its own u.
- **Vessel:** the u's width, a plain stem or a round cup, and a handle.
- **Steam weight, gap and end:** how heavy the waves are, how far above the rim they start, and whether they taper.

The vessel and the steam decide what the pair reads as. Narrow u's with a stem, and heavy waves starting at the rim, read as two chimneys; wide round cups with a handle, and light tapered waves starting above the rim, read as two mugs. Both suit a sauna, since a wood-fired one has a chimney.

**The default logo** is Take A's (§7): the two u's raised and lowered and overlapped, three tapered waves of steam aligned above them, in ink and heat. It is in `logo/` as SVG and PNG, for the typeface and the sauna app alike. Colour variants follow as they are needed.

The logo parameters change only the wordmark: text set in Sauuna keeps the `u` of §5. The launcher icon (about 40 px) carries one wave at most; more turns to mush.

## 7. Parameters

The face is generated from code: each glyph is a skeleton of lines and superelliptic arcs, stroked with a round or flat pen. A few numbers shape every glyph at once, which makes "a little more open" one change and keeps fog comparisons cheap. The mock exposes them:

| Parameter | What it changes |
|---|---|
| Weight | stroke width, as a share of the cap height |
| Width | glyph width, as a share of the cap height; figures share one width |
| x-height | lowercase height, as a share of the cap height |
| Squareness | the superellipse exponent of every round: 2 is a circle, higher is squarer |
| Aperture | how far `c e s 2 3 5 6 9` open |
| Waists | the waist of `8` (where its bowls meet), and the height of the middle part of `2 3 4 5 6 9`, `A B E F G H K M P R S W X Y` and `a e s` (bar, bowl, junction, fork or vertex), each its own, following the waist with its own offset, or matching it; `6 9` and `a` can also match the 8's top bowl |
| a bowl to stem | how far the bowl of `a` stops short of its stem; 0 puts the bowl's side on the stem |
| Terminals | round or flat stroke ends |
| Spacing | the space around each glyph |
| Joins | where a curve meets a stem in `a b d g h m n p q r u y`: from a notch on the outside (the crotch, 1) to closed (0) |
| Figure details | `1` flag and foot, `0` plain or dotted, `4` open or closed and the slant of its arm, `7` straight or curved |
| Taper | how far the free ends of strokes thin, over what length, at both ends or the upper or lower only (§4.10) |
| Steam | waves on `u` (0 to 2), amplitude, wavelength, gap |
| Logo | rise and drop, overlap, flip, own or shared steam, steam aligned or with its u, u width, stem or cup, handle, steam weight, gap and end; the wordmark only (§6) |

Settings kept for reference are saved as takes in `takes/`, one complete JSON file each in the mock's parameter names, and appear as presets in the mock: Take A (2026-12-19). `takes/README.md` lists the rules that keep a take reproducible.

Once the parameters settle, the generator writes the font with `fontTools`, and hand refinement starts where it pays: the smallest sizes and the most common figures.

## 8. Pipeline

1. **Generate** the outlines from the skeletons and parameters (Python, `fontTools`), with the stroked skeleton expanded to outlines.
2. **Build** `Sauuna-Regular.ttf` (and further weights later), with the `ss01` and `uu` features.
3. **Rasterise** for the watch with the playbook's pipeline (`reference/fonts.md` in wkusnierczyk/garmin-playbook): `ttf2bmp` and `garmin-font-scaler`, sizes per display resolution, the owner's epix Pro (Gen 2) 47 mm as the reference, and a check of fits by ink.
4. **Hand-tune** the bitmaps of the smallest sizes.
5. **Release** the font with versions; the sauna app pins one, as it would pin a face from `google/fonts`.

## 9. Testing

- **The mock**, for shapes and parameters: watch sizes, a fog filter, pixel previews at 416 and 280 px, the comparison faces.
- **Confusion tests:** the look-alike pairs (§4.5) blurred until they fail; the face should fail later than the comparison faces.
- **In the sauna:** a sideloaded build that shows a few variants of the figures. The owner wears the watch in the sauna, so the real test is cheap.
- **Both kinds of display:** AMOLED (epix Pro) and MIP (fēnix 7X Solar, 280 px).

## 10. Licence

Proposed: the **SIL Open Font License 1.1**, as the owner's apps use for their faces. Others may use, change and redistribute the font, and it may be bundled in a paid app. Whether to declare "Sauuna" a Reserved Font Name (which makes changed versions use another name) is open (§11).

## 11. Open questions

| Question | Notes |
|---|---|
| Licence | OFL 1.1 proposed; Reserved Font Name or not. |
| Trademark | A search in IGE and EUIPO before registering or selling under the name. |
| Labels | Capitals, mixed case, or both, in the sauna app. Decides whether tier 2 or tier 3 comes next. |
| Steam threshold | The smallest size that keeps the wave on `u`. |
| Weights | One weight per size, or a Regular and a Bold. |
| Text and display | Whether the face splits into a text style for the watch (even strokes, no steam) and a display style for the logo and large sizes (steam, taper), drawn from the same skeletons. |
| Repository visibility | Private now; public at the first release, if the licence is OFL. |

## 12. References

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
- The Garmin playbook, `reference/fonts.md`: wkusnierczyk/garmin-playbook
