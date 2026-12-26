# Takes

Settings of the glyph lab kept for reference. Each take is a complete specification: one JSON file with every
glyph parameter of the lab, in the lab's parameter names, so it rebuilds the take without relying
on the lab's defaults. Only the viewing settings (`fog`, `dialPixels`, `dialPage`) are left out. The lab offers each
take as a preset. The logo's settings are not a take's: they are in [`logo/`](../../logo/) (Take A's logo:
`take-a-logo.json`), and a take or saved state from before 2026-12-25 (#21) that still carries `logo*` keys
loads with them ignored.

Copyright 2026 Wacław Kuśnierczyk. The takes are Font Software, under the SIL Open Font License 1.1 with
Reserved Font Name "Sauuna" ([`OFL.txt`](../../OFL.txt)).

A take is reproduced exactly as long as two rules hold:

- **A new parameter defaults to the look before it.** A parameter added after a take was saved does not
  appear in the take, so its default must draw what the glyphs looked like before it existed.
- **A glyph fix changes every take alike.** A fix to a glyph's drawing (not to a parameter) is a change to
  the face, and is listed here with the takes it touches.

| Take | Saved | Notes |
|:--|:--|:--|
| A | 2026-12-19, lab at `d2f9e86` | The logo (`logo/`) draws its letters in it. The K was fixed after it was saved: its leg now branches from the arm, which it crossed at a high waist. Its umlauts carried heat waves until 2026-12-25 (below). Its marks between figures follow the 8's waist and bowls (2026-12-23, below). Its shared heights line up by rule (2026-12-24, below). Lighter and tighter from 2026-12-24 (below). Plain dots on `ä ö ü`, a hair wider, and `P` and `R` with a deeper bowl from 2026-12-25 (below). Its `r` redrawn the same day (below). |

From design 0.3 (2026-12-19), every take draws `u` plain, and a take with `steam` on draws heat waves on `ä ö ü` in place of the dots. Take A was one until 2026-12-25 (below); since then the waves are an option of the lab only (`design.md` §5). In such a take the waves are always two (`steam` 1 loads as 2), and `steamMinPx`, which once turned them off at small sizes, stays in the file but changes nothing. They end at the ascender at most, but for the extreme settings `design.md` §5 names, so a `steamHeight` and `steamGap` that would reach past it draw shorter waves than they say, as Take A's did.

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

From 2026-12-24 (#26, design 0.4), the features a reader compares line up exactly, by rule (`design.md` §4.11). Two
kinds of change:

- **Glyph fixes, in every take:** the bowl of the double-storey `a` sits on the baseline (it dipped a quarter of a
  weight below it); the arches of `m` and the bowl of `y` spring from their stems at `n`'s height, half the x-height
  box (they were at 0.52 and 0.45 of it); the comma's ink ends at the parentheses' depth, -0.16 with round ends (it
  ended half a weight deeper); `R` draws `P`'s bowl, so its own Waists row is retired (`waist_R` and `waistFrom_R` stay in a
  take so it loads; Take A's two rows were equal then); `P`'s (and so `R`'s) bowl is held by
  a floor, at least 0.01 of the cap height taller than both of `B`'s bowls, so a take whose `P` bowl is not is redrawn
  with it (Take A's lies above the floor, before and after its new settings, and moves not at all). And every round's skeleton now has its top, bottom and sides as points, placed
  exactly: a point at a quadrant angle had landed off its height by the rounding of a near-zero sine raised to a power,
  which at `join` below 1, where a curve is squared against a stem, is large; such points now move along the flat run
  or stem (by up to 0.034 in the old Take A, at `join` 0.5). The drawing is unchanged; the skeletons, which the
  font's spec is exported from (`font/sauuna.json`), change.
- **A new Waists option, which Take A and the presets choose:** "s middle" for `a` and `e` (their middle on the
  centre line of the `s`'s middle stroke). A take saved before keeps its own options, and a saved state or take that lacks
  a `waistFrom_*` key loads it with its default from before (Own for most), as it did: the presets set the new modes
  themselves. Take A also moves `Y`
  from Follow to Match, and the presets' other middles (`2 5 6 9`, `E F G H K M X Y`) match the 8's waist, as Take A's
  already did.

Take A changes in `take-a.json` (`waistFrom_a` `s`, `waistFrom_e` `s`, `waistFrom_Y` `match`, and `waistFrom_X` `match`, which
moves nothing: its Follow sat on the waist only because `waist_X` is 0.54) and
in its drawing; heights as shares of the cap height, of stroke centres unless the ink is named, at Take A's settings
before the change of settings below (weight 0.115):

| Feature | Before | From 2026-12-24 |
|:--|:--|:--|
| `a`: the bar closing its bowl | 0.440 | 0.472, on the `s`'s middle |
| `a`: its bowl's ink bottom | −0.029 | 0, on the baseline |
| `e`: its bar | 0.403 | 0.472, on the `s`'s middle |
| `Y`: its fork | 0.593 | 0.589, on the 8's waist |
| `m`: where the arches spring | 0.414 | 0.400, as `n` |
| `y`: where the bowl springs | 0.366 | 0.400, as `n` |
| `,` `;`: the tail's ink bottom | −0.218 | −0.160, as `(` `)` |

`P` and `R` kept their bowls that day (0.615 tall, against 0.531 for `B`'s lower bowl and 0.354 for its upper), larger
than `B`'s lower bowl on purpose and above the floor (deeper from 2026-12-25, below). The `s`, the figures, the other capitals and every line (baseline, x-height, cap height) do not move. The logo
(`logo/`) is redrawn: its `a` changed.

Also from 2026-12-24 (#26), Take A takes the owner's new settings, in its preset and in `take-a.json`:

| Setting | Before | From 2026-12-24 | What it changes |
|:--|:--|:--|:--|
| `weight` | 0.115 | 0.1 | every stroke thinner: the font lighter, its counters and apertures roomier |
| `spacing` | 0.055 | 0.05 | less space each side of every glyph: the text tighter |
| `taperLength` | 0.3 | 0.05 | nothing: `taper` is 0 |

The heights that follow the weight move with it: the 8's waist and the capital middles from 0.589 to 0.590, the `s`'s
middle (and `a`'s and `e`'s bars) from 0.472 to 0.474, `P`'s bowl from 0.615 to 0.626 tall (`B`'s lower bowl 0.531
to 0.540), the `i` dot's centre from 1.014 to 0.990. The rules of #26 hold at the new settings as at any. The logo
(`logo/`) and the product page are redrawn from it, with new logo settings too (`logo/README.md`).

From 2026-12-25 (#34, design 0.5), Take A takes the settings the owner saved in the lab, in its preset and in
`take-a.json`; every glyph is drawn as those settings drew it in the lab they were saved in:

| Setting | Before | From 2026-12-25 | What it changes |
|:--|:--|:--|:--|
| `steam` | 2 | 0 | `ä ö ü` carry plain dots, not heat waves (`design.md` §5); the other `steam*` settings stay and change nothing |
| `width` | 0.64 | 0.65 | every glyph whose width follows it 1.6% wider |
| `waistFrom_P` | `follow` | `own` | the bowl of `P` and `R` at its own height, 0.245, not 0.305: 0.680 tall, not 0.626 (`B`'s lower bowl 0.540) |
| `waistFrom_X` | `match` | `follow` | nothing: `waist_X` is 0.54, so `X` crosses on the 8's waist either way |

The owner's saved state had `waistFrom_P` at `B`, a mode the lab no longer offers and drew at `P`'s own height. From
the same day, a take or saved state with a mode its Waists row does not offer loads with that row at Own, and the
controls show it. For a mode the lab does not know, as `B`, that draws the same; a mode only other rows offer (`top`,
`s`), which the controls could not have set, is redrawn at the row's own height. The logo (`logo/`) and the product page are redrawn.

Also from 2026-12-25 (#38), a glyph fix, in every take: the arm of `r` no longer runs into the next letter, where `rn`
read as `m`. It was a piece of `n`'s arch, ending past the advance in Take A; it is now an arc inside `r`'s own box that turns
down at its end, as the ends of `a c s` do (the owner's pick), and springs from the stem at 0.22 of the x-height box from the
top, not half (`design.md` §4.11). No setting changes. In Take A, in shares of the cap height:

| `r` | Before | From 2026-12-25 |
|:--|:--|:--|
| width, without the spacing | 0.403 | 0.403 |
| the ink's right edge | 0.554, 0.101 past the advance | 0.401, inside the width |
| where the arm springs | 0.400, as `n` | 0.596 |

In a take whose weight is large for its width, `r` is also wider, so that its arm's end stays a quarter of a weight clear of the
stem, but never wider than `n`: of the presets, Softer's (0.372 to 0.403) and Heavy's (0.397 to 0.495). The product page's
pictures are redrawn; the logo, which has no `r`, is not.

And from 2026-12-25 (#44), more space between the letters in Take A, the owner's pick from a drawn comparison: `spacing`
0.08, was 0.05, so 0.16 of the cap height between two stems, not 0.10. Every advance is 0.06 wider and no letter
changes. The logo keeps its spacing, now a setting of its own (`logoSpacing`, `../logo/README.md`). The product page's
pictures are redrawn.

And from 2026-12-25 (#11), every take also draws `Ä Ö Ü`: `A O U` with their lowercase's two dots, as high above the cap height
as the `i`'s is above the x-height (`design.md` §5), and dots whatever `steam` says. No setting is new, and no other glyph
changes.

And a glyph fix (#47), in the takes with `join` below 1, so in Take A: the notch in the outline beside a stem's round end, where
an arch or a bowl leaves it (`a b d g m n p q r u ä ü`), is closed. The curve came short of its line there by up to 0.0015 of the cap
height (2 units of the font's 2000); a flat line in the skeleton now fills it, up to `join` 0.5, and less of it from there to 1,
where the notch is asked for and stays. In every take, `k`'s leg starts on the middle line of its arm, along the same line, so
its end no longer pokes through, and the comma's tail starts a little further inside its dot, which fills the dent
between them (`,` and `;`). No setting, width, height, spacing or other shape changes. The logo's two u's, drawn by `logo/`, close their joints the same way.
