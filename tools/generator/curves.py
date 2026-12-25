"""The smooth line that an edge of the ink stands for.

The spec gives a curve as points on it, joined by straight segments (font/README.md), so the edge of its ink (ink.py) is made
of straight pieces that turn by a few degrees from one to the next. Drawn as it is, at a large size it has facets. Here the
points of a curve are joined by the smooth curve through them, a cubic spline, and the edge is that curve's, half the pen's
weight away. Round ends and joins are circles, straight lines stay straight, and corners stay corners.

The arithmetic keeps to ink.py's rule: + - * / and the square root only.
"""

from math import sqrt

from ink import STRIDE, Lost, crossing

BEND = 0.9903   # cosine of 8 degrees: segments that turn by less at a point are a curve's; by more, a join's
LONG = 3.0      # a segment this many times as long as its neighbours in the curve is a straight line, ...
LEAST = 14.0    # ... if it has at least this length (thousandths of the em)
FAR = 70.0      # between two segments this long, a turn that can be seen is a join's, however slight
PARTS = 4       # places on a curve for each segment of it
SAME = 1e-6
SLIGHT = 0.9998  # cosine of 1 degree: a turn that is none to the eye


def unit(x, y):
    length = sqrt(x * x + y * y)
    return x / length, y / length


def distance(a, b):
    return sqrt((b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]))


def level(n):
    """A direction that is level or upright but for the spec's rounding, exactly so."""
    x, y = n
    if -1e-4 < x < 1e-4:
        return 0.0, 1.0 if y > 0 else -1.0
    if -1e-4 < y < 1e-4:
        return 1.0 if x > 0 else -1.0, 0.0
    return n


class Stroke:
    """A stroke as straight lines and smooth curves between its points."""

    def __init__(self, points, closed):
        self.points, self.closed = points, closed
        count = len(points)
        self.count = count if closed else count - 1  # of its segments
        ends = [(points[i], points[(i + 1) % count]) for i in range(self.count)]
        self.length = [distance(a, b) for a, b in ends]
        self.way = [level(unit(b[0] - a[0], b[1] - a[1])) for a, b in ends]
        self.soft = [self._soft(i) for i in range(count)]
        self.straight = [self._straight(i) for i in range(self.count)]
        self.slope = self._splines()

    def _soft(self, i):
        """At point i the stroke goes on in a curve."""
        if not self.closed and i in (0, self.count):
            return False
        a, b = self.way[i - 1], self.way[i % self.count]
        turn = a[0] * b[0] + a[1] * b[1]
        return turn > (BEND if min(self.length[i - 1], self.length[i % self.count]) < FAR else SLIGHT)

    def _straight(self, i):
        beside = [self.length[k % self.count] for k, joint in ((i - 1, i), (i + 1, (i + 1) % len(self.points))) if self.soft[joint]]
        if len(beside) < 2 and 0 in self.way[i]:
            return True  # level or upright from a corner on: no curve begins so but one that has a line before it
        if len(beside) == 2 and 0 not in self.way[i] and min(abs(self.way[i][0]), abs(self.way[i][1])) < 0.05:
            return False  # nearly so: the long first piece of a round, beside its extreme
        return not beside or self.length[i] >= LEAST and all(self.length[i] >= LONG * other for other in beside)

    def _splines(self):
        """The derivatives of the curves by length, at both ends of each segment: [((x, y), (x, y)), ...]. A curve begins and
        ends in the direction of a straight line it runs into; at a free end it turns on as beside it."""
        out = [(w, w) for w in self.way]
        curved = [i for i in range(self.count) if not self.straight[i]]
        runs, left = [], set(curved)
        for i in curved:
            before = (i - 1) % self.count
            if self.soft[i] and not self.straight[before] and (self.closed or i):
                continue
            run = [i]
            while self.soft[(run[-1] + 1) % len(self.points)] and not self.straight[(run[-1] + 1) % self.count]:
                run.append((run[-1] + 1) % self.count)
            runs.append((run, False))
            left -= set(run)
        if left:
            runs.append((sorted(left), True))  # a ring without an end
        for run, ring in runs:
            for i, slopes in zip(run, self._spline(run, ring)):
                out[i] = slopes
        return out

    def _spline(self, run, ring):
        h = [self.length[i] for i in run]
        chord = []
        for i in run:
            a, b = self.points[i], self.points[(i + 1) % len(self.points)]
            chord.append(((b[0] - a[0]) / self.length[i], (b[1] - a[1]) / self.length[i]))
        size = len(run) if ring else len(run) + 1
        rows, right = [[0.0] * size for _ in range(size)], [(0.0, 0.0)] * size
        for k in range(size):
            if ring or 0 < k < size - 1:
                a, b = (k - 1) % len(run), k % len(run)
                rows[k][(k - 1) % size] += h[b]
                rows[k][k] += 2 * (h[a] + h[b])
                rows[k][(k + 1) % size] += h[a]
                right[k] = tuple(3 * (h[b] * chord[a][c] + h[a] * chord[b][c]) for c in (0, 1))
                continue
            # an end: along a straight line, or with the bend of the first segment throughout it
            at, beside, own = (run[0], run[0] - 1, 0) if k == 0 else ((run[-1] + 1) % len(self.points), run[-1] + 1, -1)
            rows[k][k] = 1.0
            if self.soft[at]:
                right[k] = self.way[beside % self.count]
            else:
                rows[k][1 if k == 0 else k - 1] = 1.0
                right[k] = 2 * chord[own][0], 2 * chord[own][1]
        slopes = _solve(rows, right)
        return [(slopes[k], slopes[(k + 1) % size]) for k in range(len(run))]

    def at(self, i, t):
        """The place t (0 to 1) of the way along segment i, and the direction there."""
        a, b = self.points[i], self.points[(i + 1) % len(self.points)]
        if self.straight[i]:
            return (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])), self.way[i]
        h, (p, q) = self.length[i], self.slope[i]
        u = 1 - t
        place = tuple(u * u * (1 + 2 * t) * a[c] + t * t * (3 - 2 * t) * b[c] + h * t * u * (u * p[c] - t * q[c]) for c in (0, 1))
        way = tuple(6 * t * u * (b[c] - a[c]) / h + u * (1 - 3 * t) * p[c] + t * (3 * t - 2) * q[c] for c in (0, 1))
        return place, level(unit(*way))


