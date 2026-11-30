# Environment Variables

Phase 0 requires no environment variables. `.env.example` is tracked as a safe template and contains no values.

## Required categories

Potential future variables should cover:

- Supabase project URL and server key
- Supabase public configuration
- AI provider credentials
- Apify credentials
- Gmail OAuth configuration
- Meta WhatsApp Cloud API credentials
- PageSpeed API credentials if applicable
- Telegram bot configuration
- Sentry configuration
- Demo deployment credentials
- Background job provider credentials

## Rules

- Never commit real values.
- Keep secret values server-side.
- Use `.env.example` names only after implementation setup is approved.
- Limit integration permissions to the workflow.
- Document the purpose of every variable without exposing secret values.
