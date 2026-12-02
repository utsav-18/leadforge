# Phase 2 Implementation Plan

**Status** Assignments are confirmed. The design awaits implementation approval. Phase 2A delivers design and handoff documents. Implementation, provider activation and migrations require approval.

## Baseline

Planning starts from merged Phase 1 on `main`. Reuse the Next.js App Router, active-member guard, request-scoped Supabase client, generated database types, existing shadcn button and global styles. CI already runs formatting, lint, Next type generation and TypeScript, Vitest, Chromium and local Supabase pgTAP. `/api/health` is the only existing API route. The dashboard lists future modules. The AI, integration and worker directories currently contain documentation and need implementation.

Phase 1 has a shared pipeline, seven deployed tables, and no discovery sessions, evidence jobs, message drafts, external delivery or scheduling. The existing single-open-lead rule spans campaigns. Active members currently have direct column grants on parts of the pipeline, which must be reconciled before enforcing the stricter Phase 2 lifecycle. The existing membership guard redirects for page navigation and returns display information. The shared contract PR needs a reusable server-side membership lookup that returns the verified actor ID and supports JSON 401/403 responses while preserving page redirects. Provider accounts, source retention rights, spending limits, worker credentials and web hosting remain open. See [database changes](../database/PHASE_2_MIGRATION_PLAN.md) and [provider evaluation](../decisions/PHASE_2_PROVIDER_EVALUATION.md).

## Proposed architecture

- Build three vertical slices in `apps/web/src/features/{lead-discovery,lead-intelligence,ai-outreach}` with protected pages and thin Route Handlers. Each owns its UI, server services and tests. Preserve the existing active-profile authorization and run it before feature reads or mutations.
- Use `packages/shared` for reviewed DTOs, Zod schemas, status and event contracts. Keep generated Supabase types separate. Put structured AI operations in `packages/ai` and external adapters in `packages/integrations`. Keep jobs provider-neutral until the scheduler ADR is approved.
- Use PostgreSQL as the durable record of workflow state. A managed runner can wake server-side handlers with opaque resource IDs. Keep a separate `apps/worker` process conditional on runtime isolation or scheduling needs. Persist job intents before dispatch. Reconcile undispatched jobs and use scoped worker operations.
- AI produces recommendations and editable drafts. A developer explicitly approves the exact message version and its intended recipient. Suppression is checked again just before delivery. Start with an owned recipient fixture and a dry-run provider. Keep follow-up scheduling as review reminders until sending policy is approved.

The app remains a modular monolith. Feature services share one database and run under the same active-member application model. The [shared contracts](../api/PHASE_2_CONTRACTS.md) define interfaces, wire shapes, status transitions, jobs, events and fixtures. The [foundation design](PHASE_2_SHARED_FOUNDATION.md) lists the exact candidate code and SQL files to prepare before feature work.

## Vertical workloads

Estimates use focused developer-days with one developer per slice. Complexity is relative to Phase 1.

| Owner                  | Branch                      | Exclusive feature and route boundaries                                                                                                                                                                |
| ---------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Manish Beniwal · A     | `feature/lead-discovery`    | `apps/web/src/features/lead-discovery/`, `apps/web/src/app/(protected)/discovery/`, `apps/web/src/app/api/campaigns/` and `apps/web/src/app/api/discovery-runs/`                                      |
| Muskan Shrivastava · B | `feature/lead-intelligence` | `apps/web/src/features/lead-intelligence/`, protected `leads/` and `businesses/` pages, and `apps/web/src/app/api/{leads,businesses}/` except Outreach-owned route leaves                             |
| Utsav Raj · C          | `feature/ai-outreach`       | `apps/web/src/features/ai-outreach/`, `apps/web/src/app/(protected)/outreach/`, `apps/web/src/app/api/outreach/` and `apps/web/src/app/api/leads/[id]/{outreach-drafts,follow-ups,outreach-history}/` |

| Slice                     | Task                                                                                                      | Effort | Complexity |
| ------------------------- | --------------------------------------------------------------------------------------------------------- | -----: | ---------- |
| A · Discovery             | Campaign editor, lifecycle UI, filters and CSV import interface                                           |      4 | Medium     |
| A · Discovery             | Provider adapter, CSV ingestion validation and candidate DTOs                                             |      4 | High       |
| A · Discovery             | AI keywords, query optimization and category suggestions with editable preview and deterministic fallback |      3 | Medium     |
| A · Discovery             | Normalize fields, resolve reliable identities, persist runs and link campaign provenance                  |      5 | High       |
| A · Discovery             | Job execution, retry/reconciliation and results/history screens                                           |      5 | High       |
| A · Discovery             | Contract, RLS, deduplication and browser tests, runbook                                                   |      4 | Medium     |
| B · Muskan · Intelligence | Pipeline dashboard, business detail and lead detail                                                       |      5 | Medium     |
| B · Muskan · Intelligence | Authorized lead transitions, assignment and conflict handling                                             |      4 | High       |
| B · Muskan · Intelligence | Bounded public website observations, enrichment and analysis job history                                  |      5 | High       |
| B · Muskan · Intelligence | Evidence-backed signals and versioned deterministic score breakdown                                       |      4 | High       |
| B · Muskan · Intelligence | AI opportunity summary with evidence references and human review                                          |      3 | Medium     |
| B · Muskan · Intelligence | Safety, scoring, policy and browser tests, runbook                                                        |      4 | Medium     |
| C · Outreach              | Dashboard, draft editor, approval workflow and history                                                    |      5 | Medium     |
| C · Outreach              | Evidence-based personalized drafting and validation                                                       |      3 | Medium     |
| C · Outreach              | Versioned approval, suppression, send intent and duplicate protection                                     |      5 | High       |
| C · Outreach              | Gmail adapter and official WhatsApp adapter boundary, both with fixtures                                  |      4 | High       |
| C · Outreach              | Follow-up reminders and outcome counters                                                                  |      4 | Medium     |
| C · Outreach              | Suppression, provider and browser tests, operational runbook                                              |      4 | High       |

