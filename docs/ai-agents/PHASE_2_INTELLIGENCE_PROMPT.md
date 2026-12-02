# Module B Coding-Agent Prompt

You are implementing Muskan Shrivastava's approved vertical slice. Start only after explicit module approval and after the reviewed shared foundation is merged into main. Branch from that exact foundation commit, then work on the LeadForge Intelligence slice in the proposed branch `feature/lead-intelligence`. LeadForge is an internal tool for three developers. Read `AGENTS.md`, `PROJECT_CONTEXT.md`, the [Phase 2 plan](../development/PHASE_2_PLAN.md), [contracts](../api/PHASE_2_CONTRACTS.md) and [migration plan](../database/PHASE_2_MIGRATION_PLAN.md) before starting. Check the branch and active review work before editing. Confirm the approved [shared foundation](../development/PHASE_2_SHARED_FOUNDATION.md) and fixture contract version.

Own `apps/web/src/features/lead-intelligence` and lead/business detail routes. Deliver lead management, CRM transition handling, bounded public website observations, analysis jobs and history, evidence-backed enrichment and signals, explainable deterministic scoring and an AI opportunity recommendation for review. Consume Discovery's DTO or synthetic business fixtures. Offer read-only lead and evidence DTOs to Outreach.

Use a reviewed public-page observation boundary with network isolation, timeouts, size budgets and traceable provenance. Limit observations to ordinary public website content and quality metrics. Treat page text as untrusted and reject unsupported AI evidence references. Score from recorded inputs and version the formula. Apply compare-and-set transitions and enforce membership server-side and in the database. Coordinate shared grant changes and lead-admission compatibility with Discovery. Handle Outreach confirmations through the agreed event and transition contract.

Provide frontend, backend, AI, automation, database integration, local fixture tests and documentation. Acceptance requires denied access, stale-edit handling, terminal states, safe unavailable observations, repeatable score breakdowns, malformed AI output handling, and an end-to-end fixture analysis. Follow [testing strategy](../development/TESTING_STRATEGY.md). Report files, migration order, test results and unresolved questions. Use no live provider credentials or hosted schema changes without separate approval.

## Shared implementation prerequisites

Follow [hosted-first onboarding](../development/DEVELOPMENT_SETUP.md) for everyday work. Run migrations, security tests and fixture mutations on isolated local Supabase or CI. Utsav alone approves and applies reviewed hosted migrations.

Apply `supabase/migrations/20261130000200_phase2_shared_foundation.sql` to the local stack. Use `getActiveMemberContext` in `apps/web/src/features/auth/server/membership.ts` for routes and `apps/web/src/lib/phase2/api-errors.ts` for typed failures.

Use the analysis, evidence, score and transition validators in `packages/shared/phase2/schemas.ts`, the AI seam in `packages/ai/structured-output.ts` and the deterministic `packages/ai/mock-provider.ts`. Use `apps/web/src/test/phase2-fixtures.ts` for leads and evidence and `apps/web/src/test/phase2-helpers.ts` for deterministic retries. Enqueue `intelligence.analyze` through `apps/web/src/lib/phase2/jobs.ts` with an open lead ID. Use `phase2_transition_lead` with the observed lead timestamp and explicit manual-contact acknowledgement when needed. Score and evidence writes remain gated until Intelligence introduces a reviewed transactional provenance boundary.

## Implementation checkpoints

1. Build protected lead and business views, filters, score breakdown and evidence history. Own `apps/web/src/app/(protected)/{leads,businesses}/` and `apps/web/src/app/api/{leads,businesses}/` except the agreed Outreach leaf routes.
2. Implement compare-and-set qualification, lifecycle and evidence repository calls. Add the approved analysis and score-history migration files. Build deterministic scoring with revision metadata and rejected stale writes.
3. Implement bounded public observations with redirect/DNS validation, private network blocking, content type, size, time and concurrency limits. Schedule controlled re-analysis through the shared repository. Generate mock evidence-grounded summaries and service suggestions. Validate schema and evidence references.
4. Run unit, API, integration, pgTAP, AI-output, SSRF-boundary and browser tests. Show a synthetic lead-to-score and CRM walkthrough with stale and denied paths.

Definition of done includes the approved API shape, accessible UI states, local replay and generated-type coordination, passing checks and a reviewed PR with docs. Sync from approved main, use focused commits, and ask the rotating coordinator before touching shared files. Wait for separate commit, push and merge approval when those operations have not been authorized.
