# Safe Parallel Development

## Isolation

- Work on separate feature branches.
- Avoid concurrent edits to the same files.
- Use a handoff record for shared modules and dependencies.
- Agree on API contracts before frontend and backend work proceeds independently.
- Agree on schema contracts before dependent services are implemented.

## Shared ownership

- Use shared packages only for genuinely reusable behavior.
- Do not create independent implementations of lead, campaign or message models.
- Record database migrations and review them with the team.

## Integration

- Use pull requests for integration.
- Run relevant tests before merging.
- Resolve contract conflicts explicitly rather than choosing one implementation without review.
- Never merge unreviewed or failing work.
