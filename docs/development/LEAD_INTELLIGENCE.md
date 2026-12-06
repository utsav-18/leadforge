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

HTTP 404 or 410 remains the worker-verified 55-point broken-website factor. The completion migrations add maintainer approval for the 65-point confirmed missing-website and 25-point verified review factors. A revision includes each supported factor once, with at most one website factor. A verified reachable website supersedes either website factor and retains any approved review factor. A lead with no remaining factor becomes unscored. Unavailable observations preserve the latest published score. Historical revisions remain available.

### Manual evidence workflow

Open a lead and use **Manual evidence** to submit a stable HTTPS source permalink and verification notes. For missing websites, use an explicit business statement or a reliable, permitted business source and document how you confirmed absence. A blank URL alone is insufficient. For review pain points, use a real customer review, verify that it concerns the same business, and summarize the relevant issue without copying review text or personal details. A rating or review count is insufficient. The app never fetches these source references.

The submitter can see their own proposals. Only the database-designated active maintainer can see the full inbox and approve or reject. The maintainer must independently check the source, finding and permitted reuse and record the decision rationale. Approved decisions publish a revision atomically. Rejected decisions keep the audit history and publish no score. The application cannot establish the truth or usage rights of external evidence by itself.

### Completion rollout

Utsav reviews and applies `20261206010100_intelligence_evidence_security.sql` followed by `20261206010200_intelligence_evidence_publication.sql` after an explicitly targeted dry run and local/CI verification. The first migration replaces broad evidence table reads with a column allowlist. The second installs the approval workflow and keeps provenance in private storage. Roll out the application after these migrations.

From the SQL Editor on the intended project, Utsav assigns the approval capability to his existing verified Auth UUID. Verify the account in Authentication and confirm its active profile before using the following statement with the actual UUID in place of the placeholder. The singleton fails closed until assigned. Normal web sessions cannot change it.

```sql
insert into leadforge_private.intelligence_approver (profile_id)
select p.id from public.profiles p
join auth.users u on u.id = p.id
where p.id = '<verified-maintainer-auth-uuid>'::uuid
  and p.is_active and u.email_confirmed_at is not null
returning profile_id;
```

Confirm exactly one returned row. Verify active submission permissions, maintainer-only decisions, and raw evidence denial using a local fixture and the hosted catalog. Production deployment and worker activation remain separate approvals.

## Migration and worker boundary

The coordinator reserved `20261206010000–20261206015959` for Module B. [The deployed migration](../../supabase/migrations/20261206010000_lead_intelligence.sql) uses `20261206010000`, after the six baseline migrations through `20261202000300`. It creates `website_analyses`, `lead_score_versions`, a nullable same-lead analysis reference on `lead_signals`, and scoped worker functions.

1. Submission derives the active actor from Auth, locks the lead, checks its revision, and creates the analysis and queue intent atomically. Replays return the existing job, a changed payload conflicts, and each lead can have one active analysis. An actor can submit up to ten analyses per minute.
2. The separate worker claims an eligible job with a five-minute lease. It retries transient failures up to three attempts with backoff. Missing input, blocked destinations, and unsupported responses produce explicit unavailable results. The web process has member access only and does not fetch websites.
3. The HTTP adapter uses public IPv4 DNS answers and connects to the validated numeric address while retaining the original TLS identity. It rejects IP literals and IPv6 destinations, validates every redirect, drops query strings, and bounds headers, body size, total elapsed time and concurrency. Empty or mismatched response bodies, unsupported types and encodings, and malformed length headers produce unavailable observations. Its current signals are an HTML response or a page returning HTTP 404 or 410. Configure worker egress separately before using public mode.
4. Completion checks the live lease, original lead revision, membership, website snapshot, and evidence references. Changing the business website while a job is in flight cancels that job without publishing evidence or a score. Valid completion publishes the job result, analysis, evidence, score revision and activity transactionally. A failed or unavailable observation preserves a prior score. Score and evidence writes remain unavailable to member sessions.
5. Outreach can consume the read-only lead, business and analysis DTOs. Use the latest successful analysis and verify that its score factors and recommendations cite IDs in that analysis's `evidence` array. Each summary supplies `id`, `analysisId`, `type`, `observation`, `observedAt` and `source`. This scoped read excludes fetched URLs, raw evidence JSON, job leases and contact fields. Discovery continues to own canonical business data and lead admission.

## Hosted deployment verification

Hosted project `gjzoeyockkcafpqniuin` records all seven migrations with zero pending. All 13 application tables have RLS enabled, and all three permanent Auth accounts remain confirmed with active profiles. Hosted read-only SQL checks reached the lead/business join, Discovery runs, website analyses and score versions. Those queries returned zero rows at verification time. Catalog checks confirmed active-member read policies on the Intelligence tables and worker-only access to the claim function. Signed-out Data API requests for leads, Discovery runs, analyses and score versions returned no application data.

