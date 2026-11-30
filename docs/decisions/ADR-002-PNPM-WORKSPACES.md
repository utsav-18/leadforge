# ADR-002: pnpm Workspaces

- Decision ID: ADR-002
- Title: pnpm workspaces
- Date: 2026-11-30
- Status: Accepted

## Context

The foundation requires reproducible installations and a small number of workspace packages.

## Decision

Use pnpm 10.24.0 workspaces with Node.js 24.13.0 and one committed root lockfile.

## Reasons

- Reproducible dependency resolution.
- Workspace filtering for application scripts.
- Efficient dependency storage.
- Simple tooling for the existing team.

## Consequences

- Developers must use pnpm rather than npm or Yarn.
- CI uses the frozen lockfile.
- No other lockfile may be committed.
