# Lead Intelligence (Module B)

Muskan Shrivastava owns the lead intelligence slice. See the [onboarding record](LEAD_INTELLIGENCE_ONBOARDING.md) for the approved baseline and environment setup.

## Lead and business views

Open `/leads` after signing in as an active team member. Search by business name, filter by CRM stage or leads assigned to you, and sort by creation date or score. The lead page links to its business profile and Discovery campaign when available. The business profile lists its imported website attributes, sources, and associated leads. Imported attributes describe source records.

The lead page shows the current score projection, its latest recorded breakdown, analysis history, and the latest 25 observations. An unscored lead displays an explicit empty state. A legacy score without a recorded revision displays the score and an explanation that no breakdown exists.

## Read API

The read routes use the existing active-member guard, request-scoped Supabase client, row-level policies, and Phase 2 response envelope. Responses are private and uncached.

| Route                          | Result                                                                                                                                              |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/leads`               | Shared lead summaries. Accepts `stage`, `assignedTo`, `q`, `sort`, `limit`, and a filter-scoped `cursor`.                                           |
| `GET /api/leads/:id`           | Lead summary, business summary, score revisions when available, and recorded evidence IDs.                                                          |
| `GET /api/businesses/:id`      | Business summary, source names, and up to 25 most recent related leads.                                                                             |
| `POST /api/leads/:id/analyses` | Accepts `expectedUpdatedAt` and an `Idempotency-Key`. Returns the accepted job with HTTP 202.                                                       |
| `GET /api/leads/:id/analyses`  | Accepts `limit` and a lead-scoped `cursor`. Returns job status, observations, score revisions, evidence IDs and summaries, and opportunity results. |

The default page size is 25 and the maximum is 100. Newest and oldest sort by creation time and ID. Score order places unscored leads last and uses newest order for ties. List cursors reject incompatible filters and order. The API omits contact fields, notes, and raw evidence payloads.

## Verify locally

Use the [local Supabase runbook](../../supabase/README.md) and [authenticated browser setup](TESTING_STRATEGY.md#local-authenticated-browser-tests). Run `pnpm.cmd test` and `pnpm.cmd test:e2e` with loopback fixture settings. The Intelligence browser test imports synthetic businesses through Discovery, verifies paginated reads and denied access, and opens the lead and business details on a narrow viewport.

## CRM changes in local verification

The lead editor changes one lifecycle stage at a time through `phase2_transition_lead`. Manual contact requires an explicit acknowledgement. Notes and assignment use the existing column grants, active-membership policy, and an update conditional on the observed lead timestamp. The API returns `STALE_VERSION` for obsolete edits. Terminal stages reject further transitions.

`PATCH /api/leads/:id` takes `expectedUpdatedAt` with either `stage` and optional `manualContact`, or `assignedTo` and/or `notes`. Unknown fields are rejected. Unassigning uses `assignedTo: null`. Clearing notes uses `notes: null` or an empty string. Signed-out requests receive a typed authentication error.

## Scoring and coordination

The local `intelligence-v1` calculation takes classified evidence for one lead and analysis. It assigns 65 points to a confirmed missing website, 55 to a confirmed broken website, and 25 to a verified review pain point. Website factors are mutually exclusive. Each factor contributes once and cites up to ten evidence records in stable ID order. Missing, unavailable, or unclassified observations carry no points. A lead without a supported factor stays unscored. This calculation has no database write access.

The analysis service combines the calculation with the shared deterministic mock provider and structured output validation. The provider receives evidence IDs and timestamps. Response text, URLs, and business contact details stay outside the provider request. Recommendations map scored factors to freelance services and retain the supporting IDs. Missing, duplicate, foreign, or malformed citations block publication. Provider errors follow the bounded retry policy. The hosted worker and fixture worker use the same mock provider.

Publication currently supports the classified HTTP 404 or 410 observation and the existing 55-point broken-website factor. Reachable HTML and unavailable observations produce no new score. Existing legacy scores remain readable, and an unavailable observation preserves the latest published score. The 65-point confirmed missing-website and 25-point review factors pass deterministic scoring tests. Publishing them requires approved ingestion and provenance for confirmed absence and review evidence. A blank imported URL and a review count are insufficient to classify those factors.

## Migration and worker boundary

The coordinator reserved `20261206010000–20261206015959` for Module B. [The deployed migration](../../supabase/migrations/20261206010000_lead_intelligence.sql) uses `20261206010000`, after the six baseline migrations through `20261202000300`. It creates `website_analyses`, `lead_score_versions`, a nullable same-lead analysis reference on `lead_signals`, and scoped worker functions.

1. Submission derives the active actor from Auth, locks the lead, checks its revision, and creates the analysis and queue intent atomically. Replays return the existing job, a changed payload conflicts, and each lead can have one active analysis. An actor can submit up to ten analyses per minute.
2. The separate worker claims an eligible job with a five-minute lease. It retries transient failures up to three attempts with backoff. Missing input, blocked destinations, and unsupported responses produce explicit unavailable results. The web process has member access only and does not fetch websites.
3. The HTTP adapter uses public IPv4 DNS answers and connects to the validated numeric address while retaining the original TLS identity. It rejects IP literals and IPv6 destinations, validates every redirect, drops query strings, and bounds headers, body size, total elapsed time and concurrency. Empty or mismatched response bodies, unsupported types and encodings, and malformed length headers produce unavailable observations. Its current signals are an HTML response or a page returning HTTP 404 or 410. Configure worker egress separately before using public mode.
4. Completion checks the live lease, original lead revision, membership, and evidence references. It publishes the job result, analysis, evidence, score revision and activity transactionally. A failed or unavailable observation preserves a prior score. Score and evidence writes remain unavailable to member sessions.
5. Outreach can consume the read-only lead, business and analysis DTOs. Use the latest successful analysis and verify that its score factors and recommendations cite IDs in that analysis's `evidence` array. Each summary supplies `id`, `analysisId`, `type`, `observation`, `observedAt` and `source`. This scoped read excludes fetched URLs, raw evidence JSON, job leases and contact fields. Discovery continues to own canonical business data and lead admission.

## Hosted deployment verification

Hosted project `gjzoeyockkcafpqniuin` records all seven migrations with zero pending. All 13 application tables have RLS enabled, and all three permanent Auth accounts remain confirmed with active profiles. Hosted read-only SQL checks reached the lead/business join, Discovery runs, website analyses and score versions. Those queries returned zero rows at verification time. Catalog checks confirmed active-member read policies on the Intelligence tables and worker-only access to the claim function. Signed-out Data API requests for leads, Discovery runs, analyses and score versions returned no application data.

The hosted-configured app redirected signed-out requests for `/discovery` and `/leads` to sign-in. Utsav manually confirmed that both pages loaded after signing in with an existing account. This smoke check covered page reads. CRM edits and analysis jobs were outside its scope.

The application omits raw evidence from its responses, but active members retain direct Data API read access to `lead_signals.evidence`. Live observations can store fetched URLs and HTTP status there. Narrow that grant in a reviewed migration and verify sanitized reads before enabling live analysis.

Live analysis still needs a dedicated worker login with only the Intelligence execution role, reviewed DNS and egress isolation, and an owned-site smoke test. Enable `LEADFORGE_INTELLIGENCE_MODE=public` and `LEADFORGE_INTELLIGENCE_EGRESS_READY=1` only after the network review. Publication supports a 55-point broken-website score for HTTP 404/410. The 65-point confirmed missing-website and 25-point verified review factors still need approved evidence ingestion, provenance and publication.

## Walk through the persisted fixture

1. Apply the migrations to a disposable local stack and start the [restricted fixture worker](../../apps/worker/README.md). Start the web app with process-scoped loopback Supabase values.
2. Sign in and import a synthetic business with the website `https://analysis-fixture.example.invalid/` through Discovery. Open its lead from `/leads`.
3. Click **Request analysis**. Expect the queued status to advance to **Succeeded**, with an HTTP 404 observation, a score of **55 / 100**, supporting evidence, a mock opportunity summary, and a website repair recommendation.
4. Qualify the lead and click **Request re-analysis**. After the worker finishes, confirm two revisions in **Analysis history** and the latest score on the lead. A PATCH using the old lead timestamp returns `STALE_VERSION`.
5. Run the browser suite with `LEADFORGE_E2E_INTELLIGENCE=1` while the restricted fixture worker is running. The fixture observer consumes a recorded synthetic response and makes no public requests.
6. To check CRM concurrency in the UI, open the same lead in two tabs. Save new notes and assignment in the first tab. In the second tab, save a change without refreshing and confirm the reload prompt. Then reload, check the manual-contact acknowledgement when moving to **Contacted**, and archive the lead to verify terminal-stage protection.

