# Coding Standards

## TypeScript

- Enable strict mode.
- Use explicit types at module boundaries.
- Prefer domain types and discriminated unions for provider and job results.
- Avoid `any` and unnecessary casts.

## Structure

- Keep modules small and focused.
- Separate UI, route handling, business logic and provider clients.
- Reuse shared packages rather than duplicating implementation.
- Avoid giant components and monolithic service files.

## Naming

- Use clear domain names for leads, businesses, campaigns, messages and replies.
- Use descriptive API route and service names.
- Use noun-based entities and verb-based operations.
- Keep one terminology set across code and documentation.

## Errors and UI

- Use typed errors and safe user-facing messages.
- Handle loading, empty, success and error states.
- Validate input and provider responses.
- Log operational detail without secrets or unnecessary personal data.
