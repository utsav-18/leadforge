# ADR-006 — Single-team schema

**Status** Proposed for team review. Implemented in the Phase 1 change.

Use one shared PostgreSQL pipeline with a UUID per entity. Enforce source-scoped external identity and one open lead per business across campaigns. Nonunique contact indexes support deduplication review. A multi-source identity map can be added once ingestion needs it.

Keep suppression identifiers canonical and access-controlled in Phase 1. A keyed hash would require a stable server-side key, rotation plan and trusted matching boundary. Review that trade-off before enabling delivery. Define outreach, proposals and demos through later migrations.
