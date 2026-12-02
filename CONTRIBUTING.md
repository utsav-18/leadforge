# Contributing to LeadForge

LeadForge is an internal, three-developer feature-based project. Read [AGENTS.md](AGENTS.md) and [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) before starting work.

## Setup

For hosted-first web development and isolated database testing, follow [DEVELOPMENT_SETUP.md](docs/development/DEVELOPMENT_SETUP.md). Do not add services or credentials as part of an unrelated change.

## Working branches

Use a short branch name describing the feature and task:

- `feature/lead-discovery`
- `feature/lead-scoring`
- `feature/outreach-history`
- `fix/deduplication`
- `docs/database-context`

Prefer one focused pull request per feature, fix or documentation change.

## Commit conventions

Use clear imperative commit subjects:

- `Add lead discovery campaign contract`
- `Document Supabase migration rules`
- `Fix duplicate lead lookup`

Keep commits focused. Include a Copilot co-author trailer only when required by the active workflow.

## Pull requests

Use `.github/PULL_REQUEST_TEMPLATE.md`. A pull request must explain:

- Summary and affected feature/module
- Behavior and files changed
- Database migrations
- Environment variables
- Tests performed
- Documentation updates
- Potential breaking changes
- Reviewer checks

No unreviewed or failing changes should enter the main branch.

## Code review

Review for behavior, security, privacy, maintainability and cross-feature compatibility. Challenge architectural changes, but keep unrelated cleanup out of the pull request. Submit database changes as versioned SQL through a pull request. Utsav alone approves and applies them to hosted Supabase. Use isolated local Supabase or CI for migration and security tests. External integration changes require explicit review.

## Testing

Run the smallest relevant test set and expand for shared or cross-boundary changes. Record commands and results in the pull request. The testing strategy is in [TESTING_STRATEGY.md](docs/development/TESTING_STRATEGY.md).

## Documentation

Update relevant architecture, database, API or product documentation whenever behavior or decisions change. Do not create duplicate descriptions; update the source of truth and link from related documents.
