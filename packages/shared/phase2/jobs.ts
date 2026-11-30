import { z } from "zod";

import { id, idempotencyKey, timestamp } from "./schemas";

export const runnableKinds = ["discovery.run", "intelligence.analyze", "outreach.remind"] as const;
export const jobKinds = [...runnableKinds, "outreach.deliver"] as const;
export const jobStatus = z.enum(["queued", "running", "succeeded", "failed", "canceled"]);

export const jobEnvelope = z.strictObject({
  jobId: id,
  kind: z.enum(jobKinds),
  version: z.literal(1),
  resourceId: id,
  requestId: id,
  notBefore: timestamp.optional(),
});
export const enqueueInput = jobEnvelope.omit({ jobId: true }).extend({
  kind: z.enum(runnableKinds),
  idempotencyKey,
});
export const jobRef = z.strictObject({
  id,
  kind: z.enum(jobKinds),
  status: jobStatus,
  resourceId: id,
});

export type JobEnvelope = z.infer<typeof jobEnvelope>;
export type EnqueueInput = z.infer<typeof enqueueInput>;
export type JobRef = z.infer<typeof jobRef>;
export type RunnableKind = (typeof runnableKinds)[number];
export type JobOutcome = "succeeded" | "retry" | "failed";
export type JobLease = {
  jobId: string;
  kind: RunnableKind;
  resourceId: string;
  requestId: string;
  leaseId: string;
  leaseExpiresAt: number;
  attempt: number;
};
export interface JobRunner {
  claim(kind: RunnableKind): Promise<JobLease | null>;
  complete(lease: JobLease, outcome: JobOutcome): Promise<JobRef["status"]>;
}

export const maxJobAttempts = 3;
export const jobLeaseMs = 300_000;

export function jobRetryDelayMs(attempt: number, jitterMs: number): number {
  return 5_000 * 2 ** (attempt - 1) + Math.min(999, Math.max(0, Math.floor(jitterMs)));
}
