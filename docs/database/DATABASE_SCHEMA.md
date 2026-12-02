# Database Schema

Phase 1 tables are defined in the [foundation migration](../../supabase/migrations/20261130000100_phase_1_foundation.sql). PostgreSQL is the source of truth for constraints and privileges.

The Phase 2B branch adds [a forward migration](../../supabase/migrations/20261130000200_phase2_shared_foundation.sql) for durable job state, versioned activity metadata and controlled lead admission and transitions. It removes direct lead creation, campaign reassignment, stage, score and evidence writes from active client roles. The [migration plan](PHASE_2_MIGRATION_PLAN.md) describes the new API and worker grants. Hosted currently records Phase 1 and Phase 2B. Lead Discovery is merged and awaiting corrected hosted rollout.

The Lead Discovery branch adds [campaign lifecycle enforcement](../../supabase/migrations/20261202000100_lead_discovery_campaigns.sql): a nullable `campaigns.industry_key`, a `created_at DESC, id DESC` index for cursor pagination, drafts as the only initial status, and a trigger that rejects invalid status transitions or edits to closed campaigns. [Discovery runs](../../supabase/migrations/20261202000200_lead_discovery_runs.sql) add `discovery_runs` (campaign FK, job FK, configuration snapshot, status, attempts and counts), `discovery_candidates` (unique per run, source and external ID, with an admission decision and review hints) and `business_source_identities` (unique source and external ID mapped to a business). Members read these tables through active-member RLS but cannot write them. Writes go through `discovery_start_run`, `discovery_complete_run` and `discovery_fail_run`. Repeated discovery preserves provenance through candidate rows; `leads.campaign_id` keeps its first-admission meaning. See the [Discovery runbook](../development/LEAD_DISCOVERY.md).

```mermaid
erDiagram
    AUTH_USERS ||--o| PROFILES : identifies
    BUSINESSES ||--o{ LEADS : anchors
    CAMPAIGNS o|--o{ LEADS : discovers
    PROFILES o|--o{ CAMPAIGNS : creates
    PROFILES o|--o{ LEADS : assigned
    LEADS ||--o{ LEAD_SIGNALS : has
    PROFILES o|--o{ DO_NOT_CONTACT : records
    PROFILES o|--o{ EVENTS : acts
    LEADS o|--o{ EVENTS : references
```

- A source and stable source ID identify a business within that source. Records without an external ID may coexist. Normalized contact lookups return candidates for human review. Shared phones and emails are legitimate. Cross-source identities and multiple provider records per canonical business need a future mapping contract.
- Leads progress through `new`, `qualified`, `contacted`, `replied`, `interested`, `proposal_sent`, `won`, `lost` and `archived`. One open lead per business spans all campaigns. Won, lost and archived records are terminal for uniqueness. Reopening a terminal lead requires the absence of another open lead. Specific transition rules belong to future workflows.
- Campaign status is `draft`, `active`, `paused`, `completed` or `archived`. It describes configuration state.
- Only maintainers can perform deletes. A business with leads is restricted. Deleting a lead cascades to signals and clears the lead reference in events. Deleting a campaign clears its lead references. Deleting an Auth user removes the profile and clears its creator, actor and assignee references.
- Source identity, the partial open-lead index, foreign-key indexes, contact lookup indexes and the suppression unique key cover initial lookup and integrity needs.
- Review retention before processing real contacts. Keep suppression entries as long as necessary to honor an opt-out. Purge contact data in a reviewed maintenance operation and scrub retained evidence or event metadata when needed. Hard deletion and automatic retention jobs are future workflows.
