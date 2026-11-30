# Developer Onboarding and Local Setup

## Prerequisites

- Node.js 24.13.0
- pnpm 10.24.0
- Git and approved access to the LeadForge repository
- A running Docker engine for local Supabase

The application versions are:

- Next.js 16.4.6
- React and React DOM 19.3.1
- TypeScript 5.9.3
- Tailwind CSS 4.3.3
- shadcn/ui 4.23.1
- Zod 4.6.7
- Vitest 5.1.2
- Playwright 1.65.1
- ESLint 9.39.5
- Prettier 3.10.1

Node.js and pnpm versions are pinned in `package.json` and `.nvmrc`.

## Installation

Clone with your own GitHub identity. While Phase 1 is under review, use the approved review branch once it is available on the remote. After merge, use the default branch as the starting point for new work.

```bash
git clone https://github.com/utsav-18/leadforge.git
cd leadforge
```

For a Phase 1 review checkout, once the branch is published:

```bash
git fetch origin
git switch --track origin/feature/phase-1-foundation
```

```bash
corepack enable
corepack prepare pnpm@10.24.0 --activate
pnpm install --frozen-lockfile
```

If Corepack cannot modify the Node.js installation on Windows, use `npm install --global pnpm@10.24.0`.

## Local commands

```bash
pnpm dev
pnpm build
pnpm start
pnpm lint
pnpm typecheck
pnpm format
pnpm format:check
pnpm test
pnpm test:e2e
```

The app runs at `http://localhost:3000`. The health endpoint is `GET http://localhost:3000/api/health`.

## Environment files

Create `apps/web/.env.local` from the repository's `.env.example` on a fresh checkout. If the file already exists, preserve its values before switching environments. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` as a pair from the same Supabase project. Restart the dev process after changing either value. Keep the environment file and Supabase CLI state out of Git. The app needs only the publishable key and never needs a service-role key, management token, or database password. See the [environment guide](../operations/ENVIRONMENT_VARIABLES.md).

### Local development and authentication

1. Start Docker and run `npx --yes supabase@3.4.0 start` from the repository root. Get the local API URL and publishable key from `npx --yes supabase@3.4.0 status`. Copy only those two values into the app environment. CLI output can contain privileged local values, so keep it private.
2. Open local Studio at `http://127.0.0.1:54323`. Create and confirm a disposable local Auth account, then use the local SQL Editor to create an active profile tied to that Auth UUID. The [Supabase runbook](../../supabase/README.md#provision-the-three-developers) includes the profile SQL. Verify the local target before running any SQL.
3. Run `pnpm dev` and open `http://localhost:3000/login`. Use the local account's email and password. Confirm the dashboard shows your local profile, then sign out and revisit `/dashboard` to confirm it redirects to login.

### Approved hosted sign-in

Use the production project URL and its matching publishable key from the approved project configuration. For hosted sign-in, use your individually provisioned account. An active profile grants application access independently of GitHub or Supabase Dashboard permissions. Contact the project maintainer if hosted access fails. Switch back to local Supabase before running database fixtures or authenticated browser tests.

## Playwright

Install Chromium once before running the smoke test:

```bash
pnpm --filter leadforge-web exec playwright install chromium
```

Linux and CI may also require:

```bash
pnpm --filter leadforge-web exec playwright install --with-deps chromium
```

Run the checks from the repository root:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
npx --yes supabase@3.4.0 test db --local
```

The browser server uses loopback port `3100`, separate from normal development. The authenticated Chromium tests require disposable local accounts and skip without local fixture credentials. See the [testing strategy](TESTING_STRATEGY.md#local-authenticated-browser-tests) for the fixture variables. Use the local database for all mutation tests.
