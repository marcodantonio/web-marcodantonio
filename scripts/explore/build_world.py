"""Builds the island map of the explore page.

Everything is made of small blocks, 20 cm wide. The buildings are the Blender models
of the archipelago, cut into blocks by `voxelize.py`. This script makes the islands,
the bridges and the sea around them. Then it casts rays for the sunlight, the soft
shade and the lamps, so the browser needs no shadows and no textures.

    npm run explore:build

Output: public/explore/world.bin, a list of the faces that a visitor can see.
"""

from functools import partial
from pathlib import Path

import numpy as np

from blocks import COLUMN, INK, UNDER, flow, full, rng, shine, solid
from bridges import put_bridges
from buildings import put_buildings
from landmarks import put_landmarks
from light import glow_of, in_pieces, lamp_at, light_faces
from parts import moving_rows
from plan import DEEP, LANDS, PLACES, ROADS, SKY, SKY_SIZE, WHIRL, WIDE, for_page
from plants import put_plants
from rows import map_rows
from terrain import covers, decks, ground, land, lay_ground, lay_sky, mx, mz, patch, shore_of
from world_file import write_world

TARGET = Path(__file__).resolve().parents[2] / "public/explore/world.bin"
MARGIN = 120  # cells of open sea around the map
TALL = 12  # free cells that the walker needs
BOAT = slice(UNDER - 1, UNDER + 15)  # cells that the boat and its driver need
UP, DOWN, STEEP = 2, 3, 1.55  # how the walker climbs, the same as in src/features/explore/lib/world.ts
COINS = 50
OPEN = 255  # the sea on the small map


