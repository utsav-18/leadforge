import {
  enqueueInput,
  jobLeaseMs,
  jobRetryDelayMs,
  maxJobAttempts,
  type EnqueueInput,
  type JobLease,
  type JobOutcome,
  type JobRef,
  type JobRunner,
  type RunnableKind,
} from "../../../../packages/shared/phase2/jobs";

export function createFakeClock(initial: number) {
  let time = initial;
  return {
    now: () => time,
    advance(ms: number) {
      if (!Number.isFinite(ms) || ms < 0) throw new Error("Clock advance must be nonnegative");
      time += ms;
    },
  };
}

type RecordState = {
  input: EnqueueInput;
  ref: JobRef;
  availableAt: number;
  attempt: number;
  lease: JobLease | null;
};

export function createLocalJobRunner(clock: { now(): number }): JobRunner & {
  enqueue(input: EnqueueInput): JobRef;
} {
  const records = new Map<string, RecordState>();
  const intents = new Map<string, string>();

  return {
    enqueue(input) {
      const request = enqueueInput.parse(input);
      const key = JSON.stringify([request.kind, request.idempotencyKey]);
      const existingId = intents.get(key);
      if (existingId) {
        const existing = records.get(existingId)!;
        if (
          existing.input.resourceId !== request.resourceId ||
          existing.input.notBefore !== request.notBefore
        ) {
          throw new Error("IDEMPOTENCY_CONFLICT");
        }
        return { ...existing.ref };
      }

      const ref: JobRef = {
        id: crypto.randomUUID(),
        kind: request.kind,
        status: "queued",
        resourceId: request.resourceId,
      };
      const availableAt = request.notBefore
        ? Math.max(clock.now(), Date.parse(request.notBefore))
        : clock.now();
      records.set(ref.id, { input: request, ref, availableAt, attempt: 0, lease: null });
      intents.set(key, ref.id);
      return { ...ref };
    },

    async claim(kind: RunnableKind) {
      const now = clock.now();
      const eligible = [...records.values()]
        .filter((record) => record.ref.kind === kind)
        .sort((a, b) => a.availableAt - b.availableAt);
      for (const record of eligible) {
        if (record.lease && record.lease.leaseExpiresAt <= now) {
          record.lease = null;
          record.ref.status = record.attempt === maxJobAttempts ? "failed" : "queued";
        }
        if (record.ref.status !== "queued" || record.availableAt > now) continue;
        const lease: JobLease = {
          jobId: record.ref.id,
          kind,
          resourceId: record.input.resourceId,
          requestId: record.input.requestId,
          leaseId: crypto.randomUUID(),
          leaseExpiresAt: now + jobLeaseMs,
          attempt: ++record.attempt,
        };
        record.lease = lease;
        record.ref.status = "running";
        return { ...lease };
      }
      return null;
    },

    async complete(lease, outcome: JobOutcome) {
      const record = records.get(lease.jobId);
      const now = clock.now();
      if (
        !record?.lease ||
        record.lease.leaseId !== lease.leaseId ||
        record.lease.kind !== lease.kind ||
        record.lease.leaseExpiresAt <= now
      )
        throw new Error("STALE_VERSION");
      record.lease = null;
      if (outcome === "retry" && record.attempt < maxJobAttempts) {
        record.ref.status = "queued";
        record.availableAt = now + jobRetryDelayMs(record.attempt, 0);
      } else {
        record.ref.status = outcome === "succeeded" ? "succeeded" : "failed";
      }
      return record.ref.status;
    },
  };
}

export async function runLocalJob(
  runner: JobRunner,
  kind: RunnableKind,
  handler: (lease: JobLease) => Promise<JobOutcome>,
): Promise<JobRef["status"] | null> {
  const lease = await runner.claim(kind);
  if (!lease) return null;
  let outcome: JobOutcome;
  try {
    outcome = await handler(lease);
  } catch {
    outcome = "failed";
  }
  return runner.complete(lease, outcome);
}
