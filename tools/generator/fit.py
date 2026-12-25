"""The edges of the ink as TrueType outlines: whole font units, straight lines and smooth quadratic curves.

An edge (ink.py) is cut at its corners, at the ends of its straight lines and at its extremes. Each curve between two
cuts becomes one chain of quadratic curves with only off-curve points between its ends; TrueType puts the on-curve points
between them halfway, so a chain has no kink however its points are rounded. It leaves each end in the edge's own
direction, and has as few points as keep it within FIT.

The arithmetic keeps to ink.py's rule: + - * / and the square root only.
"""

from math import ceil, floor, sqrt

FIT = 0.5            # font units a curve may be off the edge, once the edge is moved to the curve's rounded ends
LINE = 21.0          # a level or upright straight run this long is a line; so is ...
END = 8.0            # ... any this long, from a corner or a stroke's round end to another one or into a curve
CLOSE = 3.0          # cuts closer than this become one ...
BESIDE = 10.0        # ... and an extreme this close to a corner as far out
TOUCH = 0.25         # how far a stroke's end may stand out of another stroke's straight side and be left out
FLAT = 0.25          # a curve no further than this from the line between its ends is that line
MOST = 8             # off-curve points in one chain; a curve that needs more is cut in two
BEND = 100.0         # what a bend at a smooth end costs, in square units a sample for the square of its angle
PARTS = 12           # straight pieces a quadratic curve is taken as to find the nearest place on it
HOLD = 3e-4          # how weakly a point is held to the first guess of its place
SAME = 1 - 1e-9      # cosine over which two directions are one
CAP = 0.99           # cosine of 8 degrees: turning further around one point of the skeleton is a round end


class Node:
    """A cut of an edge, after the sample `at`. `way` is the direction of the edge there, None at a corner. Where the edge is
    level (`level`) or upright (`plumb`) its height or its x is a line of the glyph, `level` ones being shared across the
    font (`Heights`). `line`: a straight line runs from here to the next node."""

    def __init__(self, at, x, y, way, line=False):
        self.at, self.x, self.y, self.way, self.line = at, x, y, way, line
        self.level = way is not None and way[1] == 0
        self.plumb = way is not None and way[0] == 0
        self.point = None  # rounded


class Run:
    """A straight run of an edge: its samples i to j, its direction out of the ink and its ends."""

    def __init__(self, i, j, normal, start, end):
        self.i, self.j, self.normal, self.start, self.end = i, j, normal, start, end
        self.length = _distance(*start, *end)


def _distance(ax, ay, bx, by):
    return sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay))


def _axis(x, y):
    """A direction that is level or upright but for the spec's rounding, exactly so."""
    if -1e-4 < x < 1e-4:
        return 0.0, 1.0 if y > 0 else -1.0
    if -1e-4 < y < 1e-4:
        return 1.0 if x > 0 else -1.0, 0.0
    return x, y


def _tips(sample):
    ax, ay, dx, dy, _, _ = sample.capsule
    return (ax, ay), (ax + dx, ay + dy)


