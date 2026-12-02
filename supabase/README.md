# Supabase

## Everyday hosted development

Everyday development uses the shared hosted Supabase project `gjzoeyockkcafpqniuin`. Configure the same hosted URL and publishable key in each ignored `apps/web/.env.local` and sign in with your existing individual account. Docker is optional for daily work. Run fixture mutations, migrations, security tests and destructive checks on isolated local Supabase or CI. Submit versioned SQL through GitHub PRs. Only Utsav approves and applies hosted migrations.

## Isolated local testing

Install Docker with a running engine. Run these commands from the repository root using the official Supabase CLI via npm.

```bash
npx --yes supabase@3.4.0 start
npx --yes supabase@3.4.0 status
npx --yes supabase@3.4.0 migration up --local
npx --yes supabase@3.4.0 test db --local
```

Keep the hosted `apps/web/.env.local` in place. For Playwright pass the loopback URL and publishable key as test-only variables using the [local browser test instructions](../docs/development/TESTING_STRATEGY.md#local-authenticated-browser-tests). Use only the publishable key from local status.

Use a new disposable stack for a fresh replay. Keep automated fixture writes, security tests and destructive checks on disposable databases. Local signup and seeding are disabled. Use local Studio to provision test accounts. Use `npx --yes supabase@3.4.0 stop` to stop the stack.

## Provision the three developers

The current hosted accounts and memberships are permanent. The procedure below is a reference for isolated local fixtures or separately approved membership administration.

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

Only Utsav can approve and apply migrations after GitHub PR review. Plan recovery for significant or destructive changes. Hosted applies and database resets are never automated.

Run from the repository root. Confirm the project reference against the Dashboard and the hosted URL configured in `apps/web/.env.local`. Authenticate using the interactive CLI flow and keep authentication material out of Git and chat.

```powershell
$projectRef = Read-Host 'Confirmed Supabase project reference'
npx --yes supabase@3.4.0 login
npx --yes supabase@3.4.0 link --project-ref $projectRef
npx --yes supabase@3.4.0 migration list --remote
npx --yes supabase@3.4.0 db push --remote --dry-run --skip-vault
```

CLI 3.4.0 targets the local database by default, even in a linked repository. Check the target on every hosted operation. Compare history and catalog prerequisites with the approved migration before every hosted apply. Stop on unexpected history or schema objects.

After explicit deployment approval, run `npx --yes supabase@3.4.0 db push --remote --skip-vault` and confirm the applied version with `npx --yes supabase@3.4.0 migration list --remote`. Use `db query --remote --read-only` for hosted catalog checks. Verify hosted Auth and Data API settings separately in the Dashboard. Keep `public` exposed and `leadforge_private` outside the Data API. Use disposable local data for reset and test commands.

### Discovery corrective rollout

The original Campaigns and Runs files stay intact. Starting from hosted Phase 2B, Utsav must confirm this exact order in the dry run:

1. `20261202000100_lead_discovery_campaigns.sql`
2. `20261202000150_discovery_rollout_guard.sql`
3. `20261202000200_lead_discovery_runs.sql`
4. `20261202000300_discovery_run_authorisation.sql`

Use a quiet window. The guard temporarily closes active-member app access before the original Runs grants can take effect. The correction restores access in the same transaction as the new checks. Auth accounts and memberships stay intact. If the apply stops after the guard, keep access closed, inspect history and the catalog, and finish the reviewed correction before reopening.

Developers whose isolated stacks already applied both original files can run `npx --yes supabase@3.4.0 migration up --local --include-all` against the intended local stack. The historical guard is a no-op when the original Runs functions already exist. The correction scopes access and backfills queued CSV digests in place. Fresh replay runs the full order.

After a separately approved hosted apply, verify the helper reopened, migration history shows no pending files, the existing developers can sign in, and shared campaign and run history is readable. Keep security mutations and concurrency fixtures on isolated local stacks.

## Hosted Phase 1 verification

At the Phase 1 handoff, production project `gjzoeyockkcafpqniuin` recorded migration `20261130000100`. The post-deployment dry run at that point reported no pending migrations, seeds or custom roles.

Read-only catalog inspection confirmed the seven application tables, RLS on all seven, the 16 reviewed policies, nine foreign keys, 20 indexes, five enums and four timestamp triggers. Effective table and column grants matched the migration. The membership helper uses an empty search path and grants execution to `authenticated`. The timestamp trigger function runs as invoker and neither client role can execute it directly.

The hosted Auth endpoint accepted the configured publishable key and reported public signup disabled. Publishable-key-only reads returned no application data and `404 PGRST205` on all seven tables. PostgREST rejected selection of `leadforge_private` with `406 PGRST106`. With the hosted environment loaded, the local web app returned `307` from `/dashboard` to `/login` with `Cache-Control: private, no-store`. All three signed-out Chromium assertions reported success before the Windows runner stalled during shutdown and was stopped.

Read-only checks confirmed that all three developers have active profiles linked to confirmed Auth accounts. The account operator reported nine successful hosted inactive-member checks and 12 active-session checks for the first developer. The [Phase 1 handoff](../docs/development/PHASE_1_HANDOFF.md) records the validated scope and the deferred natural-expiry refresh and HTTPS cookie checks. Keep write-oriented security fixtures on the local stack.
