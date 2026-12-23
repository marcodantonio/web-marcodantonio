"""The shape and the colors of the ground, column by column, and the flying islands."""

import numpy as np

from blocks import CELL, COLUMN, INK, SHAPE, UNDER, cell, column, cuboid, flow, noise, put, put_large
from plan import BIOMES, CALM, CORNERS, CRATER, GREEN, HILLS, ISLETS, LANDS, LANE, MOUNDS, PADS, PIECES, ROADS, SKY, SKY_SIZE, START, STEPS_ROAD, TERRACES, YARDS, track_line

NAMES = list(LANDS)
# Numbers of the colors, to compute with them.
SHADES = np.array(list(INK.values())).astype(float)
INDEX = {name: n for n, name in enumerate(INK)}
# The column numbers, and the middle of each column in meters.
gx, gz = np.meshgrid(np.arange(SHAPE[0] // 2), np.arange(SHAPE[2] // 2), indexing="ij")
mx, mz = gx * COLUMN + 0.2, gz * COLUMN + 0.2


def wander(x, z, scale=1.0):
    """Soft hills between -1 and 1."""
    return (np.sin(x * 0.31 * scale + np.sin(z * 0.17 * scale) * 2) * np.cos(z * 0.27 * scale) + np.sin(x * 0.13 * scale + z * 0.21 * scale)) / 2


def shore_of(land, x=mx, z=mz):
    """Meters between each point and the shore. Negative is the sea."""
    cx, cz, rx, rz, _ = LANDS[land]
    dx, dz = (x - cx) / rx, (z - cz) / rz
    angle, seed = np.arctan2(dz, dx), cx * 0.37 + cz
    edge = 1 + 0.07 * np.sin(angle * 3 + seed) + 0.05 * np.sin(angle * 5 + seed * 2.1) + 0.03 * np.sin(angle * 9 + seed) + 0.012 * np.sin(angle * 23 + seed)

    return (edge - np.hypot(dx, dz)) * min(rx, rz)


def near_line(points):
    """Meters from each column to a line, and the column of the nearest point on it."""
    best, at = np.full(mx.shape, 99.0), np.zeros((2, *mx.shape), int)
    for (ax, az), (bx, bz) in zip(points, points[1:]):
        t = np.clip(((mx - ax) * (bx - ax) + (mz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
        x, z = ax + (bx - ax) * t, az + (bz - az) * t
        far = np.hypot(x - mx, z - mz)
        at = np.where(far < best, (np.stack([x, z]) / COLUMN).astype(int), at)
        best = np.minimum(best, far)

    return best, at


def along_track():
    """Meters from each column to the middle of the race track, and the nearest point of the track (a number of the line)."""
    line = np.array(track_line())
    lane, lap = np.full(mx.shape, 99.0), np.zeros(mx.shape)
    x, z, wide, deep, _ = LANDS["race"]
    near = np.nonzero((np.abs(mx - x) < wide) & (np.abs(mz - z) < deep))
    px, pz = mx[near], mz[near]
    best, at = lane[near], lap[near]
    for n, ((ax, az), (bx, bz)) in enumerate(zip(line, np.roll(line, -1, 0))):
        t = np.clip(((px - ax) * (bx - ax) + (pz - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1)
        far = np.hypot(ax + (bx - ax) * t - px, az + (bz - az) * t - pz)
        at = np.where(far < best, n + t, at)
        best = np.minimum(best, far)
    lane[near], lap[near] = best, at

    return lane, lap


# What each column is. All of them are grids of the whole map.
ways = [near_line(points) for points, _ in ROADS]
road = np.min([far for far, _ in ways], axis=0) + wander(mx, mz, 2) * 0.35  # meters to a road
middle = tuple(np.take_along_axis(np.stack([at for _, at in ways]), np.argmin([far for far, _ in ways], axis=0)[None, None], 0)[0])  # the nearest column of a road
shores = np.stack([shore_of(name) for name in NAMES])
shore = shores.max(0)  # meters to the sea
land = shore > 0
lands = {name: shores.argmax(0) == n for n, name in enumerate(NAMES)}
heat = np.hypot(mx - CRATER[0], mz - CRATER[1])  # meters to the crater
stream = (np.abs(mx - 420 + np.sin(mz * 0.3)) < 1.7) & (mz > 138) & (shore_of("steps") > 0)  # water that falls
lane, lap = along_track()  # meters to the middle of the track, and the point of its line
racing = lane < LANE
curb = np.abs(lane - LANE - 0.3) < 0.35


def road_heights():
    """The height of the race track beside each column, in cells. It has some hills."""
    corners = len(CORNERS)
    high = np.full(mx.shape, 8.0)
    for middle, half, top in HILLS:
        far = np.abs((lap / PIECES - middle + corners / 2) % corners - corners / 2)
        high += np.where(far < half, top * 0.5 * (1 + np.cos(np.pi * np.minimum(far / half, 1))), 0)

    return high


def flow_of_lava():
    """The crater, and three ways down."""
    angle = np.arctan2(mz - CRATER[1], mx - CRATER[0])
    lava = heat < 6
    for way in (0.95, 2.35, 1.62):
        aside = np.abs(np.arctan2(np.sin(angle - way - np.sin(heat * 0.5) * 0.07), np.cos(angle - way))) * heat
        lava |= (aside < 1.2 + (heat > 22) * 1.3) & (heat < 27)

    return lava


lava = flow_of_lava()


def mounds(name, x=mx, z=mz):
    """The hills of an island in meters. They have flat steps with steep walls, and leave space for roads and buildings."""
    up = np.zeros(mx.shape)
    for px, pz, radius, high in MOUNDS.get(name, ()):
        angle = np.arctan2(z - pz, x - px)
        far = np.hypot(x - px, z - pz) / (radius * (1 + 0.13 * np.sin(angle * 3 + px) + 0.07 * np.sin(angle * 7 + pz)))
        up = np.maximum(up, high * np.clip(1 - far ** 2, 0, 1) ** 0.8)
    if name != "sky":
        space = np.minimum(road - 2.6, lane - LANE - 5)
        for px, pz, wide, deep, _ in YARDS:
            space = np.minimum(space, np.maximum(np.abs(x - px) - wide / 2, np.abs(z - pz) - deep / 2) - 1)
        for px, pz, radius in CALM:
            space = np.minimum(space, np.hypot(x - px, z - pz) - radius)
        up = up * np.clip(space / 3.5, 0, 1)
    level = up / 1.8

    return 1.8 * (np.floor(level) + np.clip(level % 1 * 2.5, 0, 1))


def rise_of(name):
    """What stands on the plain of an island, in meters."""
    rise = mounds(name)
    if name == "steps":
        # Three terraces, one for each step of the career. Steep walls, and a ramp for the road.
        for edge in TERRACES:
            wall = np.where(np.abs(mx - STEPS_ROAD) < 3.4, 0.9, 5)
            rise = rise + 3 / (1 + np.exp(np.clip((mz - edge + wander(mx, mz, 1.6) * (wall > 1)) * wall, -40, 40)))
    if name == "volcano":
        angle = np.arctan2(mz - CRATER[1], mx - CRATER[0])
        ribs = 1 + 0.07 * np.sin(angle * 7) + 0.05 * np.sin(angle * 13 + 1)
        rise = np.where(heat < 6, 15.5, 27 * np.clip(1 - heat / (31 * ribs), 0, 1) ** 1.5)

    return rise


def relief():
    """The top of the ground in cells, and the floors of the buildings."""
    ground = np.full(mx.shape, -99)
    hills = wander(mx, mz)
    for n, name in enumerate(NAMES):
        inland = shores[n]
        beach = np.clip(inland / 4.5, 0, 1) * 0.9 + 0.25
        cliff = np.clip((inland - 4) / 1.8, 0, 1)
        high = beach + (LANDS[name][4] + rise_of(name) + hills * 0.6 * (1 if name not in ("race", "harbor") else 0.2) - 1.15) * cliff
        ground = np.where(lands[name] & land, np.round(high / CELL).astype(int), ground)
    flat = np.zeros(mx.shape, bool)
    for x, z, w, d, high in YARDS:
        out = np.maximum(np.abs(mx - x) - w / 2, np.abs(mz - z) - d / 2)
        blend = np.clip(1 - out / 3, 0, 1)
        ground = np.where((shore > 0.6) & (out < 3), np.round(ground + (high - ground) * blend).astype(int), ground)
        flat |= (out < 0.4) & land
    # A road is a smooth way, also on rough ground. From side to side it is level.
    even = np.maximum(ground, 2).astype(float)
    for axis in (0, 1) * 5:
        even = np.mean([np.roll(even, step, axis) for step in range(-4, 5)], axis=0)
    even = even[middle]
    ground = np.where((shore > 0.6) & ~flat, np.round(ground + (even - ground) * np.clip((4.4 - road) / 1.6, 0, 1)).astype(int), ground)
    # The race track, and soft banks at its sides.
    bank = np.clip(1 - (lane - LANE - 1.6) / 6, 0, 1)
    ground = np.where((bank > 0) & (shore > 0.5), np.round(ground + (road_heights() - ground) * bank * bank * (3 - 2 * bank)).astype(int), ground)
    ground = np.where(stream, ground - 2, ground)
    ground = np.where(lava & (heat > 6), ground - 1, ground)

    return ground, flat


ground, flat = relief()
steep = np.hypot(*np.gradient(ground.astype(float))) > 2.2
busy = flat | racing | lava | stream  # nothing grows here
speck, patch = noise(gx, gz), wander(mx, mz, 1.4) + 0.5 * wander(mx + 40, mz, 3.7)


def soils():
    """For each column: its grass, the edge below the grass, and the four layers of the rock."""
    grass = np.zeros(mx.shape, int)
    edges = np.zeros(mx.shape, int)
    rocks = np.zeros((*mx.shape, 4), int)
    for name, mine in lands.items():
        tops, edge, layers = BIOMES.get(name, GREEN)
        tint = [INDEX[top] for top in tops]
        grass[mine] = np.where(patch < -0.45, tint[2], np.where(patch + speck * 0.3 > 0.35, tint[1], tint[0]))[mine]
        edges[mine] = INDEX[edge]
        rocks[mine] = [INDEX[layer] for layer in layers]

    return grass, edges, rocks


grass, edges, rocks = soils()


bend = (wander(mx, mz, 2) * 3).astype(int)  # the layers of the rock are not straight


def covers():
    """The color of the top of each column. Later layers win."""
    cover = grass

    def lay(where, color):
        nonlocal cover
        cover = np.where(where, INDEX[color] if isinstance(color, str) else color, cover)

    def either(where, one, other):
        return np.where(where, INDEX[one], INDEX[other])

    lay(ground <= 8, either(speck > 0.75, "dune", "sand"))
    lay((ground <= 11) & (ground > 8) & (speck > 0.55), "sand")
    lay(ground <= 1, "wet")
    lay(steep & (ground > 9), np.take_along_axis(rocks, (ground[..., None] // 3 + bend[..., None]) % 4, 2)[..., 0])
    lay(lands["race"] & (ground > 12) & (speck > 0.4), either(speck > 0.8, "peach", "clay"))
    # Ash and embers near the crater
    lay(lands["volcano"] & (heat < 20 + speck * 6), np.where(speck > 0.86, INDEX["ember"], either(speck > 0.4, "basalt", "slate")))
    light_side = lands["circuit"] | lands["stage"]
    dry = land & ~lava & ~stream & (ground > 2)
    lay(dry & (road < 1.7), np.where(light_side, INDEX["white"], either(noise(gx // 2, gz // 2, 4) > 0.3, "path", "stone")))
    lay(dry & (np.abs(road - 1.9) < 0.22) & light_side, "chassis")
    tiled = (gx // 5 + gz // 5) % 2 == 0
    lay(flat, either(tiled, "path", "stone"))
    lay(flat & lands["circuit"], either(tiled, "white", "steel"))
    lay(flat & lands["stage"], either(tiled, "indigo", "violet"))
    lay(racing, "asphalt")
    lay(racing & (lane < 0.25) & (lap // 1.5 % 2 == 0), "white")
    lay(curb, either(lap // 0.8 % 2 == 0, "red", "white"))
    # The start line
    lay(racing & (np.abs(lap - START * PIECES) < 0.45), either((gx // 2 + gz // 2) % 2 == 0, "white", "chassis"))
    for pad in PADS:
        # Arrows that push the car
        ahead = lap - pad * PIECES + lane * 0.35
        lay(racing & (lane < 2.6) & (np.abs(ahead) < 2) & (ahead % 1 < 0.55), "cyan")
    lay(stream, either(speck > 0.7, "foam", "shallow"))
    lay(lava, np.where(speck > 0.6, INDEX["yellow"], either(speck > 0.25, "lava", "ember")))

    return cover


def lay_ground():
    """Fills each column with large blocks, only as deep as a visitor can see."""
    cover = covers()
    around = np.min([np.roll(ground, (a, b), (0, 1)) for a in (-1, 0, 1) for b in (-1, 0, 1)], axis=0)
    low = np.maximum(-6, np.minimum(ground - 2, around - 2))
    layer = 0
    while (here := land & (ground - 2 - layer * 2 > low - 2)).any():
        i, k = np.nonzero(here)
        level = (ground - 2 - layer * 2)[here]
        soil = rocks[i, k, (level // 3 + bend[here]) % 4]
        tint = cover[here] if layer == 0 else np.where((layer == 1) & (ground[here] > 9) & (grass[here] == cover[here]), edges[here], soil)
        tint = np.where(stream[here], np.where(noise(i, level) > 0.6, INDEX["foam"], INDEX["shallow"]), tint)
        tint = np.where(lava[here], np.where(noise(i, level) > 0.5, INDEX["lava"], INDEX["ember"]), tint)
        spots = put_large(i, level, k, grain(SHADES[tint], i, level, k), lava[here])
        flow[spots] = np.repeat(stream[here] | lava[here], 8)
        layer += 1


def grain(colors, i, y, k):
    """No two blocks have the same light."""
    return np.clip(colors * (0.95 + 0.1 * np.atleast_1d(noise(i, y, k)))[:, None], 0, 255).astype(np.uint8)


decks = {}  # column -> height of a floor over the sea, in cells


def ground_at(x, z):
    """Height of the floor at a point in meters."""
    at = column(x), column(z)

    return decks.get(at, int(ground[at]))


def flying(x, z, high, wide, deep, thick, tops, soil=("indigo", "slate", "violet", "indigo"), lift=None):
    """Land that broke out of the sea: ground on top, earth, and a cone of rock with ledges, ribs and veins of light."""
    angle = np.arctan2(mz - z, mx - x)
    inside = 1 + 0.06 * np.sin(angle * 5 + x) + 0.04 * np.sin(angle * 9 + z) - np.hypot((mx - x) / wide, (mz - z) / deep)
    i, k = np.nonzero(inside > 0)
    part, turn = np.minimum(inside[i, k], 1), angle[i, k]
    ledge = part * 7
    ledge = (np.floor(ledge) + np.clip(ledge % 1 * 2.2, 0, 1)) / 7
    ribs = 1 + 0.13 * np.sin(turn * 7 + x) + 0.08 * np.sin(turn * 13 + z)
    # Loose rocks at the edge hang down.
    depth = 4 + (thick * ledge ** 1.15 * ribs * (0.86 + 0.28 * noise(i // 3, k // 3)) + 5 * noise(i // 2, k // 2, 5) ** 3).astype(int)
    top = np.full(len(i), high) if lift is None else high + np.round(lift[i, k] / CELL).astype(int)
    depth += (top - high) // 2
    colors = {name: INK[name].astype(float) for name in (*tops, *soil, "bark", "cliff", "clay", "cyan", "chassis")}
    names = np.array(list(colors))
    shades = np.array(list(colors.values()))
    number = {name: n for n, name in enumerate(names)}
    ground_tint = np.where(patch[i, k] < 0.1, number[tops[0]], number[tops[1]])
    layers = np.array([number[name] for name in soil])
    for n in range(depth.max()):
        here = depth > n
        a, c, y = i[here], k[here], top[here] - 2 - n * 2
        below = (high - y) // 2
        rock = layers[(y // 3 + bend[a, c]) % 4]
        earth = np.where(noise(a // 2, c // 2, n) > 0.5, number["bark"], number["cliff"])
        tint = np.where(below < 2, number[tops[-1]], np.where(below < 6 + 3 * noise(a // 3, c // 3), earth, rock))
        tint = np.where(n == 0, ground_tint[here], tint)
        vein = (below > 9) & (np.abs(np.sin(turn[here] * 6 + np.sin(y * 0.09) * 0.9)) < 0.07)
        tint = np.where(vein, number["cyan"], tint)
        put_large(a, y, c, grain(shades[tint], a, y, c), vein)
    decks.update(zip(zip(i.tolist(), k.tolist()), top.tolist()))


def fall(x, z, high, wide):
    """Water from the edge of a flying island down to the sea."""
    i, k = cell(x), cell(z)
    cells = cuboid(wide, high + 2, 2) + (i, 0, k)
    foam = noise(cells[:, 0], cells[:, 1] // 2) > 0.62
    put(cells, np.where(foam[:, None], INK["foam"], INK["shallow"]), None, True)
    flow[tuple((cells + (0, UNDER, 0)).T)] = True


def lay_sky():
    """The flying island, small ones around it, and their waterfalls."""
    flying(*SKY, *SKY_SIZE, 50, ("teal", "mint", "lagoon"), lift=mounds("sky"))
    for x, z, high, wide in ISLETS:
        flying(x, z, high, wide, wide * 0.8, 20, ("mint", "teal", "lagoon"))
    fall(134, 87, SKY[2] - 2, 9)
    fall(200, 80.6, SKY[2] - 2, 7)
    fall(221, 50.4, 158, 6)
