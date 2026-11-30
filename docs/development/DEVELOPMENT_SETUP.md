# Development Setup

The repository foundation has no application runtime or dependencies. These steps describe the approved setup to prepare during Phase 0.

## Before implementation

1. Read [AGENTS.md](../../AGENTS.md) and [PROJECT_CONTEXT.md](../../PROJECT_CONTEXT.md).
2. Review [SYSTEM_ARCHITECTURE.md](../architecture/SYSTEM_ARCHITECTURE.md).
3. Identify the feature owner and affected modules.
4. Obtain team approval before introducing dependencies or infrastructure.

## Planned setup

- Install Node.js through a team-approved version policy.
- Install and configure a package manager only if an ADR approves monorepo tooling.
- Add the Next.js application inside `apps/web`.
- Add the worker only if background isolation is approved.
- Configure Supabase Auth and PostgreSQL for development.
- Add external integrations behind server-side environment variables.

No setup should connect production credentials or create live integrations during initial repository work.
