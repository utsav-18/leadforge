# LeadForge Worker

The Intelligence worker polls only analysis intents and uses a dedicated PostgreSQL login granted `leadforge_intelligence_worker`. The migration creates the execution role without a login. Provision the login separately for the verified environment and give it no additional application roles or data grants. Keep database configuration out of the web process.

Compile from the repository root with Node 24.13.0 and the existing TypeScript dependency.

```powershell
node apps/web/node_modules/typescript/bin/tsc -p apps/worker/tsconfig.intelligence.json
node apps/web/node_modules/.cache/leadforge-intelligence-worker/apps/worker/intelligence.js --watch
```

Set process-scoped `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and a libpq authentication mechanism for the worker login. Install the PostgreSQL `psql` client on the worker host or set `LEADFORGE_PSQL` to its executable. For an isolated Docker fixture stack, `LEADFORGE_FIXTURE_PSQL_CONTAINER` may name the verified local Supabase database container and use its installed client. Omit `--watch` to process at most one job.

- `LEADFORGE_INTELLIGENCE_MODE=fixture` requires a loopback database. The exact synthetic URL `https://analysis-fixture.example.invalid/` uses a recorded 404 fixture, and other URLs do not initiate network requests.
- `LEADFORGE_INTELLIGENCE_MODE=public` requires `LEADFORGE_INTELLIGENCE_EGRESS_READY=1` after deployment review verifies an isolated worker network, controlled DNS, and egress rules denying private and reserved destinations. The flag records the operator's verification. The application URL checks and DNS pinning also run on every request.

No external job scheduler or live AI provider is required.
