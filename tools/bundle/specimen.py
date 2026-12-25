"""Draws the bundle's specimen.png: every character of the font, and a sample at watch sizes, set in the TTF by FreeType.

The same font gives the same bytes on macOS and Linux. FreeType comes with its package, pinned, and draws with whole numbers;
the PNG is packed here, since zlib's versions pack differently.
"""

from itertools import groupby
from string import ascii_lowercase, ascii_uppercase, digits
from struct import pack
from zlib import crc32

import freetype

WIDTH, MARGIN = 1400, 80
WHITE, BLACK, GREY = 255, 0, 140
SHEET = 160  # px to the em for the characters, less where the widest row does not fit
WATCH = (72, 56, 44, 34, 26, 20)  # px to the em for the sample: a watch's sizes, from a timer's figures to small print
SAMPLE = ("12:47", "86°", "Rest 3:00", "löyly")  # as many as fit the line
LABEL = 26


class Setter:
    """Sets lines of the font into a picture, a list of rows, each glyph at a whole pixel, as a watch's bitmap font is."""

    def __init__(self, font):
        """The font as a path, or as an open file."""
        self.face = freetype.Face(font if hasattr(font, "read") else str(font))
        self.rows, self.drawn = [], set()

    def extend(self, height, paper):
        self.rows += [bytearray([paper]) * WIDTH for _ in range(height)]

    def advance(self, char, size):
        index = self.face.get_char_index(char)
        if not index:
            raise ValueError(f'the font lacks "{char}" (U+{ord(char):04X})')
        self.face.set_pixel_sizes(0, size)
        self.face.load_glyph(index, freetype.FT_LOAD_NO_SCALE)
        units = self.face.glyph.advance.x
        self.face.load_glyph(index, freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING | freetype.FT_LOAD_NO_AUTOHINT)
        return (2 * units * size + self.face.units_per_EM) // (2 * self.face.units_per_EM)

    def width(self, text, size):
        return sum(self.advance(char, size) for char in text)

    def set(self, text, size, x, baseline, ink):
        """The line from x on, its baseline above the row `baseline`; returns where it ends."""
        for char in text:
            step = self.advance(char, size)
            glyph = self.face.glyph
            bitmap, left, top = glyph.bitmap, x + glyph.bitmap_left, baseline - glyph.bitmap_top
            covers = bitmap.buffer  # copied on every reading
            if char != " " and not any(covers):
                raise ValueError(f'the font draws nothing for "{char}" (U+{ord(char):04X})')
            if left < 0 or left + bitmap.width > WIDTH or top < 0 or top + bitmap.rows > len(self.rows):
                raise ValueError(f'"{char}" does not fit the picture, in "{text}" at {size} px')
            for j in range(bitmap.rows):
                row, cover = self.rows[top + j], covers[j * bitmap.pitch:j * bitmap.pitch + bitmap.width]
                for i, c in enumerate(cover, left):
                    if c:
                        row[i] += ((ink - row[i]) * c * 2 + 255) // 510
            self.drawn.add(char)
            x += step
        return x


def lines_of(characters):
    """The characters in rows: the alphabets in halves, then what follows a to z, the figures, and the marks, spaced."""
    def halves(alphabet):
        return [alphabet[:13], alphabet[13:]]

    others = [c for c in characters if c not in ascii_uppercase + ascii_lowercase + digits + " "]
    letters, marks = [c for c in others if c.isalpha()], [c for c in others if not c.isalpha()]
    rows = [*halves(ascii_uppercase), *halves(ascii_lowercase), "".join(letters) + "  " + digits]
    return rows + [" ".join(marks[i:i + 11]) for i in range(0, len(marks), 11)]


