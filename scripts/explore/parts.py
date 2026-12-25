"""The things that move. The middle of each one is at MIDDLE, and the page puts it on the map."""

import math

import numpy as np

from blocks import INK, UNDER, cuboid, noise
from light import faces_of, light_faces
from models import model
from rows import AIR, GLOW, rows_of

MIDDLE = 128
FRONT, BACK = 1, 4  # sides
# The order is the one of `PARTS` in src/features/explore/lib/world.ts.
PARTS = ("body", "arm_l", "arm_r", "leg_l", "leg_r", "boat", "dancers", "gull", "drone", "cloud", "beam", "car", "balloon", "whale", "board", "coin", "rock", "gangway")


def part(name, cells, colors, glow=False):
    """The rows of one thing."""
    grid = np.zeros((256, 256, 256), bool)
    tint = np.zeros((*grid.shape, 3), np.uint8)
    lit = np.zeros(grid.shape, bool)
    at = tuple((cells + (MIDDLE, UNDER, MIDDLE)).T)
    grid[at] = True
    tint[at] = colors
    lit[at] = glow
    rows = []
    for spots, side, _ in faces_of(grid, np.zeros(grid.shape, np.uint8), range(5)):
        if len(spots):
            here = tuple(spots.T)
            # The sun does not reach the back, so the back takes the light of the front, seen in a mirror.
            light = light_faces(grid[:, :, ::-1], spots * (1, 1, -1) + (0, 0, 255), FRONT, 1) if side == BACK else light_faces(grid, spots, side, 1)
            rows.append(rows_of(AIR + PARTS.index(name), spots, side, tint[here], light, np.full(len(spots), 0.4), np.where(lit[here], GLOW, 0)))

    return np.concatenate(rows)


def draw(name, boxes):
    """A thing made of boxes: corner, size, color and glow of each one."""
    cells = [cuboid(w, h, d) + (x, y, z) for x, y, z, w, h, d, _, _ in boxes]
    colors = [np.broadcast_to(INK[color], some.shape) for some, (*_, color, _) in zip(cells, boxes)]
    glow = [np.full(len(some), light) for some, (*_, light) in zip(cells, boxes)]

    return part(name, *(np.concatenate(items) for items in (cells, colors, glow)))


def shell(inside, tint, span):
    """The blocks of a round thing."""
    points = np.array([(x, y, z) for x in range(-span, span + 1) for y in range(0, span * 2 + 8) for z in range(-span, span + 1) if inside(x, y, z)])
    colors = np.array([INK[tint(*point)] for point in points])

    return points, colors


def walker():
    cells, colors, _, owners = model("walker")

    return [part(name, cells[owners == n], colors[owners == n]) for n, name in enumerate(PARTS[:5])]


def drone():
    return draw("drone", [(-3, 2, -3, 6, 3, 6, "white", False), (-2, 5, -2, 4, 1, 4, "chassis", False), (-2, 2, 3, 4, 2, 1, "cyan", True)]
                + [(x, 4, z, 2, 1, 2, "chassis", False) for x in (-6, 4) for z in (-6, 4)] + [(x, 5, z, 5, 1, 1, "yellow", False) for x in (-8, 3) for z in (-5, 5)])


def cloud():
    puffs = [(x, y, z) for x in range(-20, 21) for y in range(0, 10) for z in range(-10, 11)
             if any((x - a) ** 2 + (y * 1.3) ** 2 + (z - c) ** 2 <= r * r for a, c, r in ((-11, 0, 7), (0, 1, 10), (11, 2, 7), (4, -5, 7)))]

    return part("cloud", np.array(puffs), INK["white"])


def beam():
    """The light of the lighthouse gets wider with the distance."""
    return draw("beam", [(i, 6 - wide // 2, -wide // 2, 2, wide, wide, "lamp", True) for i in range(8, 100, 5) for wide in [2 + i // 14]])


def board():
    """A hoverboard: it goes to the front, with a high nose and tail, lights at the sides and two engines below."""
    deck = [(-4, 1, -9, 8, 1, 18, "white", False), (-3, 1, 9, 6, 1, 2, "coral", False), (-2, 2, 11, 4, 1, 1, "coral", False), (-3, 1, -11, 6, 1, 2, "coral", False), (-2, 2, -12, 4, 1, 1, "coral", False)]
    grip = [(-3, 2, -8, 6, 1, 16, "chassis", False), (-3, 2, -1, 6, 1, 2, "yellow", False)]
    lights = [(side, 1, -7, 1, 1, 14, "cyan", True) for side in (-5, 4)]
    engines = [(-3, -1, z, 6, 2, 4, "chassis", False) for z in (-8, 4)] + [(-2, -2, z, 4, 1, 4, "cyan", True) for z in (-8, 4)]

    return draw("board", deck + grip + lights + engines)


def gangway():
    """Half a meter of the way from the boat to the land. The page puts many of them in a line. Its blocks are the small ones of the walker."""
    boards = [(-9, -1, 0, 18, 1, 3, "wood", False), (-9, -1, 3, 18, 1, 2, "clay", False), (-8, -2, 0, 2, 1, 5, "bark", False), (6, -2, 0, 2, 1, 5, "bark", False)]
    rails = [(side, 0, 2, 1, 9, 1, "bark", False) for side in (-9, 8)] + [(side, 9, 0, 1, 1, 5, "rope", False) for side in (-9, 8)]

    return draw("gangway", boards + rails)


def rock():
    """A piece that broke off, with some grass on it. It is wide at the top."""
    def inside(x, y, z):
        return y < 14 and np.hypot(x, z) < 8 * ((y + 1) / 14) ** 0.7 * (0.75 + 0.4 * noise(x // 3, y // 3, z // 3))

    return part("rock", *shell(inside, lambda x, y, z: "teal" if y > 11 else "lagoon" if y > 10 else ("indigo", "slate", "violet")[y // 3 % 3], 9))


def coin():
    return draw("coin", [(-2, 0, -2, 4, 4, 4, "yellow", True), (-1, -1, -1, 2, 6, 2, "lamp", True)])


def balloon():
    def inside(x, y, z):
        if y < 8:
            basket = max(abs(x), abs(z)) < 4 and y < 5

            return basket or (abs(x), abs(z)) == (3, 3)
        if y < 24:
            return x * x + z * z < (13 * ((y - 8) / 16) ** 0.6) ** 2

        return x * x + z * z + (y - 24) ** 2 < 170

    def tint(x, y, z):
        return ("coral", "white", "yellow", "white")[int((math.atan2(z, x) / math.pi + 1) * 6) % 4] if y >= 8 else "plank"

    return part("balloon", *shell(inside, tint, 14))


def whale():
    def inside(x, y, z):
        body = (x / 6) ** 2 + ((y - 6) / 6) ** 2 + ((z + 4) / 15) ** 2 < 1
        tail = abs(y - 7 - (z - 10) / 3) < 1.5 and 9 <= z < 19 and abs(x) < 3
        fin = abs(y - 10) < 1.2 and 17 <= z < 21 and abs(x) < 9 - abs(z - 19)

        return body or tail or fin

    return part("whale", *shell(inside, lambda x, y, z: "white" if y < 4 else "blue" if y < 8 else "deep", 21))


def moving_rows():
    from_models = [part(name, *model(source)[:3]) for name, source in (("boat", "boat"), ("dancers", "dancers"), ("gull", "gull"), ("car", "sedan"))]

    return [*walker(), *from_models, drone(), cloud(), beam(), board(), coin(), balloon(), whale(), rock(), gangway()]
