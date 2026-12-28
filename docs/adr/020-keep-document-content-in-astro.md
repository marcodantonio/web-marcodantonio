# 020: Keep document content in Astro

- **Date**: 2026-12-28
- **Status**: accepted
- **Tags**: astro, web
- **Author**: Codex.

## Context

Reduce duplicate React markup while preserving interactive behavior and local ownership.

## Decision

Provide localized hero links and timeline markup as Astro slots. Keep language, timeline state and motion in the React island.

## Consequences

Review language changes and navigation before release. Local edits only. Tests have not run.

## What would end this

Revisit when changing document ownership or server submission contracts.
