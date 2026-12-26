# 004: Verify web contracts across independent releases

- **Date**: 2026-12-26
- **Status**: accepted
- **Tags**: architecture, web
- **Author**: Marco D'Antonio.

## Context

The portfolio uses independent motion, rendering and contact delivery integrations. Its operational checks overlap with the account applications.

## Decision

Keep the cross-project modules in each web checkout. Compare their sources and tests with stack:check. Reuse catalog, feedback, delivery, error and rate limit contracts with local adapters. Validate CLI options before deployment and verify D1 exports against migrations offline.

## Consequences

Each repository remains independently buildable. Changes to shared files require the same checks in every consumer. Backup verification uses a disposable database and does not restore production data.

## What would end this

Reconsider the duplication when the contracts are stable and a shared repository is approved.

## Alternatives Considered

1. A separate shared package is deferred until the local contracts have stabilized.
