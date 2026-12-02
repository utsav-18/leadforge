# LeadForge Web Application

This workspace package contains the Next.js application and private Supabase authentication.

Run commands from the repository root:

```bash
pnpm dev
pnpm build
pnpm lint
pnpm typecheck
pnpm test
pnpm test:e2e
```

The welcome page and `GET /api/health` are public. Sign in at `/login` to access the active-member dashboard. Follow the [Supabase runbook](../../supabase/README.md) for shared hosted configuration and optional isolated test setup. Use your existing hosted account.

Before changing application code, read [AGENTS.md](../../AGENTS.md), [PROJECT_CONTEXT.md](../../PROJECT_CONTEXT.md) and [FRONTEND_ARCHITECTURE.md](../../docs/architecture/FRONTEND_ARCHITECTURE.md).
