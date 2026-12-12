# LeadForge Project Context

LeadForge is the internal lead-generation and freelance-project operations platform for a three-developer team. LeadForge serves Naam Aur Daam, the team's freelance agency.

## Product vision

Find businesses that may need websites or digital services, determine priority, generate relevant outreach and demos, manage follow-up conversations, and convert interested prospects into freelance projects.

The system is intended to reduce repetitive research and preparation while keeping humans responsible for approvals, relationship management, negotiation and project delivery.

## Developer and agent navigation

- [Team and confirmed module owners](TEAM.md) and [definition of done](AGENTS.md#testing-and-definition-of-done)
- [System architecture](docs/architecture/SYSTEM_ARCHITECTURE.md), [database structure](docs/database/DATABASE_SCHEMA.md) and [security](SECURITY.md)
- [Phase 2 plan](docs/development/PHASE_2_PLAN.md), [shared foundation design](docs/development/PHASE_2_SHARED_FOUNDATION.md) and [shared contracts](docs/api/PHASE_2_CONTRACTS.md)
- [Migration plan](docs/database/PHASE_2_MIGRATION_PLAN.md), [provider decisions](docs/decisions/PHASE_2_PROVIDER_EVALUATION.md), [onboarding](docs/development/DEVELOPMENT_SETUP.md) and [testing](docs/development/TESTING_STRATEGY.md)
- [Git workflow](docs/development/GIT_WORKFLOW.md) and [coding-agent prompts](docs/README.md#phase-2a-planning)

## Confirmed business objective

- The application is for internal team use only.
- It is not being developed as a SaaS product.
- It must not support subscriptions, customer plans, customer billing, multi-tenancy, public onboarding, reselling or white-labeling.
- The target users are the three internal developers.
- The agency is Naam Aur Daam.

## Problem statement

Freelancers spend substantial time discovering businesses, checking whether they need digital help, collecting consistent information, writing personalized messages and tracking follow-ups. LeadForge organizes this work and creates reusable operational assistance without removing human judgment.

## End-to-end workflow

1. **Find:** discover businesses through supported public sources.
2. **Filter:** remove duplicates, exclude do-not-contact records and identify potential service needs.
3. **Enrich:** collect available business and website information.
4. **Score:** rank leads using transparent, documented signals.
5. **Personalise:** prepare AI-assisted messages based on validated business context.
6. **Generate demos:** create sample pages or niche templates for selected businesses.
7. **Outreach:** send approved email or use a human-controlled WhatsApp workflow.
8. **Follow up:** schedule reminders, detect supported replies and stop on response or opt-out.
9. **Close:** track interested prospects, conversations, proposals and projects.

## Target features

| Area            | Feature intent                                                                         |
| --------------- | -------------------------------------------------------------------------------------- |
| Discovery       | Search configuration, source jobs, business collection, deduplication and CSV export   |
| Intelligence    | Website and review analysis, enrichment, lead signals and priority scoring             |
| Personalisation | Language-aware, business-specific message drafts with human review                     |
| Demos           | Reusable templates, generated content, previews, screenshots and controlled deployment |
| Outreach        | Gmail integration, WhatsApp-assisted sending, history and follow-up scheduling         |
| Operations      | Telegram alerts, analytics, do-not-contact records, opt-outs and project tracking      |

## MVP scope

The MVP is documented in [MVP_SCOPE.md](docs/product/MVP_SCOPE.md) and starts with the application and data foundations, followed by discovery, intelligence, AI personalisation, outreach and demo generation. Improvement work follows after those modules are stable.

## Development workflow

Centralised hosted-first development is approved for the shared Supabase project `gjzoeyockkcafpqniuin`. Configure the same hosted URL and publishable key in each ignored `apps/web/.env.local` and sign in with your existing individual account. Everyday app development works without Docker or local Supabase. Run fixture mutations, migration validation, security tests and destructive checks on isolated local Supabase or CI. Submit versioned SQL through GitHub PRs. Only Utsav approves and applies hosted migrations.

Use synthetic fixtures, mock AI and fake outreach delivery.

LeadForge V2 real discovery uses normalized OpenStreetMap regional extracts processed locally. Keep
PBF files and generated datasets outside Git, retain ODbL attribution and source IDs, and never use a
missing website tag as proof that a business has no website. Public Overpass and paid discovery APIs
are not runtime dependencies.

## Planned architecture

- Next.js web application and Route Handlers
- Supabase PostgreSQL, Auth and Storage
- Shared feature modules and integrations through a modular monorepo
- Modular monolith with in-process test jobs. A separate worker remains conditional on an approved operational need.
- Central AI provider service
- External discovery and outreach adapters

The Next.js application and Phase 1 Supabase integration are implemented. The production Supabase database is deployed. Deployment of the web application to an HTTPS origin is future work.

## Foundation technologies and provider candidates

- Next.js App Router, TypeScript, Tailwind CSS and shadcn/ui
- Supabase, PostgreSQL and Supabase Auth
- Apify and official APIs; Playwright only where permitted
- OpenAI, Claude and Gemini are future provider candidates
- Gmail API
- Official Meta WhatsApp Cloud API
- Commercially permitted HTTPS hosting remains an open decision

## Open technology decisions

- Job queue provider: Trigger.dev, Inngest or BullMQ with Redis
- AI provider: OpenAI, Claude or Gemini. Start with deterministic mocks.
- Worker host: VPS, Railway or Render, if needed
- Demo deployment: Vercel or Cloudflare Pages
- Monitoring details and alert routing
- Cross-source identity mapping and future workflow relationships

## Data flow

Public source and API results enter discovery jobs, are normalized and deduplicated, and then become proposed lead records. Enrichment and AI services add signals and drafts. Outreach events and replies update campaign history. The web dashboard reads the same team-owned records and presents human actions.

## Automation boundaries

Likely automated: collection, normalization, enrichment, scoring, draft generation, scheduling and notifications.

Human-controlled: search approval, lead qualification, message review and sending, WhatsApp sending where appropriate, negotiations, proposal approval and project delivery.

Generated demos must be clearly labeled sample designs and must not be presented as an official website belonging to the business.

## Privacy and safeguards

- Collect only necessary business information.
- Prefer official APIs and respect source terms.
- Avoid bulk personal-profile scraping.
- Maintain do-not-contact records and opt-outs.
- Respect unsubscribe and STOP requests.
- Support deletion and data correction workflows.
- Protect API credentials and limit logging.
- Use least-privilege integration permissions.
- Use outreach limits appropriate to the source and campaign.

These are engineering safeguards, not a completed legal-compliance certification.

## Success metrics

Use operational outcomes, not speculative SaaS metrics:

- Qualified leads found per team effort hour
- Percentage of leads passing deduplication and relevance checks
- Enrichment completion quality
- Human approval and send rates
- Reply and interested-prospect rates
- Time from discovery to first human follow-up
- Demo-to-conversation and prospect-to-project conversion

## Implementation status

Phase 1 introduced private Supabase Auth, active profiles, a protected dashboard, shared PostgreSQL migrations, RLS and local database tests. The [Phase 1 handoff](docs/development/PHASE_1_HANDOFF.md) preserves the team's earlier hosted sign-in and rollout checks. The public welcome and health endpoints remain available.

Phase 2B and corrected Lead Discovery are deployed. Corrective PR #4 merged at `25a77e4`. At the close of that rollout, all six migrations were applied and all 11 application tables had RLS enabled. The [Discovery verification](docs/development/LEAD_DISCOVERY.md#hosted-deployment-verification) records the existing-account login, Discovery access and 139 passing isolated database assertions. Individual end-to-end confirmation after that rollout remains pending for the other two developers.

Module B merged in PR #6 at `357b60d`. Hosted Supabase records nine applied migrations through the evidence security and publication rollout. The [Module B runbook](docs/development/LEAD_INTELLIGENCE.md) records the manual workflow and maintainer approval. The manual-operation migration `20261207000100` has since been applied, so automated analysis is blocked on hosted. Worker hosting and public website analysis are deferred. Real AI providers, outreach delivery and demos remain future work.

All three V1 modules are implemented and verified end to end on isolated local Supabase, including a full browser walkthrough from discovery to a won client. The [V1 release and handover](docs/development/V1_RELEASE.md) records the final status. All 11 migrations, including `20261207000200_ai_outreach.sql`, are applied on hosted.

## Deferred possibilities

- Deeper campaign analytics
- Self-learning scoring based on team outcomes
- Additional source integrations
- Expanded reply detection
- Proposal and project workflow improvements
- Razorpay payment links for actual freelance project payments

Deferred items must not be built without a future decision and must not imply SaaS behavior.
