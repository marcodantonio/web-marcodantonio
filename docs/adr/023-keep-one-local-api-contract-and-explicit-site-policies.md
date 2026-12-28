# 023: Keep one local API contract and explicit site policies

- **Date**: 2026-12-28
- **Status**: accepted
- **Tags**: api, testing

## Context

The full OpenAPI document describes requests and responses. A second request-only artifact has no active deployment consumer in this project.

## Decision

Validate the complete document locally. Keep method handling, path normalization, language fallback and quotas explicit in each checkout. Compare behavior using local fixtures derived from site configuration. Keep provider settings outside the generator.

## Consequences

Local checks cover the full catalog. Deployments do not provision schema enforcement. A future Cloudflare rollout needs a scoped contract and a separate review.

## What would end this

An active gateway requires an automated request-only projection with a reviewed endpoint budget.
