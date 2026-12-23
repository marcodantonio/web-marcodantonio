"""Bridges where a road crosses the sea, and the pier.

The floor follows the road. Everything around it comes from beams: a wooden bridge hangs from two towers,
a white one hangs from two arches. The floor and the rails stop the walker, the cables do not.
"""

import math

import numpy as np

from blocks import COLUMN, UNDER, beam, box, cell, column, noise
from plan import PIER, ROADS
from terrain import decks, ground

HALF = 5  # half the width of the floor, in columns
RAIL = HALF * 2 + 1.5  # cells from the middle to the rail
FLAGS = ("coral", "yellow", "lagoon", "pink", "purple")
BED = -UNDER + 1


class Span:
    """The straight way of a bridge over the sea. Points are: cells along it, cells to the side, and cells above the floor."""

    def __init__(self, line, first, last, low, high):
        self.start = np.array(line[first]) * 2.0 + 1
        way = np.array(line[last]) * 2.0 + 1 - self.start
        self.long = float(np.hypot(*way))
        self.way = way / self.long
        self.side = np.array((-self.way[1], self.way[0]))
        self.ends = low, high
        self.bow = min(17, self.long / 14)

    def floor(self, along):
        """The height of the floor in cells."""
        t = min(1, max(0, along / self.long))

        return self.ends[0] + (self.ends[1] - self.ends[0]) * t + self.bow * math.sin(math.pi * t)

    def at(self, along, aside, up=0.0, level=None):
        x, z = self.start + self.way * along + self.side * aside

        return x, self.floor(along) + up if level is None else level, z

    def steps(self, gap, margin=0.0):
        """Places along the bridge with the same distance, about `gap` cells."""
        count = max(1, round((self.long - margin * 2) / gap))

        return [margin + (self.long - margin * 2) * n / count for n in range(count + 1)]


