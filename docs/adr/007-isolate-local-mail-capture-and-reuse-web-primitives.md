# 007: Isolate local mail capture and reuse web primitives

- **Date**: 2026-12-26
- **Status**: accepted
- **Tags**: web, development
- **Author**: Marco D'Antonio.

## Context

Each site ships independently. Local email needs a safe destination and operational checks need consistent database identities.

## Decision

Use the same in-memory loopback mailbox and receipt contract. Retain the site-specific production adapters and explicit D1 targets. Preserve the audited Resend endpoint and portfolio discovery metadata.

## Consequences

Reserve port 8027 for this site. Other sites use separate loopback ports. Shared sources remain local copies until a separate library is introduced.

## What would end this

The assumption this leans on, and the observation that would make it wrong.

## Alternatives Considered

1. Maintain unrelated local email services for every application.
