# 002: Keep portfolio web checks local and use browser APIs for interface effects

- **Date**: 2026-12-26
- **Status**: accepted
- **Tags**: architecture, web
- **Author**: marcodantonio00@icloud.com <64787178+marcodantonio@users.noreply.github.com>

## Context

The portfolio used overlapping tools. Its visits and consent code shared requirements with the other web projects.

## Decision

Use CSS and the Web Animations API for small transitions, GSAP for coordinated animations and Three.js for the scene. Use Sonner for notifications and call Turnstile and Resend through their supported interfaces. Compare common tools, consent and visit modules locally.

## Consequences

The portfolio remains independently deployable. Browser checks cover consent, accessibility and reduced motion. The contact Worker checks the provider response and rejects redirects.

## What would end this

Reconsider when a required interaction cannot be expressed through the existing animation tools or a provider changes the contact contract.

## Alternatives Considered

1. A separate shared package is deferred until the local contracts have stabilized.
