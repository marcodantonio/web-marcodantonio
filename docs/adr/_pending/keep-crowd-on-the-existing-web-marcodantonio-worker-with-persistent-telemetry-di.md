# Pending: Keep Crowd on the existing web-marcodantonio Worker with persistent telemetry disabled

- **Date**: 2026-12-29
- **Status**: accepted
- **Tags**: architecture

## Context

Cloudflare already hosts the portfolio under its new name. A stale target could separate Crowd from its existing namespace.

## Decision

Require web-marcodantonio for deployment and the Crowd binding. Disable persistent logs and traces and redact query strings.

## Consequences

Deployment checks reject a different target. The site avoids storing request logs but loses historical request diagnostics.

## What would end this

Review this policy before moving Crowd or introducing a feature that requires historical diagnostics.
