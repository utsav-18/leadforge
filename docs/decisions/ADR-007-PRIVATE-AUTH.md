# ADR-007 — Private authentication

**Status** Proposed for team review. Implemented in the Phase 1 change.

Use administrator-provisioned Supabase email/password accounts. The application ships a sign-in and sign-out flow with cookie-backed SSR sessions and a fixed internal success destination. An authorized operator provisions each named developer under the [Supabase runbook](../../supabase/README.md). Public Auth signup is disabled in local configuration and must be disabled and verified in the hosted project.

Provisioning through existing project administration keeps privileged Auth credentials out of the application. Email invitation callbacks and self-service password recovery are deferred.
