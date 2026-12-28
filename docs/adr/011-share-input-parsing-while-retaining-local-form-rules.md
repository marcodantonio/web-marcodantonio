# 011: Share input parsing while retaining local form rules

- **Date**: 2026-12-27
- **Status**: accepted
- **Tags**: validation, cloudflare
- **Author**: Marco D'Antonio.

## Context

Contact and statistics endpoints accept different fields, but all web projects need predictable handling of JSON objects, whitespace and string bounds.

## Decision

Keep object checks and bounded text parsing in a dependency-free Worker module. Retain endpoint-specific formats and response policy in the site. Compare the shared parser and browser behavior with local peer copies.

## Consequences

No extra runtime dependency is needed. Browser behavior and endpoint-specific acceptance still need local verification.

## What would end this

Revisit if the projects need nested schemas that cannot be expressed safely with these small primitives.
