"""Checks the generator (`make check-font`): the font it builds from the spec is what the spec says, and sound.

    python tools/generator/check.py [--spec <file>]

The outlines are read back from the TTF and compared with the spec by the ink rule itself, as font/README.md has it, in code that
shares nothing with the generator's (only the reading of the spec). The comparison with the glyph lab's drawing is not
here.
"""

import argparse
import copy
import json
import os
import subprocess
import sys
from math import ceil, cos, floor, hypot, pi, sin, sqrt
from pathlib import Path

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

from spec import SpecError, read_spec

ROOT = Path(__file__).resolve().parents[2]
TOLERANCE = 0.0015  # cap heights an outline may be off the ink of the spec, rounding to whole units included
CAP, EM = 700, 1000

problems = []


def expect(true, what):
    if not true:
        problems.append(what)


def tell(what):
    print(f"check-font: {what}")


# The ink, by its rule


def skeleton(glyph, weight):
    """What the pen follows, in font units: (ax, ay, bx, by, reach)."""
    out = []
    for kind in ("open", "closed"):
        for line in glyph[kind]:
            points = [(x * CAP, y * CAP) for x, y in line + (line[:1] if kind == "closed" else [])]
            out += [(*a, *b, weight * CAP / 2) for a, b in zip(points, points[1:])]
    return out + [(x * CAP, y * CAP, x * CAP, y * CAP, r * CAP) for x, y, r in glyph["dots"]]


def to_segment(x, y, ax, ay, bx, by):
    dx, dy = bx - ax, by - ay
    n = dx * dx + dy * dy
    t = min(1, max(0, ((x - ax) * dx + (y - ay) * dy) / n)) if n else 0
    return hypot(x - ax - t * dx, y - ay - t * dy)


class Grid:
    """Segments by the squares they pass, for the distance to the nearest of them."""

    SIDE = 20

    def __init__(self, segments, far):
        self.cells = {}
        for s in segments:
            for i in range(floor((min(s[0], s[2]) - far) / self.SIDE), floor((max(s[0], s[2]) + far) / self.SIDE) + 1):
                for j in range(floor((min(s[1], s[3]) - far) / self.SIDE), floor((max(s[1], s[3]) + far) / self.SIDE) + 1):
                    self.cells.setdefault((i, j), []).append(s)

    def distance(self, x, y):
        """To the nearest segment's reach (its middle, where it has none); right up to `far` from the middle, large beyond."""
        near = self.cells.get((floor(x / self.SIDE), floor(y / self.SIDE)), ())
        return min((to_segment(x, y, *s[:4]) - (s[4] if len(s) > 4 else 0) for s in near), default=1e3)


def ink_spans(segments, y):
    """Where the line at height y is inked: [(from, to), ...], apart and in order."""
    spans = []
    for ax, ay, bx, by, r in segments:
        if not min(ay, by) - r < y < max(ay, by) + r:
            continue
        # a segment's ink is its two discs and the band between them
        xs = [x + s * sqrt(r * r - (y - cy) * (y - cy)) for x, cy in ((ax, ay), (bx, by)) if abs(y - cy) < r for s in (-1, 1)]
        dx, dy = bx - ax, by - ay
        length = hypot(dx, dy)
        if length:
            nx, ny = -dy / length * r, dx / length * r
            corners = [(ax + nx, ay + ny), (bx + nx, by + ny), (bx - nx, by - ny), (ax - nx, ay - ny)]
            xs += [px + (y - py) * (qx - px) / (qy - py) for (px, py), (qx, qy) in zip(corners, corners[1:] + corners[:1])
                   if (py - y) * (qy - y) < 0]
        if xs:
            spans.append((min(xs), max(xs)))
    out = []
    for a, b in sorted(spans):
        if out and a <= out[-1][1]:
            out[-1] = out[-1][0], max(b, out[-1][1])
        else:
            out.append((a, b))
    return out


# The outlines, from the font


