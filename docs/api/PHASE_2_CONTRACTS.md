# Phase 2 Shared Contracts

**Status** Proposed. All paths, schemas and events below are implementation contracts for review. Phase 1 currently exposes only the health endpoint.

**Freeze before parallel work** API envelopes, types and schemas in this file, the lead transition table, identity rules, versioned event/job envelopes, approval/delivery and fixture interfaces. Shared changes require cross-review and a matching test fixture and migration review when applicable. Module owners control private query shapes, UI DTOs and adapter internals. Extend provider mappings, optional metadata and scoring formula weights after integration through a versioned contract review.

## Boundaries and common types

| Module       | Owns                                                                                              | Reads from other slices                                |
| ------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Discovery    | Campaigns, runs, candidate normalization and atomic business/lead admission                       | A lead's identity and open/terminal status             |
| Intelligence | Lead workflow, website observations, enrichment, signals, scoring and opportunity recommendations | Canonical business and campaign provenance             |
| Outreach     | Draft versions, approvals, suppression, delivery and reminders                                    | Read-only lead and evidence DTOs or synthetic fixtures |

DTOs describe application boundaries. Database row types remain generated. Use UUID strings, UTC ISO 8601 timestamps, E.164 phones where supported, and a documented conservative normalization rule for email. Resource DTOs omit provider payloads and private contacts unless needed on an authorized screen.

```ts
type Id = string;
type Timestamp = string;
type LeadStage =
  | "new"
  | "qualified"
  | "contacted"
  | "replied"
  | "interested"
  | "proposal_sent"
  | "won"
  | "lost"
  | "archived";
type JobKind = "discovery.run" | "intelligence.analyze" | "outreach.deliver" | "outreach.remind";
type JobStatus = "queued" | "running" | "succeeded" | "failed" | "canceled";
type EvidenceRef = { id: Id; observedAt: Timestamp };
type Evidence = EvidenceRef & {
  sourceKind: "website_observation" | "approved_import" | "developer_observation";
  observation: string;
  sourceRef: string;
  analysisId: Id | null;
};
type ScoreRevision = {
  leadId: Id;
  score: number;
  scorerVersion: string;
  scoredAt: Timestamp;
  factors: { key: string; points: number; rationale: string; evidenceIds: Id[] }[];
};
type DeliveryResult =
  | { outcome: "accepted"; providerRef: string }
  | { outcome: "blocked" | "failed" | "uncertain"; safeCode: string };
type ApprovalRef = { draftId: Id; version: number; actorId: Id; approvedAt: Timestamp };
type LeadSummary = {
  id: Id;
  businessId: Id;
  businessName: string;
  stage: LeadStage;
  score: number | null;
  assignedTo: Id | null;
  updatedAt: Timestamp;
};
type CampaignInput = {
  name: string;
  niche: string;
  industryKey: string;
  targetLocations: string[];
  discoverySource: string;
  maximumLeads: number;
};
type DiscoveryCandidate = {
  source: string;
  externalId: string;
  name: string;
  city?: string;
  category?: string;
  website?: string;
  observedAt: Timestamp;
};
type JobRef = { id: Id; kind: JobKind; status: JobStatus; resourceId: Id };
type DraftRef = {
  id: Id;
  leadId: Id;
  version: number;
  channel: "email" | "whatsapp";
  status: "draft" | "approved" | "queued" | "sent" | "failed" | "uncertain" | "canceled";
};
type ApiResult<T> = { data: T } | { error: { code: string; message: string; requestId: Id } };
```

### Zod boundary rules

Use strict objects and reuse primitives. Validate UUIDs with `z.uuid()`, ISO timestamps with `z.iso.datetime()`, email addresses with `z.email()`, and channel/stage with explicit enums. Trim names and locations, reject empty members, and bound campaign names and niches to 120 characters, locations to 10 entries of 100 characters, and lead limits to 1–100 per run. Allow only configured provider identifiers. Externally supplied URLs must be HTTP(S) and pass the fetcher's network safety checks separately. Patch validation requires an expected timestamp or version and at least one allowed field. For portable fixtures use a default 25-row page, maximum 100, and an opaque stable cursor. Bound edited drafts to 150 subject and 3,000 body characters with stricter per-channel limits as needed. Approval requires the resource ID, version, and an explicit human action. Derive actor ID and project context on the server.

