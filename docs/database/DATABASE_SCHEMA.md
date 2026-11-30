# Proposed Database Schema

All entities below are conceptual and unimplemented. They require developer review and migration approval before implementation.

## Core entities

### Users

Internal team identity from Supabase Auth. This model must not introduce SaaS customer workspaces or public accounts.

### Businesses

Normalized company or local-business identity: name, category, location, website, phone and source metadata.

### Leads

The team's qualification state for a business. A lead may originate from one or more discovery runs.

### Lead signals

Observable scoring evidence such as missing website, outdated website, weak reviews or category relevance. Preserve source and calculation history.

### Campaigns

Internal search or outreach efforts. Store configuration and status, not a SaaS subscription or customer account.

### Messages

Draft and sent outreach content, including AI provenance, approved state and provider event state.

### Replies

Inbound or detected response records. Reply handling depends on supported integrations.

### Demos

Generated demo state, template, preview assets, deployment location and expiry/removal state.

### Proposals

Commercial proposals prepared for interested prospects.

### Projects

Accepted freelance work and delivery state.

### Events

Discovery, enrichment, outreach, reply, demo and human action audit events.

### Do-not-contact records

Business or contact-level opt-out and stop records. These must be checked before every approved outreach action.

## Relationships

- One business may produce multiple leads or source records.
- A campaign may discover many leads.
- A lead may have many signals, enrichment runs and events.
- A campaign may contain many messages and replies.
- A lead or project may reference a demo.
- A do-not-contact record may reference a business or contact identifier.
- Users own or approve team actions as appropriate.

## Constraints

Proposed constraints require exact implementation review:

- Stable source identity plus source-specific identifier
- Deduplication keys or normalized business keys
- Unique do-not-contact rules
- Foreign keys for lead, campaign, message and event relationships
- Approved state before sending where enforced
- Non-negative timestamps and valid state transitions

## Indexing

Proposed indexes include lead status and priority, campaign history, source identifiers, follow-up schedule, do-not-contact lookup and event timestamps.
