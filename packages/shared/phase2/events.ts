import { z } from "zod";

import { jobStatus, runnableKinds } from "./jobs";
import { channel, id, lookupKey, stage, timestamp, version } from "./schemas";

const envelope = z.strictObject({
  id,
  version: z.literal(1),
  occurredAt: timestamp,
  resourceId: id,
  leadId: id.optional(),
  actorId: id.optional(),
  requestId: id,
});
const count = z.number().int().nonnegative();

export const activityEvent = z.discriminatedUnion("type", [
  envelope.extend({
    type: z.literal("discovery.run.finished"),
    metadata: z.strictObject({ discovered: count, admitted: count, duplicates: count }),
  }),
  envelope.extend({
    type: z.literal("lead.stage.changed"),
    metadata: z.strictObject({ from: stage, to: stage, manualContact: z.boolean() }),
  }),
  envelope.extend({
    type: z.literal("lead.analysis.finished"),
    metadata: z.strictObject({ analysisId: id, evidenceCount: count, scorerVersion: lookupKey }),
  }),
  envelope.extend({
    type: z.literal("outreach.draft.approved"),
    metadata: z.strictObject({ draftId: id, version, channel }),
  }),
  envelope.extend({
    type: z.literal("outreach.delivery.recorded"),
    metadata: z.strictObject({
      attemptId: id,
      channel,
      outcome: z.enum(["accepted", "blocked", "failed", "uncertain"]),
    }),
  }),
  envelope.extend({
    type: z.literal("outreach.suppression.recorded"),
    metadata: z.strictObject({ suppressionId: id, channel }),
  }),
  envelope.extend({
    type: z.literal("job.finished"),
    metadata: z.strictObject({
      kind: z.enum(runnableKinds),
      status: jobStatus.extract(["succeeded", "failed", "canceled"]),
      attempt: version.max(3),
    }),
  }),
]);
export type ActivityEvent = z.infer<typeof activityEvent>;