class Edge:
    """An edge's samples, begun where a run begins, and what is found along them. Samples are counted around: any whole
    number is one."""

    def __init__(self, samples):
        n = len(samples)
        normals = [_axis(s.nx, s.ny) for s in samples]
        joined = [self._straight(samples[i], samples[(i + 1) % n], normals[i], normals[(i + 1) % n]) for i in range(n)]
        first = next((i for i in range(n) if not joined[i - 1]), 0)
        self.size = n
        self.samples = samples[first:] + samples[:first]
        self.normals = normals[first:] + normals[:first]
        self.joined = joined[first:] + joined[:first]

    @staticmethod
    def _straight(a, b, m, n):
        return (m[0] * n[0] + m[1] * n[1] > SAME
                and -1e-2 < (b.x - a.x) * m[0] + (b.y - a.y) * m[1] < 1e-2)

    def corner(self, i):
        """The edge has a corner between sample i and the next."""
        a, b = self.samples[i % self.size], self.samples[(i + 1) % self.size]
        return a.corner and b.corner and a.x == b.x and a.y == b.y

    def runs(self):
        """The straight runs of two samples or more."""
        i, runs = 0, []
        while i < self.size:
            j = i
            while j < self.size - 1 and self.joined[j]:
                j += 1
            if j > i:
                if runs and self._on(runs[-1], i):
                    i = runs.pop().i
                n = self.normals[i]
                runs.append(Run(i, j, n, self._end(i, n, -1), self._end(j, n, 1)))
            i = j + 1
        return runs

    def _on(self, run, i):
        """The run goes on at sample i, in one line but for the round end of another stroke, which touches it there."""
        a = self.samples[run.i]
        return self._straight(a, self.samples[i], run.normal, self.normals[i]) and all(
            -TOUCH < (s.x - a.x) * run.normal[0] + (s.y - a.y) * run.normal[1] < TOUCH for s in self.samples[run.j:i])

    def _end(self, i, n, step):
        """Where the straight run whose last sample, going `step`, is i ends: at a corner there, or else at the end of the
        stroke's segment, which lies up to a step further."""
        s = self.samples[i]
        if not self.corner(i if step > 0 else i - 1):
            r = s.capsule[5]
            for x, y in _tips(s):
                x, y = x + r * n[0], y + r * n[1]
                ahead = ((x - s.x) * n[1] - (y - s.y) * n[0]) * step
                if -1e-6 < ahead < 5 and _distance(x, y, s.x, s.y) < 5:
                    return x, y
        return s.x, s.y

    def cap(self, i, step):
        """Past sample i, the last of a straight run going by `step`, the edge goes around a round end."""
        m = self.normals[i]
        a = self.samples[(i + step) % self.size]
        for k in range(1, self.size):
            j = (i + k * step) % self.size
            s = self.samples[j]
            if s.cx != a.cx or s.cy != a.cy or self.corner(j - 1 if step > 0 else j):
                return False
            if m[0] * self.normals[j][0] + m[1] * self.normals[j][1] < CAP:
                return True
        return False

    def nodes(self):
        """The cuts, in order."""
        nodes, lined = [], [False] * self.size
        runs = self.runs()
        for k, run in enumerate(runs):
            n = run.normal
            way = (n[1], -n[0])
            hard = self.corner(run.i - 1), self.corner(run.j)
            ends = hard[0] or self.cap(run.i, -1), hard[1] or self.cap(run.j, 1)
            # a run into a curve: a line if it is much longer than the curve's own runs, which are short lines too
            beside = [r.length for r in (runs[k - 1], runs[(k + 1) % len(runs)])]
            ending = (ends[0] or ends[1]) and all(e or run.length >= 3 * b for e, b in zip(ends, beside))
            if (0 in n and run.length >= LINE) or (ending and run.length >= END):
                nodes.append(Node(run.i, *run.start, None if hard[0] else way, True))
                nodes.append(Node(run.j, *run.end, None if hard[1] else way))
                for node in nodes[-2:]:
                    node.level, node.plumb = way[1] == 0, way[0] == 0
                for i in range(run.i, run.j + 1):
                    lined[i] = True
        for i in range(self.size):
            if self.corner(i) and not lined[i] and not lined[(i + 1) % self.size]:
                nodes.append(Node(i, self.samples[i].x, self.samples[i].y, None))
        nodes += self._extremes(0, lined) + self._extremes(1, lined)
        nodes.sort(key=lambda node: node.at)
        return self._apart(nodes)

    def _extremes(self, k, lined):
        """Where the direction out of the ink passes an axis: k is its coordinate that becomes 0."""
        found = []
        start = next((i for i in range(self.size) if self.normals[i][k]), None)
        if start is None:
            return found
        i = start
        while i < start + self.size:
            j = i + 1
            while not self.normals[j % self.size][k]:
                j += 1
            a, b = self.normals[i % self.size], self.normals[j % self.size]
            if (a[k] * b[k] < 0 and not any(self.corner(m) for m in range(i, j))
                    and not any(lined[m % self.size] for m in range(i, j + 1))):
                side = 1.0 if a[1 - k] + b[1 - k] > 0 else -1.0
                n = (0.0, side) if k == 0 else (side, 0.0)
                convex = 1 if a[0] * b[1] - a[1] * b[0] < 0 else -1
                # the skeleton's furthest point there, or the middle where several are as far; where one stroke's edge takes
                # over from another's there is none, and the last sample is as good
                s = self.samples[i % self.size], self.samples[j % self.size]
                tips = sorted((convex * (x * n[0] + y * n[1]), x, y, c.capsule[5]) for c in s for x, y in (*_tips(c), (c.cx, c.cy))
                              if _distance(x, y, s[0].cx, s[0].cy) + _distance(x, y, s[1].cx, s[1].cy)
                              < _distance(s[0].cx, s[0].cy, s[1].cx, s[1].cy) + 0.1)
                far = [t for t in tips if t[0] > tips[-1][0] - 1e-6]
                x, y, r = (far[0][1] + far[-1][1]) / 2, (far[0][2] + far[-1][2]) / 2, far[-1][3]
                x, y = x + r * n[0], y + r * n[1]
                at = i
                while at < j - 1 and (self.samples[(at + 1) % self.size].x - x) * n[1] - (self.samples[(at + 1) % self.size].y - y) * n[0] < 0:
                    at += 1
                found.append(Node((at + 0.5) % self.size, x, y, (n[1], -n[0])))
            i = j
        return found

    @staticmethod
    def _apart(nodes):
        """The nodes without those too close to another: a corner stays before an extreme, that before a line's end."""
        def rank(node):
            return 2 if node.way is None else 1 if 0 in node.way else 0

        def close(a, b):
            if (a.way is None) != (b.way is None):
                # an extreme beside a corner says nothing that the corner does not, if it is no further out
                corner, other = (a, b) if a.way is None else (b, a)
                if (other.level and abs(a.y - b.y) < 0.1 or other.plumb and abs(a.x - b.x) < 0.1) and _distance(a.x, a.y, b.x, b.y) < BESIDE:
                    if other.level:
                        corner.level, corner.y = True, other.y
                    return True
            if a.way and a.way == b.way and (a.level and abs(a.y - b.y) < 0.1 or a.plumb and abs(a.x - b.x) < 0.1):
                return True  # nothing happens between them
            if rank(a) + rank(b) == 1:
                # a line's end beside an extreme of the round end it runs into: the line may as well begin there
                end, other = (a, b) if rank(a) == 0 else (b, a)
                off = (other.x - end.x) * end.way[1] - (other.y - end.y) * end.way[0]
                if -FLAT < off < FLAT and _distance(a.x, a.y, b.x, b.y) < BESIDE:
                    return True
            return rank(a) + rank(b) < 4 and _distance(a.x, a.y, b.x, b.y) < CLOSE

        i = 0
        while i < len(nodes) and len(nodes) > 2:
            a, b = nodes[i], nodes[(i + 1) % len(nodes)]
            if a.way is None and b.way is None and _distance(a.x, a.y, b.x, b.y) < 1e-6:
                # the corner of two lines, which each has given: both say how it is rounded
                a.level, a.plumb, a.line = a.level or b.level, a.plumb or b.plumb, b.line
                nodes.remove(b)
            elif a.line or not close(a, b):
                i += 1
            elif rank(a) < rank(b) or (rank(a) == rank(b) and b.line):
                nodes.remove(a)
                i = max(0, i - 1)
            else:
                a.line = b.line
                nodes.remove(b)
        return nodes

    def between(self, a, b):
        """The samples from node a to node b."""
        end = b.at if b.at > a.at else b.at + self.size
        return [self.samples[i % self.size] for i in range(floor(a.at) + 1, ceil(end))
                if _distance(self.samples[i % self.size].x, self.samples[i % self.size].y, a.x, a.y) > 0.25
                and _distance(self.samples[i % self.size].x, self.samples[i % self.size].y, b.x, b.y) > 0.25]


