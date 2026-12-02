# ADR-009 — Migrations and database types

**Status** Proposed for team review. Implemented in the Phase 1 change.

Treat versioned SQL as the schema contract. Replay migrations locally, verify PostgreSQL constraints and RLS with pgTAP, then generate public-schema TypeScript definitions into `packages/shared`. Future features import the same generated contract. Application-specific views and domain types can remain in the owning feature.

Generated types reflect table shapes and relationships. PostgreSQL grants and RLS determine the permitted operations for the caller. Review migrations and generated diffs together before deploying.

Everyday development uses the shared hosted Supabase project `gjzoeyockkcafpqniuin`. Configure the same hosted URL and publishable key in each ignored `apps/web/.env.local` and sign in with your existing individual account. Docker is optional for daily work. Run fixture mutations, migrations, security tests and destructive checks on isolated local Supabase or CI. Submit versioned SQL through GitHub PRs. Only Utsav approves and applies hosted migrations.
