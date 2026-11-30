# ADR-005: Testing and CI Strategy

- Decision ID: ADR-005
- Title: Initial testing and CI strategy
- Date: 2026-11-30
- Status: Accepted

## Context

The foundation needs deterministic quality checks without requiring live external services.

## Decision

Use Vitest for unit tests, Playwright Chromium for the application smoke test, and GitHub Actions for formatting, linting, typechecking, unit tests and production builds.

## Reasons

- Covers existing health and welcome behavior.
- Avoids paid or credentialed external APIs.
- Establishes a repeatable quality baseline.
- Keeps CI permissions read-only.

## Consequences

- CI installs Playwright system dependencies for Chromium.
- Live integrations and external credentials are excluded.
- Feature-specific test coverage must expand with implementation.
