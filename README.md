# Sauuna

[![Release](https://img.shields.io/github/v/release/wkusnierczyk/sauuna?label=release&color=orange)](https://github.com/wkusnierczyk/sauuna/releases/latest)
[![Font: OFL 1.1](https://img.shields.io/badge/font-OFL%201.1-blue)](OFL.txt)
[![Code: MIT](https://img.shields.io/badge/code-MIT-blue)](LICENSE)

![Sauuna, a typeface for reading a watch in the sauna: the logo beside a fogged watch that shows 12:47](docs/img/hero.png)

An open source typeface for reading a watch in the sauna: through a fogged screen, without glasses, at a glance.

**[See it](https://wkusnierczyk.github.io/sauuna/)** · **[Download it](https://github.com/wkusnierczyk/sauuna/releases/latest)**

## Made to be read through fog

- A tall x-height and roomy counters.
- Strokes of one width, with round ends.
- `I` and `l`, `O` and `0`, `6` and `b` drawn apart.
- All ten figures one width, so numbers line up.
- Middles and arches that share their heights, by rule.

The [product page](https://wkusnierczyk.github.io/sauuna/) shows the reasons, with the research behind them and what speaks against it.
Sauuna itself has not been tested.

## Characters

One style, Regular, with 89 characters:

- **Letters:** `A`–`Z`, `a`–`z`, `Ä Ö Ü`, `ä ö ü`
- **Figures:** `0`–`9`
- **Marks:** `: · - + / % ° . , ; ! ? ' " ( ) ′ × … –`, and the space

The logo is a drawing: in the font, `u` is plain and has no steam.

Not in it yet: `ß`, other accents, `& @ #` and other symbols, curly quotes, a Bold, kerning.

## Use

The [download](https://github.com/wkusnierczyk/sauuna/releases/latest) is a zip with the font as TTF and WOFF2, its licence, and a
README on installing it and using it in apps.

- **On a computer:** install `Sauuna-Regular.ttf`.
- **On a web page:** serve `Sauuna-Regular.woff2` and declare it:

  ```css
  @font-face {
    font-family: "Sauuna";
    src: url("Sauuna-Regular.woff2") format("woff2");
  }
  ```

- **On a watch** that reads bitmap fonts, as Garmin's do: convert the TTF with
  [`garmin-font-scaler`](https://github.com/wkusnierczyk/garmin-font-scaler), for every screen size your Connect IQ app lists, or with
  [`ttf2bmp`](https://github.com/wkusnierczyk/ttf2bmp), for the sizes you name. A converted font is a changed version and needs another
  name: rename the TTF first, since both tools name their files after it.

While the version is 0.x, shapes may still change from one release to the next; the [font log](FONTLOG.txt) says what did.
Bugs and wishes are welcome as [issues](https://github.com/wkusnierczyk/sauuna/issues).

## More

- [Design](design/design.md): why the font looks as it does, in full.
- [Development](docs/development.md): how it is drawn, built, checked and released, and what is where in this repository.

## Licence

Copyright 2026 Wacław Kuśnierczyk.

- **The font** and its sources: the [SIL Open Font License 1.1](OFL.txt). Use it, embed it in apps, paid ones included, change it and
  share it, but don't sell it by itself. Include the copyright line and `OFL.txt` with it. A changed version takes another name and
  stays under the same licence.
- **The code:** [MIT](LICENSE).
- **The logo:** all rights reserved.

Which file is under which licence: [Development](docs/development.md#licences).
