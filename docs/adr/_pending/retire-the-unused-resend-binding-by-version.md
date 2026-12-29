# Pending: Retire the unused Resend binding by version

- **Date**: 2026-12-29
- **Status**: accepted
- **Tags**: architecture

## Context

The contact form uses the restricted EMAIL binding. The production Worker still inherits an unused Resend credential.

## Decision

Use the version-scoped secret operation before the CI release. Preserve the deployed source version and verify both versions by binding name and type. Never revoke the provider key as part of this operation.

## Consequences

Only the new version loses access. Recovery depends on Cloudflare version retention and rollback eligibility. Check both before using the retained version.

## What would end this

A future change of mail provider requires its own access review.