def contours_of(font, name):
    """A glyph's contours as straight pieces a tenth of a unit from the curves at most: [[(x, y), ...], ...]."""
    pen = DecomposingRecordingPen(font.getGlyphSet())
    font.getGlyphSet()[name].draw(pen)
    out = []
    for step, points in pen.value:
        if step == "moveTo":
            out.append([points[0]])
        elif step == "lineTo":
            out[-1].append(points[0])
        elif step == "qCurveTo":
            offs = list(points[:-1])
            ons = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(offs, offs[1:])] + [points[-1]]
            for q, b in zip(offs, ons):
                a = out[-1][-1]
                count = max(2, ceil(sqrt(hypot(a[0] - 2 * q[0] + b[0], a[1] - 2 * q[1] + b[1]) * 5)))
                for i in range(1, count + 1):
                    t = i / count
                    out[-1].append(tuple((1 - t) ** 2 * a[k] + 2 * t * (1 - t) * q[k] + t * t * b[k] for k in (0, 1)))
    return [c[:-1] if c[0] == c[-1] else c for c in out]


def sides(contour):
    return [(*a, *b) for a, b in zip(contour, contour[1:] + contour[:1])]


def outline_spans(contours, y):
    """Where the line at height y is inside the outlines, by the nonzero rule."""
    crossings = []
    for contour in contours:
        for ax, ay, bx, by in sides(contour):
            if (ay <= y) != (by <= y):
                crossings.append((ax + (y - ay) * (bx - ax) / (by - ay), 1 if by > ay else -1))
    out, winding = [], 0
    for x, way in sorted(crossings):
        if winding == 0:
            out.append([x, x])
        winding += way
        out[-1][1] = x
    return [tuple(s) for s in out]


def without(spans, others):
    """The parts of the spans that the others do not cover."""
    out = []
    for a, b in spans:
        for c, d in others:
            if d <= a or c >= b:
                continue
            if c > a:
                out.append((a, c))
            a = max(a, d)
        if a < b:
            out.append((a, b))
    return out


def crossing(contours):
    """A place where the outlines cross or touch themselves or each other, or None."""
    cells = {}
    pieces = [(k, i, len(c), s) for k, c in enumerate(contours) for i, s in enumerate(sides(c))]
    for p in pieces:
        s = p[3]
        for i in range(floor(min(s[0], s[2]) / 20), floor(max(s[0], s[2]) / 20) + 1):
            for j in range(floor(min(s[1], s[3]) / 20), floor(max(s[1], s[3]) / 20) + 1):
                cells.setdefault((i, j), []).append(p)

    def turn(ax, ay, bx, by, x, y):
        v = (bx - ax) * (y - ay) - (by - ay) * (x - ax)
        return (v > 1e-9) - (v < -1e-9)

    for near in cells.values():
        for m, (k, i, n, s) in enumerate(near):
            for l, j, _, t in near[m + 1:]:
                if k == l and (abs(i - j) <= 1 or abs(i - j) == n - 1):
                    continue
                if (max(s[0], s[2]) < min(t[0], t[2]) or max(t[0], t[2]) < min(s[0], s[2])
                        or max(s[1], s[3]) < min(t[1], t[3]) or max(t[1], t[3]) < min(s[1], s[3])):
                    continue
                if turn(*s, *t[:2]) * turn(*s, *t[2:]) <= 0 and turn(*t, *s[:2]) * turn(*t, *s[2:]) <= 0:
                    return s[:2]
    return None


# The checks