def _solve(rows, right):
    """Gauss's elimination, for a band of three and its corners: the largest terms are on the diagonal."""
    n = len(rows)
    right = [list(r) for r in right]
    for i in range(n):
        for j in [i + 1, n - 1] if i + 1 < n - 1 else [i + 1] if i + 1 < n else []:
            f = rows[j][i] / rows[i][i]
            if f:
                for k in sorted({i, i + 1, i + 2, n - 2, n - 1}):
                    if i <= k < n:
                        rows[j][k] -= f * rows[i][k]
                right[j][0] -= f * right[i][0]
                right[j][1] -= f * right[i][1]
    out = [(0.0, 0.0)] * n
    for i in reversed(range(n)):
        x, y = right[i]
        for k in sorted({i + 1, i + 2, n - 2, n - 1}):  # a set's own order is nobody's promise, and a sum depends on it
            if i < k < n:
                x -= rows[i][k] * out[k][0]
                y -= rows[i][k] * out[k][1]
        out[i] = x / rows[i][i], y / rows[i][i]
    return out


class Place:
    """A point of the smooth edge, and the direction out of the ink there. `corner`: the edge breaks here, and the next place is
    the same point with the direction after it. `cut`: a circle begins or ends here. `line`: a straight line runs from here to
    the next place, `round`: a circle. `given`: beside a point of the spec, not between two."""

    __slots__ = ("x", "y", "n", "corner", "cut", "line", "round", "given")

    def __init__(self, x, y, n, corner=False, given=True):
        self.x, self.y, self.n, self.corner, self.given = x, y, level(n), corner, given
        self.cut = self.line = self.round = False


