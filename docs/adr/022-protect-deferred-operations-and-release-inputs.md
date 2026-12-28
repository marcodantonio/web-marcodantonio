# 022: Protect deferred operations and release inputs

- **Date**: 2026-12-28
- **Status**: accepted
- **Tags**: astro, web
- **Author**: Codex.

## Context

Audit findings include delayed actions and verification against stale state.

## Decision

Record contact delivery claims in D1 before sending. Use a daily trigger for visit retention independent of traffic. Persist pending visit deletion and require a clean checkout matching the outgoing tip.

## Consequences

Local checks require one checked-out tip. Tests have not run.

## What would end this

Revisit when the delivery or verification model changes.
