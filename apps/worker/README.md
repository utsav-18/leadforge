# LeadForge Worker

The Intelligence worker polls only analysis intents and uses a dedicated PostgreSQL login granted `leadforge_intelligence_worker`. The migration creates the execution role without a login. Provision the login separately for the verified environment and give it no additional application roles or data grants. Keep database configuration out of the web process.

Compile from the repository root with Node 24.13.0 and the existing TypeScript dependency.

```powershell
node apps/web/node_modules/typescript/bin/tsc -p apps/worker/tsconfig.intelligence.json
node apps/web/node_modules/.cache/leadforge-intelligence-worker/apps/worker/intelligence.js --watch
```

On an approved worker host, install the PostgreSQL `psql` client or set `LEADFORGE_PSQL` to its trusted executable. The database operator creates a dedicated PostgreSQL login with `LOGIN INHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS` and grants only `leadforge_intelligence_worker` with `INHERIT TRUE, SET FALSE`. Set the password interactively with the psql `\password` command and deliver it through the approved secret store. Grant no raw application table access and keep the worker credential separate from the web app.

```sql
create role leadforge_intelligence_login
  login inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
grant leadforge_intelligence_worker to leadforge_intelligence_login with inherit true, set false;
\password leadforge_intelligence_login
```

Set process-scoped `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and configure libpq authentication with a protected password file. Public mode enforces `verify-full`; configure the trusted database CA with `PGSSLROOTCERT` and use a hostname that matches the server certificate. The worker checks its effective role and table privileges and bounds database statement time. For an isolated Docker fixture stack, `LEADFORGE_FIXTURE_PSQL_CONTAINER` may name the verified local Supabase database container and use its installed client. Omit `--watch` to process at most one job.

For IPv4-only hosting, copy the **Session pooler** host from the intended Supabase project's Connect dialog, set `PGPORT=5432`, and set `PGUSER` to `<worker-role>.<project-ref>`. Match all three fields in the password file. The worker checks that PostgreSQL authenticates as the underlying worker role and retains its privilege checks and verified TLS. Direct and loopback connections use the unqualified role.

- `LEADFORGE_INTELLIGENCE_MODE=fixture` requires a loopback database. The exact synthetic URL `https://analysis-fixture.example.invalid/` uses a recorded 404 fixture, and other URLs do not initiate network requests.
- Public mode stays off by default. After explicit approval, configure `LEADFORGE_INTELLIGENCE_DNS_SERVERS` with the comma-separated IPs of the deployment's controlled resolvers. Verify isolated networking and egress denial for private, reserved, metadata and IPv6 website destinations. Allow only the intended database and DNS infrastructure and public HTTP(S) traffic. Capture allow/deny evidence, including certificate validation, redirect revalidation, five-second request-chain timeout and response limits. Set `LEADFORGE_INTELLIGENCE_MODE=public` and `LEADFORGE_INTELLIGENCE_EGRESS_READY=1` only after review, then run the separately approved smoke test against an owned public site. Unset public mode to stop live fetching.

No external job scheduler or live AI provider is required.
