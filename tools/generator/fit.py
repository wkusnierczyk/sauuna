"""The smooth edges of the ink (curves.py) as TrueType outlines: whole font units, straight lines and quadratic curves.

A contour is cut where a type designer puts points: at the corners, at both ends of its straight lines, at the extremes,
and, where the edge runs flat about an extreme (as the rounds of this typeface do), at both ends of the flat, which becomes
a straight line. Each curve between two cuts is one chain of quadratic curves with only off-curve points between its ends;
TrueType puts the on-curve points between them halfway, so a chain has no kink, however its points are rounded. It leaves
each end in the edge's own direction.

The points of a chain are chosen among whole units as close to the edge as can be found, in place and in direction, the
direction counting most: the eye sees a bend of half a degree long before it sees half a unit. What the ink has twice, once
mirrored, is fitted once, and mirrored.

The arithmetic keeps to ink.py's rule: + - * / and the square root only.
"""

from math import ceil, floor, sqrt

from curves import distance, unit

EM = 2000            # font units to the em
CAP = 1400           # the cap height
PER = EM / 1000      # units to a thousandth of the em, in which the ink is measured

# In font units. What has to do with rounding is a number of them; what has to do with the size of a shape follows the em.

FLAT = 0.15          # an edge that rises by no more than this, ...
SLOPE = 0.004        # ... and nowhere by more than this for its length (a quarter of a degree), is flat ...
LEVEL = 20 * PER     # ... if it goes on so for this long at least
NEAR = 0.3           # a line that ends this close to a curve's extreme may as well end there
GENTLE = 75 * PER    # the radius from which a side is gentle, beside a round end
PLACE = 0.35         # how far a chain may be off the edge, ...
FAR = 0.55           # (further than this it is bad, however well it runs)
TURN = 0.0052        # ... and its direction off the edge's (0.3 of a degree), to be good enough
WEIGHT = 60.0        # how much the direction counts beside the place: units to a radian; less ...
TIGHT = 7.5 * PER    # ... where the edge bends about as tightly as this radius, or more so: the eye sees less of it there
CORNER = 0.25        # and so much of it at a corner
MOST = 10            # off-curve points in one chain
SHORT = 3.0          # and none closer than this to the next: such a point is worth nothing
BIT = 0.25           # nor, beside a node, closer than this much of the way from the next to the one after
PARTS = 8            # straight pieces a quadratic curve is taken as to find the nearest place on it
HOLD = 2e-3          # how weakly a point is held to where it is, against running away along the edge
SAME = 0.3           # units: closer than this, two places of the spec are one, or mirror images ...
ALONG = 1.0          # ... and these, an end of a flat or of a round, whose place along it says little


class Node:
    """A cut of a contour: its place, the direction out of the ink there (before it, at a `corner`, and `next` after it), and what it is:
    an extreme or an end of a flat, `level` or upright (`plumb`), whose height or x is a line of the glyph, or the end of a
    slanted line. `line`: a straight line runs from here to the next node. `after`: the edge's places from here to the next.
    `knee`: beside an extreme, where a line that begins or ends there leaves the upright: {-1 before, 1 after: its far end}."""

    def __init__(self, x, y, n, corner=False):
        self.x, self.y, self.n, self.corner = x, y, n, corner
        self.level = self.plumb = self.extreme = self.line = False
        self.after, self.knee, self.point = [], {}, None
        self.at, self.next = None, n
        self.options, self.twin = [], None  # at a slanted line's end: the points it may have, and the node whose mirror image it is


def whole(v):
    return floor(v + 0.5)


