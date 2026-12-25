"""The font's tables around the outlines (design.md, sections 8 and 12.1), built with fontTools."""

import re
from concurrent.futures import ProcessPoolExecutor
from math import hypot

from fontTools.agl import UV2AGL
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib import newTable
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables.ttProgram import Program

from characters import ALSO, wrong_characters
from fit import CAP, EM, PER, Edge, Fitter, Heights, Mirrors, place, whole
from ink import THINNEST, InkError, edges_of
from curves import Stroke, smooth

LINE = 6 * EM // 5  # units from one baseline to the next, where an app asks the font

FAMILY, STYLE = "Sauuna", "Regular"
HOME = "https://github.com/wkusnierczyk/sauuna"
COPYRIGHT = f'Copyright 2026 Wacław Kuśnierczyk ({HOME}), with Reserved Font Name "{FAMILY}".'
LICENCE = ("This Font Software is licensed under the SIL Open Font License, Version 1.1. "
           "This license is available with a FAQ at: https://openfontlicense.org")
LICENCE_URL = "https://openfontlicense.org"

# The dates in the font are not those of the build, which would change its bytes: 2026-12-19, when the font was begun,
# in seconds since 1904, as the format counts.
DATE = 3880483200

PREP = bytes([0xB8, 0x01, 0xFF, 0x85, 0xB0, 0x04, 0x8D])  # PUSHW 511, SCANCTRL, PUSHB 4, SCANTYPE

CLOSE = 1.0   # units an outline may be off the ink here: check.py measures it, and holds it closer

NARROW = 1.5  # units between two corners that rounding can still keep apart

# What stands for a character the font lacks: a box as tall as the capitals, in the font's pen (cap heights).
NOTDEF_WIDTH, NOTDEF_SIDE = 0.5, 0.05


def notdef(weight):
    left, right = NOTDEF_SIDE + weight / 2, NOTDEF_SIDE + NOTDEF_WIDTH - weight / 2
    low, high = weight / 2, 1 - weight / 2
    return {"advance": NOTDEF_WIDTH + 2 * NOTDEF_SIDE, "open": [], "dots": [],
            "closed": [[[left, low], [left, high], [right, high], [right, low]]]}


def revision(version):
    """The version as the number in the head table, in order for minor and patch numbers below 100: 0.1.0 is 0.01."""
    match = re.fullmatch(r"(\d+)\.(\d{1,2})\.(\d{1,2})", version)
    if not match:
        raise ValueError(f'the version "{version}" is not of the form 1.2.3')
    major, minor, patch = map(int, match.groups())
    return major + (minor * 100 + patch) / 10000


def outlines(spec):
    """Every glyph's contours in font units, {name: [[(x, y, on the curve or not), ...], ...]}."""
    weight = spec["pen"]["weight"]
    if weight < THINNEST:
        raise InkError(f"the pen is {weight} of the cap height wide; the thinnest this generator draws is {THINNEST}")
    shapes, chars, edges = {".notdef": notdef(weight)}, {".notdef": ".notdef"}, {}
    for glyph in spec["glyphs"]:
        shapes[name_of(glyph)] = glyph
        chars[name_of(glyph)] = f'the glyph "{glyph["char"]}"'
    for name, shape in shapes.items():
        try:
            ink, found = edges_of(shape, weight, CAP / PER)
            strokes = [Stroke(*stroke) for stroke in ink.strokes]
            edges[name] = [Edge(smooth(ink, edge, strokes)) for edge in found]
        except InkError as error:
            raise InkError(f"{chars[name]} {error}") from None
        corners = [(node.x, node.y) for edge in edges[name] for node in edge.nodes if node.corner]
        for i, (x, y) in enumerate(corners):
            if any(hypot(x - p, y - q) < NARROW for p, q in corners[:i]):
                raise InkError(f"{chars[name]} has a neck or a gap too narrow to draw in whole units, near [{x / CAP:.3f}, {y / CAP:.3f}]")
    heights = Heights([node.y for found in edges.values() for edge in found for node in edge.nodes if node.level],
                      [0, *(height * CAP for height in spec["metrics"].values())])
    # glyph by glyph, each by itself, so that several can be drawn at once and the result does not depend on it
    names = list(edges)
    if len(names) > 9:
        with ProcessPoolExecutor() as workers:
            contours = list(workers.map(draw, edges.values(), [heights] * len(names)))
    else:
        contours = [draw(found, heights) for found in edges.values()]
    drawn = {}
    for name, found, glyph in zip(names, edges.values(), contours):
        for edge, contour in zip(found, glyph):
            if not faithful(edge, contour):
                x, y = edge.points[0]
                raise InkError(f"{chars[name]} has a part or a hole too small to draw in whole units, near [{x / CAP:.3f}, {y / CAP:.3f}]")
        drawn[name] = _ordered(glyph)
    return drawn


