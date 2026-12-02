# Developer Onboarding

## Prerequisites

- Node.js 24.13.0
- pnpm 10.24.0
- Git and approved access to the LeadForge repository
- Docker only for optional isolated database testing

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

Clone with your own GitHub identity and start from current main.

```bash
git clone https://github.com/utsav-18/leadforge.git
cd leadforge
git switch main
git pull --ff-only origin main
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

### Everyday hosted development

Everyday development uses the shared hosted Supabase project `gjzoeyockkcafpqniuin`. Configure the same hosted URL and publishable key in each ignored `apps/web/.env.local` and sign in with your existing individual account. Docker is optional for daily work. Run fixture mutations, migrations, security tests and destructive checks on isolated local Supabase or CI. Submit versioned SQL through GitHub PRs. Only Utsav approves and applies hosted migrations.

Get the URL and publishable key from Connect on the approved Supabase Dashboard project or from Utsav. Run `pnpm dev` and open `http://localhost:3000/login`. Keep existing accounts, passwords and memberships. Coordinate writes because records and schema are shared across branches.

### Isolated database testing

Start a disposable local stack only when needed. Follow the [Supabase runbook](../../supabase/README.md) for local fixture accounts. Keep your everyday hosted environment in place and pass the [test-only variables](TESTING_STRATEGY.md#local-authenticated-browser-tests) to Playwright.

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
