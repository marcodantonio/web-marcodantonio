# 009: Use native Worker mail and accessible browser feedback

- **Date**: 2026-12-27
- **Status**: accepted
- **Tags**: web, astro, cloudflare
- **Author**: Marco D'Antonio.

## Context

Contact forms required a separate mail provider and a React notification dependency. The site already has a Worker, localized content and a consent policy.

## Decision

Use the EMAIL binding for live messages, a loopback capture for development and native notifications with inline validation. Keep Turnstile and local quotas behind the shared edge limiter. Preserve GSAP and Lenis.

## Consequences

Sender and destination authorization and actual delivery remain external checks. Browser announcements require local review.

## What would end this

The assumption this leans on, and the observation that would make it wrong.
