"""Checks that the outlines are as smooth as the ink they stand for (`make check-font`, check.py).

An outline can be close to the ink everywhere and still look wrong when it is large: the eye sees the direction of an edge and its
bends, not its distance from anything. So this follows each outline and compares its direction with the direction the
ink's edge has there, away from real corners; it finds bends the ink does not have, kinks where two curves meet, and
sides that should mirror each other and do not.

It works from the TTF's points and the spec's alone, and shares no code with the generator. Lengths are in thousandths of
the em, whatever the font's units; angles in degrees.
"""

from math import atan2, ceil, degrees, floor, hypot

STEP = 1.5       # between two places looked at along an outline, at most, ...
FINE = 4.0       # ... and closer where the ink's edge, or the outline, turns by more than this from one to the next
LEAST = 0.02     # where it still turns by BREAK between two places this close, the ink has a corner
WINDOW = 5.0     # a direction is that of this much of the edge to either side: 5 px at 1000 px to the em; ...
WIDE = 30.0      # ... of less, in a tight bend: of no more than turns by this
CLEAR = 9.0      # how far from a corner of the ink the outline is looked at
JOINT = 8.0      # a stroke that turns by more than this at a point has a corner or a round join there
BREAK = 6.0      # and the ink's edge a corner, where its direction jumps by this, however close one looks
OFF = 1.8        # how far the direction may be off the ink's, ...
SLIP = 0.5       # ... and besides, on a bend, by what this much of the way along it turns: a unit of the font
SIDE = 0.9       # and how far along a side, where the ink turns by less than ...
GENTLE = 0.4     # ... this much in a thousandth of the em ...
AWAY = 12.0      # ... for so long to either side
KINK = 2.5       # how much more than the ink an outline may turn about a point that is none of the ink's corners
SHARP = 25.0     # a corner of the ink that turns by this is one in the outline too, no further off than STEP twice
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


def follow(contour, unit, direction):
    """A contour as places STEP or less apart, and closer where it bends, with the ink's `direction` at each; and the curve's points:
    [(x, y)], [direction], [(which place, where, the direction before it, and after it)]."""
    full = []
    for (ax, ay, a), (bx, by, b) in zip(contour, contour[1:] + contour[:1]):
        full.append((ax * unit, ay * unit, a))
        if not a and not b:
            full.append(((ax + bx) / 2 * unit, (ay + by) / 2 * unit, None))
    first = next(i for i, p in enumerate(full) if p[2] is not False)
    full = full[first:] + full[:first + 1]
    places, true, joints, last, i = [], [], [], None, 0
    while i < len(full) - 1:
        a = full[i]
        q = full[i + 1] if full[i + 1][2] is False else None
        b = full[i + 2] if q else full[i + 1]
        ends = (q or b, q or a)
        out, come = [degrees(atan2(p[1] - o[1], p[0] - o[0])) for o, p in ((a, ends[0]), (ends[1], b))]
        joints.append((len(places), a[:2], last, out))
        last = come
        size = hypot(b[0] - a[0], b[1] - a[1]) if not q else hypot(q[0] - a[0], q[1] - a[1]) + hypot(b[0] - q[0], b[1] - q[1])

        def look(t):
            x, y = [(1 - t) ** 2 * a[c] + 2 * t * (1 - t) * q[c] + t * t * b[c] if q else a[c] + t * (b[c] - a[c]) for c in (0, 1)]
            return t, x, y, direction(x, y)

        count = max(ceil(size / STEP), ceil(abs(turn(out, come)) / FINE))
        before = look(0)
        for k in range(count):
            wait = [look((k + 1) / count)]
            while wait:
                after = wait[-1]
                if abs(turn(before[3], after[3])) > FINE and hypot(after[1] - before[1], after[2] - before[2]) > LEAST:
                    wait.append(look((before[0] + after[0]) / 2))
                    continue
                places.append(before[1:3])
                true.append(before[3])
                before = wait.pop()
        i += 2 if q else 1
    joints[0] = (*joints[0][:2], last, joints[0][3])
    return places, true, joints


