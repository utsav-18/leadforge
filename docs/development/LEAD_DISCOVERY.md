# Lead Discovery (Module A)

**Owner** Manish Beniwal. **Status** Deployed with synthetic, CSV and local OpenStreetMap regional-dataset sources. Corrective [PR #4](https://github.com/utsav-18/leadforge/pull/4) merged at `25a77e4`.

## Hosted deployment verification

- Hosted Supabase project `gjzoeyockkcafpqniuin` records all six migrations — `20261130000100`, `20261130000200`, `20261202000100`, `20261202000150`, `20261202000200`, and `20261202000300`. The post-deployment dry run reported zero pending migrations.
- All 11 application tables have RLS enabled. The hosted Discovery catalog matched isolated replay, and all 139 isolated database regression assertions passed.
- All three permanent Auth accounts remain confirmed with active profiles. A manual sign-in using an existing account opened the dashboard and Discovery and successfully read the campaigns API. Individual end-to-end confirmation after this deployment is pending for the other two developers.
- The maintenance window is closed. Centralised hosted-first development is approved and works without Docker or local Supabase for everyday app development. Keep fixture mutations and security testing on an isolated local stack or in CI.

## What it does

1. A member creates a **draft campaign** (niche, industry, 1–10 locations, source, 1–100 leads per run) and activates it.
2. For the `fixture` source, the member requests **keyword suggestions** (mock AI with a deterministic fallback), edits them, and starts a **run**.
3. For the `csv` source, the member previews a CSV in the browser, then **imports** it. The server re-parses the file and rejects it if any row has a problem.
4. For the `osm` source, the member selects a niche and city, optionally requires a listed phone or website, and runs against a local normalized Geofabrik dataset. The app never calls public Overpass and does not infer that a missing website tag means the business has no website.
5. Each run normalizes candidates, collapses repeated observations of the same `source` + external ID, and admits businesses transactionally. It never merges on a shared phone or similar name; those only become review hints.
6. **Run history** shows counts and per-candidate decisions: `admitted`, `existing_lead`, `suppressed` (do-not-contact) or `skipped_limit`.

## Files

| Area     | Paths                                                                                                                                                                                                            |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages    | `apps/web/src/app/(protected)/discovery/`, `discovery/[id]/`, `discovery/runs/[id]/`                                                                                                                             |
| API      | `apps/web/src/app/api/campaigns/` (list, create, get, patch, `keywords`, `runs`, `imports`) and `apps/web/src/app/api/discovery-runs/[id]/` (detail, `resume`)                                                   |
| Feature  | `apps/web/src/features/lead-discovery/`: campaign and run DTOs, CSV parser, OSM dataset loader, identity grouping, components, client and server services, in-process run executor and synthetic fixture catalog |
| Database | `supabase/migrations/20261202000100_lead_discovery_campaigns.sql`, `20261202000200_lead_discovery_runs.sql` and matching pgTAP tests in `supabase/tests/database/`                                               |
| E2E      | `apps/web/tests/discovery-access.spec.ts`                                                                                                                                                                        |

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
| `POST /api/discovery-runs/:id/resume` | The run owner can retry a queued run. Finished runs are returned unchanged.                              |

**Contract deviation for review.** The contract lists `202 job` for run creation. Runs execute in-process, so the response carries the run summary with its `jobId` instead of a bare `JobRef`. CSV import is an added route.

## Jobs, retry and reconciliation

No job runner is approved yet, so runs execute **in-process** from the member's request:

- `discovery_start_run` locks the campaign, checks `expectedUpdatedAt` and active status, enqueues a durable `discovery.run` job through `phase2_enqueue_job`, and records the run with a configuration snapshot. Replaying an idempotency key returns the original run.
- Only the active owner of the run and its queued job may execute it or record failure. Other active members can read shared run history. PostgreSQL groups and admits the original stored CSV review, closes the queued job and records completion in one transaction.
- A private digest detects changes to reviewed rows, including their order. It excludes the server-generated ingestion timestamp so normal HTTP retries compare equal. Queued legacy reviews are backfilled in place. A finished legacy CSV run with no staged rows rejects old-key replay because its original input cannot be verified.
- Transient provider failures keep the run `queued` (up to 3 attempts). Permanent failures mark the run and job failed. A crash between start and completion leaves the run `queued`; use **Resume** in run history or `POST /api/discovery-runs/:id/resume`.

**Shared-review item.** The Discovery completion and failure functions update the run's own `phase2_jobs` row so a future worker cannot execute it twice. The shared reviewer should confirm this, or replace it with the runner integration.

## Development and isolated walkthrough

1. Use [hosted-first onboarding](DEVELOPMENT_SETUP.md) for ordinary development. Start a disposable local stack for this walkthrough because it writes fixtures.
2. Run `npx --yes supabase@3.4.0 test db --local` to run the pgTAP suites.
3. Provision an isolated fixture account and give the app process the local URL and publishable key. Preserve the hosted environment file. See the [Supabase runbook](../../supabase/README.md).
4. Walkthrough: create a Health campaign for `Jaipur` with the `Synthetic fixtures` source, activate it, suggest keywords and remove the location-specific ones (keep `Dental clinics`), and start a run. Start a second run with the same keyword: earlier businesses appear as `existing_lead`. For CSV, create a CSV-source campaign and import a file with two rows that share a phone number. Both are admitted, and both are flagged for review.

## Local OSM dataset setup

OSM discovery is local-only and requires no hosted resource or database change. Download a Geofabrik
regional extract outside the repository, install `pyosmium` in a temporary environment, and run
[`scripts/osm-discovery-extract.py`](../../scripts/osm-discovery-extract.py). For Bengaluru, the
pilot used the Southern Zone extract and bounding box `77.35,12.80,77.85,13.20`:

```powershell
python scripts/osm-discovery-extract.py `
  --input C:\LeadForgeData\southern-zone-latest.osm.pbf `
  --output C:\LeadForgeData\osm\bengaluru.json `
  --city Bengaluru --bbox 77.35,12.80,77.85,13.20 `
  --source-url https://download.geofabrik.de/asia/india/southern-zone/ `
  --extract-timestamp 2026-12-10T21:21:06Z
```

Set `LEADFORGE_OSM_DATASET_PATH` to that JSON file or its directory in the ignored
`apps/web/.env.local`. The loader caches normalized JSON by file modification time, so repeated runs
do not parse the large PBF. Each record retains its OSM source ID, observation time, source URL,
provenance and ODbL attribution. Keep PBFs, normalized datasets and temporary parser environments
outside Git. Missing contact tags remain unknown and require human verification before outreach.

The Bengaluru pilot found 395 dental businesses, 6,233 restaurants, 877 salons and 442 gyms in the
selected bounding box. Names were common; phone and website coverage was sparse.

## Open items

- Rate limiting is not implemented. Runs are bounded (100 leads, 200 CSV rows, 10 keywords, 30-second provider timeout).
- Refresh scheduling, additional city presets and broader OSM tag coverage remain future work. OSM discovery intentionally stays local and fixture-first in CI.
