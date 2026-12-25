"""Checks the generator (`make check-font`): the font it builds from the spec is what the spec says, and sound.

    python tools/generator/check.py [--spec <file>]

The outlines are read back from the TTF and compared with the spec by the ink rule itself, as font/README.md has it. The code that
compares shares nothing with the generator's, the reading of the spec included; the generator is only asked, at the end, to draw
a few hard glyphs and to refuse what it must. That the spec is what the glyph lab draws is `make check-spec`'s to say.

A glyph that is not the ink of the spec, or not as smooth, is drawn into build/differences/font/, both laid over each other; a character the font
lacks, beside an empty box.
"""

import argparse
import copy
import json
import os
import re
import shutil
import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from math import ceil, cos, floor, hypot, pi, sin, sqrt
from pathlib import Path

from fontTools.ttLib import TTFont

from characters import ALSO, CHARACTERS
from font import build, outlines
from ink import SMALLEST, THINNEST, InkError
from smoothness import roughness
from spec import SpecError, read_spec

ROOT = Path(__file__).resolve().parents[2]
TOLERANCE = 0.0007  # cap heights an outline may be off the ink of the spec, rounding to whole units included
SEEN = 0.5  # units: a part or a hole counts if it has a point further than this from its edge
CAP, EM = 1400, 2000
DIFFERENCES = ROOT / "build" / "differences" / "font"
LINE = 2400  # units from one baseline to the next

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


def rows_of(pieces, low, high):
    """The pieces, each (from height, to height, piece), by the rows they may reach."""
    rows = {}
    for bottom, top, piece in pieces:
        for k in range(max(low, floor(bottom)), min(high, floor(top)) + 1):
            rows.setdefault(k, []).append(piece)
    return rows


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
    """A glyph's contours as the font has them: [[(x, y, on the curve or not), ...], ...]."""
    if not font["glyf"][name].numberOfContours:
        return []
    points, ends, flags = font["glyf"][name].getCoordinates(font["glyf"])
    return [[(*points[i], bool(flags[i] & 1)) for i in range(start, end + 1)] for start, end in zip([0] + [e + 1 for e in ends], ends)]


def flat(contour):
    """A contour as straight pieces a tenth of a unit from the curves at most: [(x, y), ...]."""
    full = []
    for (ax, ay, a), (bx, by, b) in zip(contour, contour[1:] + contour[:1]):
        full.append((ax, ay, a))
        if not a and not b:
            full.append(((ax + bx) / 2, (ay + by) / 2, True))
    first = next(i for i, p in enumerate(full) if p[2])
    full = full[first:] + full[:first + 1]
    out = [full[0][:2]]
    for (qx, qy, q), (bx, by, b) in zip(full[1:], full[2:] + full[-1:]):
        if q:
            if out[-1] != (qx, qy):
                out.append((qx, qy))
            continue
        ax, ay = out[-1]
        count = max(2, ceil(sqrt(hypot(ax - 2 * qx + bx, ay - 2 * qy + by) * 5)))
        for i in range(1, count + 1):
            t = i / count
            out.append(((1 - t) ** 2 * ax + 2 * t * (1 - t) * qx + t * t * bx, (1 - t) ** 2 * ay + 2 * t * (1 - t) * qy + t * t * by))
    return out[:-1] if out[0] == out[-1] else out


def sides(contour):
    return [(*a, *b) for a, b in zip(contour, contour[1:] + contour[:1])]


def outline_spans(pieces, y):
    """Where the line at height y is inside the outlines, by the nonzero rule."""
    crossings = []
    for ax, ay, bx, by in pieces:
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


def along(a, b):
    """Places from a to b, a unit apart at most, never the ends."""
    count = ceil(b - a)
    return [a + (b - a) * (i + 0.5) / count for i in range(count)]


