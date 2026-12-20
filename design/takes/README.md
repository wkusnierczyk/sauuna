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
| A | 2026-12-19, lab at `d2f9e86` | Also the default logo (`logo/`). The K was fixed after it was saved: its leg now branches from the arm, which it crossed at a high waist. |

From design 0.3 (2026-12-19), every take draws `u` plain and puts its steam on `ä ö ü` in place of the dots (`design.md` §5). `steamMinPx` no longer turns those waves off, so it stays in a take's file but changes nothing.