## Acceptance and review

| Checkpoint                      | Verified in the isolated workflow                                                                                                                                                                                              | Remaining review                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Views and reads              | Protected lead and business pages, search, filters, sorting, narrow viewport, pagination, score breakdowns, evidence and revision history                                                                                      | Dashboard and top navigation expose the module as a preview.                                                                                |
| 2. CRM and persistence          | Compare-and-set edits, qualification, terminal rules, manual contact, legacy score behavior, immutable score revisions, transactional publication and rollback                                                                 | Confirmed missing-website and review pain-point publication need approved evidence intake.                                                  |
| 3. Observations, jobs, AI       | URL and DNS checks, IPv4 pinning with certificate verification, IPv6 exclusion, redirect/time/byte limits, safe failures, leases, bounded retries, duplicate requests, fixture re-analysis, mock citations and recommendations | Verify the deployment network and credential boundary before public mode. Automated network tests use controlled fixtures.                  |
| 4. Verification and integration | Production build, repository unit and pgTAP suites, and authenticated Chromium covering Discovery CSV admission through CRM and re-analysis. Module C read-only data was inspected through the analysis API.                   | Team review and deployed worker verification remain open. Module C delivery and its confirmation event require the Outreach implementation. |

Final local verification on Node.js 24.13.0 and pnpm 10.24.0 passed 122 unit tests, 182 pgTAP assertions and all 11 authenticated Chromium tests against the built app. Formatting, lint, web and worker TypeScript checks, production build and Git diff checks passed.

### Dashboard and navigation

With Utsav's approval, the Lead Intelligence dashboard card and main navigation both link to `/leads`. The **Preview** badge reflects the lead and CRM features and the fixture-based analysis workflow. The navigation highlights Lead Intelligence on the list, lead detail, and linked business profile. On narrow screens, the same navigation sits on its own row under the logo and sign-out action.

### Deployment acceptance

The repository has no provisioned deployment worker or checked-in egress configuration. The maintainer needs to identify the target worker environment, provision a login with only the Intelligence execution role, and provide the network and DNS policy for review. From that runtime, verify allowed traffic to the database, trusted DNS and an owned public HTTP(S) test site. Use controlled destinations to verify DNS resolution and redirect handling, certificate validation with pinned IPv4, and network denial of private, loopback, link-local and metadata ranges, including IPv6. Record the target, policy revision and allow/deny results. Enable the existing public-mode flag only after this check. See the [worker runbook](../../apps/worker/README.md).
