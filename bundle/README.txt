Sauuna

A typeface for reading a watch in the sauna: through a fogged screen, without
glasses, at a glance. Made first for the sauna watch app
(https://github.com/wkusnierczyk/garmin-sauna-app), and free for anyone to use
under the SIL Open Font License 1.1.

Home: https://github.com/wkusnierczyk/sauuna


In this folder

  fonts/ttf/Sauuna-Regular.ttf         for computers and apps (watches: see below)
  fonts/webfonts/Sauuna-Regular.woff2  for web pages
  OFL.txt                              the licence
  FONTLOG.txt                          what the font is, what changed, credits
  README.txt                           this file
  specimen.png                         every character, a sample at watch sizes


What it is for

Timers, figures and short texts on a small screen that is fogged, read by
eyes without glasses and stinging with sweat. Legibility comes first: a tall
x-height, wide apertures, roomy counters, even strokes, and look-alikes kept
apart (I l 1, O 0, 5 S, 6 b, 8 B). All ten figures are one width, so a ticking
timer never shifts.


The character set

  A to Z
  a to z
  ä ö ü, with heat waves
  0 to 9
  space : · - + / % °
  . , ; ! ? ' " ( ) ′ × … –

The middle dot is U+00B7, the hyphen U+002D, the prime U+2032, the dash the en
dash U+2013. Not in it: the capital umlauts Ä Ö Ü, a Bold, kerning.


Heat waves on ä ö ü

The umlauts carry two short heat waves where the dots would be, thinning
toward the top. Small, they read as a diaeresis, which is what they stand
for; large, they read as steam. The plain u has no waves. To get a steamy
letter, write the umlaut: no OpenType feature is involved, so the waves
survive conversion to the bitmap fonts a watch draws.


Installing it on a computer

macOS: double-click fonts/ttf/Sauuna-Regular.ttf and click Install in the
window that opens. Or copy the file to ~/Library/Fonts.

Linux: copy fonts/ttf/Sauuna-Regular.ttf to ~/.local/share/fonts (create the
folder if it is missing), then run:

  fc-cache -f


Using it in an app

Web pages: serve fonts/webfonts/Sauuna-Regular.woff2 and declare it:

  @font-face {
    font-family: "Sauuna";
    src: url("Sauuna-Regular.woff2") format("woff2");
  }

The URL is relative to the stylesheet: point it at where you serve the file.

Garmin watches (Connect IQ) draw bitmap fonts, not TTFs. Convert the TTF
with ttf2bmp (https://github.com/wkusnierczyk/ttf2bmp), which writes AngelCode
.fnt and .png files at the sizes you ask for, or with garmin-font-scaler
(https://github.com/wkusnierczyk/garmin-font-scaler), which wraps ttf2bmp and
makes the sizes for each display resolution. Bitmaps keep no OpenType
features: the heat waves come with the umlauts' own code points, and the
figures are one width in the glyphs themselves, so both survive.

Bitmaps made from Sauuna are a Modified Version: OFL.txt counts "changing
formats" as one, and so does the OFL FAQ (1.21,
https://openfontlicense.org/ofl-faq/). A Modified Version must not be
presented to users under the name "Sauuna" (OFL.txt, condition 3; FAQ 5.3).
Please also keep "Sauuna" out of the bitmaps' file names and the face name
inside each .fnt. Saying in your credits that they are made from Sauuna is
welcome.


Licence

Copyright 2026 Wacław Kuśnierczyk (https://github.com/wkusnierczyk/sauuna),
with Reserved Font Name "Sauuna".

Everything in this folder, the fonts, the text files and specimen.png, is
licensed under the SIL Open Font License 1.1 (OFL.txt). You may use the fonts,
embed them in apps (paid ones included), change them and redistribute them;
you may not sell the fonts by themselves, and a changed version must take
another name. An app that includes the font, or bitmaps made from it, must
also include the copyright line above and OFL.txt, and the bitmaps stay under
the OFL (OFL FAQ 1.20, 1.21). OFL.txt is the licence; this part is only a
summary.

In the repository, the fonts, the text files that ship with them (OFL.txt,
FONTLOG.txt, this README), their sources (design/: the glyph lab, the takes)
and anything generated from them (such as build/skeletons.json) are under the
OFL; all other code, wherever it lives (tools/, the generator, the Makefile,
the workflows), and everything else (site/, README.md, ...) are under the MIT
licence; except the Sauuna logo, wherever it appears, with its drawing code
and settings (logo/): all rights reserved, under neither licence.
