# Module A Coding-Agent Prompt

You are implementing Manish Beniwal's approved vertical slice. Start only after explicit module approval and after the reviewed shared foundation is merged into main. Branch from that exact foundation commit, then work on the LeadForge Discovery slice in the proposed branch `feature/lead-discovery`. LeadForge is an internal tool for three developers. Read `AGENTS.md`, `PROJECT_CONTEXT.md`, the [Phase 2 plan](../development/PHASE_2_PLAN.md), [contracts](../api/PHASE_2_CONTRACTS.md) and [migration plan](../database/PHASE_2_MIGRATION_PLAN.md) before starting. Check the branch and active review work before editing. Confirm the approved [shared foundation](../development/PHASE_2_SHARED_FOUNDATION.md) and fixture contract version.

Own `apps/web/src/features/lead-discovery` and campaign/discovery route subtrees. Deliver campaign management, location/industry filters, synthetic provider integration, editable AI keyword suggestions, durable run jobs and history, and transactional business/lead admission. Keep provider reads rights-aware. Use the shared active-member boundary and proposal-approved DTOs. Implement and test with synthetic sources even if no other feature is available.

Coordinate creation of discovery tables and identity mappings through the migration owner. Call the shared admission operation under the existing one-open-lead rule. Never merge businesses solely on shared phone or fuzzy match. Preserve run and campaign provenance for repeated discovery. Leave existing lead scoring and lifecycle changes to Intelligence. Keep shared-package, dashboard navigation and generated types changes in a reviewed integration PR.

Provide frontend, backend, AI, automation, database integration, local fixture tests and documentation. Acceptance requires loading, empty, error and success states; authorization failures; duplicate identities and shared phone coverage; safe retry and reconciliation; and a local browser walkthrough with fake candidates. Follow [testing strategy](../development/TESTING_STRATEGY.md). Report files, migration order, test results, provider prerequisites and unresolved questions. Use no live credentials, paid services, hosted database changes or outreach operations without separate approval.

## Shared implementation prerequisites

Follow [hosted-first onboarding](../development/DEVELOPMENT_SETUP.md) for everyday work. Run migrations, security tests and fixture mutations on isolated local Supabase or CI. Utsav alone approves and applies reviewed hosted migrations.

Apply `supabase/migrations/20261130000200_phase2_shared_foundation.sql` to the local stack. Use `getActiveMemberContext` in `apps/web/src/features/auth/server/membership.ts` for routes and `apps/web/src/lib/phase2/api-errors.ts` for typed failures.

Use `packages/shared/phase2/contracts.ts` and `schemas.ts` for campaign, identity and run DTOs. Use `packages/integrations/phase2/discovery.ts` and `packages/ai/mock-provider.ts` for offline discovery and keyword output. Take synthetic businesses and candidate fixtures from `apps/web/src/test/phase2-fixtures.ts` and use `apps/web/src/test/phase2-helpers.ts` for fake time and job retries. Enqueue `discovery.run` through `apps/web/src/lib/phase2/jobs.ts` with the active campaign ID. Use `phase2_admit_lead` for controlled admission after the foundation migration. Keep provider reconciliation and any new resource persistence in the Discovery slice.

## Implementation checkpoints

1. Build protected Discovery pages and filters with shared UI and synthetic candidates. Own `apps/web/src/app/(protected)/discovery/` and `apps/web/src/app/api/{campaigns,discovery-runs}/`.
2. Add reviewed CSV parsing with row and field limits, explicit parse errors and source review. Normalize identities using the shared contract. Add editable AI keyword, query and category suggestions with validated output and mock fallback.
3. Add the Discovery migration files assigned by the coordinator. Implement campaign-run history, progress, idempotent scheduling and retry. Confirm business admission preserves campaign associations and the single open lead.
4. Run unit, API, integration, pgTAP, mock and browser tests. Show a synthetic CSV-to-history walkthrough. Verify unauthorized or inactive callers are denied and concurrency preserves one open lead.

Definition of done includes the approved API shape, accessible UI states, local replay and generated-type coordination, passing checks and a reviewed PR with docs. Sync from approved main, use focused commits, and ask the rotating coordinator before touching shared files. Wait for separate commit, push and merge approval when those operations have not been authorized.
