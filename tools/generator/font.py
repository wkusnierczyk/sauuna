"""The font's tables around the outlines (design.md, sections 8 and 12.1), built with fontTools."""

import re

from fontTools.agl import UV2AGL
from fontTools.fontBuilder import FontBuilder
from fontTools.ttLib import newTable
from fontTools.ttLib.tables._g_l_y_f import Glyph, GlyphCoordinates
from fontTools.ttLib.tables.ttProgram import Program

from fit import Edge, Heights, outline, whole
from ink import Ink

EM = 1000
CAP = 700   # units in a cap height, the spec's unit of length
LINE = 1200 # units from one baseline to the next, where an app asks the font

FAMILY, STYLE = "Sauuna", "Regular"
HOME = "https://github.com/wkusnierczyk/sauuna"
COPYRIGHT = f'Copyright 2026 Wacław Kuśnierczyk ({HOME}), with Reserved Font Name "{FAMILY}".'
LICENCE = ("This Font Software is licensed under the SIL Open Font License, Version 1.1. "
           "This license is available with a FAQ at: https://openfontlicense.org")
LICENCE_URL = "https://openfontlicense.org"

# The dates in the font are not those of the build, which would change its bytes: 2026-12-19, when the font was begun,
# in seconds since 1904, as the format counts.
DATE = 3880483200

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
    shapes = {".notdef": notdef(weight), **{name_of(g): g for g in spec["glyphs"]}}
    edges = {name: [(edge, edge.nodes()) for edge in map(Edge, Ink(shape, weight, CAP).edges())]
             for name, shape in shapes.items()}
    heights = Heights([node.y for found in edges.values() for _, nodes in found for node in nodes if node.level],
                      [0, *(height * CAP for height in spec["metrics"].values())])
    return {name: _ordered(outline(edge, nodes, heights) for edge, nodes in found) for name, found in edges.items()}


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
    drawn = outlines(spec)
    weight, metrics = spec["pen"]["weight"], spec["metrics"]
    advances = {".notdef": whole(notdef(weight)["advance"] * CAP),
                **{name_of(g): whole(g["advance"] * CAP) for g in spec["glyphs"]}}
    xs = {name: [p[0] for c in contours for p in c] for name, contours in drawn.items()}

    fb = FontBuilder(EM, isTTF=True)
    font = fb.font
    font.recalcTimestamp = False
    fb.setupGlyphOrder(list(drawn))
    fb.setupCharacterMap({ord(g["char"]): name_of(g) for g in spec["glyphs"]})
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
        ySubscriptXSize=650, ySubscriptYSize=600, ySubscriptXOffset=0, ySubscriptYOffset=75,
        ySuperscriptXSize=650, ySuperscriptYSize=600, ySuperscriptXOffset=0, ySuperscriptYOffset=350,
    )
    fb.setupNameTable({
        "copyright": COPYRIGHT,
        "familyName": FAMILY,
        "styleName": STYLE,
        "uniqueFontIdentifier": f"{version};{FAMILY}-{STYLE}",
        "fullName": f"{FAMILY} {STYLE}",
        "version": f"Version {version}",
        "psName": f"{FAMILY}-{STYLE}",
        "designer": "Wacław Kuśnierczyk",
        "vendorURL": HOME,
        "licenseDescription": LICENCE,
        "licenseInfoURL": LICENCE_URL,
    }, mac=False)
    fb.setupPost(underlinePosition=whole(-1.5 * weight * CAP), underlineThickness=whole(weight * CAP))
    fb.setupHead(unitsPerEm=EM, fontRevision=revision(version), created=DATE, modified=DATE)

    # no hinting: smooth in both directions at every size
    gasp = font["gasp"] = newTable("gasp")
    gasp.version, gasp.gaspRange = 1, {0xFFFF: 0x000F}

    os2 = font["OS/2"]
    os2.recalcUnicodeRanges(font)
    os2.recalcCodePageRanges(font)
    os2.recalcAvgCharWidth(font)
    return font
