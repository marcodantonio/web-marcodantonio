"""Turns the Blender models of the archipelago into small blocks with their own colors.

The models are large and stay out of this repository. The blocks of each one go to
scripts/explore/models/<name>.npz, and `build_world.py` puts them on the map.

    npm run explore:models -- <folder of the archipelago project>
"""

import re
import sys
from pathlib import Path

import bpy
import numpy as np

OUT = Path(__file__).parent / "models"
CELL = 0.2  # meters
A, P = "assets/archipelago", "public/models/archipelago"
# name: file, size of a block, scale, split into parts by the names of the objects
MODELS = {
    "workshop": (f"{P}/workshop-r5-uv1-batched.glb", CELL, 1),
    "archive": (f"{P}/archive-r3-batched.glb", CELL, 1),
    "studio": (f"{P}/studio-r7-chart-batched.glb", CELL, 1.25),
    "lab": (f"{P}/suspended-lab-r3-batched.glb", CELL, 1),
    "pavilion": (f"{P}/dance-pavilion-r5-batched.glb", CELL, 1),
    "lighthouse": (f"{P}/contact-lighthouse-v1-batched.glb", CELL, 1.1),
    "harbor": (f"{P}/welcome-harbor-r4-batched.glb", CELL, 1.2),
    "garage": (f"{A}/garage-fittings/fittings.glb", CELL, 1),
    "sedan": (f"{A}/garage-sedan/sedan.glb", CELL, 1.35),
    "bench": (f"{A}/ridge-bench/bench.glb", CELL, 1.25),
    "palm": (f"{P}/palm-v1.glb", CELL, 1),
    "hibiscus": (f"{A}/hibiscus/plants.glb", CELL, 1),
    "cargo": (f"{A}/landing-cargo/cargo.glb", CELL, 1.2),
    "sign": (f"{A}/landing-sign/sign.glb", CELL, 1.2),
    "standard": (f"{A}/harbor-standard/standard.glb", CELL, 1.2),
    "atlas": (f"{A}/landing-atlas/atlas.glb", CELL, 1.3),
    "dancers": (f"{A}/ballroom-bronze/bronze.glb", 0.1, 1),
    "boat": (f"{A}/tesla-runabout/runabout.glb", CELL, 1),
    "gull": (f"{A}/harbor-gull/gull.glb", 0.1, 1),
    "walker": (f"{P}/explorer-v1.glb", 0.1, 1),
}
GLOW = re.compile(r"lamp|(?<![a-z])light(?!house)|cyan|violet_glow|diagram|amber_core|amber_glass|display|screen", re.I)
NOT_GLOW = re.compile(r"lamps and trim", re.I)


def pixels_of(image):
    wide, high = image.size
    data = np.empty(wide * high * 4, np.float32)
    image.pixels.foreach_get(data)

    return data.reshape(high, wide, 4)[..., :3]


