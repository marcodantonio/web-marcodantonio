# 019: Simplify native page and request lifecycles

- **Date**: 2026-12-28
- **Status**: accepted
- **Tags**: astro, web
- **Author**: Codex.

## Context

Reduce custom browser code and duplicated HTTP handling within the existing Workers Free architecture.

## Decision

Render static home content in Astro. Keep motion and map interactions in React and delegate hashed cache headers to the adapter. Keep HEAD and oversized body handling in the local HTTP adapters.

## Consequences

Review navigation, request cancellation and response headers before release. Tests have not run.

## What would end this

Revisit if rendering or HTTP ownership changes.
