# Migration Guidelines

## Required rules

- Store every schema change in `supabase/migrations`.
- Never edit an applied migration.
- Use a forward migration for new behavior.
- Add foreign keys and constraints for relationships.
- Add indexes for demonstrated or documented query patterns.
- Validate fresh replay and upgrade on a disposable local stack or CI. Never automatically reset any database.
- Review versioned migrations in GitHub PRs. Only Utsav approves and applies hosted changes after an explicit-target dry run.
- Plan recovery for significant or destructive migrations. Routine development does not require manual backup and restore rehearsals.
- Update [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) and [DATA_DICTIONARY.md](DATA_DICTIONARY.md).

## Safe changes

Prefer additive changes, backfill logic and application compatibility before removals or renames. Never modify production records casually. Significant destructive changes require a reviewed migration plan.

## Internal team model

Do not introduce customer workspace or multi-tenant columns unless the product requirement changes from internal use. Supabase RLS must reflect the internal team model and be tested with representative team roles.

## Local verification and type generation

Follow the [Supabase runbook](../../supabase/README.md), then run from the repository root in a UTF-8 shell such as Bash or PowerShell 7:

```bash
npx --yes supabase@3.4.0 test db
npx --yes supabase@3.4.0 gen types typescript --schema public > packages/shared/database.types.ts
pnpm exec prettier --write packages/shared/database.types.ts
```

Check the generator exit status. Review the generated diff, SQL and schema docs together. All three developers review shared database contracts. Keep resets and pgTAP fixtures on disposable local databases.
