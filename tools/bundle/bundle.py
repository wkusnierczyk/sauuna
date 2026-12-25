"""Packs the release's bundle, build/Sauuna-<version>.zip, as design.md section 12.2 lists it.

    python tools/bundle/bundle.py            `make bundle`: from build/Sauuna-Regular.ttf and .woff2, just built, and the
                                             repository's texts, with the specimen drawn from that TTF
    python tools/bundle/bundle.py --check    `make check-bundle`: the zip there is what a reader is told it is

The same sources give the same bytes on macOS and Linux: the files are stored in the zip as they are (the large ones are packed
already), and carry the font's own date, not the build's.
"""

import argparse
import hashlib
import io
import re
import sys
import zlib
from datetime import datetime, timedelta
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tools" / "generator"))

from characters import CHARACTERS  # noqa: E402
from specimen import draw, png  # noqa: E402

BUILD = ROOT / "build"
VERSION = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
FOLDER = f"Sauuna-{VERSION}"
ZIP = BUILD / f"{FOLDER}.zip"
FONTS = {"fonts/ttf/Sauuna-Regular.ttf": "Sauuna-Regular.ttf", "fonts/webfonts/Sauuna-Regular.woff2": "Sauuna-Regular.woff2"}
TEXTS = {"OFL.txt": "OFL.txt", "FONTLOG.txt": "FONTLOG.txt", "README.txt": "bundle/README.txt"}
SPECIMEN = "specimen.png"
# OFL.txt from the paragraph after the copyright on, as https://openfontlicense.org/documents/OFL.txt has it (its line ends as \n)
LICENCE = "fb755fa3280d1d215a20df2e64fe6a0f75f8208439b11671978214aae60d2997"


def pack():
    """The zip's bytes."""
    ttf = BUILD / FONTS["fonts/ttf/Sauuna-Regular.ttf"]
    font = TTFont(ttf)
    if not font["name"].getDebugName(5).endswith(f"; {VERSION}"):
        raise ValueError(f'the font calls itself "{font["name"].getDebugName(5)}", VERSION is {VERSION}: run `make font`')
    date = datetime(1904, 1, 1) + timedelta(seconds=font["head"].modified)
    files = {**{path: (BUILD / name).read_bytes() for path, name in FONTS.items()},
             **{path: (ROOT / name).read_bytes() for path, name in TEXTS.items()},
             SPECIMEN: png(draw(ttf, CHARACTERS, VERSION))}
    out = io.BytesIO()
    with ZipFile(out, "w", ZIP_STORED) as bundle:
        for path, data in files.items():
            info = ZipInfo(f"{FOLDER}/{path}", date.timetuple()[:6])
            info.create_system, info.external_attr = 3, 0o100644 << 16  # a file anyone may read, on Unix
            bundle.writestr(info, data)
    return out.getvalue()


def listed(text):
    """The characters a text's list names, one kind or a few to a line: "A to Z, a to z", "space : ·", with a note in parentheses at the end."""
    out = set()
    for line in text.splitlines():
        line = re.sub(r" \((the|U\+)[^()]*\)$", "", re.sub(r"^(- |  )", "", line))
        line = re.sub(r"\b(\w) to (\w)\b", lambda m: " ".join(map(chr, range(ord(m[1]), ord(m[2]) + 1))), line)
        out |= {" " if word == "space" else word.rstrip(",") or "," for word in line.split()}
    return out


def problems_of(data):
    """What is wrong with the zip, in words."""
    problems = []

    def expect(true, what):
        if not true:
            problems.append(what)

    expect(data == pack(), "packing again gives other bytes")
    with ZipFile(io.BytesIO(data)) as bundle:
        expect(bundle.testzip() is None, "a file in it is damaged")
        files = {name: bundle.read(name) for name in bundle.namelist()}
    expect(all(name.startswith(f"{FOLDER}/") for name in files), f"not everything is in the folder {FOLDER}")
    files = {name.split("/", 1)[1]: content for name, content in files.items()}
    expect(sorted(files) == sorted([*FONTS, *TEXTS, SPECIMEN]), f"it holds {', '.join(files)}")
    for path, name in FONTS.items():
        # the font that `make check-font` has read through, which built it anew
        expect(files.get(path) == (BUILD / "check-font" / "1" / name).read_bytes(), f"{path} is not the font that check-font checked")

    # what the README tells is there, and what the texts say the font has
    readme, log = (files[name].decode("utf-8") for name in ("README.txt", "FONTLOG.txt"))
    folder = re.search(r"\nIn this folder\n\n(.*?)\n\n\n", readme, re.S)
    told = re.findall(r"^  (\S+)  ", folder[1], re.M) if folder else []
    expect(sorted(told) == sorted(files), f"README.txt lists {', '.join(told)}")
    for name, text, before in (("README.txt", readme, "\nThe character set\n\n"),
                               ("FONTLOG.txt", log, "\nThis release supports the following characters:\n")):
        told = listed(text.partition(before)[2].split("\n\n")[0])
        for what, wrong in (("lacks", set(CHARACTERS) - told), ("has the unknown", told - set(CHARACTERS))):
            expect(not wrong, f"{name}'s character set {what} {' '.join('(the space)' if c == ' ' else c for c in sorted(wrong))}")
    licence = files["OFL.txt"].partition(b"\n\n")[2]
    expect(hashlib.sha256(licence).hexdigest() == LICENCE, "OFL.txt is not the published licence below its copyright line")

    # the PNG, read by zlib, which had no part in packing it
    picture, at, packed = files[SPECIMEN], 8, b""
    while at < len(picture):
        size, kind = int.from_bytes(picture[at:at + 4], "big"), picture[at + 4:at + 8]
        packed += picture[at + 8:at + 8 + size] if kind == b"IDAT" else b""
        at += size + 12
    rows, above, raw = [], bytes(int.from_bytes(picture[16:20], "big")), zlib.decompress(packed)
    for start in range(0, len(raw), len(above) + 1):
        above = bytes((a + b) & 255 for a, b in zip(raw[start + 1:start + 1 + len(above)], above))
        rows.append(above)
    expect(rows == [bytes(row) for row in draw(io.BytesIO(files["fonts/ttf/Sauuna-Regular.ttf"]), CHARACTERS, VERSION)],
           "specimen.png is not the picture drawn")
    return problems


def main():
    parser = argparse.ArgumentParser(description="Packs the release's bundle.")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        if args.check:
            data = ZIP.read_bytes()
            problems = problems_of(data)
        else:
            data, problems = pack(), []
            ZIP.write_bytes(data)
    except (OSError, ValueError) as error:
        sys.exit(f"bundle: FAIL {error}")
    if problems:
        sys.exit("\n".join(f"bundle: FAIL {ZIP.name}: {problem}" for problem in problems))
    if args.check:
        print(f"bundle: {ZIP.name} holds what design.md 12.2 lists, the checked fonts, texts true to them, and packs the same again")
        print("bundle: OK")
        return
    print(f"bundle: wrote {ZIP} ({len(data)} bytes)")
    for info in ZipFile(io.BytesIO(data)).infolist():
        print(f"bundle: {info.file_size:>8}  {info.filename}")


if __name__ == "__main__":
    main()