def roughness(glyph, weight, contours, cap):
    """What is not smooth in a glyph's contours, in words; and the greatest error of direction and the greatest kink."""
    problems, unit, ink = [], 700 / cap, Ink(glyph, weight)

    def where(place):
        return f"near [{place[0] / 700:.3f}, {place[1] / 700:.3f}]"

    worst, sharpest, corner, back, gentle = [(0, None)] * 5
    for contour in contours:
        places, true, joints = follow(contour, unit, ink.direction)
        n = len(places)
        ways = [hypot(places[i][0] - places[i - 1][0], places[i][1] - places[i - 1][1]) for i in range(n)]  # to each from the one before
        # where the ink has a corner, and what is near one
        near, breaks = [False] * n, set()
        for i in range(n):
            if abs(turn(true[i - 1], true[i])) > BREAK:
                breaks.add(i)
                for step, at in ((1, i), (-1, i - 1)):
                    far = 0.0
                    while far < CLEAR:
                        near[at % n] = True
                        far += ways[at % n if step < 0 else (at + 1) % n]
                        at += step
        # there (where only this and the distance hold it) the outline has the sharp corners of the ink, and no more corners than it:
        # so it rounds none, and cuts none off
        for i in breaks:
            by = abs(turn(true[i - 1], true[i]))
            if by > SHARP and not any(abs(turn(before, after)) > by / 2 and hypot(x - places[i][0], y - places[i][1]) < 2 * STEP
                                      for _, (x, y), before, after in joints):
                problems.append(f"rounds off a corner of {by:.0f} degrees {where(places[i])}")
        bent = {at % n: place for at, place, before, after in joints if abs(turn(before, after)) > KINK}
        for i in [i for i in range(n) if near[i] and not near[i - 1]] or ([0] if near[0] else []):
            run = [i]
            while near[(run[-1] + 1) % n] and len(run) < n:
                run.append((run[-1] + 1) % n)
            drawn = [k for k in run if k in bent]
            if len(drawn) > len(breaks.intersection(run)):
                problems.append(f"has {len(drawn)} corners where the ink has {len(breaks.intersection(run))}, {where(bent[drawn[0]])}")
        # and where the ink is straight, up to its corners too, the outline is: its direction stays the same
        i, end = 0, n
        while i < end:
            run = [i]
            while run[-1] + 1 < i + n and abs(turn(true[i % n], true[(run[-1] + 1) % n])) < 0.03:
                run.append(run[-1] + 1)
            i = run[-1] + 1
            for step in (0, -1):  # but for the last bit at both ends, where a corner may be a unit off
                far = 0.0
                while len(run) > 2 and far < STEP:
                    far += ways[(run[step] + (step == 0)) % n]
                    del run[step]
            if len(run) > 2:
                on = [turn(true[run[0] % n], degrees(atan2(places[(k + 1) % n][1] - places[k % n][1], places[(k + 1) % n][0] - places[k % n][0]))) for k in run[:-1]]
                if max(on) - min(on) > SIDE:
                    problems.append(f"bows by {max(on) - min(on):.1f} degrees along a straight side, {where(places[run[len(run) // 2] % n])}")
        # the direction of the outline, over WINDOW either side, against the mean of the ink's over the same
        found, wanted, offs, bends = [None] * n, [None] * n, [0.0] * n, [None] * n
        for i in range(n):
            if near[i]:
                continue
            ahead, behind, sums, far = i, i, [], 0.0  # (a corner is further than this goes: CLEAR)
            while far < WINDOW and (ahead == i or abs(turn(true[i], true[(ahead + 1) % n])) < WIDE):
                way = ways[(ahead + 1) % n]
                sums.append(((turn(true[i], true[ahead % n]) + turn(true[i], true[(ahead + 1) % n])) / 2, way))
                far += way
                ahead += 1
            around, far = far, 0.0
            while far < WINDOW and (behind == i or abs(turn(true[i], true[(behind - 1) % n])) < WIDE):
                way = ways[behind % n]
                sums.append(((turn(true[i], true[behind % n]) + turn(true[i], true[(behind - 1) % n])) / 2, way))
                far += way
                behind -= 1
            around += far
            (ax, ay), (bx, by) = places[behind % n], places[ahead % n]
            found[i] = degrees(atan2(by - ay, bx - ax))
            wanted[i] = true[i] + sum(a * w for a, w in sums) / sum(w for _, w in sums)
            bend = abs(turn(true[behind % n], true[ahead % n])) / around
            off = abs(turn(wanted[i], found[i])) - SLIP * bend
            if off > worst[0]:
                worst = off, places[i]
            offs[i], bends[i] = off, bend
        # the same along the sides, away from every bend: there the least error shows
        for i in range(n):
            if offs[i] > gentle[0] and all(b is not None and b < GENTLE for b in _around(bends, ways, i, AWAY)):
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
                if high is not None:
                    high = max(high, height)  # also where the ink runs straight: it may turn too far there, and back
                if sign * turn(c, d) > 0.02:
                    high = height if high is None else high
                    if held and held[0] > back[0]:
                        back = held
                    held = None
                if high is not None and high - height > (held[0] if held else 0):
                    held = high - height, places[i % n]
        # nor does it turn at a point where the ink has no corner
        for at, place, before, after in joints:
            if near[at % n]:
                continue
            if abs(turn(before, after)) > corner[0]:
                corner = abs(turn(before, after)), place
            # and a little further to both sides, where the ink itself may turn: by how much more the outline does
            (on, mean, bend), (off, start, other) = [_beyond(ways, true, at % n, step) for step in (1, -1)]
            (ax, ay), (x, y), (bx, by) = places[off], places[at % n], places[on]
            more = abs(turn(degrees(atan2(y - ay, x - ax)), degrees(atan2(by - y, bx - x))) - (mean - start)) - SLIP * max(bend, other)
            if more > sharpest[0]:
                sharpest = more, place

    if worst[0] > OFF:
        problems.append(f"runs {worst[0]:.1f} degrees off the ink's direction {where(worst[1])}")
    if gentle[0] > SIDE:
        problems.append(f"runs {gentle[0]:.1f} degrees off the ink's direction along a nearly straight side, {where(gentle[1])}")
    if corner[0] > KINK:
        problems.append(f"has a corner of {corner[0]:.1f} degrees, where the ink has none, {where(corner[1])}")
    if sharpest[0] > KINK:
        problems.append(f"has a kink of {sharpest[0]:.1f} degrees {where(sharpest[1])}")
    if back[0] > BACK:
        problems.append(f"turns back by {back[0]:.1f} degrees, where the ink bends one way, {where(back[1])}")
    problems += unlike(glyph, weight, contours, unit)
    return problems, worst[0], gentle[0], max(corner[0], sharpest[0]), back[0]