class Edge:
    """A smooth edge, its places counted around: a place may lie between two, as a fraction."""

    def __init__(self, places):
        self.places, self.size = places, len(places)
        self.images = []  # for each axis it is symmetrical about: which coordinate, twice the axis, each node's mirror image
        self.points = [(p.x * PER, p.y * PER) for p in places]
        self.nodes = self._nodes()

    def _nodes(self):
        found = {}  # by place
        for i, p in enumerate(self.places):
            before = self.places[i - 1]
            if p.corner:
                found[i] = Node(*self.points[i], p.n, corner=True)
                found[i].line = self.places[(i + 1) % self.size].line
                found[i].next = self.places[(i + 1) % self.size].n
            elif not before.corner and (p.line or before.line or p.cut and self._straightens(i)):
                found[i] = Node(*self.points[i], p.n)
                found[i].line = p.line
        for axis in (0, 1):
            self._extremes(axis, found)
        for i in self._inflections(sorted(found), found):
            found[i] = Node(*self.points[i], self.places[i].n)
        order = sorted(found)
        for i in order:
            found[i].at = floor(i)
        for i, between in zip(order, self._stretches(order)):
            found[i].after = between
        return _apart([found[i] for i in order])

    def _stretches(self, order):
        """The places after each of these, up to the next."""
        for k, i in enumerate(order):
            end = order[(k + 1) % len(order)]
            end += self.size if end <= i else 0
            yield [j % self.size for j in range(floor(i) + 1, int(end) + (end != int(end)))]

    def _inflections(self, order, found):
        """Where a curve between two of these places begins to bend the other way, as where a round end runs into the inner side
        of its stroke."""
        out = []
        for i, between in zip(order, self._stretches(order)):
            if found[i].line:
                continue
            way, since, once = 0, None, False
            for a, b in zip(between, between[1:]):
                m, n = self.places[a].n, self.places[b].n
                turn = m[0] * n[1] - m[1] * n[0]
                if abs(turn) < 1e-3:
                    continue
                if way and (turn > 0) != (way > 0):
                    if once:
                        out.append(since)  # one bend the other way a chain follows (`_fit`), a second it does not
                    once = not once
                way, since = turn, b
        return out

    def _straightens(self, i):
        """At place i a round end runs into a gentler side, or one that bends the other way."""
        p, q, o = self.places[i].n, self.places[(i + 1) % self.size].n, self.places[i - 1].n
        if (o[0] * p[1] - o[1] * p[0]) * (p[0] * q[1] - p[1] * q[0]) < 0:
            return True
        for j in (i, i - 1):
            a, b = j % self.size, (j + 1) % self.size
            m, n = self.places[a].n, self.places[b].n
            if abs(m[0] * n[1] - m[1] * n[0]) * GENTLE < distance(self.points[a], self.points[b]):
                return True
        return False

    def _extremes(self, axis, found):
        """Finds where the edge is level (axis 0) or upright (axis 1): flats, which are drawn as straight lines, and extremes
        without one. `axis` is the coordinate of the direction out of the ink that is 0 there."""
        across = 1 - axis  # the coordinate that stands still
        n, places = self.size, self.places
        flats, touching, seeds = [], [], []
        for i, p in enumerate(places):
            a, b, before = p.n[axis], places[(i + 1) % n].n[axis], places[i - 1].n[axis]
            # where the edge only comes close to it and turns away again, as in the middle of an S, comes last
            touch = bool(a and (p.corner or a * b >= 0))
            if touch and (p.corner or not (abs(a) < 0.004 and abs(a) <= abs(b) and abs(a) <= abs(before))):
                continue
            t = a / (a - b) if a * b < 0 else 0.0
            c = self.points[i][across] + t * (self.points[(i + 1) % n][across] - self.points[i][across])
            out = (1 if p.n[across] > 0 else -1) * (1 if self._convex(i, axis) else -1)
            ends = [self._at(self._reach(i, t, c, across, step))[axis] for step in (-1, 1)]
            seeds.append((touch, not (a == 0 and p.given), round(-c * out, 3), -round(abs(ends[1] - ends[0]), 3), i, t, c))
        # and points of the spec where it is exactly so, then the furthest out, first: the small waves of a side as good as
        # straight belong to its extreme; then the longest
        for touch, _, _, _, i, t, c in sorted(seeds):
            if any((i - start) % n <= length for start, length in flats):
                continue
            p, a, b = places[i], places[i].n[axis], places[(i + 1) % n].n[axis]
            back, ahead = self._reach(i, t, c, across, -1), self._reach(i, t, c, across, 1)
            if any(min(_apart_by(back, start + length, n), _apart_by(start, ahead, n)) < 12 and abs(c - level) < 4 * FLAT for start, length, level in touching):
                continue  # the slope of a flat already found
            # the height is that of the points the spec gives, which it has equal where the design has
            given = [self.points[j % n][across] for j in range(ceil(back), floor(ahead) + 1) if places[j % n].given]
            if given:
                side = 1 if p.n[across] > 0 else -1
                bend = 1 if self._convex(i, axis) else -1
                c = max(given, key=lambda v: v * side * bend)
                back, ahead = self._reach(i, t, c, across, -1), self._reach(i, t, c, across, 1)
            x, y = self._at(back)
            far = self._at(ahead)
            long = abs(far[axis] - (x, y)[axis])
            normal = (0.0, 1.0 if p.n[1] > 0 else -1.0) if axis == 0 else (1.0 if p.n[0] > 0 else -1.0, 0.0)
            if long >= LEVEL:
                flats.append((floor(back) % n, ahead - floor(back)))
                touching.append((back % n, ahead - back, c))
                for j in [j for j in found if (j - back) % n <= ahead - back and not found[j].corner]:
                    del found[j]
                for at, line in ((back, True), (ahead, False)):
                    j = at % n
                    if places[int(j) - 1].corner and j == int(j) and line:
                        node = found[(int(j) - 1) % n]
                    elif j in found:
                        node = found[j]
                    else:
                        node = found[j] = Node(*self._at(at), normal)
                    node.line = node.line or line
                    if axis == 0:
                        node.level, node.y = True, c
                    else:
                        node.plumb, node.x = True, c
            elif a * b < 0 or a == 0 and self._sign(i, axis, -1) * self._sign(i, axis, 1) < 0:
                at = (i + t) % n
                place = self._at(i + t)
                node = found.get(at) or Node(*place, normal)
                found[at] = node
                node.extreme = True
                if axis == 0:
                    node.level, node.y = True, c
                else:
                    node.plumb, node.x = True, c

    def _sign(self, i, axis, step):
        """Which way the edge leans, along that coordinate, beside place i; 0 at a corner."""
        for k in range(1, self.size):
            j = (i + k * step) % self.size
            if self.places[j if step < 0 else j - 1].corner:
                return 0
            if self.places[j].n[axis]:
                return 1 if self.places[j].n[axis] > 0 else -1
        return 0

    def _convex(self, i, axis):
        """The edge bends around the ink at place i, not around a hole."""
        for k in range(1, self.size // 2):
            a, b = self.places[(i - k) % self.size].n, self.places[(i + k) % self.size].n
            turn = a[0] * b[1] - a[1] * b[0]
            if abs(turn) > 1e-3:
                return turn < 0
        return True

    def _at(self, i):
        j = floor(i)
        a, b, t = self.points[j % self.size], self.points[(j + 1) % self.size], i - j
        return a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])

    def _reach(self, i, t, c, across, step):
        """How far from place i + t the edge stays within FLAT of the height c, going by `step`: a place. A corner ends it, and
        a circle's beginning."""
        last, before, steep = i + t, 0.0, 0.0
        j = ceil(last) if step > 0 else floor(last)
        while abs(j - i) < self.size:
            here, behind = self.places[j % self.size], self.places[(j - 1) % self.size]
            off = abs(self.points[j % self.size][across] - c)
            slope = abs(here.n[1 - across])
            if off > FLAT and (behind if step > 0 else here).line:
                return last  # a straight line that leans, however little, is flat nowhere: one line, not a flat and a slant
            if off > FLAT or slope > SLOPE:
                far = min([(FLAT - before) / (off - before)] if off > FLAT else [1.0], default=1.0)
                if slope > SLOPE:
                    far = min(far, (SLOPE - steep) / (slope - steep))
                return last + (j - last) * far
            steep = slope
            if (here.corner if step > 0 else behind.corner) or here.cut and (here.round if step > 0 else behind.round):
                return j
            last, before = j, off
            j += step
        return j


def _apart_by(a, b, n):
    """How many places are between two, counted around, the short way."""
    return min((a - b) % n, (b - a) % n)


def _apart(nodes):
    """The nodes without those that say nothing beside another."""
    i = 0
    while i < len(nodes) and len(nodes) > 2:
        a, b = nodes[i], nodes[(i + 1) % len(nodes)]
        near = distance((a.x, a.y), (b.x, b.y))
        if a.corner and b.corner and near < 1.5 * PER:
            a.line, a.after, a.next = b.line, b.after, b.next
            nodes.remove(b)
            i = 0
            continue
        if a.corner != b.corner and not a.line and near < 10 * PER:
            # an extreme, or the end of a flat, beside a corner that is as far out
            corner, other = (a, b) if a.corner else (b, a)
            if (other.level and abs(a.y - b.y) < 0.1 * PER or other.plumb and abs(a.x - b.x) < 0.1 * PER):
                if other.level:
                    corner.level, corner.y = True, other.y
                else:
                    corner.plumb, corner.x = True, other.x
                _drop(nodes, a if other is a else b, a, b)
                i = 0
                continue
        if a.corner != b.corner and not a.line and near < (1.5 if a.level or a.plumb or b.level or b.plumb else 3) * PER:
            # (a point that may slide along the edge could pass the corner from further off than one that lies fast)
            # what lies between a corner and the end of a curve or a line right beside it is nothing to draw
            if a.corner:
                a.line, a.after, a.next = b.line, b.after, b.next
                nodes.remove(b)
            else:
                nodes.remove(a)
            i = 0
            continue
        if b.line and not a.line and near < 10 * PER and (a.level and b.level and abs(a.y - b.y) < FLAT or a.plumb and b.plumb and abs(a.x - b.x) < FLAT) \
                and not a.corner and not b.corner and nodes[i - 1].line and len(nodes) > 3:
            # two flats that are one
            nodes[i - 1].after += a.after + b.after
            nodes.remove(a)
            nodes.remove(b)
            i = 0
            continue
        if not a.line and near < 6 * PER:
            # a round end's last bit, up to where a gentle side or a line begins: too short for a curve of its own
            for gone, other, line, beside in ((a, b, nodes[i - 1].line, b.line), (b, a, b.line, nodes[i - 1].line)):
                if (near < 3 * PER and (other.level or other.plumb) or beside and not other.corner) and not line and not gone.corner and not gone.level and not gone.plumb:
                    _merge(nodes, gone)
                    break
            else:
                gone = None
            if gone:
                i = 0
                continue
        slanted = [n for n in (a, b) if not n.corner and not n.level and not n.plumb]
        if not a.line and len(slanted) == 1 and near < 10 * PER:
            # a line that ends beside an extreme of the round end it runs into, and could as well end there
            end, other = (a, b) if slanted[0] is a else (b, a)
            off = (other.x - end.x) * end.n[0] + (other.y - end.y) * end.n[1]
            if other.extreme and abs(off) < NEAR:
                other.knee[1 if end is b else -1] = (end.x, end.y, end.n)
                _drop(nodes, end, a, b)
                i = 0
                continue
        i += 1
    return nodes


