# Pending: Keep explicit locale paths in Astro middleware

- **Date**: 2026-12-28
- **Status**: accepted
- **Tags**: architecture

## Context

Astro requires middleware for manual i18n routing. The site already defines Italian and English page paths.

## Decision

Let the requested path select the page and pass the request through Astro middleware without language redirects.

## Consequences

Browser preferences do not rewrite explicit URLs. New localized paths still need pages and links.

## What would end this

The assumption this leans on, and the observation that would make it wrong.
