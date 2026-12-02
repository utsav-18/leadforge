# Lead Discovery (Module A)

**Owner** Manish Beniwal · **Branch** `feature/lead-discovery` · **Status** Implemented locally with synthetic and CSV sources; awaiting review, local Supabase replay and integration.

## What it does

1. A member creates a **draft campaign** (niche, industry, 1–10 locations, source, 1–100 leads per run) and activates it.
2. For the `fixture` source, the member requests **keyword suggestions** (mock AI with a deterministic fallback), edits them, and starts a **run**.
3. For the `csv` source, the member previews a CSV in the browser, then **imports** it. The server re-parses the file and rejects it if any row has a problem.
4. Each run normalizes candidates, collapses repeated observations of the same `source` + external ID, and admits businesses transactionally. It never merges on a shared phone or similar name; those only become review hints.
5. **Run history** shows counts and per-candidate decisions: `admitted`, `existing_lead`, `suppressed` (do-not-contact) or `skipped_limit`.

## Files

| Area     | Paths                                                                                                                                                                                        |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages    | `apps/web/src/app/(protected)/discovery/`, `discovery/[id]/`, `discovery/runs/[id]/`                                                                                                         |
| API      | `apps/web/src/app/api/campaigns/` (list, create, get, patch, `keywords`, `runs`, `imports`) and `apps/web/src/app/api/discovery-runs/[id]/` (detail, `resume`)                               |
| Feature  | `apps/web/src/features/lead-discovery/`: campaign and run DTOs, CSV parser, identity grouping, components, client and server services, in-process run executor and synthetic fixture catalog |
| Database | `supabase/migrations/20261202000100_lead_discovery_campaigns.sql`, `20261202000200_lead_discovery_runs.sql` and matching pgTAP tests in `supabase/tests/database/`                           |
| E2E      | `apps/web/tests/discovery-access.spec.ts`                                                                                                                                                    |

## API

All routes require an active member and return the shared `{data}` or `{error: {code, message, requestId}}` shapes with `Cache-Control: private, no-store`.

| Method and path                       | Notes                                                                                                    |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `GET /api/campaigns`                  | `limit` (1–100), `status`, opaque `cursor` bound to the status filter                                    |
| `POST /api/campaigns`                 | 201 draft campaign. Optional `Idempotency-Key`; a replay returns 200, a different payload returns 409    |
| `GET`, `PATCH /api/campaigns/:id`     | Patch requires `expectedUpdatedAt`; lifecycle and closed-campaign rules return 409                       |
| `POST /api/campaigns/:id/keywords`    | Editable suggestions with `rationale` and `fallback`                                                     |
| `POST /api/campaigns/:id/runs`        | `{keywords, expectedUpdatedAt}`, optional `Idempotency-Key`. 202 with the run summary, including `jobId` |
| `GET /api/campaigns/:id/runs`         | Run history page                                                                                         |
| `POST /api/campaigns/:id/imports`     | `{csv, expectedUpdatedAt}` for CSV campaigns. 202 with the run summary                                   |
| `GET /api/discovery-runs/:id`         | `{run, candidates: {items, nextCursor}}`                                                                 |
| `POST /api/discovery-runs/:id/resume` | Re-executes a queued run; finished runs are returned unchanged                                           |

**Contract deviation for review.** The contract lists `202 job` for run creation. Runs execute in-process, so the response carries the run summary with its `jobId` instead of a bare `JobRef`. CSV import is an added route.

## Jobs, retry and reconciliation

No job runner is approved yet, so runs execute **in-process** from the member's request:

- `discovery_start_run` locks the campaign, checks `expectedUpdatedAt` and active status, enqueues a durable `discovery.run` job through `phase2_enqueue_job`, and records the run with a configuration snapshot. Replaying an idempotency key returns the original run.
- The executor calls the provider (or reads the stored reviewed CSV rows) and submits one `discovery_complete_run` transaction. That transaction resolves identities, serializes admission per business, writes candidate decisions and counts, closes the queued job and appends `discovery.run.finished`.
- Transient provider failures keep the run `queued` (up to 3 attempts). Permanent failures mark the run and job failed. A crash between start and completion leaves the run `queued`; use **Resume** in run history or `POST /api/discovery-runs/:id/resume`.

**Shared-review item.** The Discovery completion and failure functions update the run's own `phase2_jobs` row so a future worker cannot execute it twice. The shared reviewer should confirm this, or replace it with the runner integration.

## Run locally

1. Start Docker, then `npx --yes supabase@3.4.0 start` and `npx --yes supabase@3.4.0 db reset` to replay all migrations.
2. Run `npx --yes supabase@3.4.0 test db --local` to run the pgTAP suites.
3. Put the local API URL and publishable key in `apps/web/.env.local`, provision an active profile (see the [Supabase runbook](../../supabase/README.md)), then run `pnpm dev`.
4. Walkthrough: create a Health campaign for `Jaipur` with the `Synthetic fixtures` source, activate it, suggest keywords and remove the location-specific ones (keep `Dental clinics`), and start a run. Start a second run with the same keyword: earlier businesses appear as `existing_lead`. For CSV, create a CSV-source campaign and import a file with two rows that share a phone number. Both are admitted, and both are flagged for review.

## Open items

- Regenerate `packages/shared/database.types.ts` from the replayed schema. Discovery additions were written by hand.
- The shared-file changes (proxy matcher, navigation link, strict TypeScript base config and its three fixes) belong in the coordinated integration PR.
- Rate limiting is not implemented. Runs are bounded (100 leads, 200 CSV rows, 10 keywords, 30-second provider timeout).
- Real discovery providers (Apify or official APIs) need their ADR, source-rights review and credentials before `getDiscoveryProvider` can return them.
