# Development Setup

## Prerequisites

- Node.js 24.13.0
- pnpm 10.24.0

The Phase 0 application versions are:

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

The Phase 0 application requires no environment variables. Create a local `.env.local` only if later implementation requires one. Never commit `.env`, `.env.local`, credentials or service-role keys. `.env.example` documents approved public configuration names only.

## Playwright

Install Chromium once before running the smoke test:

```bash
pnpm --filter leadforge-web exec playwright install chromium
```

Linux and CI may also require:

```bash
pnpm --filter leadforge-web exec playwright install --with-deps chromium
```
