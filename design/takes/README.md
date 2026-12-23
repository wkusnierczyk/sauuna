# Takes

Settings of the glyph lab kept for reference. Each take is a complete specification: one JSON file with every
glyph and logo parameter of the lab, in the lab's parameter names, so it rebuilds the take without relying
on the lab's defaults. Only the viewing settings (`fog`, `dialPixels`, `dialPage`) are left out. The lab offers each
take as a preset.

Copyright 2026 Wacław Kuśnierczyk. The takes are Font Software, under the SIL Open Font License 1.1 with
Reserved Font Name "Sauuna" ([`OFL.txt`](../../OFL.txt)), except their `logo*` settings, which are the
logo's: all rights reserved (they move to `logo/` in #21).

A take is reproduced exactly as long as two rules hold:

- **A new parameter defaults to the look before it.** A parameter added after a take was saved does not
  appear in the take, so its default must draw what the glyphs looked like before it existed.
- **A glyph fix changes every take alike.** A fix to a glyph's drawing (not to a parameter) is a change to
  the face, and is listed here with the takes it touches.

| Take | Saved | Notes |
|:--|:--|:--|
| A | 2026-12-19, lab at `d2f9e86` | Also the default logo (`logo/`). The K was fixed after it was saved: its leg now branches from the arm, which it crossed at a high waist. Its umlaut waves end at the ascender (design 0.3, below). Its marks between figures follow the 8's waist and bowls (2026-12-23, below). |

From design 0.3 (2026-12-19), every take draws `u` plain and puts its steam on `ä ö ü` in place of the dots (`design.md` §5). `steamMinPx` no longer turns those waves off, so it stays in a take's file but changes nothing. The umlauts always carry two waves: a take with `steam` 1 loads as 2 (Take A has 2). The waves end at the ascender at most, never shorter than the dots, so a `steamHeight` and `steamGap` that would reach past it draw shorter waves than they say (Take A's do). The logo's steam is unchanged, and now has logo parameters of its own, which a take saved without them takes from its steam as saved, so its logo draws as before (Take A's keeps its three shared waves):

| Parameter | What | A take saved without it takes |
|:--|:--|:--|
| `logoWaves` | none, one or two waves per u (shared: one more, at least two) | its `steam` |
| `logoSteamHeight` | the waves' length, share of cap height | its `steamHeight` × 1.15 |
| `logoSteamAmp` | the waves' sideways swing | its `steamAmp` × 1.3 |
| `logoSteamCycles` | the waves' wiggles from bottom to top | its `steamCycles` |

From 2026-12-23 (#2), the marks between figures sit in the figures' geometry (`design.md` §12.1): `-` `–` `+` `×` `·`
centred on the 8's waist, the dots of `:` and the upper dot of `;` at the centres of its bowls, and the ink of `°` `′`
`'` `"` ending at the cap height as drawn: with round or flat terminals (a flat `′` counts its butt's upper corner) and
with any taper (counting the stroke's body, which rises above its thinned tip where the taper is short and strong). Each mark has a row in the lab's Waists (Own, Follow, Match), defaulting to Match. Take A
gained these rows at their defaults, in its preset and in `take-a.json` (`waist_hyphen` to `waistFrom_dquote`). That
moves four of its marks; heights as shares of the cap height, at Take A's waist (0.6) and weight:

| Mark | Before | From 2026-12-23 |
|:--|:--|:--|
| `:` | dots at 0.24 and 0.72 | at the 8's bowl centres, 0.323 and 0.766 |
| `-` | centre at 0.44 | on the 8's waist, 0.589 |
| `+` | centre at 0.46 | on the 8's waist, 0.589 |
| `·` | at 0.46 | on the 8's waist, 0.589 |

`°` does not move: its ink's top already ended at the cap height. A take saved without these rows takes them at Match
too. Own puts a mark back near where it was (each row's own height defaults to it: `-` 0.43, `+` and `·` 0.455,
the waist between the colon's dots 0.475, shares of the figures' height between the strokes' centres), but not
exactly, since the old marks sat at fixed heights whatever the weight.

Also from 2026-12-23, a tapered stroke's tip is exactly (1 − taper) of the weight: the lab drew each short piece of a
tapered stroke at the width of its middle, so the tips came out a little wider and a short strong taper's ends a little
higher than reckoned; now each piece takes the width at its end nearer the tip. This changes only takes with `taper`
above 0: Take A has none.
