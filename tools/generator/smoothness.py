"""Checks that the outlines are as smooth as the ink they stand for (`make check-font`, check.py).

An outline can be close to the ink everywhere and still look wrong when it is large: the eye sees the direction of an edge and its
bends, not its distance from anything. So this follows each outline and compares its direction with the direction the
ink's edge has there, away from real corners; it finds bends the ink does not have, kinks where two curves meet, and
sides that should mirror each other and do not.

It works from the TTF's points and the spec's alone, and shares no code with the generator. Lengths are in thousandths of
the em, whatever the font's units; angles in degrees.
"""

from math import atan2, ceil, degrees, floor, hypot

STEP = 1.5       # between two places looked at along an outline
WINDOW = 5.0     # a direction is that of this much of the edge to either side: 5 px at 1000 px to the em
CLEAR = 9.0      # how far from a corner of the ink the outline is looked at
JOINT = 8.0      # a stroke that turns by more than this at a point has a corner or a round join there
BREAK = 6.0      # and the ink's edge a corner, where its direction jumps by this
OFF = 1.8        # how far the direction may be off the ink's, ...
SLIP = 0.5       # ... and besides, on a bend, by what this much of the way along it turns: a unit of the font
SIDE = 0.9       # and how far along a side, where the ink turns by less than ...
GENTLE = 0.4     # ... this much in a thousandth of the em ...
AWAY = 12.0      # ... for so long to either side
KINK = 2.5       # how much more than the ink an outline may turn about a point that is none of the ink's corners
BACK = 0.35      # how far it may turn back where the ink bends one way only


def turn(a, b):
    """From angle a to b, the short way."""
    return (b - a + 180) % 360 - 180


class Stroke:
    """A stroke of the spec and the direction of the curve through its points. A segment's own direction is the curve's in the
    middle of it; between two middles the direction goes evenly from one to the other."""

    def __init__(self, points, closed, reach):
        self.reach = reach
        self.ends = list(zip(points, points[1:] + (points[:1] if closed else [])))
        self.length = [hypot(b[0] - a[0], b[1] - a[1]) for a, b in self.ends]
        self.angle = [degrees(atan2(b[1] - a[1], b[0] - a[0])) for a, b in self.ends]
        self.closed = closed

    def beside(self, i, step):
        """The segment that follows segment i in the same curve, or None."""
        j = i + step
        if self.closed:
            j %= len(self.ends)
        elif not 0 <= j < len(self.ends):
            return None
        by = abs(turn(self.angle[i], self.angle[j]))
        if by > JOINT or by > 1.2 and min(self.length[i], self.length[j]) > 60:
            return None
        return j

    def direction(self, i, t):
        """The curve's direction at t (0 to 1) of the way along segment i."""
        step = 1 if t > 0.5 else -1
        j = self.beside(i, step)
        if j is None:
            return self.angle[i]
        by = turn(self.angle[i], self.angle[j])
        own, other = self.length[i], self.length[j]
        far = abs(t - 0.5) * own
        if abs(by) > 1.2 and own > 3 * other:
            return self.angle[i]  # a straight line, which a curve runs into
        if abs(by) > 1.2 and other > 3 * own:
            return self.angle[i] + by * far / (own / 2)
        return self.angle[i] + by * far / ((own + other) / 2)


class Ink:
    def __init__(self, glyph, weight):
        self.strokes = []
        for kind, closed in (("open", False), ("closed", True)):
            for line in glyph[kind]:
                self.strokes.append(Stroke([(x * 700, y * 700) for x, y in line], closed, weight * 350))
        self.dots = [(x * 700, y * 700, r * 700) for x, y, r in glyph["dots"]]
        self.cells = {}

    def _near(self, x, y):
        cell = floor(x / 25), floor(y / 25)
        if cell not in self.cells:
            cx, cy = cell[0] * 25 + 12.5, cell[1] * 25 + 12.5
            found = []
            for k, s in enumerate(self.strokes):
                found += [(self._off(s, i, cx, cy)[0], k, i) for i in range(len(s.ends))]
            least = min([f[0] for f in found] + [hypot(cx - px, cy - py) - r for px, py, r in self.dots])
            self.cells[cell] = [(k, i) for off, k, i in found if off < least + 40]
        return self.cells[cell]

    @staticmethod
    def _off(s, i, x, y):
        (ax, ay), (bx, by) = s.ends[i]
        t = min(1, max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (s.length[i] * s.length[i])))
        return hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)) - s.reach, t

    def direction(self, x, y):
        """The direction of the ink's edge at the place of it nearest to (x, y), with the ink on the right."""
        best = min(((hypot(x - px, y - py) - r, None, px, py) for px, py, r in self.dots), default=(1e9, None, 0, 0))
        for k, i in self._near(x, y):
            off, t = self._off(self.strokes[k], i, x, y)
            if off < best[0] - 1e-9:
                best = off, (k, i, t), 0, 0
        _, place, px, py = best
        if place:
            k, i, t = place
            s = self.strokes[k]
            (ax, ay), (bx, by) = s.ends[i]
            if 0 < t < 1 or s.beside(i, 1 if t == 1 else -1) is not None:
                left = (bx - ax) * (y - ay) - (by - ay) * (x - ax) > 0
                return s.direction(i, t) + (0 if left else 180)
            px, py = (bx, by) if t else (ax, ay)
        return degrees(atan2(-(x - px), y - py))


