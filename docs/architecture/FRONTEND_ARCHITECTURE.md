# Frontend Architecture

The planned frontend is a Next.js App Router application in `apps/web`, using TypeScript, Tailwind CSS and shadcn/ui.

Phase 0 includes the Next.js App Router, strict TypeScript configuration, Tailwind CSS, shadcn/ui foundation, and a minimal welcome page. Phase 1 adds private sign-in and a protected dashboard with navigation for implemented routes.

## Structure

- Route pages render feature-oriented dashboards and detail views.
- Server components and server actions may read team-owned data.
- Route Handlers expose stable APIs for browser and integration use.
- Feature modules own discovery, intelligence, outreach and demo UI.
- Shared UI components belong in a shared package only after reuse is demonstrated.

## Required UI states

Every asynchronous workflow needs loading, empty, success and error states. Invalid provider or API responses must not appear as successful feature results.

## Accessibility

Use semantic controls, labels, keyboard support and visible focus states. Demo previews and message editors must remain usable at desktop and mobile widths.

## Internal scope

The UI is for three internal users. It must not include customer onboarding, plan selection, tenant switching or public SaaS settings.
