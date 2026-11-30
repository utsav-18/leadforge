# Testing Strategy

Phase 0 uses Vitest for unit tests and Playwright for a Chromium application smoke test.

Run:

```bash
pnpm test
pnpm test:e2e
```

Future implementation should test:

- Unit logic for scoring, normalization and validation
- Integration behavior for discovery, AI, Gmail and WhatsApp adapters
- API requests, authorization and error responses
- Component loading, empty, success and error states
- End-to-end discovery through qualification workflows
- Background job retry, timeout and failure behavior

Prefer isolated tests and controlled fixtures. External services should be mocked unless an explicitly approved sandbox test is required. Critical workflows should include end-to-end coverage after the feature stabilizes.
