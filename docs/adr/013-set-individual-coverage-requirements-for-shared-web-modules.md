# 013: Set individual coverage requirements for shared web modules

- **Date**: 2026-12-27
- **Status**: accepted
- **Tags**: web, testing, tooling
- **Author**: Marco D'Antonio.

## Context

A single site minimum can hide an untested branch in a module that is identical across the four sites.

## Decision

Apply full statement, branch, function and line thresholds to each shared module on a full run. Share input validation, stylesheet ownership and API catalog indexing in local copies. Read the English curriculum modules at the revision publishing the PDF. Replace PDF parsing with a restricted reader and keep the last validated knowledge during a temporary outage. This supersedes the PDF extraction choice in ADR 012.

## Consequences

Changes to shared code and its tests require coordinated edits. Site and Worker minimums remain in force. The stricter thresholds have not been measured yet.

## What would end this

Review when the sites can share a versioned implementation or the common checks no longer match their release requirements.
