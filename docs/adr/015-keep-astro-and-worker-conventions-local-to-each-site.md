# 015: Keep Astro and Worker conventions local to each site

- **Date**: 2026-12-27
- **Status**: accepted
- **Tags**: astro, web, api
- **Author**: Marco D'Antonio.

## Context

The sites need consistent rendering, HTTP, input validation and development flows while retaining independent releases and storage. Public documents must remain readable without waiting for the application.

## Decision

Keep the official Cloudflare adapter in the site configuration. Use the same Astro defaults, native controls, theme preference rules, i18next catalog helpers, Worker primitives, local inbox lifecycle and test profiles. Prerender public documents explicitly, preserve React islands for interactive controls and keep the animation stack. Use Zod for JSON validation and separate the local OpenAPI contract from public discovery.

## Consequences

Each repository owns its implementation. The local comparison detects drift in the common files. Product routes, credentials, data and provider settings remain independent. Browser, Worker, build and restore checks are pending.

## What would end this

Revisit when a separately versioned package is authorized or runtime requirements diverge.
