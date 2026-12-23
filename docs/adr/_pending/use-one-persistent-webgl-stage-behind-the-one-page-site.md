# Pending: Use one persistent WebGL stage behind the one-page site

- **Date**: 2026-12-22
- **Status**: accepted
- **Tags**: architecture
- **Author**: marcodantonio00@icloud.com <esatto_noia_0n@icloud.com>

## Context

The page had several separate effects: particle hero, skill sphere, custom cursor, grain, marquee. They did not form one idea, and each had its own loop.

## Decision

One fixed canvas draws one instanced body of blocks. Each chapter owns a shape and a palette. The page writes scroll state to a small signal object and the engine reads it. Plain Three.js draws it, because one mesh does not need a React renderer. Motion handles interface state and GSAP handles type driven by scroll.

## Consequences

One loop and one visual idea. A new chapter needs a shape and two palettes. Without WebGL the page shows the portrait photo and all text.

## What would end this

Phones of visitors cannot keep a smooth frame rate after the engine lowers its quality.

## Alternatives Considered

1. Separate canvas for each section
1. React Three Fiber
1. CSS-only motion
