# 001: Build the explore map as one baked file of small blocks

- **Date**: 2026-12-23
- **Status**: accepted
- **Tags**: architecture

## Context

The earlier 3D game had detailed Blender models, but it needed 75 MB and about 30 seconds to start. The site needs the same detail in its block style, on phones too.

## Decision

Cut the Blender models into blocks of 20 cm offline, bake the light, keep only the faces that a camera can see, and ship one gzip file. The page draws one square for each face.

## Consequences

The map is 4.5 MB and needs no textures or shadows. A change of the map needs a new build with Python. A change of a model also needs Blender and the archipelago project.

## What would end this

Browsers draw the Blender models at 60 frames per second from a download as small as this one.

## Alternatives Considered

1. Ship compressed GLB models
1. Render the map as pictures only
