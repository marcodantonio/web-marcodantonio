# 024: Define common web behavior at the application boundary

- **Date**: 2026-12-28
- **Status**: accepted
- **Tags**: api, testing

## Context

Independent checkouts use different router implementations and renderers. Equivalent input should have predictable effects without sharing a repository.

## Decision

Use the same method selection, segment decoding, public error fields, translation loader and concurrent read semantics. Keep typed site configuration and scoped adapters. Record the expected behavior with local Worker and browser journeys.

## Consequences

Unknown routes and unsupported methods are distinct. Clients can read code and message while existing response fields remain available. Release validation must exercise the real site profiles.

## What would end this

A consumer needs incompatible semantics or a versioned shared package takes ownership of these contracts.
