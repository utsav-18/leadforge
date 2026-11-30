# System Architecture

Phase 1 adds private login and a protected dashboard to the Next.js app. Proxy refreshes Supabase SSR cookies. The server checks the Auth user and the active profile before loading protected data. The diagram shows future integrations and workflows.

The [Phase 2 plan](../development/PHASE_2_PLAN.md) proposes three vertical slices sharing versioned API, job and event contracts backed by PostgreSQL. Provider and hosting choices require review. Use the [shared contracts](../api/PHASE_2_CONTRACTS.md) and [migration plan](../database/PHASE_2_MIGRATION_PLAN.md) when reviewing the proposed boundaries.

```mermaid
flowchart TD
  U[Internal team dashboard] --> W[LeadForge Web Application]
  W --> API[Next.js API Layer]
  API --> LS[Lead Services]
  API --> AI[AI Services]
  API --> OS[Outreach Services]
  LS --> SRC[Apify / Official APIs]
  LS --> JOB[Background Job System]
  AI --> LLM[OpenAI or Claude]
  OS --> MAIL[Gmail API]
  OS --> WA[Meta WhatsApp Cloud API]
  JOB --> SCRAPE[Discovery Jobs]
  JOB --> ENRICH[Enrichment Jobs]
  JOB --> DEMO[Demo Jobs]
  SCRAPE --> DB[(Supabase PostgreSQL)]
  ENRICH --> DB
  DEMO --> DB
  LS --> DB
  AI --> DB
  OS --> DB
  DB --> U
```

## Request flow

The Next.js web application sends authenticated requests to Route Handlers or server actions. Route Handlers validate input, enforce authorization and call feature services. Feature services coordinate database access and external adapters.

## Background jobs

Discovery, enrichment and demo generation may run through a selected queue or hosted job service. Requests should create a visible job or event record rather than relying on untracked processing.

The provider is open: Trigger.dev, Inngest or BullMQ with Redis.

## Database flow

Feature services use Supabase PostgreSQL for team-owned business, lead, campaign and event records. Supabase Auth protects internal access. Storage may hold generated assets or documents. RLS must be designed for the internal team, not public SaaS tenants.

## AI flow

The application sends validated lead context to a centralized AI service. The AI service chooses or receives a provider/model, requests structured output, validates the result and records safe usage and error information. AI output must not bypass human approval where required.

## Integration boundaries

- Discovery: Apify actors, official APIs and permitted browser automation
- AI: OpenAI or Claude
- Outreach: Gmail API and official WhatsApp API
- Monitoring: Sentry
- Notifications: Telegram
- Demo deployment: approved static host

## Reliability

Future implementations should use:

- Idempotency for jobs and external side effects
- Bounded retries and backoff
- Timeouts for network operations
- Dead-letter or visible failure states
- Correlation IDs across web, worker and provider events
- Safe audit records for external actions

## Security and authorization

Supabase Auth identifies the internal user. Server validation must authorize routes and mutations. Provider secrets remain server-side. Contact data and outreach state require least-privilege access and RLS review.
