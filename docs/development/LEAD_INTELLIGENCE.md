# Lead Intelligence (Module B)

Muskan Shrivastava owns the lead intelligence slice. See the [onboarding record](LEAD_INTELLIGENCE_ONBOARDING.md) for the approved baseline and environment setup.

## Lead and business views

Open `/leads` after signing in as an active team member. Search by business name, filter by CRM stage or leads assigned to you, and sort by creation date or score. The lead page links to its business profile and Discovery campaign when available. The business profile lists its imported website attributes, sources, and associated leads. Imported attributes describe source records.

The lead page shows the current score projection and the latest 25 recorded observations. An unscored lead displays an explicit empty state. A legacy score without a recorded revision displays the score and an explanation that no breakdown exists. Analysis revisions and evidence-backed scoring require the coordinated storage and provenance operations described in the [migration plan](../database/PHASE_2_MIGRATION_PLAN.md).

## Read API

The read routes use the existing active-member guard, request-scoped Supabase client, row-level policies, and Phase 2 response envelope. Responses are private and uncached.

| Route                     | Result                                                                                                    |
| ------------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET /api/leads`          | Shared lead summaries. Accepts `stage`, `assignedTo`, `q`, `sort`, `limit`, and a filter-scoped `cursor`. |
| `GET /api/leads/:id`      | Lead summary, business summary, score revisions when available, and recorded evidence IDs.                |
| `GET /api/businesses/:id` | Business summary, source names, and up to 25 most recent related leads.                                   |

The default page size is 25 and the maximum is 100. Newest and oldest sort by creation time and ID. Score order places unscored leads last and uses newest order for ties. List cursors reject incompatible filters and order. The API omits contact fields, notes, and raw evidence payloads.

## Verify locally

Use the [local Supabase runbook](../../supabase/README.md) and [authenticated browser setup](TESTING_STRATEGY.md#local-authenticated-browser-tests). Run `pnpm.cmd test` and `pnpm.cmd test:e2e` with loopback fixture settings. The Intelligence browser test imports synthetic businesses through Discovery, verifies paginated reads and denied access, and opens the lead and business details on a narrow viewport.

## CRM changes in local verification

The lead editor changes one lifecycle stage at a time through `phase2_transition_lead`. Manual contact requires an explicit acknowledgement. Notes and assignment use the existing column grants, active-membership policy, and an update conditional on the observed lead timestamp. The API returns `STALE_VERSION` for obsolete edits. Terminal stages reject further transitions.

`PATCH /api/leads/:id` takes `expectedUpdatedAt` with either `stage` and optional `manualContact`, or `assignedTo` and/or `notes`. Unknown fields are rejected. Unassigning uses `assignedTo: null`. Clearing notes uses `notes: null` or an empty string. Signed-out requests receive a typed authentication error.

## Scoring and coordination

The local `intelligence-v1` calculation takes classified evidence for one lead and analysis. It assigns 65 points to a confirmed missing website, 55 to a confirmed broken website, and 25 to a verified review pain point. Website factors are mutually exclusive. Each factor contributes once and cites up to ten evidence records in stable ID order. Missing, unavailable, or unclassified observations carry no points. A lead without a supported factor stays unscored. This calculation has no database write access.

The synthetic analysis service combines the calculation with the shared deterministic mock provider and structured output validation. It passes only the evidence references supporting the score. Recommendations map the same factors to freelance services and retain the supporting IDs. A malformed summary or foreign evidence reference returns `INVALID_OUTPUT` for the opportunity while preserving the deterministic score result. Run the Intelligence unit tests to exercise this workflow with a synthetic lead. The service runs without a database or a network connection.

## Integration proposal for team review

Migration timestamps and cross-slice security approval are pending. The proposal adds `website_analyses`, an analysis reference on `lead_signals`, and `lead_score_versions`. The production analysis routes, job dispatch, revision history, and score publication depend on this proposal.

1. **Submission.** In one transaction, derive the actor from the signed-in active member, lock the open lead, and compare its expected revision. Create the analysis intent and queue job together. Scope the idempotency key to the actor and operation. Return the existing job for the same request and reject a different payload using that key. Only jobs with a matching analysis intent are eligible for Intelligence processing.
2. **Observation.** Review the isolation boundary before enabling public fetches. Use ordinary HTTP(S) page reads with a validated and pinned public destination, revalidate every redirect, deny private and reserved destinations, and bound content type, bytes, elapsed time, and concurrency. Record unavailable results with a safe reason and no score contribution.
3. **Completion.** Give the approved worker execute access only. Validate the job kind, worker claim, unexpired lease, intent, expected lead revision and evidence ownership before publishing. Reject late or stale completions without changing the score. Write the approved evidence, score revision, current score projection, job result and `lead.analysis.finished` event in one transaction. Preserve the prior published revision on a failed observation.
4. **Read and verify.** Return revisions with filter-scoped pagination and evidence IDs from the same analysis. Keep direct score, evidence, and audit writes revoked. Cover anonymous and inactive reads, lease expiry, duplicate submission, concurrent completion, stale revisions, cross-lead evidence, rollback, and compatibility with Discovery admission. Coordinate generated types after review.

Utsav and the integration reviewer need to allocate the migration timestamp and approve the shared job, event, and grant boundaries. Confirm admission compatibility with Manish and the evidence DTO with Outreach. The independent fixture workflow can be tested before those decisions.
