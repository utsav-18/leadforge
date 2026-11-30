# Backend Architecture

The planned backend uses Next.js Route Handlers for application APIs and a Node.js worker only when long-running jobs require isolation.

## Modules

- Lead discovery
- Lead intelligence
- AI personalisation
- Outreach
- Demo generation
- Shared authentication and authorization
- Shared audit and job state

## Route handling

Route Handlers validate input, authenticate the internal user, authorize the operation and call typed feature services. External provider clients belong in `packages/integrations`, not in route files.

## Worker design

The worker should be host-agnostic with explicit job types and idempotency. Discovery, enrichment and demo generation are likely worker candidates. Trigger.dev, Inngest and BullMQ remain unselected.

## Error handling

Use typed application errors, provider-specific safe details and consistent API error shapes. Retry only operations whose side effects are safe or idempotent.
