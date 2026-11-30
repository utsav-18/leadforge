# ADR-001: Modular Monorepo

- Decision ID: ADR-001
- Title: Modular monorepo
- Date: 2026-11-30
- Status: Accepted

## Context

LeadForge is maintained by three full-stack developers and will contain a web application, optional worker and reusable feature support. The repository needs clear boundaries without excessive infrastructure.

## Options considered

- Separate repositories
- A single application directory
- A modular monorepo

## Decision

Use a modular pnpm monorepo with `apps/web`, `apps/worker`, `packages/shared`, `packages/ai` and `packages/integrations`.

## Reasons

- Keeps shared contracts visible to all developers.
- Supports independent feature ownership.
- Avoids premature service fragmentation.
- Matches the existing repository structure.

## Consequences

- Root configuration changes require review.
- Shared packages must remain genuinely reusable.
- The optional worker and provider packages remain placeholders until implementation.
