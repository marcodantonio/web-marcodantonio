# 021: Simplify interactive state and form contracts

- **Date**: 2026-12-28
- **Status**: accepted
- **Tags**: astro, web
- **Author**: Codex.

## Context

Use local Astro markup and native controls while preserving the existing Worker boundaries.

## Decision

Generate localized project lists with Astro and bind the ranking in the browser. Keep user preferences across locale changes. Use contact constraints in both browser and Worker.

## Consequences

Review lifecycle and submission behavior before release. Local edits only. Tests have not run.

## What would end this

Revisit when changing rendering or submission contracts.
