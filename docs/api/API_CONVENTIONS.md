# API Conventions

The conventions below apply to future Route Handlers.

## Requests

- Validate input at the route boundary.
- Use TypeScript request and response types.
- Accept only documented fields.
- Use stable feature-oriented resource names.

## Responses

- Use consistent success response shapes.
- Use typed errors with safe public messages.
- Include provider or job status where relevant.
- Do not leak provider credentials or internal stack traces.

## Errors

Use stable error codes and distinguish:

- Validation errors
- Authentication errors
- Authorization errors
- Not-found resources
- Conflict or invalid state
- External provider failure
- Rate-limit or unavailable state

## Side effects

Use idempotency for repeated outreach, demo or job operations. Return visible pending or failed state rather than silently pretending an operation succeeded.
