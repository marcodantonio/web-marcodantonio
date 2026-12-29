# Pending: Share the fixed portfolio identity across Worker and mail restrictions

- **Date**: 2026-12-29
- **Status**: accepted
- **Tags**: architecture

## Context

The portfolio has one production origin and one restricted contact mailbox. A runtime sender could disagree with the provider allowlist.

## Decision

Use src/site-identity.ts for the canonical origin, public name and both addresses. Derive the addresses only from the fixed hostname. The deployment check independently pins the allowed sender and recipient.

## Consequences

Changing the sender now requires a reviewed deployment. Stale local overrides cannot redirect mail. Loopback delivery retains its own fixed destination.

## What would end this

Revisit this if the same deployment must serve independent mail identities.
