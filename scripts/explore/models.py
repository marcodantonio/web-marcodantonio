"""The Blender models, already cut into blocks by `voxelize.py`."""

from functools import cache
from pathlib import Path

import numpy as np

from blocks import INK, cell, put


def lively(colors):
    """The models have natural colors. The site has bright ones."""
    now = colors.astype(float) / 255
    gray = now @ (0.3, 0.55, 0.15)
    now = gray[:, None] + (now - gray[:, None]) * 1.45

    return (np.clip(now, 0, 1) ** 0.82 * 255).astype(np.uint8)


@cache
def model(name):
    """Cells, colors, what glows, and the part of each cell."""
    data = np.load(Path(__file__).parent / "models" / f"{name}.npz")

    return data["cells"].astype(int), lively(data["colors"]), data["glow"], data["parts"]


def place(name, x, y, z, turns=0, soft=False, keep=None, change=None, size=1.0):
    """Puts a model at a point in meters. y is in cells. Each turn is a quarter. A `size` below 1 makes it smaller."""
    cells, colors, glow, _ = model(name)
    if keep is not None:
        chosen = keep(cells)
        cells, colors, glow = cells[chosen], colors[chosen], glow[chosen]
    if change:
        colors = change(colors, cells)
    if size < 1:
        cells, first = np.unique(np.floor(cells * size).astype(int), axis=0, return_index=True)
        colors, glow = colors[first], glow[first]
    a, b, c = cells.T
    for _ in range(turns % 4):
        a, c = c, -a - 1
    put(np.stack([a, b, c], 1) + (cell(x), y, cell(z)), colors, glow, soft)


def dyed(dark, light):
    """Paints the wood of a model again, from a dark to a light color."""
    def change(colors, cells):
        part = colors.astype(float) / 255
        most, least = part.max(1), part.min(1)
        wood = (part[:, 0] >= part[:, 1]) & (part[:, 1] > part[:, 2]) & (part[:, 1] - part[:, 2] > 0.32 * (most - least)) & (most - least > 0.2 * most)
        shade = np.clip((part @ (0.3, 0.55, 0.15) - 0.22) / 0.42, 0, 1)[:, None] ** 0.6

        return np.where(wood[:, None], INK[dark] * (1 - shade) + INK[light] * shade, colors).astype(np.uint8)

    return change


def striped(colors, cells):
    """The tower of the lighthouse: red and white rings."""
    tower = (np.hypot(cells[:, 0] - 1, cells[:, 2]) < 14) & (cells[:, 1] > 8) & (cells[:, 1] < 72)
    gray = np.ptp(colors.astype(int), axis=1) < 95
    ring = np.where((cells[:, 1] // 11 % 2 == 0)[:, None], INK["red"], INK["white"])
    bright = (colors.max(1) / 255)[:, None] * 0.35 + 0.68

    return np.where((tower & gray)[:, None], np.clip(ring * bright, 0, 255), colors).astype(np.uint8)
