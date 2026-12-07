# LeadForge V1 Release and Handover

**Audience** The Naam Aur Daam team (Manish, Muskan, Utsav). **Status** V1 scope implemented and verified on isolated local Supabase. Hosted rollout of the final migrations is pending with Utsav.

## What V1 does

| Module                        | Owner  | State                                                                                                              |
| ----------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------ |
| Lead Discovery (`/discovery`) | Manish | Campaigns, synthetic keyword runs, reviewed CSV imports, deduplicated lead admission, run history                  |
| Lead Intelligence (`/leads`)  | Muskan | Lead pipeline and CRM stages, manual evidence, maintainer-approved scoring. Automated website analysis is deferred |
| AI Outreach (`/outreach`)     | Utsav  | Mock AI drafts, editing, consent, approval, exclusive manual handoff, send log, follow-ups, replies, opt-outs      |

## Everyday workflow

1. **Discovery.** Create a campaign, activate it, then either suggest and edit keywords and start a run (synthetic source) or preview and import a reviewed CSV. Each admitted business becomes one open lead.
2. **Intelligence.** Open the lead under **Lead Intelligence** and submit manual evidence (stable HTTPS permalink plus verification notes). The designated maintainer approves it, which publishes the score: 65 for a confirmed missing website, 55 for a broken one, 25 for a verified review pain point.
3. **Outreach.** Open **Outreach**, find the lead and generate a draft. The draft offers the service matching the approved score, for example "planning a simple first website". Edit if needed, record how the recipient gave permission, review and approve the exact version, then **Claim handoff**.
4. **Send manually.** Copy the approved message, send it yourself from Gmail or WhatsApp, then **Mark sent**. LeadForge never sends messages.
5. **Follow up.** Add a follow-up date (9 am IST) and record a reply or opt-out when it happens. Opt-outs suppress the recipient everywhere.
6. **Convert.** On the lead page, move the stage step by step: qualified, contacted (confirm manual contact), replied, interested, proposal sent, then won or lost. The Outreach page counts messages sent, leads replied and clients won.

## Start the app

```bash
git switch main && git pull --ff-only origin main
pnpm install --frozen-lockfile
# apps/web/.env.local: shared hosted URL and publishable key only (never commit it)
pnpm dev   # http://localhost:3000, sign in with your own hosted account
```

Accounts are created by the maintainer. There is no public sign-up.

## Database migrations

All 11 migrations replay cleanly on a fresh local stack, in this order:

`20261130000100` · `20261130000200` · `20261202000100` · `20261202000150` · `20261202000200` · `20261202000300` · `20261206010000` · `20261206010100` · `20261206010200` · `20261207000100` · `20261207000200`

**Hosted** (`gjzoeyockkcafpqniuin`): `20261207000200_ai_outreach.sql` is pending. The README previously recorded nine applied migrations with `20261207000100_intelligence_manual_operation.sql` also pending, so Utsav's dry run must confirm the exact pending list before applying. Only Utsav applies hosted migrations, after CI passes and with an explicit target.

## Verification (7 December 2026, `main` plus the V1 integration branch)

| Check                                                               | Result                                                                                             |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Format, lint, typecheck, production build                           | Pass                                                                                               |
| Unit tests                                                          | 137 passed                                                                                         |
| Database tests, fresh local replay of 11 migrations                 | 295 passed across 7 suites                                                                         |
| Browser tests with local fixture accounts and the evidence approver | 17 passed, 0 skipped, including the new full-workflow test                                         |
| GitHub CI on `main` (`e8ccf5f`)                                     | Pass. Attempt 1 failed while starting the CI database container (infrastructure); the rerun passed |

`apps/web/tests/full-workflow.spec.ts` drives one synthetic lead through the whole chain in the browser: CSV discovery, evidence, approval, 65/100 score, a cited draft, consent, approval, handoff, sent, follow-up, reply, and CRM stages through to won.

## Hosted rollout checklist (Utsav)

1. Merge the V1 integration PR after CI passes.
2. Run the explicit-target migration list and dry run from the [Supabase runbook](../../supabase/README.md#reviewed-hosted-migration). Confirm the pending list (see above).
3. Apply the pending migrations, then confirm zero pending and RLS on all application tables.
4. Each developer signs in to the hosted app and opens Dashboard, Discovery, Lead Intelligence and Outreach. Use only synthetic or owned recipients for any check, and send nothing.

## Known limitations

- No real AI provider: drafts and keywords come from the deterministic mock.
- No automated sending, bulk messaging or WhatsApp automation. Messages are copied and sent by a person.
- Automated website analysis and its worker are deferred. Evidence is manual and maintainer-approved.
- Discovery providers are the synthetic fixture catalog and reviewed CSV only. Real sources such as Apify or official APIs need an ADR and source-rights review.
- Runs execute in-process from the request. No job runner, scheduler or worker is deployed.
- Follow-ups are review reminders shown in the app, not notifications.
- There is no in-app password change. The maintainer resets passwords.
- The web app is run locally by each developer; a hosted web deployment is not yet chosen.
- Next.js dev logs "instant UI validation" warnings for session-gated routes. They are advisory and do not affect builds or behaviour.

## Team rules

Internal tool only, never SaaS. Use the shared hosted database for everyday work and isolated local Supabase or CI for tests. Never commit `.env` files or credentials. Submit database changes as new migrations through a PR. Never edit applied migrations.