**Total** 25 days per slice, 75 developer-days. Add 9–12 developer-days for the shared foundation and 6–10 for integration and rollout. Total planning range is 90–97 developer-days. These estimates assume focused work and are not deadlines. At roughly 2.5 available days per developer per week, plan around 13–16 calendar weeks including review and coordination. Exams, provider approval and rollout verification can extend that range. Demo generation, automatic reply detection and unattended follow-up delivery remain deferred.

## Acceptance and milestones

| Milestone                      | Exit criteria                                                                                                                                                                                                                                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M0 · Contracts approved        | Review DTOs, transition matrix, ownership, migration order and fixture versions. Approve provider ADRs or agree on a mock-only release. Freeze shared interfaces before starting vertical PRs.                                                                                                               |
| M1 · Slices work independently | A produces results from synthetic candidates. B explains a fixture score and manages the fixture lead pipeline. C edits, approves and dry-runs fixture outreach. Each passes denied-access tests and runs without another slice, external keys or hosted changes.                                            |
| M2 · Local integration         | Replay Phase 1 plus forward migrations in sequence. Import one accepted result, preserve campaign provenance across duplicate discovery, analyze the lead, score evidence, approve a draft, and record the fake delivery. Repeat dispatch, test recovery after timeouts, and verify opt-out prevents a send. |
| M3 · Deployment review         | All three review shared contracts. Verify local and CI checks, migration rehearsal, hosted authorization, natural-expiry refresh and HTTPS cookies. Confirm provider rights, spending caps, incident owner and explicit canary approval before enabling real delivery.                                       |

A passes when retries and concurrent admissions produce one open lead and results are reproducible from run history. B passes when every score explains its evidence and blocked website fetches safely become unavailable observations. C passes when edits invalidate approval, retries do not send twice, and suppression, wrong recipients and ambiguous outcomes stop dispatch. Each slice ships its UI loading, empty, error and success states, typed API boundary, migration tests, fixtures and operational notes.

For the synthetic integration walkthrough, create a campaign and import two fixture rows for the same business. Normalize and deduplicate them, then replay admission and verify one lead with both run references. Analyze a pre-recorded public-site fixture, collect evidence, compute a versioned score and review the mock AI opportunity. Generate an outreach draft, edit and approve a version, and check the recipient against suppression. Exercise both a blocked send and a replayed fake delivery or manual handoff. Check history, add a review reminder, then record the CRM outcome through the Intelligence transition service. Inject a timeout, a stale approval and a malformed AI response. The browser walkthrough uses no external keys, real contact data or network delivery.

### Suggested part-time checkpoints

- Weeks 1–2 after approval: finalize contracts and share foundation work. Reserve an explicit review and migration replay checkpoint before merge.
- Weeks 3–5: build the UI, API and local fixtures independently. Review contract conformance each week.
- Weeks 6–9: complete module storage, jobs, scoring and approvals. Demo fixture flows and denied paths weekly.
- Weeks 10–12: finish module-specific automation, failure recovery, browser checks and runbooks.
- Weeks 13–16: rehearse the joint workflow, review migrations and prepare rollout. Re-estimate at each checkpoint around college schedules.

**Critical path** M0 → shared job contract and authorization migration → A admission → B evidence DTOs → C approval and send → M2 replay. Use fixtures to parallelize all work before M2. C can draft from a minimal lead and evidence fixture even if B's analysis is unavailable.

## Git and review

The sequence is planning approval → `feature/phase-2-shared-foundation` → reviewed foundation validation → explicit merge approval → three module branches off the same new `main` commit → reviewed module integration. Branches are created only after approval. Manish owns `feature/lead-discovery`, Muskan owns `feature/lead-intelligence`, and Utsav owns `feature/ai-outreach`. Each slice owns its feature folder, route subtree, adapter implementations and migration files. Coordinate shared changes through an agreed rotating integration reviewer and a small separate PR. Shared types, generated schema types, root configuration, auth, shell/navigation and migration ordering are shared review points.

Require a cross-review for every slice and review by all three developers for shared database contracts. Follow the existing [Git workflow](GIT_WORKFLOW.md) and [testing strategy](TESTING_STRATEGY.md). PRs name touched paths, migrations, contract versions, local test commands and deployment prerequisites. Use the shared hosted project for everyday development and isolated local Supabase or CI for test mutations. Only Utsav approves and applies reviewed hosted migrations.

Use small imperative commits and synchronize with updated main before opening or refreshing a PR. Resolve conflicts with the current owner and review shared changes before editing. The coordinator rotates across milestones, keeps the migration timestamp log, and assigns a different reviewer for integration PRs. Auth, the dashboard shell, `apps/web/src/components/ui/`, shared test helpers, contract files, migration ordering and generated database types require coordination. Use module-specific adapter and test files to keep feature PRs independent.