def count_parts(rows, distance, left, right):
    """How many separate parts the rows of spans show, and how many holes: pieces that hang together from row to row, with a
    point further than SEEN from the edge, by `distance`."""
    def pieces(rows):
        """The pieces, each a list of (y, from, to)."""
        owner, members, before = {}, {}, []
        for k, (y, spans) in enumerate(rows):
            here = []
            for a, b in spans:
                key = k, a
                touching = {owner[o] for o, c, d in before if c < b and d > a}
                home = min(touching, default=key)
                members.setdefault(home, []).append((y, a, b))
                owner[key] = home
                for other in touching - {home}:
                    members[home] += members.pop(other)
                    for o in [o for o, h in owner.items() if h == other]:
                        owner[o] = home
                here.append((key, a, b))
            before = here
        return members.values()

    def seen(piece):
        return any(abs(distance(x, y)) > SEEN for y, a, b in piece for x in along(a, b))

    gaps = [(y, without([(left, right)], spans)) for y, spans in rows]
    return (sum(seen(piece) for piece in pieces(rows)),
            sum(seen(piece) for piece in pieces(gaps) if not any(a == left for _, a, _ in piece)))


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


def check_outline(glyph, weight, contours):
    """What is wrong with a glyph's contours as the ink of the spec, in words; and how far they are off it at most."""
    problems, limit = [], TOLERANCE * CAP
    segments, lines = skeleton(glyph, weight), [flat(c) for c in contours]
    if not segments or not contours:
        return (["has ink in the spec or in the font, and none in the other"] if segments or contours else []), 0
    outline = [s for c in lines for s in sides(c)]
    ink, edge = Grid(segments, max(s[4] for s in segments) + 5), Grid(outline, 5)

    # no point of the outline is off the ink's edge ...
    off = 0
    for ax, ay, bx, by in outline:
        count = ceil(hypot(bx - ax, by - ay) / 2)
        for i in range(count):
            off = max(off, abs(ink.distance(ax + (bx - ax) * i / count, ay + (by - ay) * i / count)))
    # ... nor of the ink's edge, the points of the segments' own with nothing beyond them for a unit, off the outline
    own = []
    ends = {}
    for ax, ay, bx, by, r in segments:
        length = hypot(bx - ax, by - ay)
        ux, uy = ((bx - ax) / length, (by - ay) / length) if length else (0, 0)
        if length:
            count = ceil(length / 2)
            own += [(ax + ux * length * t - uy * r * s, ay + uy * length * t + ux * r * s, -uy * s, ux * s)
                    for t in [(i + 0.5) / count for i in range(count)] for s in (-1, 1)]
        ends.setdefault((ax, ay, r), []).append((ux, uy))
        ends.setdefault((bx, by, r), []).append((-ux, -uy))
    for (x, y, r), ways in ends.items():
        if len(ways) == 2 and ways[0][0] * ways[1][0] + ways[0][1] * ways[1][1] < -0.98:
            # within a curve: only the outer side of the slight turn is bare
            mx, my = ways[0][0] + ways[1][0], ways[0][1] + ways[1][1]
            size = hypot(mx, my)
            own += [(x - r * mx / size, y - r * my / size, -mx / size, -my / size)] if size > 1e-9 else []
        else:
            count = ceil(pi * r)
            own += [(x + r * nx, y + r * ny, nx, ny) for nx, ny in ((cos(2 * pi * i / count), sin(2 * pi * i / count)) for i in range(count))]
    for x, y, nx, ny in own:
        if ink.distance(x, y) > -1e-6 and ink.distance(x + nx, y + ny) > 0:
            off = max(off, edge.distance(x, y))

    # and what one has and the other lacks is nowhere further from the other, on rows a unit apart, all along them
    low = floor(min(min(s[1], s[3]) - (s[4] if len(s) > 4 else 0) for s in segments + outline)) - 1
    high = ceil(max(max(s[1], s[3]) + (s[4] if len(s) > 4 else 0) for s in segments + outline)) + 1
    left = min(min(s[0], s[2]) - (s[4] if len(s) > 4 else 0) for s in segments + outline) - 2
    right = max(max(s[0], s[2]) + (s[4] if len(s) > 4 else 0) for s in segments + outline) + 2
    ink_rows = rows_of([(min(s[1], s[3]) - s[4], max(s[1], s[3]) + s[4], s) for s in segments], low, high)
    edge_rows = rows_of([(min(s[1], s[3]), max(s[1], s[3]), s) for s in outline], low, high)

    def rows(count):
        """The spans of ink and of outline on each row, `count` rows to a unit."""
        ys = [low + (i + 0.4142) / count for i in range((high - low + 1) * count)]
        return ([(y, ink_spans(ink_rows.get(floor(y), ()), y)) for y in ys],
                [(y, outline_spans(edge_rows.get(floor(y), ()), y)) for y in ys])

    inked, drawn = rows(1)
    for (y, a), (_, b) in zip(inked, drawn):
        off = max([off, *(ink.distance(x, y) for s in without(b, a) for x in along(*s)),
                   *(edge.distance(x, y) for s in without(a, b) for x in along(*s))])
    if off > limit:
        problems.append(f"is {f'up to {off / CAP:.4f} of the cap height' if off < 5 else 'far'} off the ink of the spec")
    areas = [sum(ax * by - bx * ay for ax, ay, bx, by in sides(c)) for c in lines]
    for count in (1, 8):  # a passage narrower than a row looks closed: look closer before saying so
        inked, drawn = rows(count)
        want, have = count_parts(inked, ink.distance, left, right), count_parts(drawn, edge.distance, left, right)
        if want == have == (sum(a < 0 for a in areas), sum(a > 0 for a in areas)):
            break
    else:
        problems.append(f"has {want[0]} parts and {want[1]} holes in the spec, {have[0]} and {have[1]} in the font, "
                        f"in {sum(a < 0 for a in areas)} outer and {sum(a > 0 for a in areas)} inner contours")

    # the contours themselves
    at = crossing(lines)
    if at:
        problems.append(f"has outlines that cross at {at}")
    for i, line in enumerate(lines):
        x, y = line[0][0], line[0][1] + 1e-3
        inside = sum((a[1] <= y) != (b[1] <= y) and x > a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1])
                     for j, c in enumerate(lines) if j != i for a, b in zip(c, c[1:] + c[:1])) % 2
        if (areas[i] > 0) != bool(inside):
            problems.append(f"has contour {i + 1} wound the wrong way")
    for contour in contours:
        for k in (0, 1):
            # on the curve is also what TrueType puts there, halfway between two points off it
            on = [p[k] for p in contour if p[2]] + [(p[k] + q[k]) / 2 for p, q in zip(contour, contour[1:] + contour[:1]) if not p[2] and not q[2]]
            every = [p[k] for p in contour]
            if min(on) != min(every) or max(on) != max(every):
                problems.append("has an extreme with no point on the curve")
    return problems, off


