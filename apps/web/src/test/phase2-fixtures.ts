import type {
  DeliveryAuthorization,
  DeliveryIntent,
} from "../../../../packages/integrations/phase2/delivery";
import type {
  DiscoveryCandidate,
  Evidence,
  LeadSummary,
} from "../../../../packages/shared/phase2/contracts";
import type { EnqueueInput } from "../../../../packages/shared/phase2/jobs";

export const fixtureTime = "2026-11-30T00:00:00Z";

export const fixtureIds = {
  actor: "31000000-0000-4000-8000-000000000001",
  business: "31000000-0000-4000-8000-000000000002",
  lead: "31000000-0000-4000-8000-000000000003",
  campaign: "31000000-0000-4000-8000-000000000004",
  evidence: "31000000-0000-4000-8000-000000000005",
  draft: "31000000-0000-4000-8000-000000000006",
  request: "31000000-0000-4000-8000-000000000007",
};

export const fixtureLead: LeadSummary = {
  id: fixtureIds.lead,
  businessId: fixtureIds.business,
  businessName: "Example Books",
  stage: "new",
  score: null,
  assignedTo: null,
  updatedAt: fixtureTime,
};

export const fixtureEvidence: Evidence = {
  id: fixtureIds.evidence,
  observedAt: fixtureTime,
  sourceKind: "website_observation",
  observation: "This synthetic page has a readable contact link.",
  sourceRef: "https://books.example.invalid/",
  analysisId: null,
};

const books: DiscoveryCandidate = {
  source: "fixture",
  externalId: "books-001",
  name: "Example Books",
  city: "Example City",
  category: "Retail",
  industryKey: "retail",
  website: "https://books.example.invalid/",
  observedAt: fixtureTime,
};
export const fixtureCandidates: readonly DiscoveryCandidate[] = [
  books,
  { ...books, name: " Example  Books " },
  {
    source: "fixture",
    externalId: "coffee-002",
    name: "Example Cafe",
    city: "Other City",
    category: "Food",
    industryKey: "food",
    observedAt: fixtureTime,
  },
];

export const fixtureJob: EnqueueInput = {
  version: 1,
  kind: "intelligence.analyze",
  resourceId: fixtureIds.lead,
  requestId: fixtureIds.request,
  idempotencyKey: "fixture-analysis",
};

export const fixtureDelivery: DeliveryIntent = {
  approval: {
    draftId: fixtureIds.draft,
    version: 1,
    actorId: fixtureIds.actor,
    approvedAt: fixtureTime,
  },
  destination: { channel: "email", address: "reader@example.invalid" },
  contentFingerprint: "a".repeat(64),
  idempotencyKey: "fixture-delivery",
};
export const fixtureDeliveryAuthorization: DeliveryAuthorization = {
  approval: fixtureDelivery.approval,
  destination: fixtureDelivery.destination,
  contentFingerprint: fixtureDelivery.contentFingerprint,
  active: true,
  suppressed: false,
  consentGranted: true,
};
