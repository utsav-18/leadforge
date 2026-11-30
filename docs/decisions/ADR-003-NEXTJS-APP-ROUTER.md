# ADR-003: Next.js App Router and TypeScript

- Decision ID: ADR-003
- Title: Next.js App Router and TypeScript
- Date: 2026-11-30
- Status: Accepted

## Context

LeadForge needs typed UI, server request handling and a maintainable internal application foundation.

## Decision

Use Next.js 16.4.6 App Router with TypeScript strict mode, Tailwind CSS and the shadcn/ui foundation.

## Reasons

- Supports server and UI code in one internal application.
- Provides Route Handlers for a thin API layer.
- Matches the planned project stack.
- Avoids an unnecessary separate frontend service.

## Consequences

- Server-only code must remain out of client modules.
- Route Handlers remain thin and delegate feature behavior.
- External integrations require server-side packages or adapters.