def _merge(nodes, gone):
    """Takes a node out of the middle of a curve."""
    before = nodes[nodes.index(gone) - 1]
    before.after = before.after + [gone.at] + gone.after
    nodes.remove(gone)


def _drop(nodes, gone, a, b):
    """Takes one of two nodes that follow each other away; the line and the places on its far side are the other's now."""
    if gone is b:
        a.line, a.after, a.next = b.line, b.after, b.next
    nodes.remove(gone)


class Heights:
    """Rounds the heights of level edges, the whole font's together: those the spec has equal come out equal, also where
    they lie halfway between two units. `lines` are the spec's own heights, the baseline, the x-height and such, which
    decide for what lies on them."""

    SAME = 0.002 * PER  # two sums of numbers with the spec's 6 decimals are this close if they are one height

    def __init__(self, values, lines):
        self.rounded, group = {}, None
        for v in sorted(set(values)):
            if group is None or v - group > self.SAME:
                group = next((line for line in lines if -self.SAME < v - line < self.SAME), v)
            self.rounded[v] = self.whole(group)

    @classmethod
    def whole(cls, v):
        """The nearest unit; from halfway up, whatever the last bits of a sum say."""
        return whole(v + cls.SAME)

    def __getitem__(self, value):
        return self.rounded[value]


class Mirrors:
    """The upright axes that contours of one glyph are symmetrical about, each at a whole or a half unit, the same for all the
    contours that share it, so that what is as thick on both sides stays so."""

    def __init__(self, edges):
        self.axes = []  # [the axis, twice it in the font]
        found = [(mirror(edge.nodes, 0), edge) for edge in edges]
        for c, _ in found:
            if c is None or any(abs(c - axis[0]) < SAME for axis in self.axes):
                continue
            nodes = [n for d, e in found if d is not None and abs(d - c) < SAME for n in e.nodes]
            round_dot = any(dot(e.nodes) for d, e in found if d is not None and abs(d - c) < SAME)  # its middle is whole
            wide = [c - n.x for n in nodes if n.plumb and c - n.x > SAME]
            stem = [w for w in wide if w < CAP / 8]  # both sides of a stem that stands on the axis
            choices = [t for t in (floor(2 * c), floor(2 * c) + 1) if not (round_dot and t % 2)] or [2 * whole(c)]
            # a stem must be as wide as every other, and shows twice what is wrong with its half: it comes first
            self.axes.append((c, min(choices, key=lambda t: (max([floor(4 * abs(half(t, w) - w)) for w in stem], default=0),
                                                             abs(t / 2 - c) + max([abs(half(t, w) - w) for w in wide], default=0.0)))))

    def __getitem__(self, c):
        return next(twice for axis, twice in self.axes if abs(c - axis) < SAME)


def dot(nodes):
    """The contour is a circle."""
    return len(nodes) == 4 and all(n.extreme for n in nodes) and abs(
        max(n.x for n in nodes) - min(n.x for n in nodes) - max(n.y for n in nodes) + min(n.y for n in nodes)) < SAME


def half(twice, wide):
    """What is nearest to `wide` among the distances of whole units from an axis at half of `twice`."""
    return whole(wide - (twice % 2) / 2) + (twice % 2) / 2


def mirror(nodes, k):
    """The axis the nodes are symmetrical about, x (k = 0) or y, or None."""
    along = [(n.x, n.y)[k] for n in nodes]
    c = (min(along) + max(along)) / 2
    for n in nodes:
        x, y = (2 * c - n.x, n.y) if k == 0 else (n.x, 2 * c - n.y)
        if _image(nodes, n, x, y) is None:
            return None
    return c


def _image(nodes, node, x, y):
    """Which node is the image of this one, which would be at (x, y); or None."""
    found = [(distance((x, y), (m.x, m.y)), j) for j, m in enumerate(nodes) if m.corner == node.corner]
    off, j = min(found)
    return j if off < (SAME if node.corner else ALONG) else None


