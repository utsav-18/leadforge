# Module C Coding-Agent Prompt

You are implementing Utsav Raj's approved vertical slice. Start only after explicit module approval and after the reviewed shared foundation is merged into main. Branch from that exact foundation commit, then work on the LeadForge Outreach slice in the proposed branch `feature/ai-outreach`. LeadForge is an internal tool for three developers. Read `AGENTS.md`, `SECURITY.md`, `PROJECT_CONTEXT.md`, the [Phase 2 plan](../development/PHASE_2_PLAN.md), [contracts](../api/PHASE_2_CONTRACTS.md) and [migration plan](../database/PHASE_2_MIGRATION_PLAN.md) before starting. Check the branch and active review work before editing. Confirm the approved [shared foundation](../development/PHASE_2_SHARED_FOUNDATION.md) and fixture contract version.

Own `apps/web/src/features/ai-outreach` and outreach routes. Deliver the outreach dashboard, AI-generated editable drafts, versioned approvals, provider adapters with fake delivery, history, review reminders and outcome counts. Read lead and evidence DTOs from Intelligence or synthetic fixtures. Use narrow server-side database permissions and event contracts. Avoid direct updates to Intelligence-owned lead state.

Require explicit human approval of the exact content version, channel and recipient before any delivery. An edit invalidates approval. Capture idempotency and an immutable delivery intent; enforce active membership, suppression, consent and provider restrictions immediately before dispatch. Prevent local races across opt-out and send, and treat uncertain provider outcomes as manual reconciliation. Use Gmail with minimum scope only after an approved owned-recipient test. WhatsApp starts with consent-checked manual handoff and uses only official capabilities if separately approved. Follow-up automation creates reminders and preserves human review.

Provide frontend, backend, AI, automation, database integration, local fixture tests and documentation. Acceptance requires blocked suppressed recipients, invalidated stale approval, one send intent under retries, cancellation after opt-out, safe uncertain outcomes, and a fixture walkthrough from AI draft to fake delivery. Follow [testing strategy](../development/TESTING_STRATEGY.md). Report files, migration order, test results and unresolved questions. Do not send to real prospects, enable unattended or bulk delivery, add vendor accounts or change hosted Supabase without approval.

## Shared implementation prerequisites

Follow [hosted-first onboarding](../development/DEVELOPMENT_SETUP.md) for everyday work. Run migrations, security tests and fixture mutations on isolated local Supabase or CI. Utsav alone approves and applies reviewed hosted migrations.

Apply `supabase/migrations/20261130000200_phase2_shared_foundation.sql` to the local stack. Use `getActiveMemberContext` in `apps/web/src/features/auth/server/membership.ts` for routes and `apps/web/src/lib/phase2/api-errors.ts` for typed failures.

Use the draft, approval and delivery DTOs in `packages/shared/phase2/contracts.ts` and their validators in `schemas.ts`. Use `packages/ai/mock-provider.ts` and the fake adapter in `packages/integrations/phase2/delivery.ts` with the draft and approval fixtures in `apps/web/src/test/phase2-fixtures.ts`. Use `apps/web/src/test/phase2-helpers.ts` for deterministic retry tests. Enqueue `outreach.remind` through `apps/web/src/lib/phase2/jobs.ts` with an open lead ID. Delivery execution stays gated until an approved Outreach migration adds persistent approval and suppression checks.

## Implementation checkpoints

1. Build protected drafts, approvals, preview, history and outcomes. Own `apps/web/src/app/(protected)/outreach/`, `apps/web/src/app/api/outreach/`, and `apps/web/src/app/api/leads/[id]/{outreach-drafts,follow-ups,outreach-history}/`.
2. Use synthetic lead evidence for subject, tone, service suggestion and follow-up draft generation. Validate all output and reject unsupported claims. Add only the approved draft-version, delivery and reminder migration files.
3. Implement frozen version and content/destination confirmation, suppression, approval invalidation, dispatch idempotency and uncertain-then-reconcile states. Use fake delivery and simulate manual WhatsApp handoff and outcome. Follow-up jobs create reminders.
4. Run unit, API, integration, pgTAP, fake provider and browser tests. Demonstrate draft-to-fake-delivery with stale, denied, suppressed and duplicate cases.

Definition of done includes the approved API shape, accessible UI states, local replay and generated-type coordination, passing checks and a reviewed PR with docs. Sync from approved main, use focused commits, and ask the rotating coordinator before touching shared files. Wait for separate commit, push and merge approval when those operations have not been authorized.
