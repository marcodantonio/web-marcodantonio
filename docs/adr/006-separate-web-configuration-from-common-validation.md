# 006: Separate web configuration from common validation

- **Date**: 2026-12-26
- **Status**: accepted
- **Tags**: architecture, web
- **Author**: Marco D'Antonio.

## Context

The web projects release independently and use different Worker bindings. Drift between configuration files can hide errors until deployment.

## Decision

Apply the common request limits, log sanitization and browser settings through local adapters. Keep the portfolio motion and renderer modules independent. Verify the selected D1 binding locally before publishing. Compare shared code in the local stack check.

## Consequences

Each project retains its release workflow. The comparison requires local copies of the participating projects.

## What would end this

Revisit this decision if two Workers need incompatible validation rules for the same operation.

## Alternatives Considered

1. Manage each configuration independently and check changes by hand.
