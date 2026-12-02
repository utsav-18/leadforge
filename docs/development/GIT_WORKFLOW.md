# Git Workflow

## Branches

- Create focused feature, fix or documentation branches from the current main branch.
- Use `feature/`, `fix/`, `docs/` or `chore/` prefixes.
- Rebase or update without rewriting reviewed commits unexpectedly.

## Pull requests

- Complete `.github/PULL_REQUEST_TEMPLATE.md`.
- Obtain at least one review.
- Require database, security or integration review where relevant.
- Never merge failing or unreviewed work.

Developers submit versioned SQL in a GitHub PR. Only Utsav approves and applies hosted migrations. Validate in CI or a disposable local database. Hosted schema changes can affect every branch, so record deployment dependencies in each PR.

## Commits

- Use short imperative subjects.
- Keep each commit reviewable.
- Do not commit credentials or generated local state.

## Releases

Release and changelog procedures remain open until the team selects deployment and operations practices.
