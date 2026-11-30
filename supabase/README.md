# Supabase

## Local setup

Install Docker with a running engine. Run these commands from the repository root using the official Supabase CLI via npm.

```bash
npx --yes supabase@3.4.0 start
npx --yes supabase@3.4.0 status
npx --yes supabase@3.4.0 migration up --local
npx --yes supabase@3.4.0 test db
```

Copy `.env.example` to `apps/web/.env.local`. Use the local API URL and publishable key from status. The CLI may also print privileged local secrets. Keep those out of the app environment.

Use `npx --yes supabase@3.4.0 db reset --local` to rebuild a disposable local database and replay migrations. This erases local accounts and data. Local signup and seeding are disabled. Use local Studio to provision test accounts. Use `npx --yes supabase@3.4.0 stop` to stop the stack.

## Provision the three developers

1. In the existing approved Supabase project, disable **Allow new users to sign up** under Authentication. Enable the email provider for password sign-in and keep unused providers and anonymous sign-ins disabled. Use the same process in local Studio for test users.
2. In **Authentication → Users**, have the project administrator create and confirm each verified team email address. Coordinate initial password setup privately, using a different strong random password for each user. Deliver any administrator-issued password through a secure one-time channel and coordinate password rotation through the administrator. The app supports password sign-in for provisioned accounts.
3. Copy the first developer's Auth user UUID from **Authentication → Users**. In the SQL Editor, create the profile as inactive using a maintainer account. Substitute the verified UUID and approved display name.

   ```sql
   insert into public.profiles (id, display_name, is_active)
   values ('<auth-user-uuid>'::uuid, '<display-name>', false)
   returning id, is_active;
   ```

4. In a fresh browser session, have the developer sign in at `/login` with the assigned credentials. Expect rejection and verify that visiting `/dashboard` returns to `/login`. For a separate RLS check, use the same user's authenticated session with the publishable key in a trusted local client and read their own profile by UUID. The inactive user should receive zero rows. Keep the session token out of logs and reports.
5. After membership approval, activate only the verified profile in the SQL Editor. Confirm that the statement returns exactly one row.

   ```sql
   update public.profiles
   set is_active = true
   where id = '<auth-user-uuid>'::uuid
     and is_active = false
   returning id, is_active;
   ```

6. Sign in again in a fresh browser session and verify the dashboard shows the expected developer name. Repeat the read-only profile lookup and expect one active row. Verify session refresh and sign-out, then confirm signed-out visits to `/dashboard` return to `/login`. Repeat account creation, inactive verification, approval and activation for the remaining two developers. Application membership requires no Supabase Dashboard role.
7. Offboard by setting that profile's `is_active` to false. Immediately revoke the Supabase account's sessions or disable the identity as part of offboarding. Confirm that protected access is denied before closing the request.

## Reviewed hosted migration

Run from the repository root. Confirm the project reference against the Dashboard and the hosted URL configured in `apps/web/.env.local`. Authenticate using the interactive CLI flow and keep authentication material out of Git and chat.

```powershell
$projectRef = Read-Host 'Confirmed Supabase project reference'
npx --yes supabase@3.4.0 login
npx --yes supabase@3.4.0 link --project-ref $projectRef
npx --yes supabase@3.4.0 migration list --remote
npx --yes supabase@3.4.0 db push --remote --dry-run --skip-vault
```

CLI 3.4.0 targets the local database by default, even in a linked repository. Check the target on every hosted operation. Before the first deployment, confirm that `authenticated` has `USAGE` on `public`, the seven Phase 1 tables and `leadforge_private` do not yet exist, and `20261130000100_phase_1_foundation.sql` is the only pending migration. Stop on unexpected history or schema objects.

After explicit deployment approval, run `npx --yes supabase@3.4.0 db push --remote --skip-vault` and confirm the applied version with `npx --yes supabase@3.4.0 migration list --remote`. Use `db query --remote --read-only` for hosted catalog checks. Verify hosted Auth and Data API settings separately in the Dashboard. Keep `public` exposed and `leadforge_private` outside the Data API. Use disposable local data for reset and test commands.

## Hosted Phase 1 verification

Production project `gjzoeyockkcafpqniuin` records migration `20261130000100`. Supabase CLI 3.4.0 reported the same local and remote version, and a post-deployment dry run reported no pending migrations, seeds or custom roles.

Read-only catalog inspection confirmed the seven application tables, RLS on all seven, the 16 reviewed policies, nine foreign keys, 20 indexes, five enums and four timestamp triggers. Effective table and column grants matched the migration. The membership helper uses an empty search path and grants execution to `authenticated`. The timestamp trigger function runs as invoker and neither client role can execute it directly.

The hosted Auth endpoint accepted the configured publishable key and reported public signup disabled. Publishable-key-only reads returned no application data and `404 PGRST205` on all seven tables. PostgREST rejected selection of `leadforge_private` with `406 PGRST106`. With the hosted environment loaded, the local web app returned `307` from `/dashboard` to `/login` with `Cache-Control: private, no-store`. All three signed-out Chromium assertions reported success before the Windows runner stalled during shutdown and was stopped.

Read-only checks confirmed that all three developers have active profiles linked to confirmed Auth accounts. The account operator reported nine successful hosted inactive-member checks and 12 active-session checks for the first developer. The [Phase 1 handoff](../docs/development/PHASE_1_HANDOFF.md) records the validated scope and the deferred natural-expiry refresh and HTTPS cookie checks. Keep write-oriented security fixtures on the local stack.
