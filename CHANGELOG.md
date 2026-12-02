# Changelog

All notable documentation and repository changes should be recorded here.

## Unreleased

- Added the Phase 0 Next.js application foundation.
- Added pnpm workspace, TypeScript, Tailwind, shadcn/ui, Zod and test tooling.
- Added `/api/health` and a minimal LeadForge welcome page.
- Added GitHub Actions CI and foundation ADRs.

- Added the LeadForge repository engineering foundation.
- Added product, architecture, development, database, AI-agent and operations documentation.
- Added pull request and issue templates.
- Added private Supabase login, sign-out, session handling and an active-member dashboard.
- Added the shared pipeline, RLS, restricted grants, database tests and CI coverage.
- Documented account provisioning, local Supabase and shared type generation.
- Added Lead Discovery campaigns: lifecycle-enforcing migration, `/api/campaigns` routes, editable keyword suggestions with deterministic fallback, CSV import review and protected Discovery pages.
- Applied the shared strict TypeScript base configuration to the web app.
- Added Lead Discovery runs: run, candidate and source-identity tables, transactional admission with suppression and lead limits, idempotent campaign creation and runs, CSV imports, run history with resume, and the Discovery runbook.
- Redesigned the sign-in page, public landing page, app shell, dashboard and Discovery pages with LeadForge brand tokens, active navigation, loading skeletons and empty states. Sign-in keeps the email after a failed attempt, focuses the password for retry, offers a show/hide toggle and Caps Lock warning, and explains that accounts are provisioned by the maintainer.
