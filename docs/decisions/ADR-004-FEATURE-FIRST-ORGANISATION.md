# ADR-004: Feature-First Organisation

- Decision ID: ADR-004
- Title: Feature-first application organisation
- Date: 2026-11-30
- Status: Accepted

## Context

Multiple developers own complete features across UI, server logic, database and tests. Large global folders would obscure ownership and dependencies.

## Decision

Organize future feature behavior under `src/features/<feature-name>` with UI, server, schemas, types and tests owned by that feature.

## Reasons

- Matches feature-based ownership.
- Keeps Route Handlers small.
- Makes contracts and tests easier to locate.
- Prevents shared global folders from becoming implementation dumps.

## Consequences

- Shared code is extracted only after demonstrated reuse.
- Feature APIs require coordination before parallel implementation.
- No business feature folders are created until a feature begins.
