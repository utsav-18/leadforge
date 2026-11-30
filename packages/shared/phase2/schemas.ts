import { z } from "zod";

import { errorStatuses, leadStages, normalizeDisplayText } from "./contracts";

export const id = z.uuid();
export const timestamp = z.iso.datetime({ offset: true });
export const version = z.number().int().positive();
export const lookupKey = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/);
export const idempotencyKey = z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
export const name = z.string().transform(normalizeDisplayText).pipe(z.string().min(1).max(120));
export const stage = z.enum(leadStages);
export const score = z.number().int().min(0).max(100);
export const channel = z.enum(["email", "whatsapp"]);
export const evidenceIds = z.array(id).max(10);
const externalId = z.string().trim().min(1).max(200);
const observation = z.string().trim().min(1).max(1000);

export const phase2Error = z.strictObject({
  code: z.enum(
    Object.keys(errorStatuses) as [keyof typeof errorStatuses, ...(keyof typeof errorStatuses)[]],
  ),
  message: z.string().min(1).max(160),
  requestId: id,
});
export const pageQuery = z.strictObject({
  limit: z.number().int().min(1).max(100).default(25),
  cursor: z.string().min(1).max(512).optional(),
});

export const businessIdentity = z.strictObject({ source: lookupKey, externalId });
const publicWebsite = z.url({ protocol: /^https?$/ });
export const discoveryCandidate = businessIdentity.extend({
  name,
  observedAt: timestamp,
  city: name.optional(),
  category: name.optional(),
  industryKey: lookupKey.optional(),
  website: publicWebsite.optional(),
});

export const campaignInput = z.strictObject({
  name,
  niche: name,
  industryKey: lookupKey,
  discoverySource: lookupKey,
  targetLocations: z.array(z.string().trim().min(1).max(100)).min(1).max(10),
  maximumLeads: z.number().int().min(1).max(100),
});
export type CampaignInput = z.infer<typeof campaignInput>;

export const runInput = z.strictObject({
  keywords: z.array(name).min(1).max(10),
  expectedUpdatedAt: timestamp,
});
export const analysisInput = z.strictObject({ expectedUpdatedAt: timestamp });
export const transitionInput = z.strictObject({
  stage,
  expectedUpdatedAt: timestamp,
  manualContact: z.boolean().default(false),
});
export const leadSummary = z.strictObject({
  id,
  businessId: id,
  businessName: name,
  stage,
  score: score.nullable(),
  assignedTo: id.nullable(),
  updatedAt: timestamp,
});

export const evidence = z.strictObject({
  id,
  observedAt: timestamp,
  sourceKind: z.enum(["website_observation", "approved_import", "developer_observation"]),
  observation,
  sourceRef: z.string().trim().min(1).max(2048),
  analysisId: id.nullable(),
});
export const scoreRevision = z.strictObject({
  leadId: id,
  score,
  scorerVersion: lookupKey,
  scoredAt: timestamp,
  factors: z
    .array(
      z.strictObject({
        key: lookupKey,
        points: z.number().int().min(-100).max(100),
        rationale: observation,
        evidenceIds: evidenceIds.min(1),
      }),
    )
    .max(20),
});

export const recipient = z.discriminatedUnion("channel", [
  z.strictObject({ channel: z.literal("email"), address: z.string().trim().pipe(z.email()) }),
  z.strictObject({
    channel: z.literal("whatsapp"),
    address: z
      .string()
      .trim()
      .regex(/^\+[1-9]\d{1,14}$/),
  }),
]);
export type Recipient = z.infer<typeof recipient>;

export function suppressionKey(destination: Recipient): string {
  // Match the Phase 1 registry; never fold aliases or remove punctuation.
  if (destination.channel === "email") return destination.address.toLowerCase();
  return destination.address;
}

export const draftInput = z.strictObject({ recipient, evidenceIds });
export const approvalInput = z.strictObject({ version, confirm: z.literal(true) });
export const approvalRef = z.strictObject({
  draftId: id,
  version,
  actorId: id,
  approvedAt: timestamp,
});
export const sendInput = z.strictObject({ version });
export const deliveryResult = z.discriminatedUnion("outcome", [
  z.strictObject({ outcome: z.literal("accepted"), providerRef: z.string().min(1).max(120) }),
  ...(["blocked", "failed", "uncertain"] as const).map((outcome) =>
    z.strictObject({ outcome: z.literal(outcome), safeCode: z.string().regex(/^[A-Z_]{1,40}$/) }),
  ),
]);

export const keywordOutput = z.strictObject({
  keywords: z.array(name).min(1).max(10),
  rationale: observation,
  fallback: z.boolean(),
});
export const opportunityOutput = z.strictObject({ summary: observation, evidenceIds });
export const draftOutput = z.strictObject({
  subject: z.string().trim().min(1).max(150),
  body: z.string().trim().min(1).max(3000),
  evidenceIds,
});