def check_shapes(font, spec):
    weight, limit = spec["pen"]["weight"], TOLERANCE * CAP
    cmap, glyf = font.getBestCmap(), font["glyf"]
    worst, points, shortest = (0, ""), {}, (1e9, "")
    tops, bottoms = [], []
    for glyph in spec["glyphs"]:
        char, name = glyph["char"], cmap.get(ord(glyph["char"]))
        if name is None:
            problems.append(f'"{char}" is not in the font')
            continue
        advance = floor(glyph["advance"] * CAP + 0.5)
        expect(font["hmtx"][name][0] == advance, f'"{char}" advances by {font["hmtx"][name][0]}, not {advance}')
        segments, contours = skeleton(glyph, weight), contours_of(font, name)
        if not segments:
            expect(not contours, f'"{char}" has ink, and none in the spec')
            continue
        if not contours:
            problems.append(f'"{char}" has no ink')
            continue
        points[char] = len(glyf[name].coordinates)
        ink, edge = Grid(segments, max(s[4] for s in segments) + 5), Grid([s for c in contours for s in sides(c)], 5)

        # no point of the outline is off the ink's edge ...
        off = 0
        for contour in contours:
            for ax, ay, bx, by in sides(contour):
                count = ceil(hypot(bx - ax, by - ay) / 2)
                for i in range(count):
                    off = max(off, abs(ink.distance(ax + (bx - ax) * i / count, ay + (by - ay) * i / count)))
        # ... nor of the ink's edge, the points of the segments' own that no other covers, off the outline
        for ax, ay, bx, by, r in segments:
            length = hypot(bx - ax, by - ay)
            ux, uy = ((bx - ax) / length, (by - ay) / length) if length else (1, 0)
            own = [(ax + ux * length * t - uy * r * s, ay + uy * length * t + ux * r * s)
                   for t in [(i + 0.5) / ceil((length + 1e-9) / 2) for i in range(ceil((length + 1e-9) / 2))] for s in (-1, 1)]
            for cx, cy in ((ax, ay), (bx, by)):
                own += [(cx + r * cos(i * pi / 12), cy + r * sin(i * pi / 12)) for i in range(24)]
            for x, y in own:
                if ink.distance(x, y) > -1e-6:
                    off = max(off, edge.distance(x, y))
        # and what one has and the other lacks is nowhere further from the other: no hole or part is lost or made up
        box = glyf[name]
        for k in range(floor(min(box.yMin, min(min(s[1], s[3]) - s[4] for s in segments)) / 3), ceil(box.yMax / 3) + 15):
            y = k * 3 + 0.4142
            inked, drawn = ink_spans(segments, y), outline_spans(contours, y)
            off = max([off, *(ink.distance((a + b) / 2, y) for a, b in without(drawn, inked)),
                       *(edge.distance((a + b) / 2, y) for a, b in without(inked, drawn))])
        expect(off <= limit, f'"{char}" is up to {off / CAP:.4f} of the cap height off the ink of the spec')
        worst = max(worst, (off, char))

        # the outlines themselves
        at = crossing(contours)
        expect(at is None, f'"{char}": the outlines cross at {at}')
        for i, contour in enumerate(contours):
            area = sum(ax * by - bx * ay for ax, ay, bx, by in sides(contour)) / 2
            y = contour[0][1] + 1e-3
            inside = sum((a[1] <= y) != (b[1] <= y) and contour[0][0] > a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])
                         for j, c in enumerate(contours) if j != i for a, b in zip(c, c[1:] + c[:1])) % 2
            expect((area > 0) == bool(inside), f'"{char}": contour {i + 1} is wound the wrong way')
        coordinates, ends, flags = glyf[name].getCoordinates(glyf)
        start = 0
        for end in ends:
            contour = [(*coordinates[i], flags[i] & 1) for i in range(start, end + 1)]
            start = end + 1
            for k in (0, 1):
                on, every = [p[k] for p in contour if p[2]], [p[k] for p in contour]
                expect(min(on) == min(every) and max(on) == max(every), f'"{char}": an extreme has no point on the curve')
            on = [i for i, p in enumerate(contour) if p[2]]
            for i, j in zip(on, on[1:] + on[:1]):
                a, b = contour[i], contour[j]
                shortest = min(shortest, (hypot(a[0] - b[0], a[1] - b[1]), char))
        tops.append((max(max(s[1], s[3]) + s[4] for s in segments), box.yMax, char))
        bottoms.append((min(min(s[1], s[3]) - s[4] for s in segments), box.yMin, char))

    # heights equal in the spec are equal in the font, and are the baseline, the x-height and the cap height where they are
    for what, ends in (("tops", tops), ("bottoms", bottoms)):
        ends.sort()
        for (y, unit, char), (z, other, next_char) in zip(ends, ends[1:]):
            if z - y < 0.003:
                expect(unit == other, f'the {what} of "{char}" and "{next_char}" are level in the spec, and at {unit} and {other} in the font')
    for name, line, ends in (("baseline", 0, bottoms), ("x-height", spec["metrics"]["xHeight"] * CAP, tops), ("cap height", CAP, tops)):
        on = [(unit, char) for y, unit, char in ends if abs(y - line) < 0.003]
        unit = floor(line + 0.502)
        for got, char in on:
            expect(got == unit, f'"{char}" ends at {got}, not on the {name}, {unit}')
        tell(f"{len(on)} characters end exactly on the {name}, {unit}")
    tell(f'{len(points)} outlines are the ink of the spec to {worst[0] / CAP:.5f} of the cap height ("{worst[1]}"; {TOLERANCE} allowed)')
    most = max(points, key=points.get)
    tell(f'{sum(points.values())} points, {points[most]} at most ("{most}"); no on-curve points closer than {shortest[0]:.1f} units ("{shortest[1]}")')


