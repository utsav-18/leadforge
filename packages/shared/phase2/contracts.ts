export const leadStages = [
  "new",
  "qualified",
  "contacted",
  "replied",
  "interested",
  "proposal_sent",
  "won",
  "lost",
  "archived",
] as const;

export type LeadStage = (typeof leadStages)[number];

const leadTransitions: Record<LeadStage, readonly LeadStage[]> = {
  new: ["qualified", "archived"],
  qualified: ["contacted", "lost", "archived"],
  contacted: ["replied", "interested", "lost", "archived"],
  replied: ["interested", "lost", "archived"],
  interested: ["proposal_sent", "won", "lost", "archived"],
  proposal_sent: ["won", "lost", "archived"],
  won: [],
  lost: [],
  archived: [],
};

export function canTransitionLead(from: LeadStage, to: LeadStage, manualContact = false): boolean {
  return leadTransitions[from].includes(to) && manualContact === (to === "contacted");
}

export const errorStatuses = {
  INVALID_INPUT: 400,
  UNAUTHENTICATED: 401,
  INACTIVE_MEMBER: 403,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  INVALID_TRANSITION: 409,
  STALE_VERSION: 409,
  SUPPRESSED: 409,
  IDEMPOTENCY_CONFLICT: 409,
  RATE_LIMITED: 429,
  PROVIDER_ERROR: 502,
  PROVIDER_UNAVAILABLE: 503,
} as const;

export type ErrorCode = keyof typeof errorStatuses;
export type ApiResult<T> =
  { data: T } | { error: { code: ErrorCode; message: string; requestId: string } };
export type Page<T> = { items: T[]; nextCursor: string | null };

export type DiscoveryCandidate = {
  source: string;
  externalId: string;
  name: string;
  observedAt: string;
  city?: string | undefined;
  category?: string | undefined;
  industryKey?: string | undefined;
  website?: string | undefined;
};

export type LeadSummary = {
  id: string;
  businessId: string;
  businessName: string;
  stage: LeadStage;
  score: number | null;
  assignedTo: string | null;
  updatedAt: string;
};

export type EvidenceRef = { id: string; observedAt: string };
export type Evidence = EvidenceRef & {
  sourceKind: "website_observation" | "approved_import" | "developer_observation";
  observation: string;
  sourceRef: string;
  analysisId: string | null;
};

export type ScoreRevision = {
  leadId: string;
  score: number;
  scorerVersion: string;
  scoredAt: string;
  factors: { key: string; points: number; rationale: string; evidenceIds: string[] }[];
};

export type ApprovalRef = { draftId: string; version: number; actorId: string; approvedAt: string };
export type DraftRef = {
  id: string;
  leadId: string;
  version: number;
  channel: "email" | "whatsapp";
  status: "draft" | "approved" | "queued" | "sent" | "failed" | "uncertain" | "canceled";
};
export type DeliveryResult =
  | { outcome: "accepted"; providerRef: string }
  | { outcome: "blocked" | "failed" | "uncertain"; safeCode: string };

export function normalizeDisplayText(value: string): string {
  return value.trim().replace(/\s+/gu, " ");
}
