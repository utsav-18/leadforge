# Testing Strategy

Phase 0 uses Vitest for unit tests and Playwright for a Chromium application smoke test.

Run:

```bash
pnpm test
pnpm test:e2e
```

Future implementation should test:

- Unit logic for scoring, normalization and validation
- Integration behavior for discovery, AI, Gmail and WhatsApp adapters
- API requests, authorization and error responses
- Component loading, empty, success and error states
- End-to-end discovery through qualification workflows
- Background job retry, timeout and failure behavior

Prefer isolated tests and controlled fixtures. External services should be mocked unless an explicitly approved sandbox test is required. Critical workflows should include end-to-end coverage after the feature stabilizes.

## Phase 1 coverage

Vitest tests credential input, redirect handling and server authorization with mocked provider calls. Playwright verifies browser denial and the absence of a signup page. These suites need no project credentials.

The database CI job starts local Supabase and runs pgTAP with transactional fixtures and PostgreSQL roles. Follow the [Supabase runbook](../../supabase/README.md) to reproduce locally. Hosted Auth settings and account provisioning require environment-specific validation.

Playwright starts Next.js directly on loopback port `3100` and uses a separate build directory under `.next/playwright`. This avoids the development server's port and build lock and lets Playwright stop its own server on Windows.

### Local authenticated browser tests

To exercise real sign-in and logout, provision disposable active and inactive developer accounts in local Supabase and set `LEADFORGE_TEST_SUPABASE_URL` and `LEADFORGE_TEST_SUPABASE_PUBLISHABLE_KEY` in the test process. The URL must be HTTP on `127.0.0.1` or `[::1]`. Playwright overrides the everyday environment and refuses fixture credentials without explicit local configuration. Run `pnpm test:e2e` with `LEADFORGE_E2E_ACTIVE_EMAIL`, `LEADFORGE_E2E_INACTIVE_EMAIL`, and `LEADFORGE_E2E_PASSWORD` set in the test process. Both test accounts use this fixture password. The live browser tests skip without fixture credentials. Use local test accounts and keep the values out of Git.

## Phase 2 proposed coverage

The shared foundation uses `apps/web/src/test/phase2-fixtures.ts` for synthetic resources and `phase2-helpers.ts` for the fake clock and runner. Unit tests live beside the Phase 2 web helpers. The database role and lease regression suite is `supabase/tests/database/phase2_shared_foundation.test.sql`. Use disposable local stacks for replay and upgrade tests.

- Publish a versioned fixture pack after the [contracts](../api/PHASE_2_CONTRACTS.md) are approved. Each slice seeds only its own state and uses synthetic DTOs for unfinished dependencies. CI uses an injected clock, an in-process runner and fake providers.
- Discovery tests should cover source field rights, malformed candidates, duplicate identities, shared phones, retries after partial failure, and result provenance. Intelligence tests should cover blocked fetches, bounded observations, provenance, explainable score versions and stale transitions. Outreach tests should cover the exact version and destination of an approval, suppression races, duplicate jobs, uncertain sends, reminder cancellation and disabled live delivery.
- Extend pgTAP on disposable local Supabase for fresh replay and Phase 1 upgrade. Add authenticated route tests and one fixture-driven Chromium walkthrough per slice. The integration walkthrough runs A → B → C with no external calls. Production canaries need separate approval and must use owned recipients.