def _around(values, ways, i, reach):
    """The values at the places within reach of place i."""
    n = len(values)
    yield values[i]
    for step in (1, -1):
        far, k = 0.0, i
        while far < reach:
            far += ways[(k + 1) % n if step > 0 else k % n]
            k += step
            yield values[k % n]


def _beyond(ways, true, at, step):
    """The place a little along from place `at`, by STEP twice or as far as the ink turns by WIDE; the mean direction of the ink up
    to there, against that at `at`; and how much the ink bends on the way."""
    n, far, total, k = len(ways), 0.0, 0.0, at
    while far < 2 * STEP and (k == at or abs(turn(true[at], true[(k + step) % n])) < WIDE):
        way = ways[(k + 1) % n if step > 0 else k % n]
        total += way * (turn(true[at], true[k % n]) + turn(true[at], true[(k + step) % n])) / 2
        far += way
        k += step
    return k % n, total / far, abs(turn(true[at], true[k % n])) / far


def unlike(glyph, weight, contours, unit):
    """Where the ink of a separate part of the glyph is symmetrical and its contours are not."""
    pieces = [([(x * 700, y * 700) for x, y in line], weight * 350) for kind in ("open", "closed") for line in glyph[kind]]
    pieces += [([(x * 700, y * 700)], r * 700) for x, y, r in glyph["dots"]]
    closed = [kind == "closed" for kind in ("open", "closed") for _ in glyph[kind]] + [False] * len(glyph["dots"])
    ends = [list(zip(p, p[1:] + (p[:1] if ring else []))) or [(p[0], p[0])] for (p, _), ring in zip(pieces, closed)]
    parts = []
    for i, (points, reach) in enumerate(pieces):
        touching = [part for part in parts if any(_meet(points, ends[i], pieces[j][0], ends[j], reach + pieces[j][1] + 0.01) for j in part)]  # just touching is one part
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
