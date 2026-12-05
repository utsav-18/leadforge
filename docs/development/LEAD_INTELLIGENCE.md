# Lead Intelligence (Module B)

Muskan Shrivastava owns the lead intelligence slice. See the [onboarding record](LEAD_INTELLIGENCE_ONBOARDING.md) for the approved baseline and environment setup.

## Lead and business views

Open `/leads` after signing in as an active team member. Search by business name, filter by CRM stage or leads assigned to you, and sort by creation date or score. The lead page links to its business profile and Discovery campaign when available. The business profile lists its imported website attributes, sources, and associated leads. Imported attributes describe source records.

The lead page shows the current score projection, its latest recorded breakdown, analysis history, and the latest 25 observations. An unscored lead displays an explicit empty state. A legacy score without a recorded revision displays the score and an explanation that no breakdown exists.

## Read API

The read routes use the existing active-member guard, request-scoped Supabase client, row-level policies, and Phase 2 response envelope. Responses are private and uncached.

| Route                          | Result                                                                                                                                |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/leads`               | Shared lead summaries. Accepts `stage`, `assignedTo`, `q`, `sort`, `limit`, and a filter-scoped `cursor`.                             |
| `GET /api/leads/:id`           | Lead summary, business summary, score revisions when available, and recorded evidence IDs.                                            |
| `GET /api/businesses/:id`      | Business summary, source names, and up to 25 most recent related leads.                                                               |
| `POST /api/leads/:id/analyses` | Accepts `expectedUpdatedAt` and an `Idempotency-Key`. Returns the accepted job with HTTP 202.                                         |
| `GET /api/leads/:id/analyses`  | Accepts `limit` and a lead-scoped `cursor`. Returns job status, observations, score revisions, evidence IDs, and opportunity results. |

The default page size is 25 and the maximum is 100. Newest and oldest sort by creation time and ID. Score order places unscored leads last and uses newest order for ties. List cursors reject incompatible filters and order. The API omits contact fields, notes, and raw evidence payloads.

## Verify locally

Use the [local Supabase runbook](../../supabase/README.md) and [authenticated browser setup](TESTING_STRATEGY.md#local-authenticated-browser-tests). Run `pnpm.cmd test` and `pnpm.cmd test:e2e` with loopback fixture settings. The Intelligence browser test imports synthetic businesses through Discovery, verifies paginated reads and denied access, and opens the lead and business details on a narrow viewport.

## CRM changes in local verification

The lead editor changes one lifecycle stage at a time through `phase2_transition_lead`. Manual contact requires an explicit acknowledgement. Notes and assignment use the existing column grants, active-membership policy, and an update conditional on the observed lead timestamp. The API returns `STALE_VERSION` for obsolete edits. Terminal stages reject further transitions.

`PATCH /api/leads/:id` takes `expectedUpdatedAt` with either `stage` and optional `manualContact`, or `assignedTo` and/or `notes`. Unknown fields are rejected. Unassigning uses `assignedTo: null`. Clearing notes uses `notes: null` or an empty string. Signed-out requests receive a typed authentication error.

## Scoring and coordination

The local `intelligence-v1` calculation takes classified evidence for one lead and analysis. It assigns 65 points to a confirmed missing website, 55 to a confirmed broken website, and 25 to a verified review pain point. Website factors are mutually exclusive. Each factor contributes once and cites up to ten evidence records in stable ID order. Missing, unavailable, or unclassified observations carry no points. A lead without a supported factor stays unscored. This calculation has no database write access.

The synthetic analysis service combines the calculation with the shared deterministic mock provider and structured output validation. It passes only the evidence references supporting the score. Recommendations map the same factors to freelance services and retain the supporting IDs. A malformed summary or foreign evidence reference returns `INVALID_OUTPUT` for the opportunity while preserving the deterministic score result. Run the Intelligence unit tests to exercise this workflow with a synthetic lead. The service runs without a database or a network connection.

## Migration and worker boundary

The coordinator reserved `20261206010000–20261206015959` for Module B. [The forward migration](../../supabase/migrations/20261206010000_lead_intelligence.sql) uses `20261206010000`, after the six baseline migrations through `20261202000300`. It creates `website_analyses`, `lead_score_versions`, a nullable same-lead analysis reference on `lead_signals`, and scoped worker functions. Hosted rollout remains with Utsav after PR review.

1. Submission derives the active actor from Auth, locks the lead, checks its revision, and creates the analysis and queue intent atomically. Replays return the existing job, a changed payload conflicts, and each lead can have one active analysis. An actor can submit up to ten analyses per minute.
2. The separate worker claims an eligible job with a five-minute lease. It retries transient failures up to three attempts with backoff. Missing input, blocked destinations, and unsupported responses produce explicit unavailable results. The web process has member access only and does not fetch websites.
3. The HTTP adapter uses public IPv4 DNS answers and connects to the validated numeric address while retaining the original TLS identity. It checks every redirect, drops query strings, bounds headers, body size, total elapsed time and concurrency, and discards the response body. Its current signals are an HTML response or a page returning HTTP 404 or 410. An imported missing URL alone earns no points. Configure worker egress separately before using public mode.
4. Completion checks the live lease, original lead revision, membership, and evidence references. It publishes the job result, analysis, evidence, score revision and activity transactionally. A failed or unavailable observation preserves a prior score. Score and evidence writes remain unavailable to member sessions.
5. Outreach can consume the read-only lead DTO and analysis history, including persisted score factors and evidence IDs. Discovery continues to own canonical business data and lead admission.

## Walk through the persisted fixture

1. Apply the migrations to a disposable local stack and start the [restricted fixture worker](../../apps/worker/README.md). Start the web app with process-scoped loopback Supabase values.
2. Sign in and import a synthetic business with the website `https://analysis-fixture.example.invalid/` through Discovery. Open its lead from `/leads`.
3. Click **Request analysis**. Expect the queued status to advance to **Succeeded**, with an HTTP 404 observation, a score of **55 / 100**, supporting evidence, a mock opportunity summary, and a website repair recommendation.
4. Qualify the lead and click **Request re-analysis**. After the worker finishes, confirm two revisions in **Analysis history** and the latest score on the lead. A PATCH using the old lead timestamp returns `STALE_VERSION`.
5. Run the browser suite with `LEADFORGE_E2E_INTELLIGENCE=1` while the restricted fixture worker is running. The fixture observer consumes a recorded synthetic response and makes no public requests.
