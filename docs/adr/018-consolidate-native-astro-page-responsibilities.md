# 018: Consolidate native Astro page responsibilities

- **Date**: 2026-12-28
- **Status**: accepted
- **Tags**: astro, web
- **Author**: Marco D'Antonio.

## Context

Reduce duplicated browser logic without changing public routes or adding paid services.

## Decision

Render privacy and API documentation with a static Astro shell. Keep shared motion and consent behavior without hydrating a full React page. Prefetch only selected public links on tap. Use TS7 for CLI checks and retain TS6 for tooling APIs.

## Consequences

Build output, routing and interactions require local verification before release. Tests have not run.

## What would end this

Revisit when deployment boundaries or compiler API support change.
