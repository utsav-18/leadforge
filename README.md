# LeadForge

LeadForge is an internal AI-powered lead discovery and outreach platform for our three-person development team. It helps the team find businesses that may need digital services, analyse opportunities, prepare personalised outreach, create sample demos, and manage prospects through freelance project delivery.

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

These are planned choices, not proof of integration or implementation. No external service is configured in this repository foundation.

## Repository layout

The planned modular monorepo separates the web application, worker, shared packages and integrations. Application implementation is intentionally not present yet.

```text
apps/web/           Planned Next.js application
apps/worker/        Planned long-running job service
packages/shared/    Planned shared types and utilities
packages/ai/        Planned provider-neutral AI services
packages/integrations/ Planned external integrations
supabase/           Proposed migrations and Supabase documentation
docs/               Product, architecture and development documentation
.github/            Collaboration and issue templates
scripts/            Planned repository tooling
```

## Start here

- [Central agent instructions](AGENTS.md)
- [Complete project context](PROJECT_CONTEXT.md)
- [Team ownership](TEAM.md)
- [Contributing guide](CONTRIBUTING.md)
- [Documentation index](docs/README.md)
- [System architecture](docs/architecture/SYSTEM_ARCHITECTURE.md)

## Current status

The repository now contains a runnable Phase 0 Next.js foundation and documentation. It has no database migrations, credentials or configured external integrations.

Current limitations:

- The welcome page and typed `/api/health` endpoint are implemented.
- Lead discovery, intelligence, outreach and demo features are not implemented.
- The background job provider is unselected.
- The AI provider and model policy are unselected.
- Supabase, Gmail, WhatsApp and demo deployment are not connected.
- The database schema is conceptual and proposed.
- The agency name is intentionally undecided.

Recommended next step: complete [Phase 0](docs/product/MVP_SCOPE.md) with an approved application setup and initial Supabase foundation.