def draw(edges, heights):
    """The contours of one glyph."""
    mirrors, fitter = Mirrors(edges), Fitter()
    for edge in edges:
        place(edge, heights, mirrors)
    return [fitter.contour(edge) for edge in edges]


def faithful(edge, contour):
    """The contour goes around the way the edge does, around as much, and into every corner: a last guard against what rounding
    can lose."""
    def cross(a, b):
        return a[1] * b[0] - a[0] * b[1]

    points = edge.points
    size = sum(cross(a, b) for a, b in zip(points, points[1:] + points[:1])) / 2
    around = sum(hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(points, points[1:] + points[:1]))
    drawn, line = 0, []
    for i, (x, y, on) in enumerate(contour):
        before, after = contour[i - 1], contour[(i + 1) % len(contour)]
        if on:
            line.append((x, y))
            drawn += cross((x, y), after) / 2 if after[2] else 0
            continue
        a, b = [p if p[2] else ((x + p[0]) / 2, (y + p[1]) / 2) for p in (before, after)]
        drawn += (cross(a, (x, y)) + cross((x, y), b)) / 3 + cross(a, b) / 6
        line += [a, ((a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * y + b[1]) / 4)]
    return (len(contour) > 2 and size * drawn > 0 and abs(size - drawn) < CLOSE * around
            and all(any(_beside(at, a, b) < 3 * CLOSE for a, b in zip(line, line[1:] + line[:1]))
                    for at, place in zip(points, edge.places) if place.corner))


