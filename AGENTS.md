# LeadForge Agent Instructions

## Purpose and constraint

LeadForge is an internal AI-assisted lead generation and freelance operations platform for a three-person development team. It is not a SaaS product. Never add subscriptions, paid plans, multi-tenant customer workspaces, billing, public onboarding, white-labeling or marketplace features.

Before significant work, read [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md). Before changing a subsystem, read its architecture document and inspect existing implementation. If documentation conflicts with code, investigate and report the conflict; do not silently choose one side.

## Hosted-first development

Everyday development uses the shared hosted Supabase project `gjzoeyockkcafpqniuin`. Configure the same hosted URL and publishable key in each ignored `apps/web/.env.local` and sign in with your existing individual account. Docker is optional for daily work. Run fixture mutations, migrations, security tests and destructive checks on isolated local Supabase or CI. Submit versioned SQL through GitHub PRs. Only Utsav approves and applies hosted migrations.

Keep existing developer accounts, passwords and memberships during onboarding. Never automatically apply hosted migrations or reset any database. Plan recovery for significant or destructive changes. Use synthetic fixtures and mock AI. Real outreach delivery requires explicit approval.

## Planned stack

- Next.js App Router, TypeScript, Tailwind CSS and shadcn/ui
- Next.js Route Handlers; separate Node.js worker only if justified
- Supabase Auth, PostgreSQL and Storage
- Trigger.dev, Inngest or BullMQ; no provider is selected until an ADR is approved
- OpenAI or Claude through a central provider abstraction
- Gmail API and the official Meta WhatsApp Cloud API
- Sentry and Telegram as planned operational integrations

Do not install dependencies or implement infrastructure unless the task explicitly authorises implementation.

## General coding rules

- TypeScript strict mode; use clear names and small focused modules.
- Inspect existing code before editing and follow established patterns.
- Implement only the requested scope; do not modify unrelated files.
- Never assume a feature exists; verify the repository tree and implementation.
- Reuse components, utilities, API contracts and database models; do not duplicate services or schemas.
- Avoid unnecessary abstractions and dependencies.
- Never overwrite another developer's work without understanding its purpose.
- Report assumptions, unresolved decisions and file conflicts.
- Never hardcode or commit API keys, passwords or credentials.

## Folder ownership

- `apps/web`: user interfaces and Next.js request handling.
- `apps/worker`: long-running and scheduled jobs only.
- `packages/shared`: cross-app types and genuinely shared utilities.
- `packages/ai`: provider abstraction, prompts and structured AI outputs.
- `packages/integrations`: external provider clients and adapters.
- `supabase/migrations`: version-controlled database changes.
- `docs`: maintained product and engineering documentation.

Ownership is feature-based, not permanent frontend/backend specialization. All developers are full-stack.

## Frontend

- Use responsive, accessible, typed components.
- Cover loading, empty, success and error states.
- Keep API calls and external provider concerns out of presentational components.
- Use the agreed design system; do not create a second component system.

## Backend

- Validate input at boundaries and return typed responses.
- Separate route handling from business logic.
- Use authentication and authorization for every internal endpoint.
- Apply rate limits to sensitive or expensive operations.
- Centralise provider, job, retry and error handling.

## Database

- Add version-controlled migrations; never edit applied migrations.
- Review foreign keys, unique constraints and indexes.
- Do not apply or modify production data casually.
- Supabase RLS must match the internal team model; do not invent multi-tenancy.
- Update schema and data dictionary documentation with migrations.

## AI

- Use a central AI service and validate structured outputs.
- Never trust generated outreach or analysis without validation.
- Keep model-specific logic, prompts and parsing in the AI package.
- Handle retries, timeouts, usage and failures.
- Human approval is required where the product requires review.

## APIs and integrations

- Use stable, documented route contracts and explicit error shapes.
- Keep provider credentials server-side.
- Prefer official APIs and supported public sources.
- Do not use unofficial WhatsApp automation or browser bots.
- Record external actions where auditability or retry safety requires it.

## Security

- Read [SECURITY.md](SECURITY.md) before handling credentials or personal data.
- Use least-privilege permissions and environment variables.
- Never log secrets or unnecessary contact data.
- Maintain do-not-contact, unsubscribe and deletion behavior.
- Label demo designs clearly and never present them as official business websites.

## Testing and definition of done

Use the smallest relevant test set, then expand for changed boundaries. For future implementation:

- Unit-test isolated logic.
- Integration-test external boundaries with mocks or controlled fixtures.
- API-test request validation and authorization.
- Component-test important UI states.
- Add end-to-end coverage for critical workflows.
- Test background jobs, retries and failure paths.

A change is done when requested behavior works, relevant tests pass, no unrelated files changed, security and privacy requirements are preserved, documentation is current, assumptions are disclosed, and the reviewer has sufficient context.

## Git and parallel work

- Read [CONTRIBUTING.md](CONTRIBUTING.md) and [GIT_WORKFLOW.md](docs/development/GIT_WORKFLOW.md).
- Work on isolated feature branches.
- Agree on API and database contracts before parallel implementation.
- Avoid concurrent edits to the same files.
- Use pull requests and obtain cross-review.
- Never merge unreviewed or failing work.

## Agent startup

1. Read this file and [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).
2. Read [TEAM.md](TEAM.md).
3. Inspect the repository tree and relevant architecture.
4. Inspect existing implementation and check overlapping work.
5. Identify feature ownership and dependencies.
6. Create a short implementation plan.
7. Make only the requested changes.
8. Run relevant checks.
9. Update documentation.
10. Report modified files, decisions, tests and remaining questions.

## Application commands

- `pnpm dev` starts the Next.js application.
- `pnpm build` creates the production build.
- `pnpm lint` runs ESLint.
- `pnpm typecheck` runs strict TypeScript checks.
- `pnpm test` runs Vitest unit tests.
- `pnpm test:e2e` runs the Playwright Chromium smoke test.

## Isolated database test commands

- `npx --yes supabase@3.4.0 start` starts local Auth and PostgreSQL.
- `npx --yes supabase@3.4.0 test db --local` runs constraint and RLS tests against local Supabase.
- Follow [developer onboarding](docs/development/DEVELOPMENT_SETUP.md) to configure the app and run local checks.
- Follow the [Supabase runbook](supabase/README.md) for account provisioning and the [migration guidelines](docs/database/MIGRATION_GUIDELINES.md) for shared types.
