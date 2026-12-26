# 003: Keep portfolio translations and page metadata in the same language

- **Date**: 2026-12-26
- **Status**: accepted
- **Tags**: architecture, web
- **Author**: Marco D'Antonio.

## Context

The page language can change after rendering. The page must retain its position and keep the same 3D scene.

## Decision

Resolve typed Italian and English resources with i18next. Derive static and live metadata from the same head builders. Preserve the existing GSAP, ScrollTrigger, Lenis and Three.js behavior.

## Consequences

Changing the language updates the title, canonical URL, social preview and profile data. The missing page retains the requested address. Browser tests check the stage identity and language cookie.

## What would end this

Revisit when navigation changes the lifetime of the React island or requires server-only catalogs.

## Alternatives Considered

1. A separate shared package is deferred until the local contracts have stabilized.
