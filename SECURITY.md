# Security

LeadForge processes internal team data and potentially sensitive business contact information. Security and privacy practices must be implemented as the application develops. This document does not claim legal or regulatory compliance is complete.

## API keys and environment variables

- Store secrets in environment variables or secret managers, never in source files.
- Use server-only environment variables for providers and integrations.
- Commit only safe example names, never sample values that resemble credentials.
- Rotate exposed credentials and record the rotation in the team process.
- Grant external services the minimum required permissions.

## Authentication

- Supabase Auth verifies internal accounts. An approved active profile is required for application access. Disable public signup in every hosted project.
- Every protected route and server action must verify the signed-in user.
- Authorization must be tested independently of UI visibility.
- Do not add public SaaS registration or arbitrary customer workspaces.

### Production SSR sessions

- Serve the app and Supabase endpoints over HTTPS. Verify that hosted session cookies use `Secure` and `SameSite=Lax` during sign-in and refresh. Loopback HTTP remains available for local development.
- Preserve the Supabase SSR cookie adapters and Next.js Proxy refresh flow. Forward the SDK's cookie updates and cache headers to the browser. Verify that the CDN and reverse proxy do not cache authenticated responses or responses that set session cookies. Exercise sign-in, refresh and sign-out on the deployed origin.
- The shared browser/server Supabase SSR flow allows browser JavaScript to read these cookies. Preserve that behavior while browser clients rely on it for session maintenance. Consider `HttpOnly` only with a server-only session design that is tested end to end. Keep scripts trusted and protect against cross-site scripting.
- Check cookie attributes without copying session cookie values into logs, screenshots or reports. See the [Supabase SSR advanced guide](https://supabase.com/docs/guides/auth/server-side/advanced-guide).

## Database access

- Use least-privilege database roles and server-side access where appropriate.
- Enable and test Supabase Row Level Security against the internal-team model.
- Do not use RLS as a replacement for server validation.
- Store migrations under version control and review production changes.

Treat the hosted development database as shared business data. Use existing individual accounts and the hosted publishable key. Keep automated test mutations in disposable local or CI environments. Utsav alone approves and applies reviewed hosted migrations. Live AI and real outreach remain approval-gated.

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

## Suppression and audit data

Normalize phone numbers into E.164 using verified country context. Trim and lowercase email for conservative matching. Avoid provider-specific alias rewrites. A plain hash offers weak protection for guessable contacts. Phase 1 stores normalized identifiers behind active-member RLS. Keyed hashing requires a reviewed server-side matching and key rotation contract.

Future outreach must check suppression before scheduling and immediately before sending. Stop if normalization or lookup fails. Team sessions may add records. Corrections and removals require a maintainer. Trusted database producers control event writes. Active members can read activity rows, and security audit rows remain maintainer-only.

For hosted operation, review Supabase Auth rate limits and set a trusted ingress limit for login requests. Supabase rate limits its password token endpoint by the calling IP. Server-side sign-in can share that quota across users. See the [Auth rate limits](https://supabase.com/docs/guides/auth/rate-limits).