def whole(v):
    return floor(v + 0.5)


class Heights:
    """Rounds the heights of level edges, the whole font's together: those the spec has equal come out equal, also where
    they lie halfway between two units. `lines` are the spec's own heights, the baseline, the x-height and such, which
    decide for what lies on them."""

    SAME = 0.002  # two sums of numbers with the spec's 6 decimals are this close if they are one height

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


def outline(edge, nodes, heights):
    """An edge as a closed contour: [(x, y, on the curve or not)]."""
    for node in nodes:
        node.point = whole(node.x), heights[node.y] if node.level else whole(node.y)
    # nothing goes past the contour's furthest nodes, which are its extremes
    box = [end(nodes, key=lambda node: (node.x, node.y)[k]).point[k] for end in (min, max) for k in (0, 1)]
    for node in nodes:
        node.point = tuple(min(max(node.point[k], box[k]), box[k + 2]) for k in (0, 1))
    points = []
    for i, a in enumerate(nodes):
        b = nodes[(i + 1) % len(nodes)]
        points.append((*a.point, True))
        if a.line:
            continue
        # beside a line, the curve leaves in the line's direction as rounded
        ways = []
        for node, line, p, q in ((a, nodes[i - 1].line, nodes[i - 1], a), (b, b.line, b, nodes[(i + 2) % len(nodes)])):
            if node.way and line and not node.level and not node.plumb and p.point != q.point:
                x, y = q.point[0] - p.point[0], q.point[1] - p.point[1]
                length = sqrt(x * x + y * y)
                ways.append((x / length, y / length))
            else:
                ways.append(node.way)
        points += _chain(_moved(edge.between(a, b), a, b), a.point, b.point, *ways, box)
    return _tidy(points)


