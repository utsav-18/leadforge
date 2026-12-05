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
