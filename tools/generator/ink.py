"""The edge of a glyph's ink, from the spec's rule (font/README.md, *The ink*).

The ink is every point no further than half the pen's weight from a segment of a stroke, or than its radius from a
dot's centre: a union of capsules, a dot being one of no length. Its edge is followed step by step, each step put back on
the nearest capsule, so strokes that cross, meet or lie on each other need no case of their own, and every point comes
with the exact direction of the edge there.

Only + - * / and the square root are used, here and in fit.py, all of which IEEE 754 rounds in one way: the same spec
gives the same bits on every platform and Python. No sine, no power, no `sum` (Python 3.12 changed it).

Lengths are in thousandths of the em, 700 to the cap height, whatever the units of the font (font.py, EM).
"""

from math import floor, sqrt


class InkError(ValueError):
    """Ink whose edge this generator cannot draw."""


class Lost(Exception):
    """The edge cannot be told apart: strokes only just touch."""


STEP = 1.0           # along the edge, where it turns; less around a small dot or a thin pen's end (`step`)
STRIDE = 4.0         # along the edge, where it runs straight
REACH = 24.0         # how far from the edge the capsules at hand are kept ...
REFRESH = 8.0        # ... and after how long a way they are looked up again
SEED = 3.0           # between the places looked at first for an edge not followed yet
CORNER = 0.9925      # cosine of 7 degrees: a turn sharper than this, at one point, is a corner. The curves of the spec are
                     # dense polylines, which turn by a few degrees at a point; strokes meet at more
STRAIGHT = 1 - 1e-9  # cosine under which two directions are not one
SKIN = 1e-3          # where ink begins again this close outside an edge, the edge is a seam between two strokes, not one
TINY = 3.0           # a closed edge shorter than this has no point further than half a thousandth of the em, a unit of the font, from it: a hole is left out


SMALLEST = 0.004     # cap heights, the smallest radius of a dot, and ...
THINNEST = 0.03      # ... the smallest weight of a pen, that whole units still draw within the tolerance

ROUND = [(0.0, -1.0), (-1.0, 0.0), (0.0, 1.0), (1.0, 0.0)]  # the four directions, clockwise


