"""One row for each face that the page draws: chunk, packed place, color (three numbers), light, lamp light, kind."""

from functools import partial

import numpy as np

from blocks import broad, flow, full, paint, shine
from light import SIZES, faces_of, in_pieces, lamp_at, light_faces, visible

CHUNK = 100  # cells
ROW = 32  # chunks in one row of numbers
AIR = 1024  # chunk numbers below this belong to the map
FLOW, GLOW = 4, 8  # flags of a face, above the two bits of its size


def rows_of(chunk, cells, side, colors, light, lamps, kind):
    x, y, z = cells.T
    if np.max(chunk) < AIR:
        # Inside the map, a place counts from the corner of its chunk.
        x, z = x % CHUNK, z % CHUNK
    packed = x | z << 10 | y << 20 | side << 28

    return np.column_stack([np.broadcast_to(chunk, len(cells)), packed, np.broadcast_to(colors, (len(cells), 3)), np.round(light * 255), np.round(lamps * 255), kind]).astype(np.int64)


def map_rows(glow):
    rows = []
    for cells, side, code in faces_of(full, broad, range(5)):
        size = SIZES[code]
        cells = cells[in_pieces(partial(visible, full, side=side, size=size), cells)]
        if len(cells):
            at = tuple(cells.T)
            light = in_pieces(partial(light_faces, full, side=side, size=size), cells)
            kind = code | shine[at] * GLOW | flow[at] * FLOW
            rows.append(rows_of(cells[:, 0] // CHUNK + cells[:, 2] // CHUNK * ROW, cells, side, paint[at], light, lamp_at(glow, cells, side), kind))

    return rows