def draw(font, characters, version):
    """The picture's rows of greys, 0 black to 255 white."""
    page = Setter(font)
    page.extend(210, WHITE)
    end = page.set("Sauuna", 120, MARGIN, 150, BLACK)
    page.set(f"Regular {version}", 40, end + 30, 150, GREY)
    lines = lines_of(characters)
    sheet = next(size for size in range(SHEET, 0, -1) if all(page.width(line, size) <= WIDTH - 2 * MARGIN for line in lines))
    for line in lines:
        page.extend(sheet * 5 // 4, WHITE)
        page.set(line, sheet, MARGIN, len(page.rows) - sheet * 3 // 8, BLACK)
    page.extend(50, WHITE)

    top = len(page.rows)
    page.extend(100, BLACK)
    page.set("At watch sizes, in pixels to the em", LABEL, MARGIN, top + 70, GREY)
    for size in WATCH:
        page.extend(size + 34, BLACK)
        baseline = len(page.rows) - 24
        page.set(str(size), LABEL, MARGIN, baseline, GREY)
        lines = [" · ".join(SAMPLE[:n]) for n in range(len(SAMPLE), 0, -1)]
        page.set(next(line for line in lines if page.width(line, size) <= WIDTH - 2 * MARGIN - 80), size, MARGIN + 80, baseline, WHITE)
    page.extend(50, BLACK)

    lacking = set(characters) - page.drawn
    if lacking:
        raise ValueError(f"the specimen lacks {' '.join(sorted(lacking))}")
    return page.rows


# The PNG


def deflate(data):
    """The bytes in one deflate block with the fixed codes, only runs of one byte shortened: the same everywhere."""
    lengths = [(3, 0), (4, 0), (5, 0), (6, 0), (7, 0), (8, 0), (9, 0), (10, 0), (11, 1), (13, 1), (15, 1), (17, 1), (19, 2), (23, 2),
               (27, 2), (31, 2), (35, 3), (43, 3), (51, 3), (59, 3), (67, 4), (83, 4), (99, 4), (115, 4), (131, 5), (163, 5), (195, 5),
               (227, 5), (258, 0)]

    def code(symbol):
        """A symbol's bits, first to last (RFC 1951, 3.2.6)."""
        if symbol < 144:
            return f"{0x30 + symbol:08b}"
        if symbol < 256:
            return f"{0x190 + symbol - 144:09b}"
        return f"{symbol - 256:07b}" if symbol < 280 else f"{0xC0 + symbol - 280:08b}"

    def run(length):
        """A copy of so many bytes from one byte back."""
        k = max(i for i, (least, _) in enumerate(lengths) if least <= length)
        least, extra = lengths[k]
        return code(257 + k) + (f"{length - least:0{extra}b}"[::-1] if extra else "") + "00000"

    codes, runs = [code(s) for s in range(256)], {n: run(n) for n in range(3, 259)}
    bits = ["110"]  # the last block, with the fixed codes
    for byte, same in groupby(data):
        left = len(list(same)) - 1
        bits.append(codes[byte])
        while left >= 3:
            bits.append(runs[min(left, 258)])
            left -= min(left, 258)
        bits.append(codes[byte] * left)
    bits = "".join(bits) + code(256)
    bits += "0" * (-len(bits) % 8)
    return int(bits[::-1], 2).to_bytes(len(bits) // 8, "little")


def adler(data):
    a, b = 1, 0
    for i in range(0, len(data), 4096):
        for byte in data[i:i + 4096]:
            a += byte
            b += a
        a, b = a % 65521, b % 65521
    return b << 16 | a


def png(rows):
    """A PNG of the rows of greys, 8 bits each, every row stored as its difference from the one above."""
    above, raw = bytes(len(rows[0])), bytearray()
    for row in rows:
        raw += b"\2" + bytes((a - b) & 255 for a, b in zip(row, above))
        above = row
    chunks = [(b"IHDR", pack(">IIBBBBB", len(rows[0]), len(rows), 8, 0, 0, 0, 0)),
              (b"IDAT", b"\x78\x01" + deflate(raw) + pack(">I", adler(raw))), (b"IEND", b"")]
    return b"\x89PNG\r\n\x1a\n" + b"".join(pack(">I", len(d)) + kind + d + pack(">I", crc32(kind + d)) for kind, d in chunks)