def place(edge, heights, mirrors):
    """Gives every node its point in the font: whole units, or a half where an extreme of a round lies in the middle between two
    whole ones (it is then no point of its own: the points beside it are as far on either side)."""
    nodes = edge.nodes
    for i, n in enumerate(nodes):
        x, y = heights.whole(n.x), heights[n.y] if n.level else whole(n.y)
        if not n.corner and not n.level and not n.plumb:
            n.options = _on_line(n)
            x, y = n.options[0]
        n.point = x, y
    cx, cy = mirror(nodes, 0), mirror(nodes, 1)
    edge.images = []
    for k, c in ((0, cx), (1, cy)):
        if c is None:
            continue
        if k == 0:
            twice = mirrors[c]
        else:
            top, bottom = max(nodes, key=lambda n: n.y), min(nodes, key=lambda n: n.y)
            if dot(nodes):
                # as high as it is wide, all dots of a size alike, standing on the height of its lowest point
                wide = whole((top.y - bottom.y) / 2)
                for n in nodes:
                    x = mirrors[cx] // 2 + (0 if n.level else wide if n.x > cx else -wide)
                    n.point = x, bottom.point[1] + (wide if n.plumb else 2 * wide if n is top else 0)
            twice = top.point[1] + bottom.point[1]
        edge.images.append((k, twice, _images(nodes, k, c), c))
        for n in nodes:
            if k == 0 and c - n.x > SAME and not n.options:
                n.point = _with(n.point, k, int(twice / 2 - half(twice, c - n.x)))
        for n in nodes:
            here = (n.x, n.y)[k]
            if abs(here - c) < SAME:
                n.point = _with(n.point, k, twice // 2 if twice % 2 == 0 else twice // 2 if n.corner else twice / 2)
            elif here > c:
                twin = nodes[_image(nodes, n, *((2 * c - n.x, n.y) if k == 0 else (n.x, 2 * c - n.y)))]
                n.twin = twin, k, twice
                n.point = _with(n.point, k, twice - twin.point[k])
    # an extreme in the middle of a round end
    for i, n in enumerate(nodes):
        a, b = nodes[i - 1], nodes[(i + 1) % len(nodes)]
        k = 0 if n.level else 1
        if n.extreme and not n.corner and not n.knee and a is not b:
            here, before, after = [(m.x, m.y)[k] for m in (n, a, b)]
            if abs(before + after - 2 * here) < 2 * SAME and all((m.plumb, m.level)[k] and not m.corner for m in (a, b)) and before != after:
                both = a.point[k] + b.point[k]
                n.point = _with(n.point, k, both // 2 if both % 2 == 0 else both / 2)


def _weights(data):
    """How much the direction counts at each place, by how tightly the edge bends there."""
    out = []
    for k, d in enumerate(data):
        a, b = data[max(0, k - 1)], data[min(len(data) - 1, k + 1)]
        turn, far = distance(a[2:4], b[2:4]), distance(a, b)
        out.append(WEIGHT * far / (far + TIGHT * turn) if far else WEIGHT)
    return out


def _images(nodes, k, c):
    """For each node, which is its mirror image."""
    return [_image(nodes, n, *((2 * c - n.x, n.y) if k == 0 else (n.x, 2 * c - n.y))) for n in nodes]


def _with(point, k, value):
    return (value, point[1]) if k == 0 else (point[0], value)


def _on_line(node):
    """The whole units nearest to the line that ends at a node, not far from its end: the best first."""
    tx, ty = node.n[1], -node.n[0]
    found = set()
    for step in range(-6, 7):
        x, y = node.x + step * tx, node.y + step * ty
        for p in ((floor(x), floor(y)), (floor(x) + 1, floor(y)), (floor(x), floor(y) + 1), (floor(x) + 1, floor(y) + 1)):
            off = abs((p[0] - node.x) * node.n[0] + (p[1] - node.y) * node.n[1])
            if off <= 0.35:
                found.add((off + 0.02 * abs((p[0] - node.x) * tx + (p[1] - node.y) * ty), p))
    return [p for _, p in sorted(found)][:12] or [(whole(node.x), whole(node.y))]


class Fitter:
    """Fits the curves of a font, one like another only once: mirrored or run the other way, a curve gets the same points."""

    def __init__(self):
        self.known = {}

    def contour(self, edge):
        """A placed edge as a closed contour: [(x, y, on the curve or not)]."""
        points = self._contour(edge)
        if any(x % 1 or y % 1 for x, y, _ in points) or not any(on for _, _, on in points):
            # an extreme between two units whose sides are not alike after all, or nothing but such: they take one of the two
            for n in edge.nodes:
                n.point = int(n.point[0]), int(n.point[1])
            points = self._contour(edge)
        return [(int(x), int(y), on) for x, y, on in points]

    def _contour(self, edge):
        nodes, points = edge.nodes, []
        self._slanted(edge)
        drawn = {}
        for i, a in enumerate(nodes):
            drawn[i] = self._image(edge, i, drawn)
            if drawn[i] is None and a.line:
                b = nodes[(i + 1) % len(nodes)]
                drawn[i] = [_knee(n, n.knee[k], other) for n, k, other in ((a, 1, b), (b, -1, a)) if k in n.knee]
                drawn[i] = [k for k in drawn[i] if k]
            elif drawn[i] is None:
                drawn[i] = self._between(edge, i)[0]
            points += [(*a.point, True), *((*p, False) for p in drawn[i])]
        return _tidy(points)

    @staticmethod
    def _image(edge, i, drawn):
        """The points after node i as the mirror image of some already drawn, if the contour is symmetrical."""
        nodes = edge.nodes
        for k, twice, images, _ in edge.images:
            j = images[(i + 1) % len(nodes)]
            ends = [(nodes[i], nodes[(j + 1) % len(nodes)]), (nodes[(i + 1) % len(nodes)], nodes[j])]
            if j in drawn and images[i] == (j + 1) % len(nodes) and all(n.point == _with(m.point, k, twice - m.point[k]) for n, m in ends):
                return [_with(p, k, twice - p[k]) for p in reversed(drawn[j])]
        return None

    def _between(self, edge, i, roughly=False):
        """The points between node i and the next, and how well they fit; or, `roughly`, about how well they would."""
        nodes = edge.nodes
        a, b = nodes[i], nodes[(i + 1) % len(nodes)]
        return self._curve(self._moved(edge, a, b), a.point, b.point, *self._ways(nodes, i), roughly)

    def _slanted(self, edge):
        """Chooses the points of the slanted lines' ends, each where the curve beside it fits best."""
        nodes = edge.nodes
        for i, n in enumerate(nodes):
            if n.options and not n.twin and not (n.line and nodes[i - 1].line):
                beside = [k for k in ((i - 1) % len(nodes), i) if not nodes[k].line]

                def cost(option, roughly):
                    n.point = option
                    return max(self._between(edge, k, roughly)[1] for k in beside)

                near = [(m.point, distance((m.x, m.y), (n.x, n.y))) for m in (nodes[i - 1], nodes[(i + 1) % len(nodes)])]
                options = [p for p in n.options if all(distance(p, q) > max(2, far * 0.6) for q, far in near)] or n.options[:1]
                order = sorted(options, key=lambda option: round(cost(option, True), 6))
                if cost(order[0], True) > 1.5:
                    rest = order[5:]
                    order = sorted(order[:5], key=lambda option: round(cost(option, False), 6))
                    if cost(order[0], False) > 2:
                        order = sorted(order[:1] + rest, key=lambda option: round(cost(option, False), 6))
                n.point = order[0]
        for n in nodes:
            if n.options:
                self._twin(n)
        # where a round end runs into a curve, the outline may do without a point of its own
        for n in [n for i, n in enumerate(nodes) if n.options and not n.twin and not n.line and not nodes[i - 1].line]:
            i = nodes.index(n)
            apart = max(self._between(edge, k)[1] for k in ((i - 1) % len(nodes), i))
            if apart <= 1.5:
                continue
            before = nodes[i - 1]
            places = before.after
            _merge(nodes, n)
            if self._between(edge, nodes.index(before))[1] < apart * 0.9:
                for m in [m for m in nodes if self._root(m) is n]:
                    _merge(nodes, m)
                edge.images = [(k, twice, _images(nodes, k, c), c) for k, twice, _, c in edge.images]
            else:
                nodes.insert(i, n)
                before.after = places

    @staticmethod
    def _root(node):
        while node.twin:
            node = node.twin[0]
        return node

    def _twin(self, node):
        """Puts a slanted line's end where the mirror image of its twin is."""
        if node.twin:
            twin, k, twice = node.twin
            self._twin(twin)
            node.point = _with(twin.point, k, twice - twin.point[k])

    @staticmethod
    def _moved(edge, a, b):
        """The edge's places between two nodes, moved with them to their points: beside a line only as far as the point is off
        the edge, since along the line the point may be anywhere."""
        shifts = []
        for n in (a, b):
            x, y = n.point[0] - n.x, n.point[1] - n.y
            if not n.corner and not n.extreme:
                off = x * n.n[0] + y * n.n[1]
                x, y = off * n.n[0], off * n.n[1]
            shifts.append((x, y))
        (ax, ay), (bx, by) = shifts
        data = [(*edge.points[i], *edge.places[i].n) for i in a.after]
        # with the nodes themselves: where the curve begins counts too
        data = [(a.x, a.y, *a.next), *data, (b.x, b.y, *b.n)]
        way, last = [], (a.x, a.y)
        for d in data:
            way.append((way[-1] if way else 0.0) + distance(last, d))
            last = d
        length = (way[-1] if way else 0.0) + distance(last, (b.x, b.y))
        data = [(x + ax + (bx - ax) * w / length, y + ay + (by - ay) * w / length, nx, ny) for (x, y, nx, ny), w in zip(data, way)]
        # as many places as say something: none far from the next, nor nearer than the edge turns
        fine = data[:1]
        for d in data[1:-1]:
            far, turn = distance(fine[-1], d), distance(fine[-1][2:4], d[2:4])
            if far > 25:
                fine += _finer([fine[-1], d])[1:]
            elif far > 12 or turn > 0.03:
                fine.append(d)
        fine += data[-1:] if len(data) > 1 else []
        data = [(*d, weight) for d, weight in zip(fine, _weights(fine))]
        # none that a point moved along the edge has passed
        data = [d for d in data if (d[0] - a.point[0]) * d[3] - (d[1] - a.point[1]) * d[2] > 0.5
                and (b.point[0] - d[0]) * d[3] - (b.point[1] - d[1]) * d[2] > 0.5]
        # with the nodes themselves: where the curve begins counts too, if less at a corner, where nothing goes on from it
        ends = [data[k][4] * (CORNER if n.corner else 1.0) for k, n in ((0, a), (-1, b))] if data else []
        return [(*a.point, *a.next, ends[0]), *data, (*b.point, *b.n, ends[1])] if data else []

    @staticmethod
    def _ways(nodes, i):
        """The directions the curve from node i leaves and arrives in: None at a corner; beside a line, the line's as rounded."""
        a, b = nodes[i], nodes[(i + 1) % len(nodes)]
        ways = []
        for n, p, q in ((a, nodes[i - 1], a), (b, b, nodes[(i + 2) % len(nodes)])):
            if n.corner:
                ways.append(None)
            elif p.line and not n.level and not n.plumb:
                ways.append(unit(q.point[0] - p.point[0], q.point[1] - p.point[1]))
            else:
                ways.append((n.n[1], -n.n[0]))
        return ways

    def _curve(self, data, first, last, start, end, roughly):
        """The points between two placed nodes, `first` and `last`, and their cost (`_fit`)."""
        if not data or distance(first, last) < 3:
            return [], 0.0
        origin, turned, sx, sy = self._one_way(data, first, last, start, end)
        if turned:
            data, first, last, start, end = data[::-1], last, first, end and (-end[0], -end[1]), start and (-start[0], -start[1])
        # seen from its first node, which keeps its half unit if it has one
        half = origin[0] % 1, origin[1] % 1
        # the directions out of the ink, or into it, so that a quarter turn clockwise from them still leads along the curve
        side = -sx * sy if turned else sx * sy
        shape = [(half[0] + sx * (x - origin[0]), half[1] + sy * (y - origin[1]), side * sx * nx, side * sy * ny, *more) for x, y, nx, ny, *more in data]
        end_point = half[0] + sx * (last[0] - origin[0]), half[1] + sy * (last[1] - origin[1])
        ways = [w and (sx * w[0], sy * w[1]) for w in (start, end)]
        found = self._known(shape, half, end_point, ways, roughly)
        points = [(origin[0] + sx * (x - half[0]), origin[1] + sy * (y - half[1])) for x, y in found[0]]
        return points[::-1] if turned else points, found[1]

    @staticmethod
    def _one_way(data, first, last, start, end):
        """How to look at a curve so that its mirror images, and the curve run the other way, look the same: from which end, and
        with which coordinates turned round (-1)."""
        ways = start or (data[0][3], -data[0][2]), end or (data[-1][3], -data[-1][2])
        flat = round(abs(ways[0][0]) - abs(ways[1][0]), 2)
        # from the end where it is more level; if both are as level, from the one where it bends less
        if not flat:
            middle = len(data) // 2
            flat = round(distance(data[-1][2:4], data[middle][2:4]) - distance(data[0][2:4], data[middle][2:4]), 2)
        turned = flat < 0
        origin, other = (last, first) if turned else (first, last)
        dx, dy = other[0] - origin[0], other[1] - origin[1]
        if abs(dx) < 1:
            dx = _sum(d[0] - origin[0] for d in data)
        if abs(dy) < 1:
            dy = _sum(d[1] - origin[1] for d in data)
        return origin, turned, 1 if dx >= 0 else -1, 1 if dy >= 0 else -1

    def _known(self, data, first, last, ways, roughly):
        """`_fit`, once for curves that are as good as one."""
        same = self.known.setdefault((roughly, first, last), [])
        for old, old_ways, found in same:
            if len(old) == len(data) and all((v is None) == (w is None) and (v is None or distance(v, w) < 2e-3) for v, w in zip(ways, old_ways)) \
                    and all(distance(d, e) < 1 for d, e in zip(old, data)):
                return found
        found = _fit(data, first, last, *ways, roughly)
        same.append((data, ways, found))
        return found


def _knee(node, knee, other):
    """The point where a line from an extreme to another node leaves the upright: where that and the line cross. The turn, of a few
    degrees, is a curve's then."""
    x, y, n = knee
    ax, ay = node.point
    bx, by = other.point
    if node.plumb:
        if not n[1]:
            return None
        at = ax, whole(y - (ax - x) * n[0] / n[1])
        ahead, whole_way = at[1] - ay, by - ay
    else:
        if not n[0]:
            return None
        at = whole(x - (ay - y) * n[1] / n[0]), ay
        ahead, whole_way = at[0] - ax, bx - ax
    return at if ahead * whole_way > 0 and abs(whole_way) > 4 * abs(ahead) >= 8 else None


def _tidy(points):
    """Without points that say nothing: a repeated one, one within a straight line, and one on the curve in the middle between
    two off it where TrueType puts one by itself and the font cannot, at a half of a unit."""
    points = [p for i, p in enumerate(points) if p[:2] != points[i - 1][:2]]
    i = 0
    while i < len(points) and len(points) > 3:
        (ax, ay, a), (bx, by, b), (cx, cy, c) = points[i - 1], points[i], points[(i + 1) % len(points)]
        if a and b and c and (bx - ax) * (cy - by) == (by - ay) * (cx - bx) and (bx - ax) * (cx - bx) + (by - ay) * (cy - by) > 0:
            del points[i]
        elif b and (bx != int(bx) or by != int(by)):
            if a or c or ax + cx != 2 * bx or ay + cy != 2 * by:
                return points
            del points[i]
        else:
            i += 1
    return points


def _turned(data):
    """How far the edge has come at each place, its turning counting most, so points go where it turns."""
    out, total, before = [], 0.0, data[0]
    for d in data:
        total += distance(before[2:4], d[2:4]) + distance(before, d) * 0.0005
        out.append(total)
        before = d
    return out


def _meet(p, v, q, w):
    """Where the lines from p along v and from q along w cross, if ahead of p and behind q; or None."""
    d = v[0] * w[1] - v[1] * w[0]
    if -0.02 < d < 0.02:
        return None
    x, y = q[0] - p[0], q[1] - p[1]
    s, t = (x * w[1] - y * w[0]) / d, (x * v[1] - y * v[0]) / d
    return (p[0] + s * v[0], p[1] + s * v[1]) if s > 0 > t else None


def _fit(data, first, last, start, end, roughly=False):
    """The off-curve points of a curve from `first` to `last`, in whole units: as few as are good enough, or the best there
    are; and their cost, 1 being just good enough."""
    best = None
    # with the bends, the directions the curve sets out and arrives in, also at a corner
    bend = *_bend(data), start or (data[0][3], -data[0][2]), end or (data[-1][3], -data[-1][2])
    straight = _straight(data, first, last, start, end)
    if straight <= 1:
        return [], straight
    alike = _own_mirror(data, first, last, start, end)
    for guesses in _guesses(data, first, last, start, end, bend):
        since = 0
        for points in guesses:
            for _ in range(6):
                if _improve(data, points, first, last, start, end) < 0.05:
                    break
            since += 1
            for candidate in _whole(data, points, first, last, start, end, bend, alike):
                cost = _cost(data, candidate, first, last)
                if best is None or cost < best[0] * 0.9:
                    best, since = (cost, candidate), 0
            if best and (best[0] <= 1 or since >= 3):
                break
        if best and best[0] <= 1 or roughly:
            break
    return (best[1], best[0]) if best and best[0] < straight else ([], straight)


def _straight(data, first, last, start, end):
    """The cost of a straight line in place of the curve."""
    way = unit(last[0] - first[0], last[1] - first[1])
    off = max(abs((x - first[0]) * way[1] - (y - first[1]) * way[0]) for x, y, *_ in data)
    turns = [abs(way[0] * nx + way[1] * ny) * weight / WEIGHT for _, _, nx, ny, weight in data]
    turns += [abs(way[0] * w[1] - way[1] * w[0]) for w in (start, end) if w]
    return max(off / PLACE, max(turns) / TURN)


def _cost(data, points, first, last):
    off, turn = _errors(data, points, first, last)
    return max(off / PLACE, turn / TURN) + (20 * (off - FAR) if off > FAR else 0.0)


def _guesses(data, first, last, start, end, bend):
    """Points to begin with, few first, in one or two ways."""
    ways, k = bend[:2]
    if len(ways) < 2:
        yield _chains(data, first, last, start, end)
        k = min(range(len(data)), key=lambda i: data[i][4])
        if data[k][4] > WEIGHT * 0.7:
            return
    # Where the curve bends one way, then the other, or has its tightest bend, it is cut, each part is fitted by itself, and
    # the two are joined in the edge's direction there.
    if 0 < k < len(data) - 1:
        x, y, nx, ny = data[k][:4]
        halves = []
        for part, a, b, v, w in ((data[:k], first, (x, y), start, (ny, -nx)), (data[k + 1:], (x, y), last, (ny, -nx), end)):
            found = []
            for points in _chains(part, a, b, v, w):
                for _ in range(3):
                    _improve(part, points, a, b, v, w)
                if _onward([a, *points, b]):
                    found.append(points)
                    if len(found) > 1 and _cost(part, found[-2], a, b) <= 1:
                        break
            halves.append(found[-2:] or [[]])
        yield ([*one, *other] for one in halves[0] for other in halves[1] if one or other)


def _chains(data, first, last, start, end):
    for n in _counts(data, first, last):
        points = _guess(data, first, last, start, end, n) or _even(data, first, last, start, end, n)
        if points:
            yield points


def _counts(data, first, last):
    """How many points are worth a try."""
    return range(max(1, int(distance(data[0][2:4], data[-1][2:4]) / 0.7)), min(MOST, 2 + int(distance(first, last) / 12)) + 1)


def _bend(data):
    """Which way the curve bends, -1 clockwise and 1 the other way: a list of the one or two ways it does, and the place where the
    second begins."""
    ways, at = [], None
    for k, (a, b) in enumerate(zip(data, data[1:])):
        turn = a[2] * b[3] - a[3] * b[2]
        way = 1 if turn > 0 else -1
        if abs(turn) > 1e-3 and (not ways or way != ways[-1]):
            ways.append(way)
            if len(ways) == 2:
                at = k
    return (ways[:2], at) if len(ways) < 3 and at not in (0, len(data) - 1) else ([], None)


def _own_mirror(data, first, last, start, end):
    """The curve is its own mirror image about the slanted line between its ends' directions, as a quarter of a circle is: gives
    the signs (sx, sy) with which a point p seen from `first` is mirrored to (dx - sx sy py, dy - sx sy px); or None."""
    dx, dy = last[0] - first[0], last[1] - first[1]
    if abs(dx) != abs(dy) or not dx or start is None or end is None:
        return None
    s = 1 if dx * dy > 0 else -1
    for d, e in zip(data, reversed(data)):
        x, y = d[0] - first[0], d[1] - first[1]
        if distance((dx - s * y, dy - s * x), (e[0] - first[0], e[1] - first[1])) > 2 * SAME:
            return None
    return s


def _guess(data, first, last, start, end, n):
    """n points to begin with. The tangents of the edge at the places where the chain touches it cross at the chain's points; each
    such place lies in the middle between two of them. That leaves one choice, how far the first point is from the first
    node, and it is made so that the last lies on the last tangent."""
    start, end = start or (data[0][3], -data[0][2]), end or (data[-1][3], -data[-1][2])
    if n == 1:
        q = _meet(first, start, last, end)
        return [q] if q else None
    line = _finer(_finer(_finer([(*first, -start[1], start[0]), *(d[:4] for d in data), (*last, -end[1], end[0])])))
    side = 1 if start[0] * end[1] - start[1] * end[0] > 0 else -1

    def past(q):
        """How far q is on the near side of the last tangent."""
        return ((q[0] - last[0]) * end[1] - (q[1] - last[1]) * end[0]) * near

    near = 1 if (first[0] - last[0]) * end[1] - (first[1] - last[1]) * end[0] > 0 else -1

    def chain(step):
        """The points for a first one so far away, and whether they come to the last tangent too early."""
        points, at, way, here = [], 0, start, first
        while True:
            q = here[0] + step * way[0], here[1] + step * way[1]
            points.append(q)
            if past(q) <= 0:
                return points, len(points) < n + 1
            if len(points) == n:
                return points, False
            # where the other tangent from q touches the edge: from outside every tangent before to inside those after
            before = None
            for j in range(at + 1, len(line)):
                x, y, nx, ny = line[j]
                out = -side * ((q[0] - x) * nx + (q[1] - y) * ny)
                if out > 0:
                    before = out
                elif before is not None:
                    break
            else:
                return points, True
            t = before / (before - out)
            a, b = line[j - 1], line[j]
            here = a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])
            step, at = distance(here, q), j - 1
            if not step:
                return points, False
            way = unit(here[0] - q[0], here[1] - q[1])

    low, high = 0.0, 2 * distance(first, last)
    for _ in range(40):
        middle = (low + high) / 2
        if chain(middle)[1]:
            high = middle
        else:
            low = middle
    points, _ = chain(low)
    return points if len(points) == n and _onward([first, *points, last]) else None


