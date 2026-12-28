# 012: Use the same local checks for shared web modules

- **Date**: 2026-12-27
- **Status**: accepted
- **Tags**: web, testing, tooling
- **Author**: Marco D'Antonio.

## Context

The web projects have independent releases and different coverage baselines. Local verification must include the same checks for the same modules.

## Decision

Keep the npm interface and the local verification plan in sync across the sites. Use full coverage thresholds for the shared path, navigation, icon and input modules and retain the other coverage gates. Keep PDF extraction for PersonAI because the source repository supplies a PDF. Stop before replacing the output if extraction returns empty text.

## Consequences

Local copies require coordinated updates. The common checks catch drift when comparing checkouts. Browser behavior and coverage still require local verification.

## What would end this

Review when the sites can share a versioned implementation or the common checks no longer match their release requirements.
