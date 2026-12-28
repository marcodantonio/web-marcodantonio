# 016: Prefer local assets and native Astro integrations

- **Date**: 2026-12-27
- **Status**: accepted
- **Tags**: astro, web, dependencies
- **Author**: Marco D'Antonio.

## Context

The sites need a smaller dependency set and predictable rendering on Workers Free. Account lifetimes, public addresses and asset licenses must remain intact.

## Decision

Use the Astro compiler for static images, local Astro Fonts, local SVGs, manual locale routing with i18next and the public astro/zod export. Use native Git hooks and preserve custom hook paths. Prerender the portrait and generate responsive map variants. Keep the scene engine and animations interactive. Limit the Workers Cache API to anonymous public CV responses.

## Consequences

Keep licenses with the assets and review updates to local fonts and vectors explicitly. Each site owns its implementation. Build output, browser behavior and Worker integration await local verification.

## What would end this

Review if native Astro APIs change or project requirements need a different delivery model.