def smooth(ink, edge, strokes):
    """The places of the smooth line of an edge of the ink, in order, closed. `strokes`: the ink's, as `Stroke`s."""
    items = _items(ink, edge)
    places = []
    if len(items) == 1:  # a dot by itself
        _, which, j, r = items[0]
        x, y = strokes[which].points[j]
        return [Place(x + r * n[0], y + r * n[1], n) for n in _arc(AXES[0], AXES[0])[:-1]]
    for k, item in enumerate(items):
        before, after = items[k - 1], items[(k + 1) % len(items)]
        if item[0] == "corner":
            x, y = item[1:]
            places += [Place(x, y, _facing(before, strokes, x, y, True), corner=True), Place(x, y, _facing(after, strokes, x, y, False))]
        elif item[0] == "pass":
            continue
        elif item[0] == "point":
            _, which, j, r = item
            stroke = strokes[which]
            x, y = stroke.points[j]
            m, n = _facing(before, strokes, x, y, True, r), _facing(after, strokes, x, y, False, r)
            if before[0] == after[0] == "segment" and before[1] == after[1] == which and stroke.soft[j]:
                # within a curve, or where it runs into a line: one direction
                n = m if stroke.straight[before[2]] else n
                places.append(Place(x + r * n[0], y + r * n[1], n))
            elif m[0] * n[0] + m[1] * n[1] < 1 - SAME and not (m[0] * n[1] > m[1] * n[0] and m[0] * n[0] + m[1] * n[1] > BEND
                                                              and not _around(edge, x, y, m)):
                # (a round end that a hair of the edge touches in passing has no arc of its own, unlike one it goes nearly all around)
                arc = _arc(m, n)
                if before[0] == "corner":
                    arc = arc[1:]
                if after[0] == "corner":
                    arc = arc[:-1]
                for n in arc:
                    places.append(Place(x + r * n[0], y + r * n[1], n))
                for p in places[-len(arc):-1] if arc else []:
                    p.round = True
                if arc and before[0] != "corner":
                    places[-len(arc)].cut = True
                if arc and after[0] != "corner":
                    places[-1].cut = True
        else:
            _, which, i, side, r = item
            stroke = strokes[which]
            if stroke.straight[i]:
                if places:
                    places[-1].line = True
                continue
            start, end = [_share(stroke, i, side, other, first) for other, first in ((before, True), (after, False))]
            for part in range(1, PARTS):
                t = part / PARTS if side > 0 else 1 - part / PARTS
                if min(start, end) + 0.05 < t < max(start, end) - 0.05:
                    (x, y), way = stroke.at(i, t)
                    n = -side * way[1], side * way[0]
                    places.append(Place(x + r * n[0], y + r * n[1], n, given=False))
    if items[0][0] == "segment" and strokes[items[0][1]].straight[items[0][2]]:
        places[-1].line = True
    # beside a corner, whose place the straight pieces give, the smooth curve may pass it by a hair
    return [p for k, p in enumerate(places) if p.corner or p.cut or places[k - 1].corner
            or not any(_behind(p, q, way) for q, way in ((places[k - 1], 1), (places[(k + 1) % len(places)], -1)))]


def _around(edge, x, y, n):
    """The edge goes around the point (x, y) on the sides away from n, too."""
    return all(any(s.cx == x and s.cy == y and s.nx * dx + s.ny * dy > 0.7 for s in edge) for dx, dy in ((-n[0], -n[1]), (-n[1], n[0]), (n[1], -n[0])))


def _behind(p, q, way):
    """Place p is not past q, going by `way`, where q is a corner."""
    return (q.x, q.y) != (p.x, p.y) and ((p.x - q.x) * p.n[1] - (p.y - q.y) * p.n[0]) * way < 0.05


def _share(stroke, i, side, other, first):
    """Where along segment i the edge begins (`first`) or ends: at the segment's end, or beside a corner."""
    if other[0] not in ("corner", "pass"):
        return 0.0 if (side > 0) == first else 1.0
    a, b = stroke.points[i], stroke.points[(i + 1) % len(stroke.points)]
    t = ((other[1] - a[0]) * (b[0] - a[0]) + (other[2] - a[1]) * (b[1] - a[1])) / (stroke.length[i] * stroke.length[i])
    return 0.0 if t < 0 else 1.0 if t > 1 else t


def _facing(item, strokes, x, y, last, r=None):
    """The direction out of the ink where item ends (`last`) or begins, at (x, y): of a corner, or of a point of a stroke with
    the ink's reach r about it."""
    if item[0] == "corner":
        return unit(item[1] - x, item[2] - y)
    if item[0] == "pass":
        return item[3]
    if item[0] == "point":
        px, py = strokes[item[1]].points[item[2]]
        return unit(x - px, y - py)
    _, which, i, side, _ = item
    stroke = strokes[which]
    t = (1.0 if (side > 0) == last else 0.0) if r is not None else _share(stroke, i, side, ("corner", x, y), last)
    _, way = stroke.at(i, t)
    return -side * way[1], side * way[0]


AXES = [(0.0, 1.0), (1.0, 0.0), (0.0, -1.0), (-1.0, 0.0)]  # clockwise from the top


def _turn(n):
    """How far round clockwise from the top a direction is: 0 to 4, a quarter of a turn to each, not evenly within it."""
    x, y = n
    if y > 0 and x >= 0:
        return x / (x + y)
    if x > 0:
        return 1 - y / (x - y)
    if y < 0:
        return 2 + x / (x + y)
    return 3 + y / (y - x)