def _tidy(points):
    """Without points that say nothing: a repeated one, and one within a straight line."""
    points = [p for i, p in enumerate(points) if p[:2] != points[i - 1][:2]]
    i = 0
    while i < len(points) and len(points) > 3:
        (ax, ay, a), (bx, by, b), (cx, cy, c) = points[i - 1], points[i], points[(i + 1) % len(points)]
        if a and b and c and (bx - ax) * (cy - by) == (by - ay) * (cx - bx) and (bx - ax) * (cx - bx) + (by - ay) * (cy - by) > 0:
            del points[i]
        else:
            i += 1
    return points


def _moved(samples, a, b):
    """The samples between nodes a and b, moved with the nodes to their rounded places."""
    ax, ay = a.point[0] - a.x, a.point[1] - a.y
    bx, by = b.point[0] - b.x, b.point[1] - b.y
    xs = [a.x] + [s.x for s in samples] + [b.x]
    ys = [a.y] + [s.y for s in samples] + [b.y]
    way = [0.0]
    for i in range(1, len(xs)):
        way.append(way[-1] + _distance(xs[i - 1], ys[i - 1], xs[i], ys[i]))
    return [(s.x + ax + (bx - ax) * w / way[-1], s.y + ay + (by - ay) * w / way[-1], s.nx, s.ny)
            for s, w in zip(samples, way[1:])]


def _chain(data, first, last, start, end, box):
    """The points between two rounded nodes, `first` and `last`, which the curve leaves and reaches in the directions `start`
    and `end`, where these are given; within the contour's box."""
    if not data or _distance(*first, *last) < CLOSE:
        return []
    nx, ny = last[1] - first[1], first[0] - last[0]
    if all(-FLAT < ((x - first[0]) * nx + (y - first[1]) * ny) / _distance(*first, *last) < FLAT for x, y, _, _ in data):
        return []  # as good as straight
    few = _thin(data)
    for n in range(1, MOST + 1):
        points = _fit(few, first, last, start, end, n, box)
        if points:
            return [(*p, False) for p in points]
    # too much for one chain: cut it where it has turned half its way
    turned = _turned(data)
    k = min(range(len(data)), key=lambda i: abs(turned[i] - turned[-1] / 2))
    x, y, nx, ny = data[k]
    if not 0 < k < len(data) - 1:
        return []
    middle, way = (whole(x), whole(y)), (ny, -nx)
    return [*_chain(data[:k], first, middle, start, way, box), (*middle, True), *_chain(data[k + 1:], middle, last, way, end, box)]


def _thin(data):
    """The samples that say something: one every 6 units, closer where the edge turns."""
    out = data[:1]
    for d in data[1:-1]:
        x, y, nx, ny = out[-1]
        if d[2] * nx + d[3] * ny < 0.9994 or _distance(x, y, d[0], d[1]) >= 6:
            out.append(d)
    return out + data[-1:] if len(data) > 1 else out


