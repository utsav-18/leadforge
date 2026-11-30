# Database Architecture

Supabase PostgreSQL is the planned primary database. Supabase Auth provides internal identity and Supabase Storage may hold approved generated assets.

## Principles

- This is one internal team application, not a multi-tenant SaaS system.
- Use foreign keys and explicit ownership fields only where justified.
- Add indexes for lead status, campaign, source, follow-up and deduplication queries.
- Keep derived analysis and AI history separate from source records.
- Preserve audit events and external provider state.

## Proposed domains

- Users and team membership
- Businesses and lead records
- Lead signals and enrichment
- Campaigns and discovery runs
- Messages, replies and follow-ups
- Demos
- Proposals and projects
- Events and do-not-contact records

The domain model in [DATABASE_SCHEMA.md](../database/DATABASE_SCHEMA.md) is proposed and not implemented.
