"""The buildings, and the large things that tell what each place is."""

import math

import numpy as np

from blocks import INK, box, cell, column, cuboid, noise, put, rng
from models import dyed, place, striped
from plan import CANNONS, FLOOR, SKY, YEARS
from terrain import ground_at, shore


FONT = {
    "M": "10001 11011 10101 10101 10001 10001 10001", "A": "01110 10001 10001 11111 10001 10001 10001", "R": "11110 10001 10001 11110 10100 10010 10001",
    "C": "01111 10000 10000 10000 10000 10000 01111", "O": "01110 10001 10001 10001 10001 10001 01110", "2": "11110 00001 00001 01110 10000 10000 11111",
    "0": "01110 10001 10001 10001 10001 10001 01110", "3": "11110 00001 00001 01110 00001 00001 11110", "5": "11111 10000 11110 00001 00001 00001 11110",
    "6": "01110 10000 10000 11110 10001 10001 01110", "@": "01110 10001 10111 10101 10111 10000 01111",
}


def word(text, x, z, size, colors, glow=False, y=None):
    """Standing letters. x is the middle in meters, size is the cells of one dot."""
    left = cell(x) - (len(text) * 6 - 1) * size // 2
    base = ground_at(x, z) if y is None else y
    for n, letter in enumerate(text):
        for row, line in enumerate(FONT[letter].split()):
            for i, dot in enumerate(line):
                if dot == "1":
                    a, b = left + (n * 6 + i) * size, base + (6 - row) * size
                    box(a, b, cell(z), size, size, size + 1, colors[n % len(colors)], glow)
                    box(a, b, cell(z) - 1, size, size, 1, "chassis")
    # Small lights on the ground, for the night.
    for a in range(left + size, left + (len(text) * 6 - 1) * size, size * 4):
        box(a, ground_at(a / 5, z + 1.6), cell(z) + 8, 2, 1, 1, "lamp", True)


def put_models():
    """The Blender models, each on its island."""
    place("studio", 115, 13, 285)
    place("workshop", SKY[0], SKY[2], SKY[1] - 4, change=dyed("chassis", "white"))
    place("archive", 318, 16, 68, change=dyed("indigo", "lilac"))
    place("pavilion", 110, 11, 383, change=dyed("berry", "blush"))
    place("lighthouse", 324, 17, 395, change=striped)
    place("harbor", 257, 12, 325)
    place("garage", 524, 8, 356, change=dyed("chassis", "steel"))
    place("lab", 82, 16, 175, keep=lambda cells: (cells[:, 1] >= 0) & (cells[:, 2] < 45), change=dyed("chassis", "white"))
    for name, x, z, turns in (("sign", 226, 340, 0), ("atlas", 219, 336, 0), ("cargo", 246, 340, 0), ("cargo", 254, 345, 1)):
        place(name, x, ground_at(x, z), z, turns)


def put_words():
    """The name at the harbor, and the years of the timeline."""
    word("MARCO", 216, 319, 4, ("coral", "yellow", "lagoon", "purple", "pink"))
    for text, x, z, color in YEARS:
        word(text, x, z, 3, (color,))