class Ink:
    """The ink of one glyph: `strokes`, each its points and whether it is closed (a dot is a stroke of one point); `capsules` as
    (ax, ay, dx, dy, length squared, radius, which stroke, which segment of it), and `arcs`, the round parts of their
    edges that the strokes' own segments leave bare, as (x, y, radius, from direction, to direction). `grown` is added to
    every radius."""

    def __init__(self, glyph, weight, scale, grown=0.0):
        half = weight * scale / 2 + grown
        self.strokes, self.capsules, self.arcs, self.grown, self.cells = [], [], [], grown, {}
        for line in glyph["open"]:
            self._stroke(line, half, scale, False)
        for line in glyph["closed"]:
            self._stroke(line + line[:1], half, scale, True)
        for x, y, r in glyph["dots"]:
            self.capsules.append((x * scale, y * scale, 0.0, 0.0, 0.0, r * scale + grown, len(self.strokes), 0))
            self.strokes.append(([(x * scale, y * scale)], False))
            for a, b in zip(ROUND, ROUND[1:] + ROUND[:1]):
                self.arcs.append((x * scale, y * scale, r * scale + grown, a, b))

        self.step = min([STEP, *(c[5] / 9 for c in self.capsules)])  # at most 6.4 degrees around an end: no corner

    def _stroke(self, line, half, scale, closed):
        ways, which = [], len(self.strokes)
        self.strokes.append(([(x * scale, y * scale) for x, y in (line[:-1] if closed else line)], closed))
        for i, ((ax, ay), (bx, by)) in enumerate(zip(line, line[1:])):
            ax, ay, bx, by = ax * scale, ay * scale, bx * scale, by * scale
            dx, dy = bx - ax, by - ay
            n = dx * dx + dy * dy
            self.capsules.append((ax, ay, dx, dy, n, half, which, i))
            ways.append((dx / sqrt(n), dy / sqrt(n)))
        # at a point, the outer side of the turn is bare; at an end, the half circle
        for i, (x, y) in enumerate(line):
            before = ways[i - 1] if i or closed else None
            after = ways[i % len(ways)] if i < len(ways) or closed else None
            if before and after and before[0] * after[0] + before[1] * after[1] > -0.5:
                side = 1.0 if before[0] * after[1] - before[1] * after[0] < 0 else -1.0
                around = [(-side * y, side * x) for x, y in (before, after)]
                self.arcs.append((x * scale, y * scale, half, *around))
            else:
                for way in ((-before[0], -before[1]) if before else None, after):
                    if way:
                        # behind the start of a segment that leaves in this direction
                        behind = (way[1], -way[0]), (-way[0], -way[1]), (-way[1], way[0])
                        self.arcs += [(x * scale, y * scale, half, *behind[k:k + 2]) for k in (0, 1)]

    @staticmethod
    def nearest(x, y, capsules):
        """How far (x, y) is outside the ink (below 0: inside), and the point of the skeleton and the capsule that say so."""
        best, found = 1e9, None
        for capsule in capsules:
            ax, ay, dx, dy, n, r, _, _ = capsule
            if n:
                t = ((x - ax) * dx + (y - ay) * dy) / n
                if t <= 0:
                    cx, cy = ax, ay
                elif t >= 1:
                    cx, cy = ax + dx, ay + dy
                else:
                    cx, cy = ax + t * dx, ay + t * dy
            else:
                cx, cy = ax, ay
            ex, ey = x - cx, y - cy
            off = sqrt(ex * ex + ey * ey) - r
            if off < best:
                best, found = off, (cx, cy, capsule)
        return best, found

    def near(self, x, y, reach):
        """The capsules whose ink is within `reach` of (x, y)."""
        return [c for c in self.capsules if self.nearest(x, y, (c,))[0] <= reach]

    def edges(self):
        """Every closed edge of the ink, each a list of `Sample`, with the ink on the right: clockwise around the ink,
        anticlockwise around a hole, as TrueType wants."""
        edges, passed = [], {}
        for places in (self._places(), self._hidden()):
            for x, y, nx, ny in places:
                cell = floor(x / 8), floor(y / 8)
                if any((x - s.x) * (x - s.x) + (y - s.y) * (y - s.y) < 25 and nx * s.nx + ny * s.ny > 0.9
                       for i in (-1, 0, 1) for j in (-1, 0, 1) for s in passed.get((cell[0] + i, cell[1] + j), ())):
                    continue
                if self._cover(x, y) < -1e-6:
                    continue
                self._seam(x, y, nx, ny)
                edge = self._small(x, y)
                if not edge:
                    edge = self._follow(x, y)
                    if edge is None:
                        raise Lost
                    edges.append(edge)
                for s in edge:
                    passed.setdefault((floor(s.x / 8), floor(s.y / 8)), []).append(s)
        return edges

    def _cover(self, x, y):
        """How far (x, y) is outside the ink, below 0 inside; 1 if it is at all far outside."""
        cell = floor(x / 16), floor(y / 16)
        if cell not in self.cells:
            self.cells[cell] = self.near(cell[0] * 16 + 8.0, cell[1] * 16 + 8.0, 12.0)
        return min(self.nearest(x, y, self.cells[cell])[0], 1.0)

    def _seam(self, x, y, nx, ny):
        """Stops at an edge that has another stroke's right along it: there the two touch, and no more."""
        if not self.grown and self._cover(x + SKIN * nx, y + SKIN * ny) < 0:
            x, y = x + SKIN * nx, y + SKIN * ny
            _, (cx, cy, _) = self.nearest(x, y, self.cells[floor(x / 16), floor(y / 16)])
            mx, my = x - cx, y - cy
            if mx * nx + my * ny < -0.9999 * sqrt(mx * mx + my * my):
                raise Lost

    def _small(self, x, y):
        """The whole edge at (x, y) if it is that of a tiny hole; refuses a tiny spot of ink."""
        try:
            edge = self._follow(x, y, TINY / 200, 220)
        except Lost:
            return None
        if not edge:
            return None
        around = area = 0.0
        for a, b in zip(edge, edge[1:] + edge[:1]):
            around += sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y))
            area += a.y * b.x - a.x * b.y
        if around >= TINY:
            return None
        if area > 0:
            raise InkError(f"has a spot of ink only {around / 3:.1f} thousandths of the em wide, too small to draw in whole units")
        return edge

    def _places(self):
        """Points of the capsules' own edges, one every SEED or closer."""
        for ax, ay, dx, dy, n, r, _, _ in self.capsules:
            if n:
                length = sqrt(n)
                nx, ny = -dy / length, dx / length
                count = floor(length / SEED) + 1
                for i in range(count):
                    t = (i + 0.5) / count
                    x, y = ax + t * dx, ay + t * dy
                    yield x + r * nx, y + r * ny, nx, ny
                    yield x - r * nx, y - r * ny, -nx, -ny
            else:
                for nx, ny in ROUND:
                    yield ax + r * nx, ay + r * ny, nx, ny

    def _hidden(self):
        """The rest of the capsules' own edges: a point in every part of them that no other capsule covers. A piece is halved
        until its middle is bare, or is covered deeper than the piece reaches, or nothing worth drawing is left of it."""
        for ax, ay, dx, dy, n, r, _, _ in self.capsules:
            if n:
                length = sqrt(n)
                nx, ny = -dy / length, dx / length
                for side in (1.0, -1.0):
                    pieces = [(0.0, 1.0)]
                    while pieces:
                        a, b = pieces.pop()
                        t, reach = (a + b) / 2, (b - a) / 2 * length
                        x, y = ax + t * dx + side * r * nx, ay + t * dy + side * r * ny
                        if self._worth(x, y, reach):
                            pieces += [(t, b), (a, t)]
                        elif self._cover(x, y) >= -1e-6:
                            yield x, y, side * nx, side * ny
        for cx, cy, r, start, end in self.arcs:
            pieces = [(start, end)]
            while pieces:
                a, b = pieces.pop()
                x, y = a[0] + b[0], a[1] + b[1]
                length = sqrt(x * x + y * y)
                m = x / length, y / length
                # a quarter turn at most, or a little more: the arc is less than 1.2 of its chord
                reach = 0.6 * r * sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]))
                x, y = cx + r * m[0], cy + r * m[1]
                if self._worth(x, y, reach):
                    pieces += [(m, b), (a, m)]
                elif self._cover(x, y) >= -1e-6:
                    yield x, y, *m

    def _worth(self, x, y, reach):
        """A piece of edge, `reach` to either side of (x, y), is worth halving."""
        off = self._cover(x, y)
        return reach > SEED / 2 if off >= -1e-6 else reach > 0.01 and off > -reach

    def _project(self, x, y, capsules):
        """The point of the ink's edge nearest to (x, y), which is close to it."""
        _, (cx, cy, capsule) = self.nearest(x, y, capsules)
        ex, ey = x - cx, y - cy
        length = sqrt(ex * ex + ey * ey)
        if not length:
            raise Lost
        nx, ny = ex / length, ey / length
        r = capsule[5]
        return Sample(cx + r * nx, cy + r * ny, nx, ny, cx, cy, capsule)

    def _follow(self, x, y, step=None, most=100000):
        """The edge from (x, y) around to it again; None if that takes more than `most` steps."""
        usual = step is None
        step = step or self.step
        at = [x, y]
        capsules = self.near(x, y, REACH)
        first = here = self._project(x, y, capsules)
        edge, stride = [first], step
        while True:
            if (here.x - at[0]) * (here.x - at[0]) + (here.y - at[1]) * (here.y - at[1]) > REFRESH * REFRESH:
                at = [here.x, here.y]
                capsules = self.near(here.x, here.y, REACH)
            tx, ty = here.ny, -here.nx
            there = self._project(here.x + stride * tx, here.y + stride * ty, capsules)
            if here.nx * there.nx + here.ny * there.ny < CORNER:
                # in a narrow gap the other side may be nearer, though this one goes on
                same = self._project(here.x + stride * tx, here.y + stride * ty, (here.capsule,))
                if here.nx * same.nx + here.ny * same.ny > CORNER and self._cover(same.x, same.y) >= -1e-6:
                    there = same
                else:
                    there = self._turn(here, there, stride, capsules, edge)
            # back at the start: it lies between here and there
            along = (first.x - here.x) * tx + (first.y - here.y) * ty
            across = (first.x - here.x) * here.nx + (first.y - here.y) * here.ny
            ahead = (there.x - here.x) * tx + (there.y - here.y) * ty
            if len(edge) > 3 and 0 <= along <= ahead + 1e-9 and -1 < across < 1 and first.nx * here.nx + first.ny * here.ny > 0.9:
                return edge
            if len(edge) > most:
                return None
            self._seam(there.x, there.y, there.nx, there.ny)
            edge.append(there)
            stride = STRIDE if usual and here.nx * there.nx + here.ny * there.ny > STRAIGHT else step
            here = there

    def _turn(self, here, there, stride, capsules, edge):
        """Between `here` and `there` the edge turns by more than a step along a curve does. Finds where; adds the last
        sample before it to the edge, and gives the first after it. Where the turn is at one point, both are that
        corner."""
        tx, ty = here.ny, -here.nx
        half = 1 - (1 - (here.nx * there.nx + here.ny * there.ny)) / 4  # about the cosine of half the angle
        low, high, before, after = 0.0, stride, here, there
        for _ in range(40):
            middle = (low + high) / 2
            s = self._project(here.x + middle * tx, here.y + middle * ty, capsules)
            if here.nx * s.nx + here.ny * s.ny > half:
                low, before = middle, s
            else:
                high, after = middle, s
        if before.nx * after.nx + before.ny * after.ny < CORNER:
            x, y = crossing(before, after)
            before = before.moved(x, y)
            after = after.moved(x, y)
            before.corner = after.corner = True
        if before is not here:
            edge.append(before)
        return after


