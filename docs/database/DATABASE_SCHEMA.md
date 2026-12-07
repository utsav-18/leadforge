# Database Schema

Phase 1 tables are defined in the [foundation migration](../../supabase/migrations/20261130000100_phase_1_foundation.sql). PostgreSQL is the source of truth for constraints and privileges.

The shared hosted project `gjzoeyockkcafpqniuin` records nine applied migrations through `20261206010200`. All 13 application tables have RLS enabled. The earlier [Discovery deployment verification](../development/LEAD_DISCOVERY.md#hosted-deployment-verification) records the catalog comparison against an isolated replay and 139 passing database regression assertions.

The deployed [Phase 2B migration](../../supabase/migrations/20261130000200_phase2_shared_foundation.sql) provides durable job state, versioned activity metadata, and controlled lead admission and transitions. It removes direct lead creation, campaign reassignment, stage, score and evidence writes from active client roles. The [migration plan](PHASE_2_MIGRATION_PLAN.md) describes the API and worker grants.

[Campaign lifecycle enforcement](../../supabase/migrations/20261202000100_lead_discovery_campaigns.sql) adds a nullable `campaigns.industry_key`, a `created_at DESC, id DESC` cursor index, and a trigger that rejects invalid status transitions or edits to closed campaigns. New campaigns start as drafts. [Discovery runs](../../supabase/migrations/20261202000200_lead_discovery_runs.sql) add `discovery_runs` for campaign, job, configuration, status, attempts and counts, `discovery_candidates` for per-run decisions and review hints, and `business_source_identities` for source identity mappings. Active-member RLS permits shared reads, and writes go through `discovery_start_run`, `discovery_complete_run` and `discovery_fail_run`. The [authorisation correction](../../supabase/migrations/20261202000300_discovery_run_authorisation.sql) scopes execution to the active owner and matching queued job and binds CSV completion to the staged review. Candidate rows preserve provenance across runs. `leads.campaign_id` retains the first admission's campaign.

The deployed [Lead Intelligence migration](../../supabase/migrations/20261206010000_lead_intelligence.sql) adds one analysis per scoped job and one score revision per scored analysis. Composite foreign keys across analysis and lead IDs prevent evidence or scores from attaching to a different lead. Lead deletion is restricted while analysis history exists. The scoped worker can claim and complete analysis intents through private functions, and member-facing submission and history functions check active membership.

The deployed [evidence security migration](../../supabase/migrations/20261206010100_intelligence_evidence_security.sql) restricts reads to safe signal columns. The deployed [evidence publication migration](../../supabase/migrations/20261206010200_intelligence_evidence_publication.sql) adds private proposal, decision and approver records. Approval and rejection produce audit events. A maintainer can publish immutable score revisions without a worker.

The pending [manual-operation migration](../../supabase/migrations/20261207000100_intelligence_manual_operation.sql) closes authenticated automated submissions through the Intelligence and shared queue RPCs. See the [manual operation rollout](../development/LEAD_INTELLIGENCE.md#manual-operation-rollout).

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
