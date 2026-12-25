"""The plan of the map: where everything is, and how the islands look. Lengths are meters, heights are cells.

This is the only place with positions. `for_page` puts the ones that the page needs into the map file.
"""

import math

WIDE, DEEP = 624, 440  # multiples of eight

# Each island has its own shape and colors: middle, radius and height of the plain, in meters.
LANDS = {
    "volcano": (235, 200, 56, 44, 2.8), "harbor": (235, 330, 42, 26, 2.4), "home": (115, 292, 39, 30, 2.6), "circuit": (82, 178, 42, 36, 3.2),
    "steps": (398, 172, 42, 48, 3.0), "books": (318, 72, 40, 30, 3.2), "race": (500, 322, 100, 82, 1.6), "stage": (110, 392, 39, 32, 2.2),
    "beacon": (322, 398, 32, 25, 3.4), "battery": (158, 135, 22, 17, 2.6),
    # Small rocks with a palm, far from the roads.
    "r1": (183, 372, 7, 5, 1.6), "r2": (283, 292, 8, 6, 2.0), "r3": (150, 232, 7, 6, 1.8), "r4": (330, 140, 6, 5, 1.6), "r5": (246, 118, 9, 6, 2.4), "r6": (472, 212, 7, 6, 1.8),
    "r7": (30, 250, 8, 6, 2.0), "r8": (308, 246, 6, 5, 1.4), "r9": (430, 70, 11, 8, 2.6), "r10": (42, 92, 9, 7, 2.2), "r11": (222, 412, 7, 5, 1.6),
}
ROCKS = [name for name in LANDS if name[1:].isdigit()]
# Two or three colors of the grass, its edge, and the layers of the rock.
GREEN = (("grass", "lime", "fern"), "fern", ("rock", "cliff", "stone", "slate"))
BIOMES = {
    "volcano": (("jungle", "fern", "grass"), "fern", ("basalt", "slate", "basalt", "cliff")),
    "circuit": (("lime", "mint", "lime"), "grass", ("white", "steel", "chassis", "steel")),
    "steps": (("blush", "rose", "blush"), "rose", ("clay", "coral", "peach", "clay")),
    "books": (("lilac", "violet", "lilac"), "violet", ("indigo", "slate", "lilac", "indigo")),
    "race": (("dune", "sand", "dune"), "clay", ("clay", "dune", "clay", "peach")),
    "stage": (("teal", "mint", "teal"), "lagoon", ("violet", "indigo", "purple", "indigo")),
    "beacon": (("mango", "peach", "mango"), "coral", ("basalt", "slate", "basalt", "slate")),
    "battery": (("mint", "lime", "mint"), "grass", ("slate", "steel", "chassis", "slate")),
}
CRATER = (235, 190)
# Hills of each island: middle, radius and height in meters. Roads and buildings push them away.
MOUNDS = {
    "harbor": ((219, 311, 12, 7), (251, 313, 12, 9), (268, 326, 7, 4)), "home": ((101, 272, 13, 9), (128, 274, 14, 12), (142, 290, 8, 6)),
    "circuit": ((62, 154, 15, 10), (92, 153, 14, 13), (50, 184, 10, 7)), "books": ((318, 49, 17, 11), (346, 64, 11, 8), (290, 70, 9, 6)),
    "steps": ((370, 160, 10, 7), (412, 134, 13, 9)), "race": ((436, 321, 17, 12), (501, 286, 20, 14), (471, 324, 11, 8), (452, 262, 14, 10), (559, 268, 13, 9), (530, 338, 8, 5)),
    "stage": ((85, 374, 13, 9), (110, 367, 13, 10), (134, 378, 9, 7)), "beacon": ((339, 387, 10, 8), (322, 382, 9, 6)), "battery": ((150, 127, 8, 5), (166, 128, 7, 4)),
    "sky": ((139, 41, 13, 10), (193, 41, 12, 8), (165, 34, 14, 7), (131, 64, 8, 4), (201, 63, 8, 6)),
}
# Things that need flat ground: middle and radius in meters.
CALM = (
    (216, 319, 13), (223, 346, 4), (246, 324, 4), (208, 334, 4), (226, 340, 3), (219, 336, 3), (246, 340, 3), (254, 345, 3), (60, 182, 3), (64, 164, 3), (104, 170, 3), (98, 160, 3),
    (333, 97, 3), (336, 406, 4), (93, 404, 2), (127, 404, 2), (127, 385, 2), (93, 385, 2), (298, 80, 5), (339, 76, 5), (302, 58, 5), (312, 402, 4), (100, 289, 7), (500, 358, 6), (550, 354, 6),
    (480, 367, 15), (324, 395, 7), (542, 367, 8),
)
SKY = (165, 62, 176)  # the flying island of the projects: x, z and floor
SKY_SIZE = (42, 34)
WHIRL = (165, 62, 30, 24)  # the funnel in the sea below it: middle, radius and depth. The page draws it, and no land stands there
ISLETS = ((110, 38, 196, 7), (221, 44, 160, 8), (217, 90, 204, 6), (116, 94, 156, 6), (178, 12, 210, 6))  # x, z, floor and radius
TERRACES = (187, 170, 153)  # where each step of the career starts
YEARS = (("2023", 387.5, 181, "yellow"), ("2025", 408.5, 164, "purple"), ("2026", 388, 147, "blue"))  # one on each terrace
STEPS_ROAD = 398