class Sample:
    """A point of the edge: where, the direction out of the ink, the point of the skeleton it is the pen's reach from, and the
    capsule. A corner is two samples at one place."""

    __slots__ = ("x", "y", "nx", "ny", "cx", "cy", "capsule", "corner")

    def __init__(self, x, y, nx, ny, cx, cy, capsule):
        self.x, self.y, self.nx, self.ny, self.cx, self.cy, self.capsule = x, y, nx, ny, cx, cy, capsule
        self.corner = False

    def moved(self, x, y):
        return Sample(x, y, self.nx, self.ny, self.cx, self.cy, self.capsule)


def crossing(a, b, near=3.0):
    """Where the edges of two samples' capsules cross, from the samples, which are at most `near` from there."""
    x, y = (a.x + b.x) / 2, (a.y + b.y) / 2
    for i in range(40):
        rows = []
        for s in (a, b):
            off, (cx, cy, _) = Ink.nearest(x, y, (s.capsule,))
            r = off + s.capsule[5]
            rows.append(((x - cx) / r, (y - cy) / r, off))
        (ax, ay, ao), (bx, by, bo) = rows
        if i > 3 and -1e-9 < ao < 1e-9 and -1e-9 < bo < 1e-9:
            break
        d = ax * by - ay * bx
        if -1e-6 < d < 1e-6:
            raise Lost
        x -= (ao * by - ay * bo) / d
        y -= (ax * bo - ao * bx) / d
    if (x - a.x) * (x - a.x) + (y - a.y) * (y - a.y) > near * near:
        raise Lost
    return x, y


def edges_of(glyph, weight, scale):
    """The ink of a glyph and its edges (`Ink.edges`). Where strokes only just touch, sharing a side or a point, all are drawn
    a thousandth of a unit wider, so that they meet."""
    for _, _, r in glyph["dots"]:
        if r < SMALLEST:
            raise InkError(f"has a dot of radius {r} of the cap height; the smallest this generator draws is {SMALLEST}")
    for grown in (0.0, SKIN):
        try:
            ink = Ink(glyph, weight, scale, grown)
            return ink, ink.edges()
        except Lost:
            pass
    raise InkError("has strokes or dots that touch in a way this generator cannot follow")