def _finer(data):
    """The places with one more between every two, on the smooth curve through them."""
    out = []
    for a, b in zip(data, data[1:]):
        out.append(a)
        h = distance(a, b)
        if h < 1:
            continue
        v, w = (a[3], -a[2]), (b[3], -b[2])
        x, y = (a[0] + b[0]) / 2 + h / 8 * (v[0] - w[0]), (a[1] + b[1]) / 2 + h / 8 * (v[1] - w[1])
        way = unit(1.5 * (b[0] - a[0]) / h - (v[0] + w[0]) / 4, 1.5 * (b[1] - a[1]) / h - (v[1] + w[1]) / 4)
        out.append((x, y, -way[1], way[0], *((p + q) / 2 for p, q in zip(a[4:], b[4:]))))
    return [*out, data[-1]]


def _onward(line):
    """The points never go back."""
    return all((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) > 0 for a, b, c in zip(line, line[1:], line[2:]))


def _even(data, first, last, start, end, n):
    """n points to begin with where `_guess` finds none: the crossings of tangents taken evenly along the edge's turning."""
    turned = _turned(data)
    touch = [(first, start or (data[0][3], -data[0][2]))]
    for i in range(1, n):
        k = next(k for k in range(len(data)) if turned[k] >= turned[-1] * i / n)
        touch.append((data[k][:2], (data[k][3], -data[k][2])))
    touch.append((last, end or (data[-1][3], -data[-1][2])))
    points = [_meet(p, v, q, w) or ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for (p, v), (q, w) in zip(touch, touch[1:])]
    if n == 1 and start and end and not _meet(first, start, last, end):
        return None
    for i, way, anchor in ((0, start, first), (n - 1, end, last)):
        if way and n > 1:
            t = (points[i][0] - anchor[0]) * way[0] + (points[i][1] - anchor[1]) * way[1]
            points[i] = anchor[0] + t * way[0], anchor[1] + t * way[1]
    return points


