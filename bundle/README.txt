Sauuna

A typeface for reading a watch in the sauna: through a fogged screen, without
glasses, at a glance. Free for anyone to use under the SIL Open Font License
1.1.

Home: https://github.com/wkusnierczyk/sauuna


In this folder

  fonts/ttf/Sauuna-Regular.ttf         for computers and apps (watches: see below)
  fonts/webfonts/Sauuna-Regular.woff2  for web pages
  OFL.txt                              the licence
  FONTLOG.txt                          what the font is, what changed, credits
  README.txt                           this file
  specimen.png                         every character, a sample at watch sizes


What it is for

Figures and short texts on a small screen that is fogged, read by eyes
without glasses and stinging with sweat. Legibility comes first: a tall
x-height, roomy counters, strokes of one width, and I and l, O and 0, 6 and b
drawn apart. All ten figures are one width, so numbers line up.


The character set

  A to Z
  a to z
  Ä Ö Ü ä ö ü
  0 to 9
  space : · - + / % °
  . , ; ! ? ' " ( ) ′ × … –

The middle dot is U+00B7, the hyphen U+002D, the prime U+2032, the dash the en
dash U+2013. Not in it: ß, accents other than the umlauts, & @ # and other
symbols, curly quotes, a Bold, kerning.


Installing it on a computer

macOS: double-click fonts/ttf/Sauuna-Regular.ttf and click Install in the
window that opens. Or copy the file to ~/Library/Fonts.

Windows: right-click fonts\ttf\Sauuna-Regular.ttf and choose Install.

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

Watches that draw bitmap fonts, not TTFs, as Garmin's do in Connect IQ apps:
convert the TTF, at each size you need, with a converter that writes the format
your watch reads (for Garmin's, AngelCode BMFont's: a .fnt file with .png
pictures). Bitmaps keep no OpenType features, and Sauuna needs none: the
figures are one width in the glyphs themselves.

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
another name and stay under the OFL. An app that includes the font, or bitmaps
made from it, must also include the copyright line above and OFL.txt, and the
bitmaps stay under the OFL (OFL FAQ 1.20, 1.21). OFL.txt is the licence; this
part is only a summary.

The sources are at https://github.com/wkusnierczyk/sauuna, whose README says
what there is under which licence.
