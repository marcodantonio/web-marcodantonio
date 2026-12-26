# 005: Keep web behavior and local verification consistent

- **Date**: 2026-12-26
- **Status**: accepted
- **Tags**: architecture, web
- **Author**: Marco D'Antonio.

## Context

The web applications share request handling, localization and development tools. Independent configuration made changes hard to verify across sites.

## Decision

Check shared modules for equality in each checkout. Apply common HTTP, storage, presentation and test policies through local adapters. Keep coverage thresholds and deployment targets specific to each application. Keep GSAP, Lenis and Three.js and apply a shared lifecycle to the renderer.

## Consequences

Every release must pass the complete local suite. Retention for local D1 exports is opt-in and preserves the newest export. Native and provider-specific behavior stays outside shared components.

## What would end this

Review these boundaries when a separate shared repository is authorized.

## Alternatives Considered

1. A separate shared package is deferred until the local contracts have stabilized.
