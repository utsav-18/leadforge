# LeadForge

LeadForge is an internal AI-powered lead discovery and outreach platform for the three developers at Naam Aur Daam. It helps the team find businesses that may need digital services, analyse opportunities, prepare personalised outreach, create sample demos, and manage prospects through freelance project delivery.

**LeadForge is an internal tool, not a SaaS product.** It must not include subscriptions, paid plans, customer billing, customer workspaces, public onboarding, white-label features, or a marketplace. LeadForge may support only the internal team and its freelance operations.

## Core workflow

1. **Find** businesses through supported public sources.
2. **Filter** them for likely service needs and remove duplicates or do-not-contact records.
3. **Enrich** available business, location, website, rating and review data.
4. **Score** leads using documented signals.
5. **Personalise** outreach with validated AI assistance.
6. **Generate demos** from reusable website templates.
7. **Outreach** through Gmail and human-controlled WhatsApp workflows.
8. **Follow up** with approvals, scheduling and response handling.
9. **Close** interested prospects through conversations, proposals and project records.

Automation reduces repetitive work; team members remain responsible for outreach decisions, conversations, negotiations and delivery.

## Key features

- Lead discovery and campaign configuration
- Deduplicated business records and source history
- Website analysis, enrichment and priority scoring
- Human-reviewed AI-generated outreach
- Reusable demo website generation and previews
- Email outreach, WhatsApp-assisted outreach and follow-ups
- Reply, proposal and freelance project tracking
- Internal do-not-contact and opt-out management

## Planned technology

- **Frontend:** Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui
- **Backend:** Next.js Route Handlers and a separate Node.js worker when required
- **Data:** Supabase, PostgreSQL, Supabase Auth and Storage
- **Jobs:** Trigger.dev, Inngest or BullMQ with Redis; final selection is open
- **Discovery:** Apify actors, official APIs and permitted Playwright automation
- **AI:** OpenAI or Claude through a central validated service layer
- **Outreach:** Gmail API and official Meta WhatsApp Cloud API
- **Hosting:** Vercel; worker host to be selected if a worker is required

The Phase 1 foundation uses Next.js, Supabase Auth and PostgreSQL. Remaining integrations and web hosting are planned.

## Repository layout

The modular monorepo separates the web application, worker, shared packages and integrations.

```text
apps/web/           Next.js application and private dashboard
apps/worker/        Planned long-running job service
packages/shared/    Shared database type contract
packages/ai/        Planned provider-neutral AI services
packages/integrations/ Planned external integrations
supabase/           Supabase configuration, migrations and tests
docs/               Product, architecture and development documentation
.github/            Collaboration and issue templates
scripts/            Planned repository tooling
```

## Start here

- [Central agent instructions](AGENTS.md)
- [Complete project context](PROJECT_CONTEXT.md)
- [Team ownership](TEAM.md)
- [Contributing guide](CONTRIBUTING.md)
- [Developer onboarding](docs/development/DEVELOPMENT_SETUP.md)
- [Documentation index](docs/README.md)
- [System architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)

## Current status

**V1 is feature-complete.** See the [V1 release and handover](docs/development/V1_RELEASE.md) for the full workflow, startup steps, migration status, verification results and known limitations.

Lead Discovery and Lead Intelligence / CRM are deployed to the shared hosted project `gjzoeyockkcafpqniuin`. Nine migrations are applied, and all 13 application tables have RLS enabled. Module B uses manual evidence and maintainer-approved scoring. See the [Module B verification and pending manual-operation rollout](docs/development/LEAD_INTELLIGENCE.md#hosted-deployment-verification).

Centralised hosted-first development is approved. Configure the shared hosted URL and publishable key in each ignored `apps/web/.env.local` and sign in with your existing individual account. Everyday app development works without Docker or local Supabase. Run fixture mutations, migration validation, security tests and destructive checks on isolated local Supabase or CI. Submit versioned SQL through GitHub PRs. Only Utsav approves and applies hosted migrations.

The [AI Outreach runbook](docs/development/AI_OUTREACH.md) describes the manual draft, approval, send log, and follow-up workflow.

Follow the [development setup](docs/development/DEVELOPMENT_SETUP.md) and [Supabase runbook](supabase/README.md). See the [Phase 1 handoff](docs/development/PHASE_1_HANDOFF.md) for feature ownership and shared contracts.

The [Phase 2A plan](docs/development/PHASE_2_PLAN.md) and [shared foundation design](docs/development/PHASE_2_SHARED_FOUNDATION.md) record the planning and implementation decisions. See [team ownership](TEAM.md) for the module boundaries.
