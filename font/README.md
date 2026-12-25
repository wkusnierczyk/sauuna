# The font's spec

[`sauuna.json`](sauuna.json) is the complete spec of the font's shapes: every character of the release
([`design.md`](../design/design.md#121-release-010) §12.1) as strokes, the pen that draws them, the metrics, and
the settings of the glyph lab they came from. The generator builds the font from this file alone; it needs neither the
lab nor a browser.

The file is made, not edited: the glyph lab draws the shapes, and `make spec` exports them
([`tools/font-spec.mjs`](../tools/font-spec.mjs)) in the settings of
[`take-a.json`](../design/takes/take-a.json). `make check` exports them again and fails unless the result is this file,
byte for byte; then it compares its numbers with the lab's own, taken past the export, draws every character from this
file alone, and fails unless the lab draws the same.

Copyright 2026 Wacław Kuśnierczyk. The spec is Font Software, under the SIL Open Font License 1.1 with
Reserved Font Name "Sauuna" ([`OFL.txt`](../OFL.txt)).

## Format 1

JSON, in UTF-8. Lengths are in cap heights: 1 is the height of the capitals. `x` runs right from the start of the
glyph's advance, `y` up from the baseline. A reader should refuse a `format`, a pen or a key it does not know: the file
holds nothing that may be skipped, and any change to what it can say changes the number.

| Key | What it holds |
|:--|:--|
| `format` | `1` |
| `licence` | the copyright and the licence, as text |
| `pen` | how the strokes are inked: `weight`, the stroke's width; `cap` and `join`, both always `"round"` |
| `metrics` | `capHeight` (always 1), `xHeight`, and the lines the ascenders' ink ends on (`ascender`) and the descenders' (`descender`); always `descender` < 0 < `xHeight` ≤ `capHeight` ≤ `ascender` |
| `glyphs` | the characters, in the order of §12.1; each as below |
| `parameters` | the lab's settings the shapes were made with, in the lab's names. For the record: a reader needs none of them |

Each glyph has all of these, an empty list where it has none of a kind:

| Key | What it holds |
|:--|:--|
| `char` | the character |
| `code` | its code point, as `"U+0041"` |
| `advance` | its advance width. The space on both sides of the ink is in it, and in the points' `x`: nothing is to be added |
| `open` | open strokes, each a list of at least two points `[x, y]` |
| `closed` | closed strokes, each a list of at least three points; a segment joins the last point to the first, which is not repeated |
| `dots` | discs, each `[x, y, r]`: centre and radius (their own, not the pen's) |

**The ink** of a glyph is every point at most half of `weight` away from a segment of its strokes, open or closed, and
every point at most `r` away from the centre of a dot. That is the whole rule: it gives the round ends and the round joins, and strokes
and dots that meet or cross are one shape. A closed stroke is a ring, not a filled shape: its inside is empty where no ink
reaches it. The space (`U+0020`) has an advance and no ink.

Points:

- Curves are given as points on them, joined by straight segments, dense enough to be drawn as they are at the sizes of text; the font draws the smooth
  curve through them. At a point of a
  curve the stroke turns by at most 5.5°, and no point of the true curve is more than 0.0003 (0.4 of a unit, at 1400 to
  the cap height) from the segments, as measured in this file against the same curves with forty times the points.
- Nothing marks a point as a curve's or a corner's. What `make check` holds: between two segments both shorter than 0.1, a
  stroke turns by less than 8°, or by more than 45° at a corner. A corner with a longer segment beside it may be shallower:
  at the crossing of `X` each stroke turns by about 11°, at the end of the hook of `2` by about 10°.
- Numbers are rounded to 6 decimals, which moves no point by more than 0.000001. Heights that are equal in the
  design (`design.md` §4.11) are equal in the file.
- No point repeats the one before it.

**Vertical room.** `ascender` and `descender` are where the letters' stems end, not the limits of the ink: the dots of
`i j ä ö ü` may rise above `ascender`, and those of `Ä Ö Ü` stand above the capitals, higher still. A font's line and clipping metrics must be taken from the ink of all its glyphs.

What a font needs beyond its shapes is not here but in `design.md` §8: the units (2000 to the em, 1400 to the cap height,
so a length here times 1400), the names and the version.

What the format cannot say, the export refuses, with a message: strokes of varying width (the lab's Taper), flat
ends with mitred joins (Terminals: Flat), and the umlauts' heat waves (Waves), which have a pen of their own. The font uses none of
them.