def follow(contour, unit):
    """A contour as places STEP or less apart, and the curve's points: [(x, y)], [(which place, turn there)]."""
    full = []
    for (ax, ay, a), (bx, by, b) in zip(contour, contour[1:] + contour[:1]):
        full.append((ax * unit, ay * unit, a))
        if not a and not b:
            full.append(((ax + bx) / 2 * unit, (ay + by) / 2 * unit, None))
    first = next(i for i, p in enumerate(full) if p[2] is not False)
    full = full[first:] + full[:first + 1]
    places, joints, last, i = [], [], None, 0
    while i < len(full) - 1:
        a = full[i]
        q = full[i + 1] if full[i + 1][2] is False else None
        b = full[i + 2] if q else full[i + 1]
        ends = (q or b, q or a)
        out, come = [degrees(atan2(p[1] - o[1], p[0] - o[0])) for o, p in ((a, ends[0]), (ends[1], b))]
        joints.append((len(places), a[:2], last, out))
        last = come
        size = hypot(b[0] - a[0], b[1] - a[1]) if not q else hypot(q[0] - a[0], q[1] - a[1]) + hypot(b[0] - q[0], b[1] - q[1])
        count = ceil(size / STEP)
        for k in range(count):
            t = k / count
            if q:
                places.append(tuple((1 - t) ** 2 * a[c] + 2 * t * (1 - t) * q[c] + t * t * b[c] for c in (0, 1)))
            else:
                places.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
        i += 2 if q else 1
    joints[0] = (*joints[0][:2], last, joints[0][3])
    return places, joints


def ways_of(places, i):
    """The direction from place i to the next."""
    (ax, ay), (bx, by) = places[i], places[(i + 1) % len(places)]
    return degrees(atan2(by - ay, bx - ax))


def roughness(glyph, weight, contours, cap):
    """What is not smooth in a glyph's contours, in words; and the greatest error of direction and the greatest kink."""
    problems, unit, ink = [], 700 / cap, Ink(glyph, weight)
    worst, sharpest, back, gentle = (0, None), (0, None), (0, None), (0, None)
    for contour in contours:
        places, joints = follow(contour, unit)
        n = len(places)
        ways = [hypot(places[i][0] - places[i - 1][0], places[i][1] - places[i - 1][1]) for i in range(n)]  # to each from the one before
        true = [ink.direction(x, y) for x, y in places]
        # where the ink has a corner, and what is near one
        near = [False] * n
        for i in range(n):
            if abs(turn(true[i - 1], true[i])) > BREAK:
                for step, at in ((1, i), (-1, i - 1)):
                    far = 0.0
                    while far < CLEAR:
                        near[at % n] = True
                        far += ways[at % n if step < 0 else (at + 1) % n]
                        at += step
        # the direction of the outline, over WINDOW either side, against the mean of the ink's over the same
        found, wanted, offs, bends = [None] * n, [None] * n, [0.0] * n, [None] * n
        for i in range(n):
            if near[i]:
                continue
            ahead, behind, far, sums = i, i, 0.0, [(0.0, 1.0)]
            while far < WINDOW:
                far += ways[(ahead + 1) % n]
                sums.append((turn(true[i], true[(ahead + 1) % n]), ways[(ahead + 1) % n]))
                ahead += 1
            far = 0.0
            while far < WINDOW:
                far += ways[behind % n]
                behind -= 1
                sums.append((turn(true[i], true[behind % n]), ways[(behind + 1) % n]))
            if any(near[k % n] for k in range(behind, ahead + 1)) and any(abs(a) > 60 for a, _ in sums):
                continue
            (ax, ay), (bx, by) = places[behind % n], places[ahead % n]
            found[i] = degrees(atan2(by - ay, bx - ax))
            wanted[i] = true[i] + sum(a * w for a, w in sums) / sum(w for _, w in sums)
            bend = abs(turn(true[(behind + 1) % n], true[(ahead - 1) % n])) / (2 * WINDOW)
            off = abs(turn(wanted[i], found[i])) - SLIP * bend
            if off > worst[0]:
                worst = off, places[i]
            offs[i], bends[i] = off, bend
        # the same along the sides, away from every bend: there the least error shows
        reach = ceil(AWAY / STEP)
        for i in range(n):
            around = [bends[k % n] for k in range(i - reach, i + reach + 1)]
            if offs[i] > gentle[0] and all(b is not None and b < GENTLE for b in around):
                gentle = offs[i], places[i]
        # it does not turn back where the ink bends one way
        for sign in (1, -1):
            height = high = 0.0
            held = None  # what it has turned back since the ink last bent: it counts once the ink bends on
            for i in range(1, 2 * n):
                a, b, c, d = found[(i - 1) % n], found[i % n], wanted[(i - 1) % n], wanted[i % n]
                if a is None or b is None or sign * turn(c, d) < -0.01:
                    height, high, held = 0.0, None, None
                    continue
                height += sign * turn(a, b)
                if sign * turn(c, d) > 0.02:
                    high = height if high is None else max(high, height)
                    if held and held[0] > back[0]:
                        back = held
                    held = None
                if high is not None and high - height > (held[0] if held else 0):
                    held = high - height, places[i % n]
        # nor at a point
        for at, place, before, after in joints:
            if near[at % n] or abs(turn(before, after)) <= sharpest[0]:
                continue
            ahead, behind = (at + 2) % n, (at - 2) % n
            more = abs(turn(ways_of(places, behind), ways_of(places, (ahead - 1) % n)) - turn(true[behind], true[ahead]))
            more -= SLIP * max(abs(turn(true[at % n], true[ahead])), abs(turn(true[behind], true[at % n]))) / (2 * STEP)
            if more > sharpest[0]:
                sharpest = more, place

    def where(place):
        return f"near [{place[0] / 700:.3f}, {place[1] / 700:.3f}]"

    if worst[0] > OFF:
        problems.append(f"runs {worst[0]:.1f} degrees off the ink's direction {where(worst[1])}")
    if gentle[0] > SIDE:
        problems.append(f"runs {gentle[0]:.1f} degrees off the ink's direction along a nearly straight side, {where(gentle[1])}")
    if sharpest[0] > KINK:
        problems.append(f"has a kink of {sharpest[0]:.1f} degrees {where(sharpest[1])}")
    if back[0] > BACK:
        problems.append(f"turns back by {back[0]:.1f} degrees, where the ink bends one way, {where(back[1])}")
    problems += unlike(glyph, weight, contours, unit)
    return problems, worst[0], gentle[0], sharpest[0], back[0]


