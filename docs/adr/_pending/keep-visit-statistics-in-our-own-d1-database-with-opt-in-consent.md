# Pending: Keep visit statistics in our own D1 database with opt-in consent

- **Date**: 2026-12-23
- **Status**: accepted
- **Tags**: architecture
- **Author**: Marco

## Context

The owner wants real data about views and clicks, with cookie consent. The site already runs on Cloudflare Workers.

## Decision

The page sends events to /api/visits only after a yes. The server checks the consent cookie and saves the rows in D1. A later no deletes them.

## Consequences

No new package or account, and data can be read locally and deleted. There is no dashboard, only a report command and the D1 console.

## What would end this

The traffic exceeds the free limits of D1, or the owner needs funnels and charts.

## Alternatives Considered

1. Google Analytics or PostHog: a second company gets the data and a new account is needed
1. Workers Analytics Engine: no local reading, three months of data, no deletion of one visitor
