# Phase 1 Handoff

At the Phase 1 handoff, production Supabase had migration `20261130000100` applied, with no further migrations pending. The [Supabase runbook](../../supabase/README.md#hosted-phase-1-verification) records the catalog and signed-out checks.

The account operator reported all nine hosted inactive-member checks passed for the first developer, including valid Auth credentials, row denial and dashboard rejection. The operator subsequently reported all 12 active-session checks passed for the same developer. These covered Auth and UUID verification, the active profile, authenticated reads on all seven tables, dashboard reload, explicit access and refresh token rotation, dashboard access with the refreshed session, and logout followed by dashboard denial.

A read-only production query verified that Utsav Raj, Muskan Shrivastava and Manish Beniwal each have an active profile linked to a confirmed Auth account. The team later reported that all three verified individual sign-ins. The detailed hosted end-to-end session results above apply to the first developer.

Before deploying the web app to its production HTTPS origin, plan a natural-expiry session test. Once deployed, exercise automatic Next.js Proxy refresh after the browser's access token expires naturally. The completed refresh check explicitly requested token rotation. Verify `Secure` and `SameSite=Lax` on sign-in and refresh cookies and make sure the CDN does not cache responses containing session cookies. See the [production SSR session requirements](../../SECURITY.md#production-ssr-sessions).

The local database suite passed 34 assertions, including denial of self-activation, audit-event inserts and deletes across all seven application tables as an active application member. These mutation checks ran against local Supabase. The isolated Windows Chromium server completed the five-test local Auth suite and a follow-up three-test signed-out suite with clean exits.

- **Lead Discovery** owns future campaign configuration, source adapters and business ingestion. Use `businesses`, `campaigns` and `leads`, preserving source identity and the open-lead uniqueness rule.
- **Lead Intelligence** owns future enrichment and scoring. Append observed `lead_signals` with provenance and update the shared `leads.score` and stage where the workflow calls for it.
- **AI Outreach** owns future approval, sending and follow-up workflows. Consume `do_not_contact` before delivery, and coordinate event producers and provider history tables with the team. Demo generation remains deferred. See the [confirmed module owners](../../TEAM.md).

All three developers review changes to shared contracts. The feature owner authors a forward-only migration and updates the schema, data dictionary and generated shared types in the same review. Agree on API contracts before parallel work. Use the [API conventions](../api/API_CONVENTIONS.md) for route paths, validated input, typed data, errors and authorization.

See [migration guidelines](../database/MIGRATION_GUIDELINES.md) for local setup and the type generation command.
