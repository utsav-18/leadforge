# Security

LeadForge processes internal team data and potentially sensitive business contact information. Security and privacy practices must be implemented as the application develops. This document does not claim legal or regulatory compliance is complete.

## API keys and environment variables

- Store secrets in environment variables or secret managers, never in source files.
- Use server-only environment variables for providers and integrations.
- Commit only safe example names, never sample values that resemble credentials.
- Rotate exposed credentials and record the rotation in the team process.
- Grant external services the minimum required permissions.

## Authentication

- Supabase Auth is planned for internal team access.
- Every protected route and server action must verify the signed-in user.
- Authorization must be tested independently of UI visibility.
- Do not add public SaaS registration or arbitrary customer workspaces.

## Database access

- Use least-privilege database roles and server-side access where appropriate.
- Enable and test Supabase Row Level Security against the internal-team model.
- Do not use RLS as a replacement for server validation.
- Store migrations under version control and review production changes.

## Contact data

- Collect only information needed for the approved internal workflow.
- Separate contact details and outreach state from derived AI and website analysis where useful.
- Restrict access to approved team workflows.
- Maintain do-not-contact, unsubscribe and deletion records.
- Prevent deletion mechanisms from leaving undisclosed business records intact outside approved audit requirements.

## Webhooks and external APIs

- Verify webhook signatures before processing events.
- Validate external payloads and reject unexpected structures.
- Keep provider credentials server-side.
- Apply rate limiting to sensitive endpoints.
- Prefer official APIs and supported public data sources.
- Never use unofficial WhatsApp automation or browser bots.

## Logging and monitoring

- Never log API keys, access tokens, session cookies or unnecessary personal data.
- Record provider request status, correlation IDs and safe error context.
- Aggregate AI usage and cost without logging uncontrolled sensitive content.
- Use Sentry or another approved monitoring service only after privacy review.

## Data deletion and opt-outs

- Support do-not-contact and opt-out removal before scheduling or sending.
- Stop follow-up and scheduled work when an opt-out or response requires it.
- Document deletion scope and retained operational audit fields.
- Make demo, proposal and project deletion behavior explicit before implementation.