# Where the walker arrives, the point that the camera looks at, and the distance of the camera.
PLACES = {
    "welcome": ((235, 366), (235, 4, 354), 40), "about": ((115, 305), (115, 5, 288), 50), "projects": ((165, 84), (165, 41, 66), 66),
    "path": ((398, 206), (398, 9, 176), 78), "education": ((318, 88), (318, 8, 70), 60), "skills": ((82, 202), (82, 9, 178), 66),
    "tesla": ((522, 369), (524, 3, 356), 70), "dance": ((110, 411), (110, 4, 396), 58), "contact": ((317, 409), (320, 10, 397), 60),
}
# Roads. Each corner is at least four meters from the sea, so a bridge is one straight line and roads never cross in the water.
ROADS = [
    ([(235, 357), (235, 234)], "wood"),
    ([(235, 330), (207, 328), (142, 302), (115, 305)], "wood"),
    ([(115, 305), (93, 300), (90, 284), (84, 204), (82, 202)], "light"),
    ([(82, 202), (106, 194), (112, 183), (149, 141), (158, 141)], "light"),
    ([(158, 141), (168, 140), (197, 180), (198, 206), (213, 227), (235, 234)], "wood"),
    ([(235, 234), (264, 227), (280, 209), (371, 193), (384, 204), (398, 206)], "wood"),
    ([(398, 206), (398, 142), (391, 143), (340, 87), (318, 88)], "wood"),
    ([(235, 330), (262, 337), (305, 387), (307, 408), (317, 409)], "wood"),
    ([(115, 305), (120, 312), (131, 373), (137, 392), (130, 409), (110, 411)], "light"),
]
PIER = (235, 348, 374)  # x, first and last z
# Floors of the buildings: middle and size in meters, height in cells.
YARDS = [
    (115, 285, 17, 12, 13), (82, 176, 28, 20, 16), (318, 68, 21, 16, 16), (524, 357, 21, 15, 8), (110, 393, 32, 36, 11), (320, 396, 16, 11, 17), (257, 326, 10, 8, 12), (158, 135, 12, 10, 13),
]
FLOOR = {"x": 110, "z": 402, "y": 12, "tile": 2, "wide": 8, "deep": 6}  # the dance floor. y is the height to walk on

# The race track: points that a round line joins, from the middle of the island. LANE is the half width of the road.
CORNERS = [(LANDS["race"][0] + x, LANDS["race"][1] + z) for x, z in (
    (45, 60), (2, 60), (-40, 60), (-62, 46), (-80, 22), (-84, -4), (-70, -26), (-50, -24), (-44, -4), (-52, 14), (-36, 30), (-14, 24), (-10, 2), (-22, -22),
    (-34, -46), (-20, -64), (8, -68), (34, -58), (38, -38), (22, -22), (18, -2), (34, 10), (54, -2), (60, -24), (73, -30), (80, -6), (77, 20), (66, 43),
)]
PIECES = 16  # points of the line from one corner to the next
LANE = 5
# Places on the track are corner numbers: 2.5 is in the middle between corner 2 and corner 3.
START = 0.8
PADS = (4.6, 13.6, 25.4)  # they push the car
HILLS = ((13.4, 2.4, 15), (16.4, 1.8, 20), (22.4, 1.9, 13))  # middle, half length, and height in cells
ROCK_GATES = (5.2, 25.5)  # an arch of rock over the road
TIRES = (3, 6, 7, 9.6, 11, 15, 18, 20.6, 23.6, 24.6, 27)  # walls of tires on the outer side

MOORING = (242, 363, 0)  # where the boat waits: x, z and direction
PARKING = (542, 367, 0)  # where the car waits
# The cannons: where each one stands, and where it sends the walker.
CANNONS = [{"at": (158, 132), "to": (165, 86)}, {"at": (188, 78), "to": (158, 141)}]
# Rocks with a gate in the open sea: x, z, direction of the way through, and its half width in meters.
SEA_GATES = ((366, 332, math.pi / 2, 9), (168, 352, 0.6, 7), (182, 258, 1.1, 7), (356, 262, 0.3, 8))
BUOYS = [(264, 372), (306, 356), (327, 348), (348, 340)]  # pairs that show the way to the race island
LANTERN = (324, 21.7, 395)

# Ways of the things that live here.
LIFE = {
    "boats": [(176, 342, 12, 18), (330, 336, 14, 28), (294, 140, 18, 24), (45, 330, 14, 40)],  # middle and size
    "drones": [(82, 19, 175), (165, 49, 66), (318, 21, 78), (235, 36, 215)],
    "clouds": [30, 120, 8, 250, 90, 180, 330],  # z of each way
    "balloons": [(330, 34, 230), (30, 30, 210), (450, 38, 120), (560, 44, 236)],
    "gulls": [(330, 392, 20), (235, 345, 24), (110, 285, 24)],
    "whales": [(180, 395), (300, 330), (50, 230), (300, 180), (400, 408), (560, 215)],
}


def track_line(steps=PIECES):
    """The middle of the race track, as a closed line of many short pieces."""
    line = []
    for n in range(len(CORNERS)):
        a, b, c, d = (CORNERS[(n + k) % len(CORNERS)] for k in (-1, 0, 1, 2))
        for step in range(steps):
            t = step / steps
            line.append(tuple(0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3) for k in (0, 1)))

    return line


def for_page(coins):
    """What `src/features/explore/lib/world.ts` reads as `Plan`."""
    track = [(round(x, 2), round(z, 2)) for x, z in track_line()]

    return {
        "places": {name: {"stand": stand, "look": look, "far": far} for name, (stand, look, far) in PLACES.items()},
        "track": {"line": track, "lane": LANE, "start": round(START * PIECES), "pads": [round(pad * PIECES) for pad in PADS]},
        "race": LANDS["race"][:4], "floor": FLOOR, "mooring": MOORING, "parking": PARKING, "cannons": CANNONS,
        "crater": CRATER, "sky": (*SKY[:2], SKY[2] / 5, *SKY_SIZE), "whirl": WHIRL, "lantern": LANTERN, "life": LIFE, "coins": coins,
    }
