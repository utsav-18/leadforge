# Team Collaboration

LeadForge is maintained by a team of three full-stack developers. No developer is assigned exclusively to frontend, backend, database or AI work. Feature ownership provides focus and coordination, while each developer remains responsible for complete feature delivery across the stack.

## Developer 1 — Lead Discovery

Owns the complete discovery feature.

- Frontend: search forms, filters, lead listing and discovery status
- Backend: collection APIs, source adapters and discovery job initiation/status
- Database: businesses, source records and discovery history
- AI: business category classification and useful keyword expansion
- Testing and documentation for the discovery workflow

## Developer 2 — Lead Intelligence

Owns the complete lead intelligence feature.

- Frontend: lead detail, enrichment, website analysis and prioritisation
- Backend: enrichment, website analysis and scoring APIs
- Database: lead signals, analysis results and scoring history
- AI: pain-point, review and prioritisation analysis
- Testing and documentation for intelligence workflows

## Developer 3 — Outreach and Demo Generation

Owns the complete outreach and demo feature.

- Frontend: outreach dashboard, message editor, demo preview and follow-up management
- Backend: email integration, WhatsApp-assisted workflow, follow-up jobs and demo services
- Database: campaigns, messages, outreach history, demos and replies
- AI: personalisation, website copy, demo content and reply suggestions
- Testing and documentation for outreach and demos

## Shared responsibilities

All developers participate in architecture discussions, database reviews, API contracts, code reviews, integration testing, bug fixing, deployment and documentation. Feature ownership does not prevent shared implementation or reassignment.

Each developer signs in with an individual account and receives the same application permissions through an active profile. Feature ownership is a team coordination decision. GitHub access and Supabase Dashboard access are managed separately. See [developer onboarding](docs/development/DEVELOPMENT_SETUP.md) for setup and sign-in.

## Task allocation

- Split work by estimated complexity and integration risk, not equal task counts.
- Document shared modules and API contracts before parallel development.
- Assign one owner for integration decisions and one reviewer for the pull request.
- Escalate cross-feature database or API changes to the whole team.

## Cross-review

- Pull requests require at least one team review.
- Database migrations require review from another full-stack developer.
- External integration or security changes require review from a developer familiar with that boundary.
- Architecture decisions require discussion and an ADR when significant.

## Communication

- Record file ownership and dependencies in task handoffs.
- Communicate API and schema contracts before implementation.
- Surface blocked work early.
- Keep [TASK_HANDOFF.md](docs/ai-agents/TASK_HANDOFF.md) current for overlapping or delegated work.

## Integration responsibilities

Discovery, intelligence and outreach features share campaign, lead and event data. Each feature owner must coordinate cross-feature changes rather than adding independent copies of shared models or services.
