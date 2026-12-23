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
from plan import DEEP, LANDS, PLACES, SKY, SKY_SIZE, WIDE, for_page
from plants import put_plants
from rows import map_rows
from terrain import covers, decks, ground, land, lay_ground, lay_sky, patch, shore_of
from world_file import write_world

TARGET = Path(__file__).resolve().parents[2] / "public/explore/world.bin"
MARGIN = 120  # cells of open sea around the map
TALL = 10  # free cells that the walker needs
BOAT = slice(UNDER - 1, UNDER + 10)  # cells that the boat needs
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

    return chart[1::4, 1::4].astype(np.uint8)


def hide_coins(walk):
    """Golden blocks on free ground, far from each other. Some of them are on bridges and on the race track."""
    coins = []
    free = np.argwhere(walk > 0)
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
    glow = glow_of(shine)
    walk = without_pockets(walk_heights())
    rows = [*map_rows(glow), *moving_rows()]
    faces = write_world(TARGET, rows, for_page(hide_coins(walk)), [walk, sail_map(), heights(), small_map()], sea_tiles(glow))
    print(f"{int(full.sum())} blocks, {faces} faces, {trees} trees, {TARGET.stat().st_size} bytes")


if __name__ == "__main__":
    main()
