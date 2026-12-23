"""Lamps along the roads, trees, flowers and stones."""

import math

import numpy as np

from blocks import COLUMN, INK, UNDER, box, cell, column, full, noise, put, rng
from models import place
from plan import DEEP, LANDS, LANE, PARKING, PLACES, ROADS, ROCKS, WIDE, YEARS
from terrain import busy, curb, decks, edges, ground_at, heat, lands, lane, road, rocks, shore, steep


def lamp(x, z):
    base = ground_at(x, z)
    i, k = cell(x), cell(z)
    # Not into a bridge.
    if full[i - 2:i + 3, base + UNDER:base + UNDER + 17, k - 2:k + 3].any():
        return
    box(i - 1, base, k - 1, 3, 1, 3, "slate")
    box(i, base + 1, k, 1, 12, 1, "chassis")
    box(i - 1, base + 13, k - 1, 3, 3, 3, "lamp", True)
    box(i - 2, base + 16, k - 2, 5, 1, 5, "chassis")


def put_lamps():
    """A lamp every nine meters, left and right in turn."""
    for points, _ in ROADS:
        walked, side = 0.0, 1
        for (ax, az), (bx, bz) in zip(points, points[1:]):
            long = math.hypot(bx - ax, bz - az)
            while walked < long:
                x, z = ax + (bx - ax) * walked / long - side * 2.6 * (bz - az) / long, az + (bz - az) * walked / long + side * 2.6 * (bx - ax) / long
                i, k = column(x), column(z)
                if shore[i, k] > 3 and road[i, k] > 2.1 and not busy[i, k] and all(math.hypot(x - a[0], z - a[1]) > 3 for a, _, _ in PLACES.values()):
                    lamp(x, z)
                walked += 9
                side = -side
            walked -= long


def clear(x, z, space=4.2):
    """True where a tall plant hides no place and stands in nobody's way."""
    if any(abs(x - (px + bx) / 2) < 12 and min(pz, bz) - 1 < z < pz + 18 for (px, pz), (bx, _, bz), _ in PLACES.values()):
        return False
    # The name of Marco and the years stay free.
    if (200 < x < 268 and 310 < z < 350) or (376 < x < 420 and z < 230 and any(level - 2 < z < level + 7 and abs(x - middle) < 10 for _, middle, level, _ in YEARS)):
        return False
    # The car needs space to leave.
    if math.hypot(x - PARKING[0], z - PARKING[1]) < 10:
        return False
    i, k = column(x), column(z)
    near = range(-4, 5)

    return not busy[i, k] and road[i, k] > space and not steep[i, k] and not any((i + a, k + b) in decks for a in near for b in near)


