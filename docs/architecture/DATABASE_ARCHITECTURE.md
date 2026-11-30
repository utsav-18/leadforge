# Database Architecture

Supabase PostgreSQL contains one shared pipeline. Supabase Auth owns identities and a separately approved `profiles` row controls access. An active developer can read active profiles, read and write pipeline data and add suppression entries. Activity records are visible read-only. Security audit records and membership writes are reserved for trusted database maintainers.

The RLS predicate lives in a schema outside the Data API. It queries the current caller's profile with explicitly scoped security-definer access and an empty search path, avoiding recursion. PostgreSQL grants block destructive operations and writes to protected provenance fields. A fresh membership check on every protected database statement enforces revocation even when a user still has a token.

See [schema](../database/DATABASE_SCHEMA.md), [dictionary](../database/DATA_DICTIONARY.md) and [migration guidelines](../database/MIGRATION_GUIDELINES.md). Discovery runs, AI analysis history, outreach, demos, proposals, projects and Storage integration are future work.
