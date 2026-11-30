# Environment Variables

Copy the repository's `.env.example` to `apps/web/.env.local`. Next.js loads the application environment from `apps/web`.

| Variable                               | Value                                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | Supabase project URL or the local API URL from `supabase status`                           |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public key with the `sb_publishable_` prefix from the Supabase project or modern local CLI |

Use HTTPS for hosted environments. The app validates the public variable shape and disables sign-in when either value is invalid or missing. Configure public variables before building for a deployment. Public pages and the health endpoint work with empty configuration. No private application variables are used in Phase 1. Keep secret and legacy service-role keys out of web configuration and Git.

See the [Supabase runbook](../../supabase/README.md) for local and hosted setup.
