# 014: Require complete coverage across the local web suites

- **Date**: 2026-12-27
- **Status**: accepted
- **Tags**: web, testing, tooling
- **Author**: Marco D'Antonio.

## Context

A fixed set of 34 shared modules already has full coverage targets. Different overall and Worker thresholds make the outcome of local checks hard to compare.

## Decision

Require 100% of statements, branches, functions and lines overall and for the Worker on complete runs. Preserve existing source scopes and per-module checks.

## Consequences

The new browser and unit cases have not run. Local verification may fail until uncovered paths are exercised. These targets do not certify coverage or authorize a release.

## What would end this

Review the coverage policy when the source scopes or the shared verification runner change.