def paint_of(material):
    """The base color: a picture or None, and a factor."""
    shader = next((node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None) if material and material.use_nodes else None
    if not shader:
        return None, np.ones(3) * 0.6
    socket = shader.inputs["Base Color"]
    queue, picture, factor = [socket], None, np.ones(3)
    if not socket.is_linked:
        factor = np.array(socket.default_value[:3])
    while queue:
        now = queue.pop()
        for link in now.links:
            node = link.from_node
            if node.type == "TEX_IMAGE" and node.image:
                picture = node.image
            elif node.type in ("MIX", "MIX_RGB"):
                for entry in node.inputs:
                    if entry.is_linked:
                        queue.append(entry)
                    elif entry.type == "RGBA" and entry.enabled:
                        factor = factor * np.array(entry.default_value[:3])
    light = np.array(shader.inputs["Emission Color"].default_value[:3]) * min(1, shader.inputs["Emission Strength"].default_value)
    if picture is None and light.max() > 0.2:
        factor = np.maximum(factor, light)

    return picture, factor


def to_srgb(color):
    color = np.clip(color, 0, 1)

    return np.where(color <= 0.0031308, color * 12.92, 1.055 * color ** (1 / 2.4) - 0.055)


def part_of(name):
    found = re.search(r"_(arm|leg)_([LR])_", name)

    return {"arm_L": 1, "arm_R": 2, "leg_L": 3, "leg_R": 4}[f"{found[1]}_{found[2]}"] if found else 0


def voxelize(file, cell, scale):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(file))
    cells, colors, owners, parts = [], [], [], []
    names = []
    images = {}
    for thing in bpy.data.objects:
        if thing.type != "MESH":
            continue
        mesh = thing.data
        mesh.calc_loop_triangles()
        count = len(mesh.loop_triangles)
        if not count:
            continue
        points = np.empty(len(mesh.vertices) * 3, np.float32)
        mesh.vertices.foreach_get("co", points)
        world = np.array(thing.matrix_world)
        points = points.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3]
        # Blender looks along y. The map has y up and z to the viewer.
        points = np.stack([points[:, 0], points[:, 2], -points[:, 1]], 1) * scale / cell
        corners, loops, slots = np.empty(count * 3, np.int32), np.empty(count * 3, np.int32), np.empty(count, np.int32)
        mesh.loop_triangles.foreach_get("vertices", corners)
        mesh.loop_triangles.foreach_get("loops", loops)
        mesh.loop_triangles.foreach_get("material_index", slots)
        triangles = points[corners].reshape(-1, 3, 3)
        uvs = None
        if mesh.uv_layers:
            uvs = np.empty(len(mesh.loops) * 2, np.float32)
            mesh.uv_layers[0].data.foreach_get("uv", uvs)
            uvs = uvs.reshape(-1, 2)[loops].reshape(-1, 3, 2)
        tints = None
        if mesh.color_attributes:
            layer = mesh.color_attributes[0]
            tints = np.empty(len(layer.data) * 4, np.float32)
            layer.data.foreach_get("color", tints)
            tints = tints.reshape(-1, 4)[corners if layer.domain == "POINT" else loops][:, :3].reshape(-1, 3, 3)
        # Enough samples that no block between them stays empty.
        longest = np.max(np.linalg.norm(triangles - np.roll(triangles, 1, axis=1), axis=2), axis=1)
        steps = np.clip(np.ceil(longest * 1.7), 1, 400).astype(int)
        for step in np.unique(steps):
            mine = np.nonzero(steps == step)[0]
            grid = np.array([(i, j) for i in range(step + 1) for j in range(step + 1 - i)]) / step
            weights = np.stack([1 - grid.sum(1), grid[:, 0], grid[:, 1]], 1) * 0.998 + 0.002 / 3
            for some in np.array_split(mine, max(1, len(mine) * len(grid) // 2_000_000)):
                spots = np.einsum("gk,tkd->tgd", weights, triangles[some]).reshape(-1, 3)
                paint = np.empty((len(some), len(grid), 3), np.float32)
                owner = np.empty((len(some), len(grid)), np.int32)
                for slot in np.unique(slots[some]):
                    material = mesh.materials[slot] if slot < len(mesh.materials) else None
                    name = material.name if material else ""
                    if name not in names:
                        names.append(name)
                    picture, factor = paint_of(material)
                    here = slots[some] == slot
                    color = np.broadcast_to(factor, (here.sum(), len(grid), 3))
                    if picture is not None and uvs is not None:
                        if picture.name not in images:
                            images[picture.name] = pixels_of(picture)
                        data = images[picture.name]
                        at = np.einsum("gk,tkd->tgd", weights, uvs[some][here]) % 1
                        color = data[(at[..., 1] * (data.shape[0] - 1)).astype(int), (at[..., 0] * (data.shape[1] - 1)).astype(int)] * to_srgb(factor)
                    else:
                        color = to_srgb(color)
                    if tints is not None and any(node.type == "VERTEX_COLOR" for node in material.node_tree.nodes):
                        color = color * to_srgb(np.einsum("gk,tkd->tgd", weights, tints[some][here]))
                    paint[here] = color
                    owner[here] = names.index(name)
                cells.append(np.floor(spots).astype(np.int32))
                colors.append(paint.reshape(-1, 3))
                owners.append(owner.reshape(-1))
                parts.append(np.full(len(spots), part_of(thing.name), np.uint8))
    cells, colors, owners, parts = (np.concatenate(items) for items in (cells, colors, owners, parts))
    # The material with most samples owns the block, and the block takes the mean color of that material.
    keys = np.concatenate([parts[:, None], cells, owners[:, None]], 1)
    kinds, back, count = np.unique(keys, axis=0, return_inverse=True, return_counts=True)
    back = back.reshape(-1)
    mean = np.stack([np.bincount(back, colors[:, i]) for i in range(3)], 1) / count[:, None]
    order = np.lexsort((-count, *kinds[:, 3::-1].T))
    kinds, mean = kinds[order], mean[order]
    first = np.ones(len(kinds), bool)
    first[1:] = np.any(kinds[1:, :4] != kinds[:-1, :4], axis=1)
    kinds, mean = kinds[first], mean[first]
    shines = np.array([bool(GLOW.search(name)) and not NOT_GLOW.search(name) for name in names])

    return kinds[:, 1:4].astype(np.int16), (np.clip(mean, 0, 1) * 255).astype(np.uint8), shines[kinds[:, 4]], kinds[:, 0].astype(np.uint8)


if __name__ == "__main__":
    source = Path(sys.argv[1])
    only = sys.argv[2:]
    OUT.mkdir(exist_ok=True)
    for name, (file, cell, scale) in MODELS.items():
        if only and name not in only:
            continue
        cells, colors, glow, parts = voxelize(source / file, cell, scale)
        np.savez_compressed(OUT / f"{name}.npz", cells=cells, colors=colors, glow=glow, parts=parts)
        print("::", name, len(cells), "blocks", cells.min(0), cells.max(0), "glow", int(glow.sum()), flush=True)
