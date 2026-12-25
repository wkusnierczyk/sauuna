"""The edge of a glyph's ink, from the spec's rule (font/README.md, *The ink*).

The ink is every point no further than half the pen's weight from a segment of a stroke, or than its radius from a
dot's centre: a union of capsules, a dot being one of no length. Its edge is followed step by step, each step put back on
the nearest capsule, so strokes that cross, meet or lie on each other need no case of their own, and every point comes
with the exact direction of the edge there.

Only + - * / and the square root are used, here and in fit.py, all of which IEEE 754 rounds in one way: the same spec
gives the same bits on every platform and Python. No sine, no power, no `sum` (Python 3.12 changed it).

Lengths are in font units.
"""

from math import floor, sqrt

STEP = 1.0           # along the edge, where it turns
STRIDE = 4.0         # along the edge, where it runs straight
REACH = 24.0         # how far from the edge the capsules at hand are kept ...
REFRESH = 8.0        # ... and after how long a way they are looked up again
SEED = 3.0           # between the places looked at for an edge not followed yet
CORNER = 0.9925      # cosine of 7 degrees: a turn sharper than this, at one point, is a corner. The curves of the spec are
                     # dense polylines, which turn by a few degrees at a point; strokes meet at more
STRAIGHT = 1 - 1e-9  # cosine under which two directions are not one


class Ink:
    """The ink of one glyph: `capsules` as (ax, ay, dx, dy, length squared, radius)."""

    def __init__(self, glyph, weight, scale):
        half = weight * scale / 2
        self.capsules = []
        for line in glyph["open"]:
            self._stroke(line, half, scale)
        for line in glyph["closed"]:
            self._stroke(line + line[:1], half, scale)
        for x, y, r in glyph["dots"]:
            self.capsules.append((x * scale, y * scale, 0.0, 0.0, 0.0, r * scale))

    def _stroke(self, line, half, scale):
        for (ax, ay), (bx, by) in zip(line, line[1:]):
            ax, ay, bx, by = ax * scale, ay * scale, bx * scale, by * scale
            dx, dy = bx - ax, by - ay
            self.capsules.append((ax, ay, dx, dy, dx * dx + dy * dy, half))

    @staticmethod
    def nearest(x, y, capsules):
        """How far (x, y) is outside the ink (below 0: inside), and the point of the skeleton and the capsule that say so."""
        best, found = 1e9, None
        for capsule in capsules:
            ax, ay, dx, dy, n, r = capsule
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
        for x, y, nx, ny in self._places():
            cell = floor(x / 8), floor(y / 8)
            if any((x - s.x) * (x - s.x) + (y - s.y) * (y - s.y) < 25 and nx * s.nx + ny * s.ny > 0.9
                   for i in (-1, 0, 1) for j in (-1, 0, 1) for s in passed.get((cell[0] + i, cell[1] + j), ())):
                continue
            if self.nearest(x, y, self.near(x, y, 0))[0] < -1e-6:
                continue
            edge = self._follow(x, y)
            for s in edge:
                passed.setdefault((floor(s.x / 8), floor(s.y / 8)), []).append(s)
            edges.append(edge)
        return edges

    def _places(self):
        """Points of the capsules' own edges, close enough together for one to be on each edge of the ink."""
        for ax, ay, dx, dy, n, r in self.capsules:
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
                for nx, ny in ((0, -1), (-1, 0), (0, 1), (1, 0)):
                    yield ax + r * nx, ay + r * ny, nx, ny

    def _project(self, x, y, capsules):
        """The point of the ink's edge nearest to (x, y), which is close to it."""
        _, (cx, cy, capsule) = self.nearest(x, y, capsules)
        ex, ey = x - cx, y - cy
        length = sqrt(ex * ex + ey * ey)
        nx, ny = ex / length, ey / length
        r = capsule[5]
        return Sample(cx + r * nx, cy + r * ny, nx, ny, cx, cy, capsule)

    def _follow(self, x, y):
        at = [x, y]
        capsules = self.near(x, y, REACH)
        first = here = self._project(x, y, capsules)
        edge, stride = [first], STEP
        while True:
            if (here.x - at[0]) * (here.x - at[0]) + (here.y - at[1]) * (here.y - at[1]) > REFRESH * REFRESH:
                at = [here.x, here.y]
                capsules = self.near(here.x, here.y, REACH)
            tx, ty = here.ny, -here.nx
            there = self._project(here.x + stride * tx, here.y + stride * ty, capsules)
            if here.nx * there.nx + here.ny * there.ny < CORNER:
                there = self._turn(here, there, stride, capsules, edge)
            # back at the start: it lies between here and there
            along = (first.x - here.x) * tx + (first.y - here.y) * ty
            across = (first.x - here.x) * here.nx + (first.y - here.y) * here.ny
            ahead = (there.x - here.x) * tx + (there.y - here.y) * ty
            if len(edge) > 3 and 0 <= along <= ahead + 1e-9 and -1 < across < 1 and first.nx * here.nx + first.ny * here.ny > 0.9:
                return edge
            if len(edge) > 100000:
                raise RuntimeError("the edge of the ink does not close")
            edge.append(there)
            stride = STRIDE if here.nx * there.nx + here.ny * there.ny > STRAIGHT else STEP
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
            x, y = _crossing(before, after)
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


def _crossing(a, b):
    """Where the edges of two samples' capsules cross, from the samples, which are almost there."""
    x, y = (a.x + b.x) / 2, (a.y + b.y) / 2
    for _ in range(4):
        rows = []
        for s in (a, b):
            off, (cx, cy, _) = Ink.nearest(x, y, (s.capsule,))
            r = off + s.capsule[5]
            rows.append(((x - cx) / r, (y - cy) / r, off))
        (ax, ay, ao), (bx, by, bo) = rows
        d = ax * by - ay * bx
        x -= (ao * by - ay * bo) / d
        y -= (ax * bo - ao * bx) / d
    return x, y
