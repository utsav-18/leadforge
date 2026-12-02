# Phase 2 Shared Foundation Design

**Approval gate** The implementation is available for review on `feature/phase-2-shared-foundation`. Obtain review and explicit merge approval before cutting the three module branches from the same resulting main commit.

## Implementation handoff

The shared foundation is merged and deployed. It supplies the files below. The forward migration is `supabase/migrations/20261130000200_phase2_shared_foundation.sql`. Use `getActiveMemberContext` from the membership module in JSON APIs and the existing `requireMember` helper for page redirects. Use `enqueueMemberJob` and `getMemberJob` with the authenticated request client. Workers have a private, no-login capability role for lease claim and completion. A runtime login and hosted grants are a separate deployment decision.

The job RPC accepts an active campaign ID for `discovery.run` and an open lead ID for `intelligence.analyze` and `outreach.remind`. The delivery kind is reserved in contracts. The queue rejects it until the approved Outreach migration adds its approval and suppression boundary. Job status lookups are scoped to the enqueue actor.

The existing pinned Zod version is declared in the private shared workspace so Node and TypeScript can resolve it from shared schemas. There are no provider SDKs or new third-party package versions.

## Minimum scope

Freeze the contract version, error codes, pagination, identity rules, lead transitions, approval semantics and synthetic fixture shapes in the [shared contracts](../api/PHASE_2_CONTRACTS.md). The code should make each module able to run locally without another module or an external key.

| Foundation file                                                                             | Responsibility and evidence of completion                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packages/shared/phase2/contracts.ts` and `schemas.ts`                                      | Shared DTOs and strict Zod validation for API envelopes, IDs, filters, lead state, evidence, approval and delivery results. Keep generated database row types separate.                                                                      |
| `packages/shared/phase2/jobs.ts` and `events.ts`                                            | Job and event envelopes, versioned payload validators and explicit transition rules. Keep record storage and workers outside the DTO package.                                                                                                |
| `packages/ai/structured-output.ts` and `mock-provider.ts`                                   | Provider interface, output validation and deterministic operations for keywords, opportunity analysis and drafts. Use valid outputs, invalid schema and rejection fixtures. Leave feature prompts and real adapters to approved module PRs.  |
| `packages/integrations/phase2/discovery.ts` and `delivery.ts`                               | Typed DiscoveryProvider and DeliveryProvider seams with mock discovery and fake delivery implementations. No SDK client or external network path in the initial adapters.                                                                    |
| `apps/web/src/features/auth/server/membership.ts`                                           | Share a server-side Auth and active-profile lookup that returns an actor UUID and typed unauthorized versus inactive results. Keep the existing page redirects and sign-out behavior.                                                        |
| `apps/web/src/lib/phase2/api-errors.ts`, `jobs.ts` and `events.ts`                          | Typed error mapping, authenticated job enqueue/status calls and a validated activity reader. The private SQL functions handle claim, completion and trusted event append.                                                                    |
| `apps/web/src/test/phase2-fixtures.ts` and `phase2-helpers.ts`                              | Synthetic IDs, business, lead, evidence, versioned draft, denial, duplicate and uncertain outcomes. Test app membership and fake time without production settings.                                                                           |
| `supabase/migrations/20261130000200_phase2_shared_foundation.sql`                           | Forward-only job and event changes and narrow write boundaries from the [migration plan](../database/PHASE_2_MIGRATION_PLAN.md). Lead edits advance the timestamp used by the transition check. Leave module-owned tables to their branches. |
| `supabase/tests/database/phase2_shared_foundation.test.sql` and colocated `*.test.ts` files | Test inactive and anonymous denial, direct-write denial, legal transitions, actor identity, constraint and rollback behavior, leasing, idempotency and forged-event denial.                                                                  |
| `packages/shared/database.types.ts` and relevant database docs                              | Regenerate once from local replay after review and record migration order. Adjust `apps/web/tsconfig.json` only if reviewed imports need it.                                                                                                 |

The foundation does not implement campaign or CRM screens, website fetches, scoring formulas, outreach drafts and approvals storage, real sending, production scheduler configuration or a new deployment service. A scoped repository implementation can run in-process for local tests. The future runner integration requires an ADR and controlled credentials.

## Order, effort and acceptance

| Work                                                             |           Estimate |
| ---------------------------------------------------------------- | -----------------: |
| Contract schemas, fixture vocabulary and error mapping           | 2–3 developer-days |
| Provider seams, mock adapters, fixtures and fake clock           |   2 developer-days |
| Shared membership helper, grant changes, job and event storage   | 3–4 developer-days |
| Clean replay, upgrade rehearsal, security tests and cross-review | 2–3 developer-days |

**Total** 9–12 developer-days, additional to the earlier 6–10 developer-days for module integration and rollout. Rotate the coordination lead at each milestone. Each developer reviews the contract package, migration and shared test fixtures. Split contract fixtures, database authorization and runtime seams among all three before assigning the foundation work.

Completion requires a branch with peer-reviewed contracts and SQL, a schema replay and Phase 1 upgrade, generated types from the replay, passed lint/typecheck/Vitest/build/Chromium/pgTAP, and passing existing sign-in and active/inactive behavior. Demonstrate an in-process job retry, duplicate enqueue, lease expiry, stale completion, event actor integrity and no direct stage/score/evidence bypass. Before merging, cross-check the module prompts against the final contract version and confirm both CI jobs pass. Production migration remains separately gated.