def check_tables(font, spec, version):
    ink = [font["glyf"][n] for n in font.getGlyphOrder() if font["glyf"][n].numberOfContours]
    top, bottom = max(g.yMax for g in ink), min(g.yMin for g in ink)
    hhea, os2, head = font["hhea"], font["OS/2"], font["head"]
    expect(head.unitsPerEm == EM, "the em is not 1000 units")
    expect((hhea.ascent, hhea.descent) == (top, bottom), "hhea's ascent and descent are not the ink's")
    expect((os2.sTypoAscender, os2.sTypoDescender) == (top, bottom), "OS/2's typo metrics are not the ink's")
    expect((os2.usWinAscent, os2.usWinDescent) == (top, -bottom), "OS/2's win metrics are not the ink's")
    expect(hhea.lineGap == os2.sTypoLineGap, "the line gaps differ")
    expect(os2.fsType == 0, "the font is not installable")
    expect((os2.usWeightClass, os2.fsSelection & 0x61) == (400, 0x40), "the font is not a Regular")
    expect((os2.sCapHeight, os2.sxHeight) == (CAP, floor(spec["metrics"]["xHeight"] * CAP + 0.502)), "OS/2's heights are not the spec's")
    expect({ord(g["char"]) for g in spec["glyphs"]} == set(font.getBestCmap()), "the font maps other characters than the spec's")
    expect(font.getGlyphOrder()[0] == ".notdef" and font["glyf"][".notdef"].numberOfContours == 2, "there is no .notdef box")
    extra = {"GSUB", "GPOS", "GDEF", "kern", "fpgm", "prep", "cvt "} & set(font.keys())
    expect(not extra, f"the font has {', '.join(sorted(extra))}")
    figures = {g["advance"] for g in spec["glyphs"] if g["char"] in "0123456789"}
    widths = {font["hmtx"][font.getBestCmap()[ord(c)]][0] for c in "0123456789" if ord(c) in font.getBestCmap()}
    expect(len(figures) == len(widths) == 1, f"the figures have the widths {sorted(widths)}")
    names = {i: font["name"].getDebugName(i) for i in (0, 1, 2, 4, 5, 6, 13, 14)}
    expect([names[i] for i in (1, 2, 4, 5, 6)] == ["Sauuna", "Regular", "Sauuna Regular", f"Version {version}", "Sauuna-Regular"],
           f"the names are {names}")
    # the copyright and the reserved name as the licence itself has them
    line = " ".join((ROOT / "OFL.txt").read_text(encoding="utf-8").split("\n\n")[0].split())
    expect(names[0] == line, f'the font\'s copyright is "{names[0]}", OFL.txt\'s "{line}"')
    expect("SIL Open Font License, Version 1.1" in names[13] and names[14] == "https://openfontlicense.org", "the licence fields are wrong")
    tell(f"the metrics are the ink's: {top} up, {-bottom} down, a line gap of {hhea.lineGap}; the figures advance by {widths}")