def _pieces(points, first, last):
    """The chain's quadratic curves, each as three points."""
    on = [first] + [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in zip(points, points[1:])] + [last]
    return list(zip(on, points, on[1:]))


def _feet(data, points, first, last):
    """For each place of the edge, the place of the chain nearest to it: (which curve, its parameter)."""
    flat = []
    for k, (a, q, b) in enumerate(_pieces(points, first, last)):
        for i in range(PARTS if k + 1 < len(points) else PARTS + 1):
            t = i / PARTS
            u = 1 - t
            flat.append((k, t, u * u * a[0] + 2 * t * u * q[0] + t * t * b[0], u * u * a[1] + 2 * t * u * q[1] + t * t * b[1]))
    j, feet = 0, []
    for x, y, *_ in data:
        best = None
        i = j
        while i < len(flat) - 1:
            _, _, ax, ay = flat[i]
            _, _, bx, by = flat[i + 1]
            dx, dy = bx - ax, by - ay
            n = dx * dx + dy * dy
            s = ((x - ax) * dx + (y - ay) * dy) / n if n else 0.0
            s = 0.0 if s < 0 else 1.0 if s > 1 else s
            ex, ey = ax + s * dx - x, ay + s * dy - y
            off = ex * ex + ey * ey
            if best is None or off < best[0]:
                best = off, i, s
            elif i > best[1] + PARTS:
                break
            i += 1
        _, j, s = best
        feet.append((flat[j][0], flat[j][1] + s / PARTS))
    return feet