def _arc(m, n):
    """Directions clockwise from m to n, or all the way round where they are one: the ends, the axes between, and places
    evenly between those."""
    a, b = _turn(m), _turn(n)
    if b <= a:
        b += 4
    stops = [m] + [AXES[k % 4] for k in range(int(a) + 1, int(b) + 1) if a < k < b] + [n]
    out = [m]
    for p, q in zip(stops, stops[1:]):
        chord = distance(p, q)
        parts = [p, q]
        for limit in (0.12, 0.3, 0.7):
            if chord > limit:
                parts = [d for e, f in zip(parts, parts[1:]) for d in (e, unit(e[0] + f[0], e[1] + f[1]))] + [q]
        out += parts[1:]
    return out


def _items(ink, edge):
    """An edge as what it goes along: ("segment", stroke, which of its, side, reach), the side 1 on the left of its way, -1 on the
    right; ("point", stroke, which of its, reach) about a point of a stroke; and ("corner", x, y)."""
    def item(s):
        ax, ay, dx, dy, n, r, which, i = s.capsule
        points, closed = ink.strokes[which]
        if s.cx == ax and s.cy == ay:
            return "point", which, i, r
        if s.cx == ax + dx and s.cy == ay + dy:
            return "point", which, (i + 1) % len(points), r
        return "segment", which, i, 1 if s.ny * dx - s.nx * dy > 0 else -1, r

    # samples at its end that have come past its beginning say again what the first ones did
    a, b = edge[:2] if len(edge) > 3 else (None, None)
    while a and len(edge) > 3 and not a.corner and not edge[-1].corner \
            and (a.x - edge[-1].x) * (b.x - a.x) + (a.y - edge[-1].y) * (b.y - a.y) < 0:
        edge = edge[:-1]
    out = []
    for k, s in enumerate(edge):
        before = edge[k - 1]
        now = item(s)
        if s.corner and before.corner and s.x == before.x and s.y == before.y:
            out.append(("corner", s.x, s.y))
        elif out or k:
            last = item(before)
            if last != now:
                out += _between(ink, before, s, last, now)
        out.append(now)
    first, s = item(edge[0]), edge[0]
    if not (s.corner and edge[-1].corner and s.x == edge[-1].x and s.y == edge[-1].y) and item(edge[-1]) != first:
        out += _between(ink, edge[-1], s, item(edge[-1]), first)
    out = [i for k, i in enumerate(out) if i != out[k - 1] or len(out) == 1]
    return out or [first]


def _between(ink, a, b, last, now):
    """What the edge goes along between two samples next to each other that are not at the same thing."""
    if last[1] != now[1]:
        return _touch(a, b)
    points, closed = ink.strokes[last[1]]
    size = len(points) if closed else len(points) - 1

    def spot(item):
        """Along the stroke, in halves of a segment."""
        return 2 * item[2] + (item[0] == "segment")

    side = last[3] if last[0] == "segment" else now[3] if now[0] == "segment" else None
    if last[0] == now[0] == "segment" and last[3] != now[3]:
        return _touch(a, b)
    steps = [spot(now) - spot(last), spot(last) - spot(now)]
    if closed:
        steps = [step % (2 * size) for step in steps]
    ahead = side > 0 if side else 0 <= steps[0] <= (steps[1] if steps[1] >= 0 else 1e9)
    many = steps[0] if ahead else steps[1]
    if not 0 < many < 40:
        return _touch(a, b)
    out = []
    for k in range(1, many):
        at = spot(last) + (k if ahead else -k)
        at = at % (2 * size) if closed else at
        out.append(("segment", last[1], at // 2, 1 if ahead else -1, last[-1]) if at % 2 else ("point", last[1], at // 2, last[-1]))
    return out


def _touch(a, b):
    """One stroke's edge takes over from another's: at a corner, if only a slight one, or without a turn, ("pass", x, y, the
    direction out of the ink)."""
    if a.nx * b.nx + a.ny * b.ny > SLIGHT:
        return [("pass", b.x, b.y, (a.nx, a.ny))]
    for s, other in ((a, b), (b, a)):
        ax, ay, dx, dy = other.capsule[:4]
        if any(distance((s.cx, s.cy), tip) < SAME for tip in ((ax, ay), (ax + dx, ay + dy))):
            # two strokes share an end, and the edge goes around it
            return [("pass", b.x, b.y, (other.nx, other.ny))]
    try:
        # they may be a stride apart: ink.py goes closer to the sharper corners only. Between straight lines a slight one counts
        # too; between curves it is only where the straight pieces of two of them part
        both = a.capsule[4] >= FAR * FAR and b.capsule[4] >= FAR * FAR
        return [("corner", *crossing(a, b, 1.5 * STRIDE if both else 3.0))]
    except Lost:
        return [("pass", b.x, b.y, (a.nx, a.ny))]  # they run side by side