def _beside(p, a, b):
    """How far p is from the line between a and b."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = dx * dx + dy * dy
    t = min(1, max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / n)) if n else 0
    return hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy)


def _ordered(contours):
    """The contours from the lowest up, each from its lowest on-curve point, the leftmost of them."""
    out = []
    for contour in contours:
        first = min((i for i, p in enumerate(contour) if p[2]), key=lambda i: (contour[i][1], contour[i][0]))
        out.append(contour[first:] + contour[:first])
    return sorted(out, key=lambda c: (c[0][1], c[0][0], len(c)))


def name_of(glyph):
    code = ord(glyph["char"])
    return UV2AGL.get(code, f"uni{code:04X}" if code < 0x10000 else f"u{code:05X}")


def _glyf(contours):
    glyph = Glyph()
    glyph.numberOfContours = len(contours)
    if contours:
        points = [p for contour in contours for p in contour]
        glyph.coordinates = GlyphCoordinates([(x, y) for x, y, _ in points])
        glyph.flags = bytearray(1 if on else 0 for _, _, on in points)
        glyph.endPtsOfContours = []
        for contour in contours:
            glyph.endPtsOfContours.append((glyph.endPtsOfContours or [-1])[-1] + len(contour))
        glyph.program = Program()
        glyph.program.fromBytecode(b"")
    return glyph


def build(spec, version):
    """The font, a fontTools TTFont."""
    wrong = wrong_characters([g["char"] for g in spec["glyphs"]])
    if wrong:
        raise ValueError(f"the spec {wrong}")
    drawn = outlines(spec)
    weight, metrics = spec["pen"]["weight"], spec["metrics"]
    advances = {".notdef": whole(notdef(weight)["advance"] * CAP),
                **{name_of(g): whole(g["advance"] * CAP) for g in spec["glyphs"]}}
    xs = {name: [p[0] for c in contours for p in c] for name, contours in drawn.items()}

    fb = FontBuilder(EM, isTTF=True)
    font = fb.font
    font.recalcTimestamp = False
    fb.setupGlyphOrder(list(drawn))
    names = {g["char"]: name_of(g) for g in spec["glyphs"]}
    fb.setupCharacterMap({ord(c): names[like] for c, like in [*zip(names, names), *ALSO.items()]})
    fb.setupGlyf({name: _glyf(contours) for name, contours in drawn.items()})
    fb.setupHorizontalMetrics({name: (advances[name], min(xs[name], default=0)) for name in drawn})

    # the ink's own top and bottom, over all glyphs: nothing is clipped, and nothing is added
    glyf = font["glyf"]
    boxes = [glyf[name] for name, contours in drawn.items() if contours]
    top, bottom = max(g.yMax for g in boxes), min(g.yMin for g in boxes)
    gap = max(0, LINE - (top - bottom))
    fb.setupHorizontalHeader(ascent=top, descent=bottom, lineGap=gap)
    fb.setupOS2(
        version=4, usWeightClass=400, usWidthClass=5,
        fsType=0,                        # installable: no restriction on embedding
        fsSelection=1 << 6 | 1 << 7,     # regular; the typo metrics are the line's
        achVendID="NONE",
        sTypoAscender=top, sTypoDescender=bottom, sTypoLineGap=gap, usWinAscent=top, usWinDescent=-bottom,
        sxHeight=Heights.whole(metrics["xHeight"] * CAP), sCapHeight=CAP,
        yStrikeoutSize=whole(weight * CAP), yStrikeoutPosition=whole((metrics["xHeight"] + weight) / 2 * CAP),
        ySubscriptXSize=whole(0.65 * EM), ySubscriptYSize=whole(0.6 * EM), ySubscriptXOffset=0, ySubscriptYOffset=whole(0.075 * EM),
        ySuperscriptXSize=whole(0.65 * EM), ySuperscriptYSize=whole(0.6 * EM), ySuperscriptXOffset=0, ySuperscriptYOffset=whole(0.35 * EM),
    )
    fb.setupNameTable({
        "copyright": COPYRIGHT,
        "familyName": FAMILY,
        "styleName": STYLE,
        "uniqueFontIdentifier": f"{version};{FAMILY}-{STYLE}",
        "fullName": f"{FAMILY} {STYLE}",
        # the number of the head table first, where programs look for one; then the version as people write it
        "version": f"Version {revision(version):.4f}; {version}",
        "psName": f"{FAMILY}-{STYLE}",
        "designer": "Wacław Kuśnierczyk",
        "vendorURL": HOME,
        "licenseDescription": LICENCE,
        "licenseInfoURL": LICENCE_URL,
    }, mac=False)
    fb.setupPost(underlinePosition=whole(-1.5 * weight * CAP), underlineThickness=whole(weight * CAP))
    fb.setupHead(unitsPerEm=EM, fontRevision=revision(version), created=DATE, modified=DATE)

    # No hinting. Drawn in one bit a pixel, a stroke thinner than a pixel can fall between the pixels' centres; the program
    # turns on the filling of such gaps (dropout control), at every size: SCANCTRL 511, SCANTYPE 4.
    prep = font["prep"] = newTable("prep")
    prep.program = Program()
    prep.program.fromBytecode(PREP)
    font["maxp"].maxStackElements = 1
    # and smooth in both directions at every size, where there are greys
    gasp = font["gasp"] = newTable("gasp")
    gasp.version, gasp.gaspRange = 1, {0xFFFF: 0x000F}

    os2 = font["OS/2"]
    os2.recalcUnicodeRanges(font)
    os2.recalcCodePageRanges(font)
    os2.recalcAvgCharWidth(font)
    return font