def _rows(data, points, first, last):
    """What is wrong with the chain, place by place, in units: [(how much, [(point, x share, y share), ...]), ...], first how far it
    is out from the edge, then how far its direction is from the edge's, by WEIGHT. The shares are what a move of a point
    adds."""
    n, out = len(points), []
    pieces = _pieces(points, first, last)
    for (x, y, nx, ny, weight), (k, t) in zip(data, _feet(data, points, first, last)):
        a, q, b = pieces[k]
        u = 1 - t
        # the place, then its derivative: shares of the curve's three points
        dx = 2 * (u * (q[0] - a[0]) + t * (b[0] - q[0]))
        dy = 2 * (u * (q[1] - a[1]) + t * (b[1] - q[1]))
        speed = sqrt(dx * dx + dy * dy) or 1.0
        for wa, wq, wb, scale, about in ((u * u, 2 * t * u, t * t, 1.0, True), (-2 * u, 2 * (u - t), 2 * t, weight / speed, False)):
            px = wa * a[0] + wq * q[0] + wb * b[0] - (x if about else 0.0)
            py = wa * a[1] + wq * q[1] + wb * b[1] - (y if about else 0.0)
            shares = []
            if k > 0:
                shares.append((k - 1, wa / 2 * scale))
                wq += wa / 2
            if k < n - 1:
                shares.append((k + 1, wb / 2 * scale))
                wq += wb / 2
            shares.append((k, wq * scale))
            out.append(((px * nx + py * ny) * scale, [(i, w * nx, w * ny) for i, w in shares]))
    return out


def _errors(data, points, first, last):
    """How far the chain is off the edge at most, in place (units) and in direction (radians)."""
    rows = _rows(data, points, first, last)
    return max(abs(r[0]) for r in rows[::2]), max(abs(r[0]) for r in rows[1::2]) / WEIGHT


def _improve(data, points, first, last, start, end):
    """Moves the points by one step of least squares, the first and the last only along the edge's direction at a smooth end;
    gives the longest move."""
    n, free = len(points), []
    for i in range(n):
        ways = [w for w, here in ((start, i == 0), (end, i == n - 1)) if w and here]
        if len(ways) == 2:
            return 0.0  # the one point is where the two directions cross
        free += [(i, *ways[0])] if ways else [(i, 1.0, 0.0), (i, 0.0, 1.0)]
    size = len(free)
    matrix = [[0.0] * (size + 1) for _ in range(size)]
    index = {}
    for j, (i, vx, vy) in enumerate(free):
        index.setdefault(i, []).append((j, vx, vy))
    for off, shares in _rows(data, points, first, last):
        row = [(j, vx * wx + vy * wy) for i, wx, wy in shares for j, vx, vy in index[i]]
        for j, v in row:
            line = matrix[j]
            for m, w in row:
                line[m] += v * w
            line[size] -= v * off
    longest, most = 0.0, distance(first, last) / 6
    for j in range(size):
        matrix[j][j] += HOLD * (1 + matrix[j][j])
    for (i, vx, vy), m in zip(free, _solve(matrix)):
        m = most if m > most else -most if m < -most else m
        points[i] = points[i][0] + m * vx, points[i][1] + m * vy
        longest = max(longest, abs(m))
    return longest


def _solve(matrix):
    """Gauss's elimination of a symmetric positive system; its last column is the right side."""
    n = len(matrix)
    for i in range(n):
        for j in range(i + 1, n):
            f = matrix[j][i] / matrix[i][i]
            if f:
                for k in range(i, n + 1):
                    matrix[j][k] -= f * matrix[i][k]
    out = [0.0] * n
    for i in reversed(range(n)):
        v = matrix[i][n]
        for k in range(i + 1, n):
            v -= matrix[i][k] * out[k]
        out[i] = v / matrix[i][i]
    return out


def _beside(point, anchor, way):
    """Whole units for a chain's outer point: close to the line from the anchor in the edge's direction, and to where the fit has
    it."""
    if way is None:
        return [(whole(point[0]), whole(point[1]))]
    if not way[0] or not way[1]:
        return [(whole(point[0]) if way[0] else int(anchor[0]), whole(point[1]) if way[1] else int(anchor[1]))]
    found = []
    along = (point[0] - anchor[0]) * way[0] + (point[1] - anchor[1]) * way[1]
    reach = min(12, int(along / 3))
    for step in range(-reach, reach + 1):
        x, y = anchor[0] + (along + step) * way[0], anchor[1] + (along + step) * way[1]
        for p in {(floor(x), floor(y)), (floor(x) + 1, floor(y)), (floor(x), floor(y) + 1), (floor(x) + 1, floor(y) + 1)}:
            far = distance(p, anchor)
            off = abs((p[0] - anchor[0]) * way[1] - (p[1] - anchor[1]) * way[0]) / (far or 1.0)
            found.append((off + abs(step) * 2e-4, p))
    out = []
    for _, p in sorted(found):
        if p not in out:
            out.append(p)
    return out[:3] or [(whole(point[0]), whole(point[1]))]