Normalize identity per approved source and external ID. Preserve the original value and provenance where source terms permit. Trim text and collapse excess whitespace for comparison. Use E.164 only with an explicit country context and normalize email domains conservatively. Shared contact details, near-matching names and addresses are candidates for review. Use server-side transactions and uniqueness for trusted identity admission. Paginate by a documented order such as `createdAt DESC, id DESC` and reject cursors for incompatible filters.

Validate scores with `z.number().int().min(0).max(100)`, evidence IDs with `z.array(z.uuid())` and bounded observations and rationale with trimmed nonempty strings. Each factor cites only observations belonging to the lead and scoring revision. An unavailable observation is explicit and supplies no invented score contribution.

Proposed schema shapes for the entry points shared across slices:

```ts
const id = z.uuid();
const timestamp = z.iso.datetime();
const name = z.string().trim().min(1).max(120);
const lookupKey = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/);
const version = z.number().int().positive();
const campaignInput = z.strictObject({
  name,
  niche: name,
  industryKey: lookupKey,
  discoverySource: lookupKey,
  targetLocations: z.array(z.string().trim().min(1).max(100)).min(1).max(10),
  maximumLeads: z.number().int().min(1).max(100),
});
const runInput = z.strictObject({
  keywords: z.array(name).min(1).max(10),
  expectedUpdatedAt: timestamp,
});
const analysisInput = z.strictObject({ expectedUpdatedAt: timestamp });
const draftInput = z.strictObject({
  recipient: z.discriminatedUnion("channel", [
    z.strictObject({ channel: z.literal("email"), address: z.email() }),
    z.strictObject({
      channel: z.literal("whatsapp"),
      address: z.string().regex(/^\+[1-9]\d{1,14}$/),
    }),
  ]),
  evidenceIds: z.array(id).max(10),
});
const approvalInput = z.strictObject({ version, confirm: z.literal(true) });
const sendInput = z.strictObject({ version });
```

Check industry and provider keys against the approved runtime allowlists. Confirm selected evidence and the recipient belong to the intended lead. A change to the normalized recipient creates a new version and requires new approval. Campaign transitions use `draft → active → paused/completed → archived`, with `paused → active` for resuming. Archive unused drafts explicitly. Only active campaigns can enqueue runs, and pausing prevents new dispatch.

### HTTP contract

All routes below are under `/api`; signed-in users still need active membership. Resources use `{data: ...}`; lists use `{data: {items, nextCursor}}`. Accepted jobs return `202` and a `JobRef`. `expectedUpdatedAt` or `version` protects writes from concurrent edits. Side-effecting create/run/send operations accept an `Idempotency-Key` scoped to actor and operation, backed by a database uniqueness guarantee. A key with a different payload returns a conflict.

| Method and path                    | Request                                          | Result                                                    |
| ---------------------------------- | ------------------------------------------------ | --------------------------------------------------------- |
| GET /campaigns                     | cursor, limit, status                            | Campaign summaries and next cursor                        |
| POST /campaigns                    | CampaignInput                                    | 201 campaign                                              |
| PATCH /campaigns/:id               | allowed campaign fields, expectedUpdatedAt       | updated campaign                                          |
| POST /campaigns/:id/keywords       | bounded niche and location context               | editable keyword suggestions, rationale and fallback flag |
| POST /campaigns/:id/runs           | selected keywords, expectedUpdatedAt             | 202 job                                                   |
| GET /campaigns/:id/runs            | cursor, limit                                    | run summaries and counts                                  |
| GET /discovery-runs/:id            | cursor, limit                                    | state, progress and candidate decisions                   |
| GET /leads                         | cursor, limit, stage, assignedTo                 | LeadSummary page                                          |
| GET /leads/:id                     | none                                             | lead, business summary, scores and evidence IDs           |
| GET /businesses/:id                | none                                             | business detail and permitted provenance                  |
| PATCH /leads/:id                   | stage, assignment or notes, expectedUpdatedAt    | updated lead                                              |
| POST /leads/:id/analyses           | expectedUpdatedAt                                | 202 job                                                   |
| GET /leads/:id/analyses            | cursor, limit                                    | observations, evidence and scores by revision             |
| GET /outreach/drafts               | cursor, limit, leadId, status                    | draft and history summaries                               |
| POST /leads/:id/outreach-drafts    | recipient channel/address, selected evidence IDs | 201 editable draft                                        |
| PATCH /outreach/drafts/:id         | version, edited content                          | next draft version                                        |
| POST /outreach/drafts/:id/approval | version                                          | approved frozen version                                   |
| POST /outreach/drafts/:id/send     | approved version, idempotency key                | 202 delivery intent                                       |
| POST /leads/:id/follow-ups         | reminder time, note                              | 201 reminder                                              |
| GET /leads/:id/outreach-history    | cursor, limit                                    | attempt, outcome and reminder summaries                   |
| GET /outreach/metrics              | bounded date range                               | aggregated counts by channel and outcome                  |
| POST /outreach/suppressions        | contactType, identifier, safe reason             | 201 suppression or existing result                        |

