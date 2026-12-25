"""Writes the file that `src/features/explore/lib/world.ts` reads."""

import gzip
import json

import numpy as np

from blocks import INK, rng

PAINTS = 192  # colors of the whole map


def nearest_paint(colors, paints):
    return ((colors[:, None] - paints[None]) ** 2).sum(2).argmin(1)


def choose_paints(colors):
    """The named colors, and the ones that stand best for all others."""
    sample = colors[rng.choice(len(colors), 30000, replace=False)]
    paints = sample[rng.choice(len(sample), PAINTS, replace=False)]
    paints[: len(INK)] = np.array(list(INK.values()))
    for _ in range(14):
        nearest = nearest_paint(sample, paints)
        for n in range(len(INK), PAINTS):
            mine = sample[nearest == n]
            paints[n] = mine.mean(0) if len(mine) else sample[rng.integers(len(sample))]

    return paints


def write_world(target, rows, plan, maps, sea):
    """`maps` are grids of the whole map: where to walk, where to sail, the tops, and the small map."""
    plan = json.dumps(plan, separators=(",", ":")).encode()
    table = np.concatenate(rows)
    colors = table[:, 2:5].astype(float)
    paints = choose_paints(colors)
    chosen = np.concatenate([nearest_paint(some, paints) for some in np.array_split(colors, 40)])
    order = np.lexsort((table[:, 1], table[:, 0]))
    table, chosen = table[order], chosen[order]
    chunks, starts, counts = np.unique(table[:, 0], return_index=True, return_counts=True)
    # Neighbors are close, so the steps between them are small and the file packs well.
    steps = np.diff(table[:, 1], prepend=0).astype(np.int32).view(np.uint8).reshape(-1, 4)
    # The host does not compress this kind of file, so it is compressed here.
    target.write_bytes(gzip.compress(b"".join([
        np.array([*maps[0].shape, PAINTS, len(chunks), len(table), *sea[0].shape[::-1], len(plan)], np.uint32).tobytes(),
        np.column_stack([chunks, starts, counts]).astype(np.uint32).tobytes(),
        np.round(paints).astype(np.uint8).tobytes(),
        plan, *(grid.T.tobytes() for grid in maps), *(values.tobytes() for values in sea),
        *(steps[:, n].tobytes() for n in range(4)),
        chosen.astype(np.uint8).tobytes(), *(table[:, n].astype(np.uint8).tobytes() for n in (5, 6, 7)),
    ]), 9, mtime=0))

    return len(table)