def _turned(data):
    """How far the edge has come at each sample, its turning counting most, so points go where it turns."""
    out, total, before = [], 0.0, data[0]
    for d in data:
        turn = _distance(before[2], before[3], d[2], d[3])
        total += turn + _distance(before[0], before[1], d[0], d[1]) * 0.002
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


def _fit(data, first, last, start, end, n, box):
    """n off-curve points for the edge's samples, in whole units; None if they miss it by more than FIT."""
    # a first guess: the crossings of the edge's tangents, taken evenly along its turning
    turned = _turned(data)
    way_in = start or (data[0][3], -data[0][2])
    way_out = end or (data[-1][3], -data[-1][2])
    touch = [(first, way_in)]
    for i in range(1, n):
        k = next(k for k in range(len(data)) if turned[k] >= turned[-1] * i / n)
        touch.append(((data[k][0], data[k][1]), (data[k][3], -data[k][2])))
    touch.append((last, way_out))
    points = []
    for (p, v), (q, w) in zip(touch, touch[1:]):
        points.append(_meet(p, v, q, w) or ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2))

    # what may move: each point freely, but the first and the last only along the edge's direction at a smooth end
    if n == 1 and start and end:
        if not _meet(first, start, last, end):
            return None  # the one point is where the two directions cross, or nowhere
    else:
        free = []
        for i in range(n):
            way, anchor = (start, first) if i == 0 and start else (end, last) if i == n - 1 and end else (None, None)
            if way:
                t = (points[i][0] - anchor[0]) * way[0] + (points[i][1] - anchor[1]) * way[1]
                points[i] = anchor[0] + t * way[0], anchor[1] + t * way[1]
                free.append((i, *way))
            else:
                free += [(i, 1.0, 0.0), (i, 0.0, 1.0)]
        guess = list(points)
        for _ in range(12):
            if _improve(data, points, first, last, free, guess) < 0.02:
                break
        if _off(data, points, first, last) > FIT:
            return None
    points = [(whole(x), whole(y)) for x, y in points]
    if not _sound(points, first, last, start, end, box):
        return None
    points = _polish(data, points, first, last, start, end, box)
    return points if _off(data, points, first, last) <= FIT else None


def _sound(points, first, last, start, end, box):
    """The points go on from one end to the other, never back, nor out of the box, nor past the height or the
    x of an end that is an extreme."""
    if any(p[k] < box[k] or p[k] > box[k + 2] for p in points for k in (0, 1)):
        return False
    for here, there, way in ((first, last, start), (last, first, end)):
        if way and 0 in way:
            k = 1 if way[1] == 0 else 0
            side = there[k] - here[k]
            if any((p[k] - here[k]) * side < 0 for p in points):
                return False
    line = [first, *points, last]
    legs = [(b[0] - a[0], b[1] - a[1]) for a, b in zip(line, line[1:])]
    if any(leg == (0, 0) for leg in legs) or any(a[0] * b[0] + a[1] * b[1] < 0 for a, b in zip(legs, legs[1:])):
        return False
    return not (start and legs[0][0] * start[0] + legs[0][1] * start[1] <= 0
                or end and legs[-1][0] * end[0] + legs[-1][1] * end[1] <= 0)


def _pieces(points, first, last):
    """The chain's quadratic curves, each as three points."""
    on = [first] + [((p[0] + q[0]) / 2, (p[1] + q[1]) / 2) for p, q in zip(points, points[1:])] + [last]
    return list(zip(on, points, on[1:]))


def _feet(data, points, first, last):
    """For each sample, the place of the chain nearest to it: (which curve, its parameter)."""
    flat = []
    for k, (a, q, b) in enumerate(_pieces(points, first, last)):
        for i in range(PARTS if k + 1 < len(points) else PARTS + 1):
            t = i / PARTS
            u = 1 - t
            flat.append((k, t, u * u * a[0] + 2 * t * u * q[0] + t * t * b[0], u * u * a[1] + 2 * t * u * q[1] + t * t * b[1]))
    j, feet = 0, []
    for x, y, _, _ in data:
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
        k = flat[j][0]
        t = flat[j][1] + s / PARTS
        feet.append((k, t))
    return feet