def crown(x, y, z, radius, high, tints, seed):
    """Leaves of a tree: a loose ball, light at the top."""
    span = np.arange(-radius, radius + 1)
    a, b, c = (axis.reshape(-1) for axis in np.meshgrid(span, np.arange(0, high + 1), span, indexing="ij"))
    far = (a / radius) ** 2 + ((b - high * 0.4) / (high * 0.62)) ** 2 + (c / radius) ** 2
    rough = noise(a // 2 + seed, b // 2, c // 2)
    keep = (far + rough * 0.45 < 1.05) & (far > 0.3)
    level = np.clip((b / high * 2 + rough * 1.2 - 0.2).astype(int), 0, 2)
    colors = np.array([INK[name] for name in tints])[level]
    put(np.stack([a + x, b + y, c + z], 1)[keep], colors[keep], None, True)


def tree(x, z, tints, trunk="bark", size=1.0):
    base, i, k = ground_at(x, z), cell(x), cell(z)
    # A person can stand below the leaves.
    high = max(15, int((14 + rng.integers(6)) * size))
    box(i - 1, base, k - 1, 2, high + 3, 2, trunk)
    crown(i, base + high - 2, k, int((9 + rng.integers(3)) * size), int((12 + rng.integers(4)) * size), tints, int(x))


def crystal(x, z, color, size):
    base, i, k = ground_at(x, z), cell(x), cell(z)
    for a, b, high in ((0, 0, size), (3, 1, size * 2 // 3), (-2, 2, size // 2)):
        for y in range(high):
            wide = 3 if y < high * 0.65 else 2 if y < high - 1 else 1
            box(i + a, base + y, k + b, wide, 1, wide, color, True)


def cactus(x, z):
    base, i, k = ground_at(x, z), cell(x), cell(z)
    high = int(rng.integers(9, 17))
    box(i, base, k, 3, high, 3, "fern")
    box(i - 3, base + high // 2, k + 1, 3, 2, 2, "fern")
    box(i - 3, base + high // 2 + 2, k + 1, 2, 4, 2, "fern")
    box(i + 3, base + high // 3, k + 1, 3, 2, 2, "fern")
    box(i + 4, base + high // 3 + 2, k + 1, 2, 5, 2, "fern")
    box(i + 1, base + high, k + 1, 1, 1, 1, "pink")


def palm(x, z):
    base = ground_at(x, z)
    turns = int(rng.integers(4))
    # The trunk is not straight. It stops the walker, the leaves do not.
    place("palm", x, base, z, turns, keep=lambda cells: cells[:, 1] < 16)
    place("palm", x, base, z, turns, soft=True, keep=lambda cells: cells[:, 1] >= 16)


WOODS = {
    # island: how many, free meters between two, and what grows
    "volcano": (70, 4.6, lambda x, z: palm(x, z) if rng.random() < 0.45 else tree(x, z, ("jungle", "fern", "grass"), size=1.15)),
    "home": (18, 5, palm), "harbor": (9, 5, palm), "battery": (3, 5, palm), "circuit": (22, 5, lambda x, z: tree(x, z, ("grass", "lime", "mint"), "white")),
    "steps": (44, 4.2, lambda x, z: tree(x, z, ("rose", "pink", "blush"))), "books": (30, 4.6, lambda x, z: tree(x, z, ("mango", "yellow", "lamp"))),
    "race": (60, 6, cactus), "stage": (18, 4.6, palm), "beacon": (11, 4, lambda x, z: tree(x, z, ("coral", "mango", "yellow"), size=0.9)),
    **{name: (1, 3, palm) for name in ROCKS},
}


def put_trees():
    """Trees with free space around them. Returns how many."""
    grown = []
    for name, (count, space, grow) in WOODS.items():
        cx, cz, rx, rz, _ = LANDS[name]
        left = count
        for x, z in rng.uniform((cx - rx, cz - rz), (cx + rx, cz + rz), (count * 90, 2)):
            i, k = int(np.clip(x / COLUMN, 0, road.shape[0] - 1)), int(np.clip(z / COLUMN, 0, road.shape[1] - 1))
            hot = name == "volcano" and heat[i, k] < 25
            # A fast car needs free ground beside the track.
            if left and lane[i, k] > LANE + 5 and lands[name][i, k] and shore[i, k] > (3.4 if count > 1 else 1.6) and not hot and clear(x, z) and all(math.hypot(x - a, z - b) > space for a, b in grown):
                a, b, base = int(x * 5), int(z * 5), ground_at(x, z) + UNDER + 1
                # The trunk has free ground, and the leaves touch no other tree and no building.
                if not full[a - 5:a + 6, base + 1:base + 12, b - 5:b + 6].any() and not full[a - 13:a + 14, base + 12:base + 38, b - 13:b + 14].any():
                    grown.append((x, z))
                    grow(x, z)
                    left -= 1

    return len(grown)


def put_sky_plants():
    """Crystals and light trees on the flying islands."""
    for x, z, color, size in ((136, 60, "cyan", 18), (140, 44, "purple", 22), (192, 46, "pink", 20), (196, 62, "cyan", 14), (112, 40, "purple", 20), (218, 44, "cyan", 15), (214, 88, "pink", 17), (120, 92, "yellow", 14)):
        crystal(x, z, color, size)
    for x, z in ((143, 76), (134, 70), (190, 60), (150, 38), (178, 16)):
        tree(x, z, ("teal", "mint", "white"), "white", 0.8)


def put_flowers():
    """Grass and flowers on the free ground."""
    flowers = ("pink", "yellow", "coral", "white", "purple")
    for x, z in rng.uniform(0, (WIDE, DEEP), (40000, 2)):
        i, k = column(x), column(z)
        if shore[i, k] < 5 or busy[i, k] or road[i, k] < 2.4 or curb[i, k] or steep[i, k] or (i, k) in decks or lands["race"][i, k] or (lands["volcano"][i, k] and heat[i, k] < 27):
            continue
        a, b, base = cell(x), cell(z), ground_at(x, z)
        pick = rng.random()
        if pick < 0.03 and (lands["home"][i, k] or lands["volcano"][i, k] or lands["harbor"][i, k]):
            place("hibiscus", x, base, z, int(rng.integers(4)), soft=True, size=0.6)
        elif pick < 0.4:
            tint = list(INK)[edges[i, k]]
            for _ in range(int(rng.integers(3, 7))):
                box(a + int(rng.integers(-2, 3)), base, b + int(rng.integers(-2, 3)), 1, int(rng.integers(1, 4)), 1, tint, soft=True)
        elif pick < 0.58:
            box(a, base, b, 1, 2, 1, "fern", soft=True)
            box(a, base + 2, b, 1, 1, 1, flowers[int(rng.integers(5))], soft=True)


def put_stones():
    """Stones on the beach."""
    for x, z in rng.uniform(0, (WIDE, DEEP), (15000, 2)):
        i, k = column(x), column(z)
        if 0.3 < shore[i, k] < 3 and (i, k) not in decks and road[i, k] > 3:
            size = int(rng.integers(1, 6))
            box(cell(x), ground_at(x, z), cell(z), size, max(1, size - 1), size, list(INK)[rocks[i, k, int(rng.integers(3))]], soft=size < 3)


def put_plants():
    """Returns how many trees there are."""
    put_lamps()
    trees = put_trees()
    put_sky_plants()
    put_flowers()
    put_stones()

    return trees