def check_refusals(spec):
    """Broken copies of the spec, each of which the generator must refuse."""
    def broken(change):
        other = copy.deepcopy(spec)
        change(other)
        return json.dumps(other)

    first = next(i for i, g in enumerate(spec["glyphs"]) if g["open"])
    cases = {
        "another format": broken(lambda s: s.update(format=2)),
        "no format": broken(lambda s: s.pop("format")),
        "an unknown key": broken(lambda s: s.update(kerning=[])),
        "an unknown key in the pen": broken(lambda s: s["pen"].update(taper=0.1)),
        "an unknown key in the metrics": broken(lambda s: s["metrics"].update(lineGap=0)),
        "an unknown key in a glyph": broken(lambda s: s["glyphs"][first].update(waves=[])),
        "a flat pen": broken(lambda s: s["pen"].update(cap="butt")),
        "a mitred pen": broken(lambda s: s["pen"].update(join="miter")),
        "a pen without a weight": broken(lambda s: s["pen"].update(weight=0)),
        "metrics out of order": broken(lambda s: s["metrics"].update(xHeight=1.1)),
        "a glyph without dots": broken(lambda s: s["glyphs"][first].pop("dots")),
        "a glyph twice": broken(lambda s: s["glyphs"].append(s["glyphs"][first])),
        "a wrong code": broken(lambda s: s["glyphs"][first].update(code="U+0000")),
        "a point that is not one": broken(lambda s: s["glyphs"][first]["open"][0].append([0, None])),
        "a stroke of one point": broken(lambda s: s["glyphs"][first]["open"].append([[0, 0]])),
        "a key twice": '{"format": 1, ' + json.dumps(spec)[1:],
        "half a file": json.dumps(spec)[:500],
    }
    for what, text in cases.items():
        try:
            read_spec(text)
            problems.append(f"the generator takes a spec with {what}")
        except SpecError:
            pass
    tell(f"{len(cases)} broken specs are refused")


def check_sanitizer(paths):
    try:
        import ots
    except ImportError:
        return tell("ots-sanitize is not to be had here: not run")
    for path in paths:
        run = ots.sanitize(str(path), str(path) + ".ots", capture_output=True, text=True)
        expect(run.returncode == 0, f"ots-sanitize refuses {path.name}: {(run.stderr or run.stdout).strip()}")
        expect(not run.stderr.strip(), f"ots-sanitize on {path.name}: {run.stderr.strip()}")
    tell("ots-sanitize takes both files")


def main():
    parser = argparse.ArgumentParser(description="Checks the font the generator builds.")
    parser.add_argument("--spec", type=Path, default=ROOT / "font" / "sauuna.json")
    args = parser.parse_args()
    spec = read_spec(args.spec.read_text(encoding="utf-8"))
    out = ROOT / "build" / "check-font"

    # built twice, apart, with Python's hashes in another order
    builds = [subprocess.Popen([sys.executable, str(Path(__file__).with_name("build.py")), "--spec", str(args.spec), "--out", str(out / n)],
                               env={**os.environ, "PYTHONHASHSEED": n}, stdout=subprocess.DEVNULL) for n in ("1", "2")]
    if any([b.wait() for b in builds]):
        sys.exit("check-font: FAIL the generator stopped")
    files = [[out / n / f"Sauuna-Regular.{suffix}" for suffix in ("ttf", "woff2")] for n in ("1", "2")]
    same = all(a.read_bytes() == b.read_bytes() for a, b in zip(*files))
    expect(same, "building twice gives different bytes")
    if same:
        tell("building twice gives the same bytes")

    font, web = TTFont(files[0][0]), TTFont(files[0][1])
    for table in font.keys():
        font[table]  # every table decompiles
    names = font.getGlyphOrder()
    expect(names == web.getGlyphOrder() and all(font["glyf"][n] == web["glyf"][n] for n in names) and font["hmtx"].metrics == web["hmtx"].metrics,
           "the WOFF2 is not the TTF's font")
    check_shapes(font, spec)
    check_tables(font, spec, (ROOT / "VERSION").read_text(encoding="utf-8").strip())
    check_refusals(spec)
    check_sanitizer(files[0])
    if problems:
        for problem in problems:
            print(f"check-font: FAIL {problem}", file=sys.stderr)
        sys.exit(1)
    tell("OK")


if __name__ == "__main__":
    main()