def put_stands():
    """Five stands for five projects, linked to the workshop by lines of light."""
    for n, color in enumerate(("cyan", "yellow", "pink", "purple", "mango")):
        x, z = SKY[0] + (n - 2) * 9, SKY[1] + 16 - abs(n - 2) * 1.5
        a, b, base = cell(x), cell(z), ground_at(x, z)
        box(a - 7, base, b - 7, 14, 2, 14, "chassis")
        box(a - 6, base + 2, b - 6, 12, 1, 12, "white")
        box(a - 4, base + 3, b - 4, 8, 3, 8, "chassis")
        for size, up in ((8, 9), (6, 17), (4, 23)):
            box(a - size // 2, base + up, b - size // 2, size, size, size, color, True)
        for k in range(cell(SKY[1] + 8.4), b - 7):
            box(a, ground_at(x, k / 5), k, 1, 1, 1, "cyan", True, True)


def put_books():
    """Books as tall as a house."""
    for x, z, pile in ((298, 80, ("coral", "yellow", "blue", "purple")), (339, 76, ("lagoon", "pink", "mango")), (302, 58, ("purple", "coral", "lagoon", "yellow", "pink"))):
        y = ground_at(x, z)
        for color in pile:
            a, b = cell(x) + int(rng.integers(-3, 4)) - 13, cell(z) + int(rng.integers(-2, 3)) - 9
            box(a, y, b, 26, 1, 18, color)
            box(a + 1, y + 1, b + 1, 24, 5, 16, "white")
            box(a, y + 1, b, 2, 5, 18, color)
            box(a, y + 6, b, 26, 1, 18, color)
            y += 7


def put_dance_floor():
    """The floor of the dance game, and two loudspeakers. The page draws the tiles of light."""
    wide, deep = cell(FLOOR["wide"] * FLOOR["tile"]), cell(FLOOR["deep"] * FLOOR["tile"])
    box(cell(FLOOR["x"]) - wide // 2 - 2, FLOOR["y"] - 1, cell(FLOOR["z"]) - deep // 2 - 2, wide + 4, 1, deep + 4, "chassis")
    for x in (98, 122):
        a, b, base = cell(x), cell(394), ground_at(x, 394)
        box(a - 5, base, b - 4, 10, 24, 8, "chassis")
        for up in (3, 13):
            for u in range(-4, 4):
                for v in range(8):
                    if 6 < (u + 0.5) ** 2 + (v - 3.5) ** 2 < 14:
                        box(a + u, base + up + v, b + 4, 1, 1, 1, ("pink", "cyan")[up // 10], True)


def put_chargers():
    """Solar roofs that charge the cars."""
    for x, z in ((500, 358), (550, 354)):
        a, b, base = cell(x), cell(z), ground_at(x, z)
        for u in (-12, 10):
            box(a + u, base, b, 2, 17, 2, "white")
        for u in range(-16, 16):
            for v in range(-10, 12):
                box(a + u, base + 17 + (10 - v) // 5, b + v, 1, 1, 1, "white" if u % 8 == 0 or v % 7 == 0 else "blue")
        box(a - 2, base, b - 6, 4, 9, 3, "white")
        box(a - 1, base + 5, b - 3, 2, 2, 1, "red", True)
        # As large as the car that the visitor drives.
        place("sedan", x, base, z + 2.4, size=0.8, change=dyed("chassis", "white") if x == 500 else None)


def put_cannons():
    """A round base, two wheels, and a barrel that points at the place where the walker lands."""
    for cannon in CANNONS:
        (x, z), (to_x, to_z) = cannon["at"], cannon["to"]
        base = ground_at(x, z)
        a, b = cell(x), cell(z)
        far = math.hypot(to_x - x, to_z - z)
        side = np.array(((to_x - x) / far, (to_z - z) / far))
        cells = cuboid(61, 34, 61) - (30, 0, 30)
        flat = cells[:, 0] * side[0] + cells[:, 2] * side[1]
        across = cells[:, 2] * side[0] - cells[:, 0] * side[1]
        # The barrel goes up at 45 degrees from a point behind the base.
        long = ((flat + 8) + (cells[:, 1] - 5)) / math.sqrt(2)
        out = np.hypot(((flat + 8) - (cells[:, 1] - 5)) / math.sqrt(2), across)
        barrel = (long > -3) & (long < 32) & (out < 7) & ((out > 4.6) | (long < 12))
        ring = barrel & ((long % 14 < 2.5) | (long > 29))
        wheel = (np.abs(np.abs(across) - 9) < 1.6) & (np.hypot(flat, cells[:, 1] - 7) < 7.5)
        spoke = wheel & (np.hypot(flat, cells[:, 1] - 7) < 5) & (np.abs(flat) > 0.8) & (np.abs(cells[:, 1] - 7) > 0.8)
        stand = (cells[:, 1] < 1) & (np.hypot(flat, across) < 17)
        put(cells[ring] + (a, base, b), INK["yellow"])
        put(cells[barrel] + (a, base, b), INK["chassis"])
        put(cells[wheel & ~spoke] + (a, base, b), INK["coral"])
        put(cells[stand] + (a, base, b), INK["white"])


def put_letter():
    """A letter for the visitor, by the lighthouse."""
    a, b, base = cell(312), cell(402), ground_at(312, 402)
    box(a - 12, base + 3, b - 2, 24, 16, 3, "white")
    for u in range(12):
        for side in (-1 - u, u):
            box(a + side, base + 9 + u * 9 // 12, b + 1, 1, 2, 1, "coral")
    box(a - 2, base + 7, b + 1, 4, 4, 2, "red")
    box(a - 8, base, b - 1, 2, 3, 2, "chassis")
    box(a + 6, base, b - 1, 2, 3, 2, "chassis")


def put_garden():
    """Rows of flowers at the house."""
    for row, color in enumerate(("pink", "yellow", "white", "coral", "purple")):
        for n in range(34):
            x, z = 94 + n * 0.32, 286 + row * 1.5
            if noise(n, row, 9) > 0.25 and shore[column(x), column(z)] > 4.4:
                base = ground_at(x, z)
                box(cell(x), base, cell(z), 1, 2, 1, "fern", soft=True)
                box(cell(x), base + 2, cell(z), 2, 1, 2, color, soft=True)


def put_buildings():
    for build in (put_models, put_words, put_stands, put_books, put_dance_floor, put_chargers, put_cannons, put_letter, put_garden):
        build()