Use `400 INVALID_INPUT`, `401 UNAUTHENTICATED`, `403 INACTIVE_MEMBER` or `FORBIDDEN`, `404 NOT_FOUND`, `409 INVALID_TRANSITION`, `STALE_VERSION`, `SUPPRESSED` or `IDEMPOTENCY_CONFLICT`, `429 RATE_LIMITED`, `502 PROVIDER_ERROR`, and `503 PROVIDER_UNAVAILABLE`. Return stable safe messages. Include `Retry-After` where known. Keep raw provider failures in redacted server telemetry.

## Lead lifecycle and concurrency

| From                | Allowed next states                 |
| ------------------- | ----------------------------------- |
| new                 | qualified, archived                 |
| qualified           | contacted, lost, archived           |
| contacted           | replied, interested, lost, archived |
| replied             | interested, lost, archived          |
| interested          | proposal_sent, won, lost, archived  |
| proposal_sent       | won, lost, archived                 |
| won, lost, archived | Terminal for Phase 2                |

Use audited transitions by a valid active developer and a compare-and-set on `updated_at`. Record a contact transition only after confirmed delivery or an explicit manual contact record. Keep automatic stage writes behind the Intelligence transition service. Outreach emits the delivery event, while Intelligence owns the listener's transition semantics. Unsupported transitions return 409. A new opportunity for a previously closed business uses a fresh lead under the existing one-open-lead constraint.

## Events, jobs and AI

- Event envelope `{id, type, version: 1, occurredAt, resourceId, leadId?, actorId?, requestId, metadata}`. Register strict per-type metadata for `discovery.run.finished` (counts), `lead.stage.changed` (from, to), `lead.analysis.finished` (analysisId, evidence count, scorer version), `outreach.draft.approved` (draftId, version, channel), `outreach.delivery.recorded` (attemptId, channel, outcome), and `outreach.suppression.recorded` (suppressionId, channel). Keep contacts and message text out of event payloads. Trusted write operations set actors and distinguish activity from security audit records.
- Job envelope `{jobId, kind, version: 1, resourceId, requestId, notBefore?}`. Store owner, attempt count, next attempt, lease expiry, last safe error and terminal timestamps in Postgres. Publish after commit and reconcile pending dispatch. Workers claim the job with a lease and write progress using its lease ID. Retry transient failures with bounded exponential backoff and jitter. Mark permanent validation failures terminal. Provider timeout after a send request means uncertain outcome and requires reconciliation before retry. No automatic resend on unknown outcomes.
- AI abstraction `generateStructured({operation, promptVersion, input, resultSchema, requestId}, {signal})` returns validated value, model and usage metadata or a typed provider error. Operations are `discovery.keywords`, `intelligence.opportunity` and `outreach.draft`. Providers receive selected, grounded context only. Bound token budgets, reject unsupported evidence references, and treat website text as untrusted data. The scoring service is deterministic. No model can approve or enqueue a message.
- Use per-feature counters for duration, retries, quota rejections and errors. Log request/job/resource IDs, module and safe error codes. Redact tokens, URLs with query strings, lead contacts, message bodies and prompts. Use provider secrets and OAuth refresh tokens only server-side. Verify official webhook signatures and replay keys before accepting receipts.
- Capture the immutable approval version, normalized destination and permissions at approval. Recheck scope, suppression, opt-in where applicable, and version immediately before delivery. Coordinate suppression and dispatch with the same recipient-specific lease or transaction guard. An already-submitted external request can still complete. Serialize local decisions, record in-flight status, and stop further sends.
- Mock adapters share the real interfaces and throw typed errors. Use deterministic candidate fixtures (same source ID, shared phone, no website), analysis observations (reachable, timeout, blocked target, insufficient evidence), AI malformed output, and delivery fixtures (accepted, denied, duplicate, timeout/unknown). Inject a fake clock and in-process job runner in tests. Fixtures must be synthetic and contain no external credentials.