def sea_tiles(glow):
    """One value for each tile of four cells: meters to the shore, light, and lamp light. The page draws the sea with it."""
    cells = np.stack(np.meshgrid(np.arange(-MARGIN, WIDE * 5 + MARGIN, 4), [UNDER - 4], np.arange(-MARGIN, DEEP * 5 + MARGIN, 4), indexing="ij"), -1).reshape(-1, 3)
    x, z = cells[:, 0], cells[:, 2]
    away = np.clip(-np.max([shore_of(name, x / 5 + 0.4, z / 5 + 0.4) for name in LANDS], axis=0), 0, 25)
    shade, lamps = np.ones(len(cells)), np.zeros(len(cells))
    below_sky = np.hypot((x / 5 - SKY[0]) / SKY_SIZE[0], (z / 5 - SKY[1]) / SKY_SIZE[1]) < 1.6
    close = ((away < 24) | below_sky) & (x >= 0) & (z >= 0) & (x < WIDE * 5 - 4) & (z < DEEP * 5 - 4)
    # The sea under a bridge or a cliff is darker. Open sea is 1.
    shade[close] = in_pieces(partial(light_faces, full, side=0, size=4), cells[close] + (0, 1, 0))
    shade = np.minimum(1, shade / np.median(shade[close & (away > 15)]))
    lamps[close] = lamp_at(glow, cells[close] + (2, 4, 2), 0)

    return [np.round(values * scale).astype(np.uint8).reshape((WIDE * 5 + MARGIN * 2 + 3) // 4, -1).T for values, scale in ((away, 10), (shade, 255), (lamps, 255))]


def walk_heights():
    """For each column: the height of the floor in cells plus one, or 0 where the walker cannot go."""
    blocked = solid[0::2, :, 0::2] | solid[1::2, :, 0::2] | solid[0::2, :, 1::2] | solid[1::2, :, 1::2]
    walk = np.zeros(ground.shape, np.uint8)
    for (i, k), base in np.ndenumerate(ground):
        base = decks.get((i, k), int(base))
        if base < 0 or flow[i * 2, UNDER + base - 1, k * 2]:
            continue
        line = blocked[i, UNDER + base:UNDER + base + 40, k]
        # The lowest floor with room for the walker: the ground, a deck, a stair.
        for up in range(26):
            if not line[up:up + TALL].any():
                walk[i, k] = base + up + 1
                break
    # The walker is wider than one column, so walls and steps too high keep a distance.
    wide = walk.copy()
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            beside = np.roll(walk, (a, b), (0, 1)).astype(int)
            wide[(beside == 0) | (beside > walk.astype(int) + 4)] = 0

    return wide


def without_pockets(walk):
    """Takes away single columns with three closed sides, like at the edge of a bridge. The walker gets stuck there."""
    walk = walk.copy()
    for _ in range(3):
        free = np.pad(walk > 0, 1)
        sides = free[2:, 1:-1].astype(int) + free[:-2, 1:-1] + free[1:-1, 2:] + free[1:-1, :-2]
        walk[sides < 2] = 0

    return walk


def sail_map():
    """1 for each column where the boat has space, also below a high bridge."""
    room = ~full[:, BOAT, :].any(1)

    return (room[0::2, 0::2] & room[1::2, 0::2] & room[0::2, 1::2] & room[1::2, 1::2]).astype(np.uint8)


def heights():
    """The top of everything hard, for each square of four cells. The camera stays above it."""
    top = np.zeros((solid.shape[0] // 4, solid.shape[2] // 4), np.uint8)
    for y in range(UNDER, solid.shape[1]):
        layer = solid[:, y, :]
        if layer.any():
            top[layer.reshape(top.shape[0], 4, top.shape[1], 4).any((1, 3))] = y - UNDER + 1

    return top


def small_map():
    """The color of each square of four columns, seen from above. The names of the colors are the first ones of the file."""
    chart = np.where(land, covers(), OPEN)
    for (i, k), high in decks.items():
        chart[i, k] = list(INK).index("plank" if high < 60 else "mint" if patch[i, k] < 0.1 else "teal")

    # The arms of the funnel in the sea.
    x, z = mx - WHIRL[0], mz - WHIRL[1]
    far = np.hypot(x, z)
    arms = np.sin(np.arctan2(z, x) * 3 - np.log(far + 1) * 5) > 0.1
    chart = np.where((far < WHIRL[2]) & arms & (chart == OPEN), list(INK).index("cyan"), chart)

    return chart[1::4, 1::4].astype(np.uint8)


def check_roads(walk):
    """Stops the build when something stands on a road or hangs into it, or when a road is too steep or too narrow."""
    found = {}
    steep = steep_of(walk)
    for points, _ in ROADS:
        for (ax, az), (bx, bz) in zip(points, points[1:]):
            long = np.hypot(bx - ax, bz - az)
            for far in np.arange(0, long, COLUMN):
                for aside in np.arange(-0.8, 0.81, 0.4):
                    x, z = ax + ((bx - ax) * far - (bz - az) * aside) / long, az + ((bz - az) * far + (bx - ax) * aside) / long
                    i, k = int(x / COLUMN), int(z / COLUMN)
                    base = UNDER + decks.get((i, k), int(ground[i, k]))
                    if steep[i, k] or not walk[i, k] or full[i * 2:i * 2 + 2, base + 1:base + TALL, k * 2:k * 2 + 2].any():
                        found[round(x), round(z)] = True
    if found:
        raise SystemExit(f"Something is on a road at {sorted(found)}")


def steep_of(walk):
    """True where the ground is too steep to climb. A wall does not count."""
    high = walk.astype(float)
    rise = [(np.where(one > 0, one, high) - np.where(two > 0, two, high)) / 2 for one, two in ((np.roll(high, -1, axis), np.roll(high, 1, axis)) for axis in (0, 1))]

    return np.hypot(*rise) > STEEP


def reached(walk):
    """The columns that a visitor can walk to from one of the places."""
    wide, deep = walk.shape
    high = walk.astype(int).tolist()
    steep = steep_of(walk)
    seen = np.zeros(walk.shape, bool)
    for (x, z), _, _ in PLACES.values():
        near = np.argwhere(walk[int(x / COLUMN) - 6:int(x / COLUMN) + 7, int(z / COLUMN) - 6:int(z / COLUMN) + 7] > 0)
        i, k = near[np.hypot(*(near - 6).T).argmin()] + (int(x / COLUMN) - 6, int(z / COLUMN) - 6)
        open_ends = [(int(i), int(k))]
        while open_ends:
            i, k = open_ends.pop()
            if seen[i, k]:
                continue
            seen[i, k] = True
            for a, b in ((i + 1, k), (i - 1, k), (i, k + 1), (i, k - 1)):
                if 0 <= a < wide and 0 <= b < deep and high[a][b] and not steep[a, b] and -DOWN <= high[a][b] - high[i][k] <= UP and not seen[a, b]:
                    open_ends.append((a, b))

    return seen


def hide_coins(walk):
    """Golden blocks on free ground, far from each other. Some of them are on bridges and on the race track."""
    coins = []
    free = np.argwhere(reached(walk))
    for i, k in free[rng.permutation(len(free))]:
        x, z = (i + 0.5) * COLUMN, (k + 0.5) * COLUMN
        if all(np.hypot(x - a, z - b) > 21 for a, _, b in coins) and all(np.hypot(x - a, z - b) > 8 for (a, b), _, _ in PLACES.values()):
            coins.append((round(float(x), 1), round((int(walk[i, k]) - 1) * 0.2, 1), round(float(z), 1)))
            if len(coins) == COINS:
                break

    return coins


def main():
    # The order matters: a block that is there already stays.
    lay_ground()
    lay_sky()
    put_buildings()
    put_bridges()
    put_landmarks()
    trees = put_plants()
    walk = without_pockets(walk_heights())
    check_roads(walk)
    glow = glow_of(shine)
    rows = [*map_rows(glow), *moving_rows()]
    faces = write_world(TARGET, rows, for_page(hide_coins(walk)), [walk, sail_map(), heights(), small_map()], sea_tiles(glow))
    print(f"{int(full.sum())} blocks, {faces} faces, {trees} trees, {TARGET.stat().st_size} bytes")


if __name__ == "__main__":
    main()
