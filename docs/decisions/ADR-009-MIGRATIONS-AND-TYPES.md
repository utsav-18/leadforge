# ADR-009 — Migrations and database types

**Status** Proposed for team review. Implemented in the Phase 1 change.

Treat versioned SQL as the schema contract. Replay migrations locally, verify PostgreSQL constraints and RLS with pgTAP, then generate public-schema TypeScript definitions into `packages/shared`. Future features import the same generated contract. Application-specific views and domain types can remain in the owning feature.

Generated types reflect table shapes and relationships. PostgreSQL grants and RLS determine the permitted operations for the caller. Review migrations and generated diffs together before deploying.
