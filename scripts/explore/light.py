"""Finds the faces of the blocks that a visitor can see, and the light on them."""

import math
from multiprocessing import get_context

import numpy as np

PROCESSES = 8
SLAB = 200  # cells
job = None  # the work of `in_pieces`. New processes start with a copy of it.
SIZES = [1, 2]  # cells of a small and of a large block


# top, front, left, right, back
FACES = np.array([(0, 1, 0), (0, 0, 1), (-1, 0, 0), (1, 0, 0), (0, 0, -1)])
SUN = np.array((-0.55, 0.95, 0.62)) / np.linalg.norm((-0.55, 0.95, 0.62))


def in_pieces(work, cells):
    """Runs `work` on many cells, in some processes that share the grids. The result does not depend on their number."""
    global job
    job = work, np.array_split(cells, len(cells) // 20000 + 1)
    with get_context("fork").Pool(PROCESSES) as pool:
        return np.concatenate(pool.map(run_piece, range(len(job[1])), chunksize=1))


def run_piece(n):
    work, pieces = job

    return work(pieces[n])


def march(grid, starts, direction, steps):
    """True for each start whose way in this direction is free. `steps` are distances in cells."""
    free = np.ones(len(starts), bool)
    alive = np.arange(len(starts))
    for far in steps:
        at = np.floor(starts[alive] + direction * far).astype(int)
        inside = np.all((at >= 0) & (at < grid.shape), axis=1)
        alive, at = alive[inside], at[inside]
        hit = grid[tuple(at.T)]
        free[alive[hit]] = False
        alive = alive[~hit]
        if not len(alive):
            break

    return free


def open_cells(grid, first, side):
    """The blocks of one slab of the grid that have air at a side. A slab at a time needs less memory."""
    step = FACES[side]
    before = max(first - 1, 0)
    slab = grid[before:first + SLAB + 1]
    free = slab.copy()
    here = tuple(slice(max(0, -move), size - max(0, move)) for move, size in zip(step, slab.shape))
    beside = tuple(slice(max(0, move), size - max(0, -move)) for move, size in zip(step, slab.shape))
    free[here] &= ~slab[beside]

    return np.argwhere(free[first - before:first - before + SLAB]) + (first, 0, 0)


def faces_of(grid, big, sides):
    """All faces between a block and the air: cell, side and size."""
    found = []
    for side in sides:
        cells = np.concatenate([open_cells(grid, first, side) for first in range(0, len(grid), SLAB)])
        kind = big[tuple(cells.T)]
        wide = kind > 0
        # A large block shows one face when any of its small faces is open.
        some = cells[wide].copy()
        some[:, 0] -= some[:, 0] % 2
        some[:, 2] -= some[:, 2] % 2
        some[:, 1] -= (some[:, 1] + kind[wide] - 1) % 2
        found.append((np.unique(some, axis=0), side, 1))
        found.append((cells[~wide], side, 0))

    return found


def light_faces(grid, cells, side, size):
    normal = FACES[side]
    middle = cells + size / 2 + normal * (size / 2 + 0.05)
    sky = np.zeros(len(cells))
    total = 0
    for n in range(72):
        up = 1 - 2 * (n + 0.5) / 72
        ring = math.sqrt(1 - up * up)
        way = np.array((math.cos(n * 2.399963) * ring, up, math.sin(n * 2.399963) * ring))
        weight = way @ normal
        # Light comes from the sky, and a little comes back from the ground.
        if weight > 0.05:
            weight *= 1 if way[1] > -0.1 else 0.55
            sky += weight * march(grid, middle, way, (0.6, 1.6, 2.8, 4.5, 7, 11, 17, 26))
            total += weight
    facing = max(0, normal @ SUN)
    sun = np.zeros(len(cells))
    if facing:
        for a, b in ((0.03, 0), (-0.03, 0.02), (0, -0.03)):
            sun += march(grid, middle, SUN + (a, 0, b), np.arange(0.6, 170, 0.9)) / 3

    return np.minimum(1, sky / total * 0.6 + sun * facing * 0.56)


VIEWS = [np.array((math.sin(a) * math.cos(b), math.sin(b), math.cos(a) * math.cos(b))) for a in np.arange(10) * math.pi / 5 for b in (0.25, 0.6, 1.05)]


def visible(grid, cells, side, size):
    """False for the inside of the buildings: no camera of the page can look there."""
    middle = cells + size / 2 + FACES[side] * (size / 2 + 0.05)
    seen = np.zeros(len(cells), bool)
    for view in VIEWS:
        if FACES[side] @ view > 0:
            left = np.nonzero(~seen)[0]
            seen[left] = march(grid, middle[left], view, np.arange(0.5, 110, 0.8))

    return seen


def glow_of(shine):
    """How much lamp light is in the air, on a grid of one meter."""
    glow = np.zeros([size // 5 + 1 for size in shine.shape])
    np.add.at(glow, tuple((np.argwhere(shine) // 5).T), 1)
    glow = np.minimum(glow, 10)
    reach = np.arange(-9, 10)
    wave = np.exp(-(reach / 2.2) ** 2) + 0.14 * np.exp(-(reach / 5) ** 2)
    for axis in range(3):
        glow = np.apply_along_axis(lambda line: np.convolve(line, wave, "same"), axis, glow)

    return glow


def lamp_at(glow, cells, side):
    at = np.clip((cells + FACES[side] * 4) // 5, 0, np.array(glow.shape) - 1)

    # Many lamps together do not burn the color.
    return 0.8 * (1 - np.exp(-glow[tuple(at.T)] / 20))
