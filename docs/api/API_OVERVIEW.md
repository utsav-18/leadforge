# API Overview

LeadForge uses Next.js Route Handlers for web and integration APIs.

## Implemented endpoint

### `GET /api/health`

Returns HTTP 200 with:

```json
{
  "status": "ok",
  "service": "leadforge-web"
}
```

The endpoint does not expose environment information or claim that external services are connected.

## Planned feature areas

The [Phase 2 shared contracts](PHASE_2_CONTRACTS.md) propose the initial Discovery, Intelligence and Outreach routes and their validation and error semantics.

- Discovery campaigns and jobs
- Lead listing, detail and qualification
- Enrichment and scoring
- AI message drafts
- Outreach and follow-up
- Demo preview and deployment
- Reply and event updates
- Do-not-contact operations

## Authentication

All internal endpoints require the approved Supabase Auth session and server-side authorization. Provider webhooks require verified signatures.
