"""Things that give each island and the sea a character: gates, totems, towers, the stands of the race, rocks and buoys."""

import math

import numpy as np

from blocks import INK, beam, box, cell, cuboid, noise, put, rng
from plan import BUOYS, LANE, PIECES, ROCK_GATES, SEA_GATES, START, STEPS_ROAD, TERRACES, TIRES, track_line
from terrain import ground_at

CROWD = ("coral", "yellow", "lagoon", "pink", "purple", "white", "blue")
TRACK = np.array(track_line())


def on_track(place, aside=0.0):
    """A point beside the track in meters, and the direction of the road there. `place` is a corner number."""
    n = round(place * PIECES) % len(TRACK)
    way = TRACK[(n + 1) % len(TRACK)] - TRACK[n - 1]
    way /= np.hypot(*way)
    x, z = TRACK[n] + np.array((-way[1], way[0])) * aside

    return x, z, way


def rock_gate(x, z, way, half, high, thick, colors, base):
    """An arch of rock. `way` is the direction through it, `half` its free half width. Lengths are meters."""
    reach = cell(half + thick * 1.6)
    cells = cuboid(reach * 2, cell(high + thick * 1.4) + 8, reach * 2) - (reach, 8, reach)
    across = (cells[:, 2] * way[0] - cells[:, 0] * way[1]) / 5
    through = (cells[:, 0] * way[0] + cells[:, 2] * way[1]) / 5
    up = cells[:, 1] / 5
    rough = noise(cells[:, 0] // 3, cells[:, 1] // 3, cells[:, 2] // 3)
    thick = thick * (0.8 + 0.45 * rough)
    outside = np.hypot(across / half, np.maximum(up, 0) / high) > 1
    inside = np.hypot(across / (half + thick), np.maximum(up, 0) / (high + thick * 0.8)) < 1
    slim = np.abs(through) < thick * (0.95 + 0.5 * np.clip(1 - up / high, 0, 1))
    rock = cells[outside & inside & slim]
    layers = np.array([INK[name] for name in colors])
    put(rock + (cell(x), base, cell(z)), layers[(rock[:, 1] // 5 + (rough[outside & inside & slim] > 0.7)) % len(colors)], None, False)


def put_sea():
    """Gates of rock and buoys in the open sea."""
    for x, z, turn, half in SEA_GATES:
        rock_gate(x, z, (math.sin(turn), math.cos(turn)), half, 9, 4.2, ("cliff", "rock", "cliff", "slate", "stone"), 0)
    for x, z in BUOYS:
        for side, color in ((-6, "red"), (6, "lagoon")):
            a, b = cell(x), cell(z + side)
            for low, size, high, tint in ((-3, 8, 5, color), (2, 6, 2, "white"), (4, 4, 6, color), (10, 2, 3, "chassis")):
                box(a - size // 2, low, b - size // 2, size, high, size, tint)
            box(a - 1, 13, b - 1, 3, 3, 3, "lamp", True)


def put_race():
    """The start gate, stands with a crowd, walls of tires, and arches of rock over the road."""
    x, z, way = on_track(START)
    base = ground_at(x, z)
    # The start gate: two towers, a checkered board and five lights
    ends = [np.array((x - way[1] * side * (LANE + 2.2), z + way[0] * side * (LANE + 2.2))) * 5 for side in (-1, 1)]
    for a, b in ends:
        box(round(a) - 4, base, round(b) - 4, 8, 3, 8, "slate")
        box(round(a) - 3, base + 3, round(b) - 3, 6, 34, 6, "chassis")
        for up in range(6, 34, 6):
            box(round(a) - 3, base + up, round(b) - 4, 6, 2, 8, "red" if up % 12 else "white")
    long = int(np.hypot(*(ends[1] - ends[0])))
    for n in range(long + 1):
        a, b = np.round(ends[0] + (ends[1] - ends[0]) * n / long).astype(int)
        for y in range(9):
            box(a, base + 27 + y, b, 2, 1, 2, "white" if (n // 3 + y // 3) % 2 else "chassis", soft=True)
        if n % 12 == 6:
            box(a - 1, base + 24, b - 1, 3, 3, 3, "red" if n < long * 0.8 else "mint", True, True)
    # A stand with a crowd that looks at the road
    left, back, wide = 466, 364, 28
    for row in range(6):
        a, b, floor = cell(left), cell(back) + row * 5, ground_at(left + wide / 2, back + 3)
        high = (6 - row) * 4
        box(a, floor, b, cell(wide), high, 5, "steel" if row % 2 else "white")
        for seat in range(a + 2, a + cell(wide) - 3, 4):
            if rng.random() < 0.72:
                box(seat, floor + high, b + 1, 2, 3 + int(rng.integers(2)), 2, CROWD[int(rng.integers(7))])
                box(seat, floor + high + 4, b + 1, 2, 2, 2, "peach")
    for n in range(3):
        post = cell(left) + n * (cell(wide) - 3) // 2
        box(post, ground_at(left, back), cell(back) - 3, 2, 46, 2, "chassis")
    for deep in range(24):
        for a in range(cell(wide)):
            box(cell(left) + a, ground_at(left, back) + 46 + deep // 6, cell(back) - 4 + deep, 1, 1, 1, "coral" if a // 6 % 2 else "white", soft=True)
    for place in ROCK_GATES:
        x, z, way = on_track(place)
        rock_gate(x, z, way, LANE + 3.6, 7.5, 3.6, ("clay", "coral", "peach", "clay", "dune"), ground_at(x, z) - 2)
    for corner in TIRES:
        put_tires(corner)
    for n in range(12):
        x, z, _ = on_track(0.1 + n * 0.17, LANE + 3.2)
        a, b, floor = cell(x), cell(z), ground_at(x, z)
        box(a, floor, b, 1, 22, 1, "white", soft=True)
        box(a + 1, floor + 14, b, 5, 8, 1, CROWD[n % 7], soft=True)


def put_tires(corner):
    """Red and white tires on the outer side of a corner."""
    _, _, before = on_track(corner - 0.4)
    _, _, after = on_track(corner + 0.4)
    side = -1 if before[0] * after[1] - before[1] * after[0] > 0 else 1
    last = None
    for step in range(-30, 31):
        x, z, _ = on_track(corner + step / 60, side * (LANE + 2.4))
        if last is None or math.hypot(x - last[0], z - last[1]) > 0.95:
            last = x, z
            a, b, floor = cell(x), cell(z), ground_at(x, z)
            color = "red" if step // 6 % 2 else "white"
            for level in range(2):
                box(a - 2, floor + level * 3, b - 2, 4, 2, 4, color)
                box(a - 2, floor + level * 3 + 2, b - 2, 4, 1, 4, "chassis")


def put_road_gates():
    """Red gates on the way up the hill of the career."""
    for edge in TERRACES:
        z = edge + 5.5
        base = ground_at(STEPS_ROAD, z)
        a, b = cell(STEPS_ROAD), cell(z)
        for side in (-1, 1):
            box(a + side * 14 - 2, base - 3, b - 2, 4, 32, 4, "red")
            box(a + side * 14 - 3, base - 3, b - 3, 6, 5, 6, "chassis")
        box(a - 18, base + 21, b - 1, 37, 3, 3, "red")
        for u in range(-23, 24):
            box(a + u, base + 28 + (abs(u) > 15) + (abs(u) > 20), b - 3, 1, 3, 6, "red")
            box(a + u, base + 31 + (abs(u) > 15) + (abs(u) > 20), b - 4, 1, 1, 8, "chassis")
        box(a - 2, base + 24, b - 1, 5, 4, 3, "yellow", True)


def totem(x, z, color):
    """A tall face of stone with eyes that shine."""
    a, b, base = cell(x), cell(z), ground_at(x, z)
    box(a - 8, base - 1, b - 8, 16, 3, 16, "slate")
    for level, (tint, eyes) in enumerate((("stone", "lamp"), (color, "cyan"), ("rock", "lamp"))):
        y, size = base + 2 + level * 13, 12 - level * 2
        half = size // 2
        box(a - half, y, b - half, size, 12, size, tint)
        box(a - half - 1, y + 9, b - half - 1, size + 2, 2, size + 2, "cliff")
        for side in (-1, 1):
            box(a + side * 3 - 1, y + 5, b + half, 2, 2, 1, eyes, True)
            box(a + side * (half + 1) - 1, y + 3, b - 1, 2, 5, 3, color)
        box(a - 1, y + 3, b + half, 2, 3, 2, tint)
        box(a - 3, y + 1, b + half, 6, 1, 1, "chassis")
    for u in (-4, 0, 4):
        box(a + u - 1, base + 41, b - 1, 2, 7 - abs(u) // 2, 2, ("coral", "yellow", "coral")[u // 4 + 1])


def server(x, z, high, light):
    """A tower of computers with rows of lights."""
    a, b, base = cell(x), cell(z), ground_at(x, z)
    box(a - 7, base - 1, b - 7, 14, 2, 14, "white")
    box(a - 5, base + 1, b - 5, 10, high, 10, "chassis")
    for y in range(3, high - 2, 4):
        box(a - 6, base + y, b - 6, 12, 1, 12, "steel")
        for u in range(-4, 5):
            for front in (b + 5, b - 6):
                if noise(u, y, x) > 0.35:
                    box(a + u, base + y + 2, front, 1, 1, 1, light if noise(u, y, z) > 0.3 else "yellow", True)
    beam((a, base + high, b), (a, base + high + 14, b), 1, "steel")
    box(a - 1, base + high + 14, b - 1, 3, 3, 3, light, True)


def stall(x, z, color):
    """A small shop with a striped roof."""
    a, b, base = cell(x), cell(z), ground_at(x, z)
    box(a - 10, base, b - 3, 20, 6, 7, "wood")
    box(a - 11, base + 6, b - 4, 22, 1, 9, "plank")
    for u in range(-9, 9, 3):
        box(a + u, base + 7, b - 1, 2, 2, 3, CROWD[(u + 9) // 3 % 7])
    for u in (-11, 10):
        for v in (-8, 5):
            box(a + u, base, b + v, 1, 19, 1, "bark")
    for v in range(16):
        for u in range(-13, 13):
            box(a + u, base + 19 + min(v, 15 - v) // 2, b - 9 + v, 1, 1, 1, color if u // 3 % 2 else "white", soft=True)


def put_island_things():
    for x, z, color in ((226.5, 241, "jungle"), (243.5, 241, "coral"), (262, 222, "lagoon")):
        totem(x, z, color)
    for x, z, high, light in ((60, 182, 40, "cyan"), (64, 164, 30, "pink"), (104, 170, 46, "cyan"), (98, 160, 26, "purple")):
        server(x, z, high, light)
    for x, z, color in ((223, 346, "coral"), (246, 324, "lagoon"), (208, 334, "purple")):
        stall(x, z, color)
    # A pencil as tall as a tree
    a, b, base = cell(333), cell(97), ground_at(333, 97)
    lean = np.array((0.28, 1, 0.12))
    foot = np.array((a, base + 6, b))
    for first, last, wide, color in ((0, 6, 3, "peach"), (6, 46, 7, "yellow"), (46, 50, 7, "steel"), (50, 57, 7, "pink")):
        beam(foot + lean * first, foot + lean * last, wide, color, soft=False)
    beam((a, base - 1, b), foot, 1, "chassis", soft=False)
    # An anchor beside the lighthouse
    a, b, base = cell(336), cell(406), ground_at(336, 406)
    box(a - 1, base, b - 1, 3, 30, 3, "slate")
    box(a - 8, base + 22, b - 1, 17, 3, 3, "slate")
    for n in range(41):
        turn = math.pi * n / 40
        box(a + round(math.cos(turn) * 12) - 1, base + 13 - round(math.sin(turn) * 12), b - 1, 3, 3, 3, "slate")
    for n in range(24):
        turn = math.tau * n / 24
        box(a + round(math.cos(turn) * 4), base + 33 + round(math.sin(turn) * 4), b, 2, 2, 2, "yellow")
    # Lights above the dance floor
    masts = [(cell(x), ground_at(x, z), cell(z)) for x, z in ((93, 404), (127, 404), (127, 385), (93, 385))]
    for a, base, b in masts:
        box(a - 3, base, b - 3, 6, 3, 6, "chassis")
        box(a - 1, base + 3, b - 1, 2, 42, 2, "steel")
        box(a - 3, base + 45, b - 3, 6, 4, 6, "chassis")
    for (ax, ay, az), (bx, by, bz) in zip(masts, masts[1:] + masts[:1]):
        count = max(abs(bx - ax), abs(bz - az)) // 2
        for n in range(count + 1):
            t = n / count
            at = round(ax + (bx - ax) * t), round(ay + (by - ay) * t + 44 - 40 * t * (1 - t)), round(az + (bz - az) * t)
            box(*at, 1, 1, 1, "chassis", soft=True)
            if n % 5 == 2:
                box(at[0], at[1] - 2, at[2], 2, 2, 2, ("lamp", "pink", "cyan")[n // 5 % 3], True, True)


def put_landmarks():
    put_island_things()
    put_road_gates()
    put_race()
    put_sea()