def _whole(data, points, first, last, start, end, bend, alike):
    """The chain in whole units: every good choice of its outer points, the others moved about until no move of one or two of
    them by a unit makes it better."""
    n = len(points)
    rows = _rows(data, points, first, last)
    if n == 1 and start and end:
        x, y = whole(points[0][0]), whole(points[0][1])
        for q in [(x + i, y + j) for i in (0, -1, 1) for j in (0, -1, 1)]:
            if all(q[k] == anchor[k] for way, anchor in ((start, first), (end, last)) for k in (0, 1) if not way[k]) \
                    and _sound([q], first, last, start, end, bend):
                yield [q]
        return
    fixed = set()  # at an extreme or a flat, the point beside it stays level with it, or upright above it
    for way, i in ((start, 0), (end, 2 * n - 2)):
        if way and 0 in way:
            fixed.add(i if way[1] else i + 1)
    even = _system(rows, [1.0] * len(rows), n)
    for p in _beside(points[0], first, start):
        for q in _beside(points[-1], last, end) if n > 1 else [None]:
            now = [(whole(x), whole(y)) for x, y in points]
            now[0] = p
            if n > 1:
                now[-1] = q
            elif end:
                now[0] = _beside(points[0], last, end)[0]
            if alike:
                now = _alike(now, first, last, alike)
            found = _settle(now, points, *even, fixed, first, last, start, end, bend, alike)
            if not found:
                continue
            yield found
            # the same with more weight where it is worst, a few times over: the worst place is what the eye sees
            weights = [1.0] * len(rows)
            for _ in range(4):
                offs = [abs(row[0]) for row in _rows(data, found, first, last)]
                most = max(offs) or 1.0
                weights = [w * (0.1 + off / most) for w, off in zip(weights, offs)]
                other = _settle(found, points, *_system(rows, weights, n), fixed, first, last, start, end, bend, alike)
                if not other or other == found:
                    break
                found = other
                yield found


def _system(rows, weights, n):
    """The cost of moving the chain's points by d: the weighted sum of (off + shares . d) squared, as its matrix and slope."""
    size = 2 * n
    matrix, slope = [[0.0] * size for _ in range(size)], [0.0] * size
    for (off, shares), weight in zip(rows, weights):
        row = [(2 * i + c, w[c]) for i, *w in shares for c in (0, 1)]
        for j, v in row:
            v *= weight
            slope[j] += v * off
            line = matrix[j]
            for m, w in row:
                line[m] += v * w
    return matrix, slope


def _alike(points, first, last, s):
    """The points with the second half the mirror image of the first."""
    n, out = len(points), list(points)
    dx, dy = last[0] - first[0], last[1] - first[1]
    for i in range((n + 1) // 2):
        x, y = points[i][0] - first[0], points[i][1] - first[1]
        if 2 * i == n - 1:
            # in the middle: on the axis, x + s y = dx
            x = whole((x - s * y + dx) / 2 + first[0]) - first[0]
            y = s * (dx - x)
            out[i] = x + first[0], y + first[1]
        else:
            out[n - 1 - i] = dx - s * y + first[0], dy - s * x + first[1]
    return out


def _settle(now, points, matrix, slope, fixed, first, last, start, end, bend, alike):
    size = 2 * len(now)
    d = [now[j // 2][j % 2] - points[j // 2][j % 2] for j in range(size)]
    grad = [slope[j] + _sum(matrix[j][m] * d[m] for m in range(size)) for j in range(size)]
    singles = [(j, v) for j in range(size) if j not in fixed for v in (1, -1)]
    moves = [(m,) for m in singles] + [(a, b) for i, a in enumerate(singles) for b in singles[i + 1:] if a[0] != b[0] and b[0] - a[0] < 4]
    if alike:
        moves = {_paired(move, size, alike) for move in moves}
        moves = sorted(m for m in moves if m and not any(j in fixed for j, _ in m))
    faults = _faults(now, first, last, start, end, bend)
    for _ in range(200):
        best = None
        for move in moves:
            gain = 0.0
            for j, v in move:
                gain += 2 * v * grad[j]
                line = matrix[j]
                for m, w in move:
                    gain += v * w * line[m]
            if faults or gain < -1e-9 and (best is None or gain < best[0] - 1e-9):
                other = [list(p) for p in now]
                for j, v in move:
                    other[j // 2][j % 2] += v
                more = _faults(other, first, last, start, end, bend) - faults
                gain += 1e6 * more  # to be sound comes first
                if gain < -1e-9 and (best is None or gain < best[0] - 1e-9):
                    best = gain, move, other, more
        if best is None:
            break
        _, move, other, more = best
        faults += more
        now = [tuple(p) for p in other]
        for j, v in move:
            for m in range(size):
                grad[m] += v * matrix[m][j]
    return now if not faults else None


def _paired(move, size, s):
    """A move and its mirror image, as one."""
    total = {}
    for j, v in move:
        for m, w in ((j, v), (size - 1 - j, -s * v)):
            total[m] = v if m == j else w
    n = size // 2
    if n % 2 and total.keys() & {n - 1, n}:
        # the point in the middle stays on the axis
        v = total.get(n - 1, -s * total.get(n, 0))
        total[n - 1], total[n] = v, -s * v
    return tuple(sorted((j, v) for j, v in total.items() if v))


def _sum(values):
    """Added up one after the other, which every Python does alike (its own `sum` does not)."""
    total = 0.0
    for v in values:
        total += v
    return total


def _sound(points, first, last, start, end, bend):
    """The points go on from one end to the other, never back, bend only as the edge does, are not on top of each other, and
    do not pass the height or the x of an end that is an extreme."""
    return not _faults(points, first, last, start, end, bend)


def _faults(points, first, last, start, end, bend):
    """How often they do not (`_sound`)."""
    count = 0
    for here, there, way in ((first, last, start), (last, first, end)):
        if way and 0 in way:
            k = 1 if way[1] == 0 else 0
            side = there[k] - here[k]
            count += len([p for p in points if (p[k] - here[k]) * side < 0])
    line = [first, *points, last]
    legs = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(line, line[1:])]
    ways, at = bend[0], 0
    if len(points) > 1:
        least = min(SHORT, distance(first, last) / 5)
        count += len([leg for leg in legs if distance(leg, (0, 0)) < least])
        # nor a short bit beside a node before the curve bends: the eye takes that for a kink
        count += len([1 for near, beyond in ((legs[0], legs[1]), (legs[-1], legs[-2])) if distance(near, (0, 0)) < BIT * distance(beyond, (0, 0))])
    for a, b in zip(legs, legs[1:]):
        if a[0] * b[0] + a[1] * b[1] <= 0:
            count += 1
        turn = a[0] * b[1] - a[1] * b[0]
        if ways and turn * ways[at] < 0:
            if at + 1 < len(ways):
                at += 1
            else:
                count += 1
    for leg, way in ((legs[0], bend[2]), (legs[-1], bend[3])):
        if leg[0] * way[0] + leg[1] * way[1] <= 0:
            count += 1
    return count