def lay_floor(line, first, last, span, style):
    """The boards, a raised edge, and two strong beams below."""
    nearest = {}
    for i in range(first + 1, last):
        x, z = line[i]
        for a in range(-HALF - 1, HALF + 2):
            for b in range(-HALF - 1, HALF + 2):
                far = math.hypot(a, b)
                if far < nearest.get((x + a, z + b), (HALF + 0.2,))[0]:
                    nearest[x + a, z + b] = (far,)
    for px, pz in nearest:
        along = float((np.array((px, pz)) * 2 + 1 - span.start) @ span.way)
        high = round(span.floor(along))
        if (px, pz) in decks or ground[px, pz] > high - 1:
            continue
        board = int(along // 2.2)
        if style == "light":
            color = "steel" if board % 7 == 0 else "white"
        else:
            color = ("wood", "plank", "clay", "wood", "bark")[int(noise(board, first) * 5)]
        box(px * 2, high - 1, pz * 2, 2, 1, 2, color)
        decks[px, pz] = high
    skin = ("chassis", "steel") if style == "light" else ("bark", "bark")
    for side in (-1, 1):
        for up, wide, color in ((-3, 4, skin[0]), (0, 2, skin[1])):
            points = [span.at(along, side * (RAIL - 0.5), up) for along in span.steps(8)]
            for one, two in zip(points, points[1:]):
                beam(one, two, wide, color)


def rope(span, first, last, aside, tops, sag, wide, color, count=24, soft=True):
    """A cable between two places. `tops` are the heights of its ends above the sea, `sag` is how much it hangs."""
    points = []
    for n in range(count + 1):
        t = n / count
        x, _, z = span.at(first + (last - first) * t, aside)
        points.append((x, tops[0] + (tops[1] - tops[0]) * t - sag * 4 * t * (1 - t), z))
    for one, two in zip(points, points[1:]):
        beam(one, two, wide, color, soft=soft)

    return points


def wooden(span):
    """Trestles in the sea, rails of rope, and two towers with cables when the bridge is long."""
    for along in span.steps(52, min(26, span.long / 3)):
        top, wide = span.floor(along) - 4, RAIL + 3
        for side in (-1, 1):
            beam(span.at(along, side * wide, level=BED), span.at(along, side * (RAIL - 1), level=top), 3, "bark")
            foot = span.at(along, side * (wide - 1), level=0)
            box(round(foot[0]) - 4, -4, round(foot[2]) - 4, 8, 6, 8, "cliff")
            box(round(foot[0]) - 3, 2, round(foot[2]) - 3, 6, 2, 6, "rock")
            beam(span.at(along, side * (wide - 1), level=3), span.at(along, -side * RAIL, level=top), 2, "plank")
        beam(span.at(along, -RAIL - 2, level=top), span.at(along, RAIL + 2, level=top), 3, "bark")
    posts = span.steps(12)
    for side in (-1, 1):
        for n, along in enumerate(posts):
            beam(span.at(along, side * RAIL, -2), span.at(along, side * RAIL, 6), 2, "plank", soft=False)
            if n:
                for up, sag in ((5, 1), (3, 1)):
                    before = posts[n - 1]
                    rope(span, before, along, side * RAIL, (span.floor(before) + up, span.floor(along) + up), sag, 1, "rope", 6, False)
    gate(span, "bark", "coral")
    if span.long < 130:
        return
    towers = span.long * 0.2, span.long * 0.8
    high = min(44, 22 + span.long / 14)
    for along in towers:
        top = span.floor(along) + high
        for side in (-1, 1):
            beam(span.at(along, side * (RAIL + 4), level=BED), span.at(along, side * (RAIL + 1), level=top), 4, "bark")
            beam(span.at(along, side * (RAIL + 1), level=top), span.at(along, side * (RAIL + 1), level=top + 3), 6, "wood")
            beam(span.at(along, side * (RAIL + 1), level=top + 6), span.at(along, side * (RAIL + 1), level=top + 8), 3, "lamp", True)
        for up in (high * 0.52, high - 3):
            beam(span.at(along, -RAIL - 3, up), span.at(along, RAIL + 3, up), 3, "wood")
        beam(span.at(along, -RAIL, high * 0.55), span.at(along, RAIL, high - 5), 2, "plank")
        beam(span.at(along, RAIL, high * 0.55), span.at(along, -RAIL, high - 5), 2, "plank")
    tops = [span.floor(along) + high for along in towers]
    for side in (-1, 1):
        aside = side * (RAIL + 1)
        sag = (tops[0] + tops[1]) / 2 - span.floor(span.long / 2) - 9
        cables = rope(span, *towers, aside, tops, sag, 2, "rope", 36)
        cables += rope(span, 0, towers[0], aside, (span.floor(0) + 9, tops[0]), 4, 2, "rope", 12) + rope(span, towers[1], span.long, aside, (tops[1], span.floor(span.long) + 9), 4, 2, "rope", 12)
        for n, (x, y, z) in enumerate(cables):
            floor = span.floor(float((np.array((x, z)) - span.start) @ span.way))
            if n % 2 == 0 and y > floor + 8:
                beam((x, floor + 6, z), (x, y, z), 1, "rope")
            if n % 3 == 1 and y > floor + 14:
                box(round(x), round(y) - 4, round(z), 1, 3, 2, FLAGS[n // 3 % 5], soft=True)


def white(span):
    """Round pillars, a rail, and two arches that carry the floor with lines of light."""
    for along in span.steps(70, min(35, span.long / 3)):
        x, top, z = span.at(along, 0, -4)
        for y in range(BED, round(top)):
            wide = 5 + max(0, round(5 - (top - y) * 0.6)) + (3 if y < 3 else 0)
            box(round(x) - wide // 2, y, round(z) - wide // 2, wide, 1, wide, "chassis" if y < 3 else "steel", soft=True)
    high = min(46, span.long * 0.17)
    count = max(10, round(span.long / 6))
    before = None
    for n in range(count + 1):
        along = span.long * n / count
        up = high * math.sin(math.pi * n / count) ** 0.8
        now = [span.at(along, side * (RAIL + 1.5 - up * 0.07), up) for side in (-1, 1)]
        for side in (0, 1):
            if before:
                beam(before[side], now[side], 4, "white")
            if n % 2 == 0 and up > 6:
                beam(span.at(along, (-1, 1)[side] * RAIL, 1), now[side], 1, "cyan", True)
        if n % 4 == 0 and up > 20:
            beam(*now, 3, "steel")
        before = now
    posts = span.steps(10)
    for side in (-1, 1):
        for one, two in zip(posts, posts[1:]):
            beam(span.at(one, side * RAIL, 0), span.at(one, side * RAIL, 5), 1, "steel", soft=False)
            beam(span.at(one, side * RAIL, 6), span.at(two, side * RAIL, 6), 1, "white", soft=False)
            beam(span.at(one, side * (RAIL + 1.5), -2), span.at(two, side * (RAIL + 1.5), -2), 1, "cyan", True)
    gate(span, "white", "cyan")


def gate(span, post, light):
    """Two strong posts with a light at each end."""
    for along in (1, span.long - 1):
        for side in (-1, 1):
            beam(span.at(along, side * (RAIL + 2), -8), span.at(along, side * (RAIL + 2), 9), 3, post, soft=False)
            beam(span.at(along, side * (RAIL + 2), 11), span.at(along, side * (RAIL + 2), 12), 2, "lamp", True)
            beam(span.at(along, side * (RAIL + 2), 14), span.at(along, side * (RAIL + 2), 14), 3, light)


def on_cliff(tops, at, step):
    """The end of a bridge. On a coast with a high cliff it is the top of the cliff, not the beach below."""
    near = [n for n in range(at, at + step * 20, step) if 0 <= n < len(tops) and tops[n] is not None]
    high = max(tops[n] for n in near)

    return next(n for n in near if tops[n] >= high - 3) if high > tops[at] + 20 else at


def bridge(line, style):
    """A bridge for each part of the road that has no land. `line` is a list of columns."""
    tops = [decks.get(at, int(ground[at]) if ground[at] > 4 else None) for at in line]
    n = 0
    while n < len(line):
        if tops[n] is not None:
            n += 1
            continue
        first, last = n - 1, n
        while last < len(line) and tops[last] is None:
            last += 1
        n = last
        # A dry beach needs no bridge.
        if first < 0 or last >= len(line) or all(ground[at] > 0 for at in line[first:last]):
            continue
        first, last = on_cliff(tops, first, -1), on_cliff(tops, last, 1)
        span = Span(line, first, last, tops[first], tops[last])
        lay_floor(line, first, last, span, style)
        if span.long > 60:
            (white if style == "light" else wooden)(span)


def columns_of(points):
    """The columns under a road, one after the other."""
    line = []
    for (ax, az), (bx, bz) in zip(points, points[1:]):
        count = column(max(abs(bx - ax), abs(bz - az)))
        line += [(int((ax + (bx - ax) * i / count) / COLUMN + 0.01), int((az + (bz - az) * i / count) / COLUMN + 0.01)) for i in range(count)]

    return line


def put_pier():
    """Where the walker arrives, and where the boat waits."""
    middle, first, last = (column(value) for value in PIER)
    edge = 17  # cells to the side
    x = middle * 2 + 1
    for k in range(first, last):
        for i in range(middle - 8, middle + 9):
            if ground[i, k] < 4:
                box(i * 2, 4, k * 2, 2, 1, 2, ("wood", "plank", "clay", "wood", "bark")[int(noise(k, 3) * 5)])
                decks[i, k] = 5
    sea = next(k for k in range(first, last) if ground[middle, k] < 4)
    for side in (-1, 1):
        beam((x + side * edge, 2, sea * 2), (x + side * edge, 2, last * 2 - 2), 3, "bark")
        posts = [*range(sea * 2 + 4, last * 2, 16), last * 2 - 2]
        for n, z in enumerate(posts):
            # The rail is as high as the belly of the walker, and each second post has a lamp.
            at = x + side * edge
            beam((at, BED, z), (at, 10, z), 2, "bark", soft=False)
            beam((x, -3, z), (at, 2, z), 2, "plank")
            if n % 2 == 0:
                beam((at, 12, z), (at, 12, z), 2, "lamp", True)
            if n:
                for up in (6, 9):
                    for low in range(9):
                        t = low / 8
                        box(at, round(up - 4 * t * (1 - t)), round(posts[n - 1] + (z - posts[n - 1]) * t), 1, 1, 2, "rope")
                # A tire keeps the boats away from the wood.
                for a in range(-2, 3):
                    for b in range(-2, 3):
                        if 1.5 < math.hypot(a, b) < 2.5:
                            box(at + side * 2, 1 + a, z - 8 + b, 1, 1, 1, "chassis", soft=True)
    # Boxes and a flag at the end
    z = cell(PIER[2])
    for a, b, high, size, color in ((-13, -8, 0, 5, "wood"), (-12, -7, 5, 3, "clay"), (-7, -7, 0, 4, "plank")):
        box(x + a, 5 + high, z + b, size, size, size, color)
        box(x + a, 5 + high + size // 2, z + b, size, 1, size + 1, "bark")
    beam((x - 14, 5, z - 12), (x - 14, 33, z - 12), 1, "white", soft=False)
    for a in range(12):
        for y in range(7):
            wave = round(1.2 * math.sin(a * 0.6))
            box(x - 15 - a, 26 + y, z - 12 + wave, 1, 1, 1, "coral" if y > 4 or y < 2 else "white", soft=True)


def put_bridges():
    for points, style in ROADS:
        bridge(columns_of(points), style)
    put_pier()