def _off(data, points, first, last):
    """How far the chain is from the samples at most."""
    pieces = _pieces(points, first, last)
    most = 0.0
    for (x, y, _, _), (k, t) in zip(data, _feet(data, points, first, last)):
        a, q, b = pieces[k]
        u = 1 - t
        ex = u * u * a[0] + 2 * t * u * q[0] + t * t * b[0] - x
        ey = u * u * a[1] + 2 * t * u * q[1] + t * t * b[1] - y
        off = ex * ex + ey * ey
        if off > most:
            most = off
    return sqrt(most)


def _misses(data, points, first, last):
    """For each sample, how far the chain is out from it, in the sample's direction, and what a move of each point adds to
    that: [(point, share), ...], times the direction."""
    n, out = len(points), []
    pieces = _pieces(points, first, last)
    for (x, y, nx, ny), (k, t) in zip(data, _feet(data, points, first, last)):
        a, q, b = pieces[k]
        u = 1 - t
        before, own, after = u * u, 2 * t * u, t * t
        off = ((before * a[0] + own * q[0] + after * b[0] - x) * nx
               + (before * a[1] + own * q[1] + after * b[1] - y) * ny)
        shares = []
        if k > 0:
            shares.append((k - 1, before / 2))
            own += before / 2
        if k < n - 1:
            shares.append((k + 1, after / 2))
            own += after / 2
        shares.append((k, own))
        out.append((off, nx, ny, shares))
    return out


def _improve(data, points, first, last, free, guess):
    """Moves the points by one step of least squares; gives the longest move."""
    size = len(free)
    matrix = [[0.0] * (size + 1) for _ in range(size)]
    for off, nx, ny, shares in _misses(data, points, first, last):
        row = [(i, w * (vx * nx + vy * ny)) for i, (k, vx, vy) in enumerate(free) for at, w in shares if at == k]
        for i, v in row:
            line = matrix[i]
            for j, w in row:
                line[j] += v * w
            line[size] -= v * off
    # where the samples do not say where along the edge a point goes, it stays near the first guess
    for i, (k, vx, vy) in enumerate(free):
        matrix[i][i] += HOLD
        matrix[i][size] -= HOLD * ((points[k][0] - guess[k][0]) * vx + (points[k][1] - guess[k][1]) * vy)
    longest = 0.0
    for (k, vx, vy), m in zip(free, _solve(matrix)):
        m = 30.0 if m > 30 else -30.0 if m < -30 else m
        points[k] = points[k][0] + m * vx, points[k][1] + m * vy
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


def _polish(data, points, first, last, start, end, box):
    """Moves the rounded points by a unit where that brings the chain closer to the samples. A point beside a smooth end
    is held to the edge's direction there."""
    points = list(points)
    misses = _misses(data, points, first, last)
    offs = [m[0] for m in misses]
    touched = [[] for _ in points]
    for i, (_, nx, ny, shares) in enumerate(misses):
        for k, w in shares:
            touched[k].append((i, w * nx, w * ny))

    def bent(k, x, y):
        """What the direction at the ends costs with point k at (x, y)."""
        cost = 0.0
        for anchor, way, here in ((first, start, k == 0), (last, end, k == len(points) - 1)):
            if way and here:
                dx, dy = x - anchor[0], y - anchor[1]
                across = dx * way[1] - dy * way[0]
                cost += BEND * len(data) * across * across / (dx * dx + dy * dy + 1)
        return cost

    for _ in range(4):
        moved = False
        for k, near in enumerate(touched):
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
                x, y = points[k]
                gain = bent(k, x, y) - bent(k, x + dx, y + dy)
                for i, wx, wy in near:
                    by = wx * dx + wy * dy
                    gain -= by * (2 * offs[i] + by)
                if gain > 1e-6 and _sound(points[:k] + [(x + dx, y + dy)] + points[k + 1:], first, last, start, end, box):
                    points[k] = x + dx, y + dy
                    for i, wx, wy in near:
                        offs[i] += wx * dx + wy * dy
                    moved = True
        if not moved:
            break
    return points