The hosted-configured app redirected signed-out requests for `/discovery` and `/leads` to sign-in. Utsav manually confirmed that both pages loaded after signing in with an existing account. This smoke check covered page reads. CRM edits and analysis jobs were outside its scope.

At the initial Module B deployment, active members retained direct Data API read access to `lead_signals.evidence` even though application responses omitted it. The completion rollout above closes that direct grant and preserves the existing sanitized read contract.

Live analysis still needs a dedicated worker login, reviewed DNS and egress isolation, and an owned-site smoke test. Follow the [worker runbook](../../apps/worker/README.md) after separate activation approval.

## Walk through the persisted fixture

1. Apply the migrations to a disposable local stack and start the [restricted fixture worker](../../apps/worker/README.md). Start the web app with process-scoped loopback Supabase values.
2. Sign in and import a synthetic business with the website `https://analysis-fixture.example.invalid/` through Discovery. Open its lead from `/leads`.
3. Click **Request analysis**. Expect the queued status to advance to **Succeeded**, with an HTTP 404 observation, a score of **55 / 100**, supporting evidence, a mock opportunity summary, and a website repair recommendation.
4. Qualify the lead and click **Request re-analysis**. After the worker finishes, confirm two revisions in **Analysis history** and the latest score on the lead. A PATCH using the old lead timestamp returns `STALE_VERSION`.
5. Run the browser suite with `LEADFORGE_E2E_INTELLIGENCE=1` while the restricted fixture worker is running. The fixture observer consumes a recorded synthetic response and makes no public requests.
6. To check CRM concurrency in the UI, open the same lead in two tabs. Save new notes and assignment in the first tab. In the second tab, save a change without refreshing and confirm the reload prompt. Then reload, check the manual-contact acknowledgement when moving to **Contacted**, and archive the lead to verify terminal-stage protection.
7. Assign the disposable active browser fixture as the approver on the local stack. Set `LEADFORGE_E2E_EVIDENCE_APPROVER=1` to exercise evidence submission and approval, the 65-point revision, and sanitized analysis history in Chromium.

## Acceptance and review

| Checkpoint                      | Verified in the isolated workflow                                                                                                                                                                                              | Remaining review                                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Views and reads              | Protected lead and business pages, search, filters, sorting, narrow viewport, pagination, score breakdowns, evidence and revision history                                                                                      | Dashboard and top navigation expose the module as a preview.                                                                                |
| 2. CRM and persistence          | Compare-and-set edits, qualification, terminal rules, manual contact, legacy score behavior, maintainer-approved provenance and immutable revisions                                                                            | Deploy the two completion migrations and assign the maintainer.                                                                             |
| 3. Observations, jobs, AI       | URL and DNS checks, IPv4 pinning with certificate verification, IPv6 exclusion, redirect/time/byte limits, safe failures, leases, bounded retries, duplicate requests, fixture re-analysis, mock citations and recommendations | Verify the deployment network and credential boundary before public mode. Automated network tests use controlled fixtures.                  |
| 4. Verification and integration | Production build, repository unit and pgTAP suites, and authenticated Chromium covering Discovery CSV admission through CRM and re-analysis. Module C read-only data was inspected through the analysis API.                   | Team review and deployed worker verification remain open. Module C delivery and its confirmation event require the Outreach implementation. |

Before the completion changes, local verification on Node.js 24.13.0 and pnpm 10.24.0 passed 122 unit tests, 182 pgTAP assertions and 11 Chromium tests. Formatting, lint, web and worker TypeScript checks, production build and Git diff checks passed.

Completion verification passed 123 unit tests, 209 pgTAP assertions and 12 Chromium tests against a production build on disposable local Supabase. The browser run exercised maintainer approval and the restricted fixture worker. Public fetching and hosted database changes were outside the test scope.

### Dashboard and navigation

With Utsav's approval, the Lead Intelligence dashboard card and main navigation both link to `/leads`. The **Preview** badge reflects the lead and CRM features and the fixture-based analysis workflow. The navigation highlights Lead Intelligence on the list, lead detail, and linked business profile. On narrow screens, the same navigation sits on its own row under the logo and sign-out action.

### Deployment acceptance

The repository has no provisioned deployment worker or checked-in egress configuration. The maintainer needs to identify the target worker environment, provision a login with only the Intelligence execution role, and provide the network and DNS policy for review. From that runtime, verify allowed traffic to the database, trusted DNS and an owned public HTTP(S) test site. Use controlled destinations to verify DNS resolution and redirect handling, certificate validation with pinned IPv4, and network denial of private, loopback, link-local and metadata ranges, including IPv6. Record the target, policy revision and allow/deny results. Enable the existing public-mode flag only after this check. See the [worker runbook](../../apps/worker/README.md).
