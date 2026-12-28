# 017: Use native Astro configuration for route and source resolution

- **Date**: 2026-12-28
- **Status**: accepted
- **Tags**: astro, web
- **Author**: Marco D'Antonio.

## Context

Local Vite aliases and file watcher overrides duplicated Astro behavior or diverged between sites.

## Decision

Resolve source aliases from tsconfig when present. Reject conflicting prerendered URLs. Keep prefetch opt-in and use tap for explicit links. Keep Cloudflare bindings and API contracts independent of the page framework.

## Consequences

Builds will reject URL collisions. Workers still own cache invalidation and private data policies. Verify generated routes, browser navigation and API behavior before release. Tests have not run.

## What would end this

Revisit when Astro changes routing or the Worker contracts change.
