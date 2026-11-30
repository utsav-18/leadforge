# Debugging Guide

## First steps

1. Identify whether the failure affects discovery, intelligence, outreach or shared infrastructure.
2. Read the relevant architecture and feature documentation.
3. Reproduce with the smallest test or request.
4. Check safe logs and correlation IDs, not raw credentials or contact data.
5. Verify database state before changing records.

## External integrations

- Confirm which provider and environment were used.
- Verify request validation and configured permissions.
- Mock the provider for repeatable local debugging.
- Distinguish provider failure from application validation failure.

## Background jobs

- Trace the job ID and current state.
- Check retry history and idempotency keys.
- Inspect source and normalized lead state before retrying.
- Avoid rerunning external side effects without confirmation.