def picture(glyph, weight, contours):
    """The spec's ink in blue and the font's outline in red, both half transparent, so purple where they agree: an SVG, in font units.
    Of a character the font does not map (contours None), the spec's ink beside an empty box."""
    lacking, contours = contours is None, contours or []
    def number(value):
        return f"{value:.6g}"

    def places(points):
        return " ".join(f"{number(x * CAP)},{number(-y * CAP)}" for x, y in points)

    ink = [f'<polyline points="{places(line)}"/>' for line in glyph["open"]]
    ink += [f'<polygon points="{places(line)}"/>' for line in glyph["closed"]]
    ink += [f'<circle cx="{number(x * CAP)}" cy="{number(-y * CAP)}" r="{number(r * CAP)}" fill="#00f" stroke="none"/>' for x, y, r in glyph["dots"]]
    outline = " ".join("M" + "L".join(f"{number(x)},{number(-y)}" for x, y in flat(contour)) + "Z" for contour in contours)
    segments = skeleton(glyph, weight)
    xs = [0, glyph["advance"] * CAP] + [x for c in contours for x, _, _ in c] + [x + s * r for ax, _, bx, _, r in segments for x in (ax, bx) for s in (-1, 1)]
    ys = [0, CAP] + [y for c in contours for _, y, _ in c] + [y + s * r for _, ay, _, by, r in segments for y in (ay, by) for s in (-1, 1)]
    room = EM / 25
    left, top, width, height = min(xs) - room, -max(ys) - room, max(xs) - min(xs) + 2 * room, max(ys) - min(ys) + 2 * room
    said, box = "blue, the ink of the spec; red, the font; purple, both", ""
    if lacking:
        said, side = "blue, the ink of the spec; the empty box, the font, which lacks the character", max(xs) - min(xs)
        box = f'\n<rect x="{number(left + width)}" y="{number(top + room)}" width="{number(side)}" height="{number(height - 2 * room)}" fill="none" stroke="#f00" stroke-width="{number(room / 10)}"/>'
        width += side + room
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="{number(left)} {number(top)} {number(width)} {number(height)}" height="900">
<title>U+{ord(glyph["char"]):04X}: {said}</title>
<rect x="{number(left)}" y="{number(top)}" width="100%" height="100%" fill="#fff"/>
<g opacity="0.5" fill="none" stroke="#00f" stroke-width="{number(weight * CAP)}" stroke-linecap="round" stroke-linejoin="round">
{chr(10).join(ink)}
</g>
<path opacity="0.5" fill="#f00" d="{outline}"/>{box}
</svg>
'''


def check_shapes(font, spec, workers):
    weight, cmap, glyf = spec["pen"]["weight"], font.getBestCmap(), font["glyf"]
    points, shortest, tops, bottoms, jobs, looks, drawn = {}, (1e9, ""), [], [], {}, {}, {}
    for glyph in spec["glyphs"]:
        char, name = glyph["char"], cmap.get(ord(glyph["char"]))
        if name is None:
            problems.append(f'"{char}" is not in the font')
            drawn[char] = None
            continue
        advance = floor(glyph["advance"] * CAP + 0.5)
        expect(font["hmtx"][name][0] == advance, f'"{char}" advances by {font["hmtx"][name][0]}, not {advance}')
        contours = drawn[char] = contours_of(font, name)
        jobs[char] = workers.submit(check_outline, glyph, weight, contours)
        segments = skeleton(glyph, weight)
        if not segments or not contours:
            continue
        looks[char] = workers.submit(roughness, glyph, weight, contours, CAP)
        points[char] = sum(map(len, contours))
        for contour in contours:
            on = [p for p in contour if p[2]]
            shortest = min([shortest, *((hypot(a[0] - b[0], a[1] - b[1]), char) for a, b in zip(on, on[1:] + on[:1]))])
        tops.append((max(max(s[1], s[3]) + s[4] for s in segments), glyf[name].yMax, char))
        bottoms.append((min(min(s[1], s[3]) - s[4] for s in segments), glyf[name].yMin, char))
    found = {char: job.result() for char, job in jobs.items()}
    problems.extend(f'"{char}" {what}' for char, (wrong, _) in found.items() for what in wrong)
    rough = {char: job.result() for char, job in looks.items()}
    problems.extend(f'"{char}" {what}' for char, (wrong, *_) in rough.items() for what in wrong)
    side, bend = [max(rough, key=lambda char: rough[char][k]) for k in (2, 1)]
    tell(f'the outlines run as the ink does, to {rough[side][2]:.1f} degrees along its sides ("{side}") and {rough[bend][1]:.1f} in its bends ("{bend}"), '
         "with no kink and no wave of their own, and are alike where it is")
    for glyph in spec["glyphs"]:
        contours = drawn[glyph["char"]]
        if contours is None or found[glyph["char"]][0] or rough.get(glyph["char"], [()])[0]:
            DIFFERENCES.mkdir(parents=True, exist_ok=True)
            (DIFFERENCES / f'U+{ord(glyph["char"]):04X}.svg').write_text(picture(glyph, weight, contours), encoding="utf-8")

    # heights equal in the spec are equal in the font, and are the baseline, the x-height and the cap height where they are
    for what, ends in (("tops", tops), ("bottoms", bottoms)):
        ends.sort()
        for (y, unit, char), (z, other, next_char) in zip(ends, ends[1:]):
            if z - y < 0.006:
                expect(unit == other, f'the {what} of "{char}" and "{next_char}" are level in the spec, and at {unit} and {other} in the font')
    for name, line, ends in (("baseline", 0, bottoms), ("x-height", spec["metrics"]["xHeight"] * CAP, tops), ("cap height", CAP, tops)):
        on = [(unit, char) for y, unit, char in ends if abs(y - line) < 0.006]
        unit = floor(line + 0.504)
        for got, char in on:
            expect(got == unit, f'"{char}" ends at {got}, not on the {name}, {unit}')
        tell(f"{len(on)} characters end exactly on the {name}, {unit}")
    worst = max(found, key=lambda char: found[char][1])
    tell(f'{len(points)} outlines are the ink of the spec to {found[worst][1] / CAP:.5f} of the cap height ("{worst}"; {TOLERANCE} allowed), '
         "with its parts and its holes")
    most = max(points, key=points.get)
    tell(f'{sum(points.values())} points, {points[most]} at most ("{most}"); no on-curve points closer than {shortest[0]:.1f} units ("{shortest[1]}")')


def check_tables(font, spec, version):
    ink = [font["glyf"][n] for n in font.getGlyphOrder() if font["glyf"][n].numberOfContours]
    top, bottom = max(g.yMax for g in ink), min(g.yMin for g in ink)
    hhea, os2, head = font["hhea"], font["OS/2"], font["head"]
    expect(head.unitsPerEm == EM, f"the em is not {EM} units")
    expect((hhea.ascent, hhea.descent) == (top, bottom), "hhea's ascent and descent are not the ink's")
    expect((os2.sTypoAscender, os2.sTypoDescender) == (top, bottom), "OS/2's typo metrics are not the ink's")
    expect((os2.usWinAscent, os2.usWinDescent) == (top, -bottom), "OS/2's win metrics are not the ink's")
    expect(hhea.lineGap == os2.sTypoLineGap, "the line gaps differ")
    expect(top - bottom + hhea.lineGap == LINE, f"a line is {top - bottom + hhea.lineGap} units, not {LINE}")
    expect(os2.fsSelection & 0x80, "OS/2 does not say that its typo metrics are the line's")
    for name in font.getGlyphOrder():
        # a glyph is drawn from its bearing, wherever its points are: another one shifts it
        left = getattr(font["glyf"][name], "xMin", 0) if font["glyf"][name].numberOfContours else 0
        expect(font["hmtx"][name][1] == left, f'the glyph "{name}" has the side bearing {font["hmtx"][name][1]}, its ink begins at {left}')
    box, space = font["glyf"][".notdef"], font["hmtx"][".notdef"]
    expect(space[0] == 840 and space[0] - box.xMax == box.xMin == 70 and (box.yMin, box.yMax) == (0, CAP),
           ".notdef is not a box as tall as the capitals, in the middle of 840 units")
    expect(os2.fsType == 0, "the font is not installable")
    expect((os2.usWeightClass, os2.fsSelection & 0x61) == (400, 0x40), "the font is not a Regular")
    expect((os2.sCapHeight, os2.sxHeight) == (CAP, floor(spec["metrics"]["xHeight"] * CAP + 0.504)), "OS/2's heights are not the spec's")
    wanted = set(map(ord, CHARACTERS)) | set(map(ord, ALSO))
    for table in font["cmap"].tables:
        expect(set(table.cmap) == wanted, "the font maps other characters than design.md 12.1's: "
               + " ".join(f"U+{c:04X}" for c in sorted(set(table.cmap) ^ wanted)))
        for char, like in ALSO.items():
            expect(table.cmap.get(ord(char)) == table.cmap.get(ord(like)), f'U+{ord(char):04X} is not drawn as "{like}"')
    expect("".join(g["char"] for g in spec["glyphs"]) == CHARACTERS, "the spec's characters are not design.md 12.1's, in its order")
    expect(font.getGlyphOrder()[0] == ".notdef" and font["glyf"][".notdef"].numberOfContours == 2, "there is no .notdef box")
    extra = {"GSUB", "GPOS", "GDEF", "kern", "fpgm", "cvt "} & set(font.keys())
    expect(not extra, f"the font has {', '.join(sorted(extra))}")
    prep = font["prep"].program.getBytecode().hex() if "prep" in font else "none"
    expect(prep == "b801ff85b0048d" and font["maxp"].maxStackElements == 1, f"the program is not the dropout control alone: {prep}")
    expect(not any(font["glyf"][n].program.getBytecode() for n in font.getGlyphOrder() if font["glyf"][n].numberOfContours), "a glyph has hints")
    figures = {g["advance"] for g in spec["glyphs"] if g["char"] in "0123456789"}
    widths = {font["hmtx"][font.getBestCmap()[ord(c)]][0] for c in "0123456789" if ord(c) in font.getBestCmap()}
    expect(len(figures) == len(widths) == 1, f"the figures have the widths {sorted(widths)}")
    names = {i: font["name"].getDebugName(i) for i in (0, 1, 2, 4, 5, 6, 13, 14)}
    expect([names[i] for i in (1, 2, 4, 6)] == ["Sauuna", "Regular", "Sauuna Regular", "Sauuna-Regular"], f"the names are {names}")
    said = re.fullmatch(r"Version (\d+\.\d{4}); (.*)", names[5] or "")
    expect(said and said[2] == version and abs(float(said[1]) - head.fontRevision) < 1e-4 / 2,
           f'the font calls itself "{names[5]}", its head {head.fontRevision:.4f}, VERSION {version}')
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


def check_hard_glyphs(spec):
    """Glyphs no spec has had yet: each is drawn right, or refused by name; and the comparison sees what a font lacks."""
    before = len(problems)

    def glyph(strokes=(), dots=()):
        return {"char": "A", "code": "U+0041", "advance": 1, "open": list(strokes), "closed": [], "dots": list(dots)}

    def draw(shape):
        return outlines({"pen": {**spec["pen"], "weight": 0.1}, "metrics": spec["metrics"], "glyphs": [shape]})["A"]

    around = glyph(dots=[[0.601977, 0.513303, 0.101143], [0.437385, 0.581479, 0.101143], [0.460638, 0.404850, 0.101143]])
    cases = {
        "three dots around a small hole": (around, 1, 1),
        "two strokes that share a side": (glyph([[[0.1, 0.2], [0.4, 0.2]], [[0.1, 0.3], [0.4, 0.3]]]), 1, 0),
        "a ring and a stroke that share a side": ({**glyph([[[0.35, 0.3], [0.65, 0.3]]]), "closed": [[[0.2, 0.2], [0.2, 0.8], [0.8, 0.8], [0.8, 0.2]]]}, 1, 1),
        "a stroke over itself": (glyph([[[0.1, 0.2], [0.4, 0.2], [0.2, 0.2]]]), 1, 0),
        "the smallest dot": (glyph(dots=[[0.5, 0.5, SMALLEST]]), 1, 0),
    }
    for what, (shape, parts, holes) in cases.items():
        try:
            contours = draw(shape)
        except InkError as error:
            problems.append(f"{what}: {error}")
            continue
        for wrong in check_outline(shape, 0.1, contours)[0] + roughness(shape, 0.1, contours, CAP)[0]:
            problems.append(f"{what}: the glyph {wrong}")
        expect(len(contours) == parts + holes, f"{what}: {len(contours)} contours, not {parts + holes}")
    # the comparison finds the lost hole by itself
    wrong = check_outline(around, 0.1, [c for c in draw(around) if sum(x * q - p * y for (x, y), (p, q) in zip(flat(c), flat(c)[1:] + flat(c)[:1])) < 0])[0]
    expect(any("holes" in w for w in wrong) and any("off the ink" in w for w in wrong), f"a lost hole is not seen: {wrong}")

    def refused(what, wants, make):
        try:
            make()
            problems.append(f"the generator draws {what}")
        except ValueError as error:
            expect(wants in str(error), f'{what}: the generator says "{error}"')

    refused("two dots that touch in a point", 'the glyph "A" has', lambda: draw(glyph(dots=[[0.3, 0.5, 0.1], [0.5, 0.5, 0.1]])))
    refused("a dot too small", 'the glyph "A" has a dot', lambda: draw(glyph(dots=[[0.5, 0.5, SMALLEST * 0.99]])))
    refused("a pen too thin", "the pen", lambda: outlines({**spec, "pen": {**spec["pen"], "weight": THINNEST * 0.99}}))
    glyphs = spec["glyphs"]
    for what, wants, others in (("a spec without the en dash", 'lacks "–"', glyphs[:-1]), ("a spec in another order", "order", glyphs[1:] + glyphs[:1]),
                                ("a spec with a character more", 'has the unknown "Å"', glyphs + [{**glyphs[0], "char": "Å", "code": "U+00C5"}])):
        refused(what, wants, lambda: build({**spec, "glyphs": others}, "0.1.0"))
    if len(problems) == before:
        tell(f"{len(cases)} hard glyphs are drawn right, a lost hole is seen, and what cannot be drawn or is not the character set is refused")


def check_rough_outlines(spec):
    """The smoothness check sees the faults a round had once: a flat that rises to a peak in its middle, a side unlike the
    other, a wave or a lean along a side, and a corner in it; a small dot with corners; an inner corner cut off or rounded;
    and straight sides that bow. The round is a fixed one, whatever the spec's are like: a ring with straight sides and quarter circles between them."""
    before = len(problems)
    turns = [(cos(pi / 60 * i), sin(pi / 60 * i)) for i in range(31)]  # a quarter, anticlockwise from the right
    ring = [(0.40 + 0.25 * x, 0.70 + 0.25 * y) for x, y in turns] + [(0.40 - 0.25 * y, 0.70 + 0.25 * x) for x, y in turns]
    ring += [(0.40 - 0.25 * x, 0.30 - 0.25 * y) for x, y in turns] + [(0.40 + 0.25 * y, 0.30 - 0.25 * x) for x, y in turns]
    ring = [[round(x + (0.05 if x > 0.4 or i in (0, 30, 93, 123) else -0.05), 6), round(y, 6)] for i, (x, y) in enumerate(ring)]
    glyph = {"char": "A", "code": "U+0041", "advance": 1, "open": [], "closed": [ring], "dots": []}
    dot = {**glyph, "closed": [], "dots": [[0.5, 0.5, SMALLEST]]}
    angle = {**glyph, "closed": [], "open": [[[0.1, 0.9], [0.1, 0.05], [0.6, 0.05]]]}

    def draw(shape):
        return outlines({"pen": {**spec["pen"], "weight": 0.1}, "metrics": spec["metrics"], "glyphs": [shape]})["A"]

    contours = draw(glyph)
    legs = draw(angle)
    for what, shape, drawn in (("ring", glyph, contours), ("dot", dot, draw(dot)), ("right angle", angle, legs)):
        wrong = roughness(shape, 0.1, drawn, CAP)[0]
        expect(not wrong, f"a {what} as the generator draws it {'; '.join(wrong)}")
    shape = max(contours, key=lambda c: max(p[1] for p in c))
    others = [c for c in contours if c is not shape]
    top = [i for i, p in enumerate(shape) if p[1] == CAP and p[2]]
    side = [i for i, p in enumerate(shape) if p[0] == max(q[0] for q in shape) and p[2]]
    if len(top) != 2 or len(side) != 2:
        return problems.append("a ring with straight sides is drawn without them")
    (x, y, _), (z, _, _) = shape[top[0]], shape[top[1]]
    (at, p, _), (_, q, _) = shape[side[0]], shape[side[1]]
    n = side[1] if side[1] == side[0] + 1 else side[0]  # the last of the side's two ends, one after the other or around the start
    k = top[1] if top[1] == top[0] + 1 else top[0]
    if n == side[0]:
        p, q = q, p
    way = 8  # of 25 parts of the side, before and after the middle one
    cases = {
        "a peak in the middle of the top": (shape[:k] + [((x + z) // 2, y + 4, True)] + shape[k:], "degrees off"),
        "one point a unit off its mirror image": ([(a + (i == (k + 3) % len(shape)), b, on) for i, (a, b, on) in enumerate(shape)], "not alike"),
        "a wave in a side": (shape[:n] + [(at - 3, (3 * p + q) // 4, False), (at + 3, (p + 3 * q) // 4, False)] + shape[n:], "turns back"),
        "a side that turns half a degree and back": (shape[:n] + [(at, p + (q - p) * way // 25, True), (at + 2, q - (q - p) * way // 25, True)]
                                                     + [(a + 2 * (a == at), b, on) for a, b, on in shape[n:n + 2]] + shape[n + 2:], "turns back"),
        "a corner in a side": (shape[:n] + [(at + 9, (p + q) // 2, True)] + shape[n:], "has a corner"),
    }
    found = {what: (roughness(glyph, 0.1, [rough, *others], CAP)[0], wants) for what, (rough, wants) in cases.items()}
    # eight corners for a circle, nowhere a unit off it
    eight = [(CAP // 2 + a, CAP // 2 + b, True) for a, b in ((-2, 5), (2, 5), (5, 2), (5, -2), (2, -5), (-2, -5), (-5, -2), (-5, 2))]
    found["the smallest dot as an octagon"] = roughness(dot, 0.1, [eight], CAP)[0], "has a corner"
    inner = 0.15 * CAP, 0.1 * CAP
    cut = [[r for x, y, on in c for r in ([(x, y + 8, on), (x + 1, y, on)] if (x, y) == inner else [(x, y, on)])] for c in legs]
    found["an inner corner cut off by one unit over eight"] = roughness(angle, 0.1, cut, CAP)[0], "2 corners where the ink has 1"
    rounded = [[r for x, y, on in c for r in ([(x, y + 8, on), (x, y, False), (x + 1, y, on)] if (x, y) == inner else [(x, y, on)])] for c in legs]
    found["an inner corner rounded off"] = roughness(angle, 0.1, rounded, CAP)[0], "rounds off a corner"
    square = {**glyph, "closed": [[[0.1, 0.1], [0.1, 0.3], [0.3, 0.3], [0.3, 0.1]]]}
    bowed = [[r for a, b in zip(c, c[1:] + c[:1]) for r in ([a, ((a[0] + b[0]) // 2 + (a[0] == b[0]), (a[1] + b[1]) // 2 + (a[1] == b[1]), False)]
              if c is min(found_in, key=len) else [a])] for found_in in [draw(square)] for c in found_in]
    found["the sides of a small square hole bowed by half a unit"] = roughness(square, 0.1, bowed, CAP)[0], "bows by"
    for what, (wrong, wants) in found.items():
        expect(any(wants in w for w in wrong), f"{what} is not seen: {wrong}")
    if len(problems) == before:
        tell("a peak, a wave, a corner, a lean and an uneven side of a ring are seen, a dot with eight corners, "
             "an inner corner cut off or rounded, and bowed sides")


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
    # read here, not by the generator's reader, whose fault would otherwise hide itself; what is no spec, the builds below refuse
    text = args.spec.read_text(encoding="utf-8")
    out = ROOT / "build" / "check-font"
    shutil.rmtree(DIFFERENCES, ignore_errors=True)

    # built twice, apart, with Python's hashes in another order
    builds = [subprocess.Popen([sys.executable, str(Path(__file__).with_name("build.py")), "--spec", str(args.spec), "--out", str(out / n)],
                               env={**os.environ, "PYTHONHASHSEED": n}, stdout=subprocess.DEVNULL) for n in ("1", "2")]
    if any([b.wait() for b in builds]):
        sys.exit("check-font: FAIL the generator stopped")
    spec = json.loads(text)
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
    with ProcessPoolExecutor() as workers:
        check_shapes(font, spec, workers)
    check_tables(font, spec, (ROOT / "VERSION").read_text(encoding="utf-8").strip())
    check_refusals(spec)
    check_hard_glyphs(spec)
    check_rough_outlines(spec)
    check_sanitizer(files[0])
    if problems:
        for problem in problems:
            print(f"check-font: FAIL {problem}", file=sys.stderr)
        if DIFFERENCES.exists():
            print(f"check-font: the glyphs that differ are drawn in {DIFFERENCES.relative_to(ROOT)}/", file=sys.stderr)
        sys.exit(1)
    tell("OK")


if __name__ == "__main__":
    main()
