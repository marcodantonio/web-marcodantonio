"""The grid of blocks, and the tools that fill it.

x goes right, y goes up, z comes to the viewer. A cell is one block, a column is two cells wide.
"""

import numpy as np

from plan import DEEP, WIDE

CELL = 0.2  # meters
COLUMN = 0.4  # meters
UNDER = 16  # cells below the water
SHAPE = (WIDE * 5, 256, DEEP * 5)
rng = np.random.default_rng(7)

COLORS = {
    "grass": "#57c92f", "lime": "#74d63f", "fern": "#2b9438", "sand": "#ffdf94", "wet": "#e8bd72", "path": "#f0c987", "stone": "#d8c3a0",
    "rock": "#b08d6a", "cliff": "#8f6f55", "slate": "#5d5a6b", "wood": "#c8803a", "plank": "#b56d2c", "bark": "#7c4a22", "rope": "#ecd6a4",
    "white": "#f7fbff", "chassis": "#1d2f52", "cyan": "#7ff6ff", "lamp": "#ffe9a0", "purple": "#7a3ff2", "pink": "#ff3f7f",
    "yellow": "#ffc21a", "coral": "#ff6b3d",
    "jungle": "#1f8f3f", "mint": "#a5ec7a", "teal": "#2fd6b4", "blush": "#ffb3cf", "rose": "#ff8fb8", "peach": "#ffb98a", "clay": "#d9784a", "lilac": "#c9a6ff",
    "violet": "#9a6bf0", "indigo": "#4a3a9c", "steel": "#c9d6e6", "mango": "#ffb01f", "dune": "#ffcb7a", "basalt": "#3a3444", "ember": "#c2331f", "lava": "#ff7a1a",
    "asphalt": "#39405a", "red": "#f0383e", "berry": "#a81b6a", "foam": "#f4fffb", "shallow": "#6fe6df", "lagoon": "#19c9d3", "blue": "#0b8be6", "deep": "#0a6fd1",
}
INK = {name: np.array([int(value[i:i + 2], 16) for i in (1, 3, 5)], np.uint8) for name, value in COLORS.items()}
PLANKS = ("wood", "plank", "wood", "bark")  # colors of a wooden floor, row by row

full = np.zeros(SHAPE, bool)  # every cell with a block
solid = np.zeros(SHAPE, bool)  # what stops the walker
shine = np.zeros(SHAPE, bool)
paint = np.zeros((*SHAPE, 3), np.uint8)
broad = np.zeros(SHAPE, np.uint8)  # ground in blocks of two cells: 1 when they start on an even height, 2 on an odd one
flow = np.zeros(SHAPE, bool)  # water and lava that run
PAIR = np.array([(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)])  # the small cells of a large block


def cell(meters):
    return round(meters * 5)


def column(meters):
    return int(meters / COLUMN)


def noise(*seed):
    value = np.sin(sum(np.asarray(n, float) * k for n, k in zip(seed, (127.1, 311.7, 74.7, 19.3)))) * 43758.5453

    return value - np.floor(value)


def put(cells, colors, glow=None, soft=False):
    """Places blocks. Something that is there already stays."""
    cells = np.atleast_2d(cells) + (0, UNDER, 0)
    colors = np.broadcast_to(colors, (len(cells), 3))
    good = np.all((cells >= 0) & (cells < SHAPE), axis=1)
    good[good] &= ~full[tuple(cells[good].T)]
    at = tuple(cells[good].T)
    full[at] = True
    solid[at] = not soft
    paint[at] = colors[good]
    if glow is not None:
        shine[at] = np.broadcast_to(glow, len(cells))[good]


def put_large(i, y, k, colors, glow=None):
    """Places ground in blocks of two cells. i and k are columns. Returns the place of each small cell in the grids."""
    cells = (np.stack(np.broadcast_arrays(i * 2, y, k * 2), -1).reshape(-1, 1, 3) + PAIR).reshape(-1, 3)
    put(cells, np.repeat(np.atleast_2d(colors), 8, 0), None if glow is None else np.repeat(glow, 8))
    spots = tuple((cells + (0, UNDER, 0)).T)
    broad[spots] = 1 + np.repeat(np.atleast_1d(y), 8) % 2

    return spots


def cuboid(w, h, d):
    """All cells of a box at the origin."""
    return np.stack(np.meshgrid(np.arange(w), np.arange(h), np.arange(d), indexing="ij"), -1).reshape(-1, 3)


def box(x, y, z, w, h, d, color, glow=None, soft=False):
    """x, y and z are the lowest corner. All numbers are cells."""
    put(cuboid(w, h, d) + (x, y, z), INK[color], glow, soft)


def beam(start, end, wide, color, glow=None, soft=True):
    """A straight piece between two points in cells. By default nothing stops at it, so the camera passes too."""
    start, end = np.asarray(start, float), np.asarray(end, float)
    count = int(np.abs(end - start).max() * 2) + 2
    points = np.unique(np.round(start + (end - start) * np.linspace(0, 1, count)[:, None] - (wide - 1) / 2).astype(int), axis=0)
    put(np.unique((points[:, None] + cuboid(wide, wide, wide)).reshape(-1, 3), axis=0), INK[color], glow, soft)
