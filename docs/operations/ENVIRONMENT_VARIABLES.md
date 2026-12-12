# Environment Variables

Copy the repository's `.env.example` to `apps/web/.env.local`. Next.js loads the application environment from `apps/web`.

| Variable                               | Value                                                                       |
| -------------------------------------- | --------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Shared hosted URL for `gjzoeyockkcafpqniuin`                                |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Matching `sb_publishable_` key for the shared hosted project                |
| `LEADFORGE_OSM_DATASET_PATH`           | Optional local normalized OSM JSON file/directory; never commit the dataset |

Use HTTPS for hosted environments. The app validates the public variable shape and disables sign-in when either value is invalid or missing. Configure public variables before building for a deployment. Public pages and the health endpoint work with empty configuration. No private application variables are used in Phase 1. Keep secret and legacy service-role keys out of web configuration and Git.

For isolated Playwright, set `LEADFORGE_TEST_SUPABASE_URL` to a loopback HTTP URL and `LEADFORGE_TEST_SUPABASE_PUBLISHABLE_KEY` to the matching local publishable key in the test process. The test server overrides the everyday hosted configuration. Keep fixture values out of Git.

See the [Supabase runbook](../../supabase/README.md) for local and hosted setup.
