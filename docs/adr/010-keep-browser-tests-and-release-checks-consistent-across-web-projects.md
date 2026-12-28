# 010: Keep browser tests and release checks consistent across web projects

- **Date**: 2026-12-27
- **Status**: accepted
- **Tags**: web, testing, cloudflare
- **Author**: Marco D'Antonio.

## Context

The web projects share browser behavior and Cloudflare controls. Each site has separate application code, data and release requirements.

## Decision

Use Vitest with Playwright for Chrome components and separate projects for Node and the Worker. Keep matching source checks and release steps in each checkout. Keep the site animations and check public routes against the Worker. Keep production as the only deployment target.

## Consequences

Local browser checks require Chrome. Teams can compare matching files offline but must propagate fixes to separate copies. Existing coverage thresholds still apply to the full run.

## What would end this

Revisit this decision if the projects adopt a versioned shared package or a platform no longer supports the same browser runner.
