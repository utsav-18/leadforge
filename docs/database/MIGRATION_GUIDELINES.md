# Migration Guidelines

## Required rules

- Store every schema change in `supabase/migrations`.
- Never edit an applied migration.
- Use a forward migration for new behavior.
- Add foreign keys and constraints for relationships.
- Add indexes for demonstrated or documented query patterns.
- Test migration up and rollback where rollback is safe.
- Review production impact and backup requirements.
- Update [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) and [DATA_DICTIONARY.md](DATA_DICTIONARY.md).

## Safe changes

Prefer additive changes, backfill logic and application compatibility before removals or renames. Never modify production records casually. Significant destructive changes require a reviewed migration plan.

## Internal team model

Do not introduce customer workspace or multi-tenant columns unless the product requirement changes from internal use. Supabase RLS must reflect the internal team model and be tested with representative team roles.
