# 008: Separate reusable web behavior from site adapters

- **Date**: 2026-12-26
- **Status**: accepted
- **Tags**: web, dependencies
- **Author**: Marco D'Antonio.

## Context

The four sites share application behavior but require separate mail destinations and product-specific presentation.

## Decision

Use a shared mail contract and isolate each local inbox in its own site configuration. Share the Resend request builder and rate limit decisions. Keep provider routing, PDF processing and animation dependencies local.

## Consequences

Local development can run multiple inboxes. Changes to replicated files require a coordinated review. Preserve the site-specific user interface when updating common modules.

## What would end this

The assumption this leans on, and the observation that would make it wrong.

## Alternatives Considered

1. Keep every dependency and duplicate integration logic in the applications.