def unlike(glyph, weight, contours, unit):
    """Where the ink of a separate part of the glyph is symmetrical and its contours are not."""
    pieces = [([(x * 700, y * 700) for x, y in line], weight * 350) for kind in ("open", "closed") for line in glyph[kind]]
    pieces += [([(x * 700, y * 700)], r * 700) for x, y, r in glyph["dots"]]
    closed = [kind == "closed" for kind in ("open", "closed") for _ in glyph[kind]] + [False] * len(glyph["dots"])
    ends = [list(zip(p, p[1:] + (p[:1] if ring else []))) or [(p[0], p[0])] for (p, _), ring in zip(pieces, closed)]
    parts = []
    for i, (points, reach) in enumerate(pieces):
        touching = [part for part in parts if any(_meet(points, ends[i], pieces[j][0], ends[j], reach + pieces[j][1]) for j in part)]
        for part in touching:
            parts.remove(part)
        parts.append([i, *(j for part in touching for j in part)])
    problems = []
    for part in parts:
        points = [p for i in part for p in pieces[i][0]]
        lines = [(e, pieces[i][1]) for i in part for e in ends[i]]
        own = [c for c in contours if any(_gap(c[0][0] * unit, c[0][1] * unit, *e) < reach * 1.5 for e, reach in lines)]
        for k, what in ((0, "left and right"), (1, "top and bottom")):
            twice = min(p[k] for p in points) + max(p[k] for p in points)

            def across(p):
                return (twice - p[0], p[1]) if k == 0 else (p[0], twice - p[1])

            def there(e):
                a, b = across(e[0]), across(e[1])
                return any(hypot(a[0] - c[0], a[1] - c[1]) + hypot(b[0] - d[0], b[1] - d[1]) < 0.01
                           or hypot(a[0] - d[0], a[1] - d[1]) + hypot(b[0] - c[0], b[1] - c[1]) < 0.01 for (c, d), _ in lines)

            if not all(there(e) for e, _ in lines):
                continue
            drawn = {tuple(p) for c in own for p in c}
            if not drawn:
                continue  # a part the font lacks: check.py says so
            total = min(p[k] for p in drawn) + max(p[k] for p in drawn)
            # a point in the middle, which may have to be half a unit off it, is its own
            lost = [p for p in drawn if ((total - p[0], p[1], p[2]) if k == 0 else (p[0], total - p[1], p[2])) not in drawn and abs(total - 2 * p[k]) > 1]
            if lost:
                problems.append(f"is not alike {what}, as its ink is: {len(lost)} of {len(drawn)} points have no mirror image")
    return problems


def _gap(x, y, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = dx * dx + dy * dy
    t = min(1, max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / n)) if n else 0
    return hypot(x - a[0] - t * dx, y - a[1] - t * dy)


def _meet(points, ends, others, their, reach):
    """Two pieces of a glyph's skeleton whose ink meets."""
    if any(_gap(x, y, *e) < reach for x, y in points for e in their) or any(_gap(x, y, *e) < reach for x, y in others for e in ends):
        return True
    return any(_cross(a, b, c, d) for a, b in ends for c, d in their)


def _cross(a, b, c, d):
    def side(p, q, r):
        return (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    return side(a, b, c) * side(a, b, d) < 0 and side(c, d, a) * side(c, d, b) < 0
