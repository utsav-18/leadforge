import { z } from "zod";

import type { ErrorCode } from "../../../../../../packages/shared/phase2/contracts";
import type { DiscoveryProvider } from "../../../../../../packages/integrations/phase2/discovery";
import { discoveryCandidate, lookupKey } from "../../../../../../packages/shared/phase2/schemas";

import { groupCandidates, type ImportedCandidate } from "../identity";
import { toCompletionPayload, type RunSummary } from "../run";
import type { ServiceResult } from "./campaign-service";

export class StoreError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
  }
}

export const runConfig = z.object({
  niche: z.string(),
  industryKey: lookupKey,
  targetLocations: z.array(z.string()).min(1).max(10),
  maximumLeads: z.number().int().min(1).max(100),
});
export type RunConfig = z.infer<typeof runConfig>;

/** Persistence used by the executor; methods throw `StoreError` with a safe code. */
export interface RunStore {
  loadRun(runId: string): Promise<{ run: RunSummary; config: RunConfig } | null>;
  pendingCandidates(runId: string): Promise<unknown>;
  complete(runId: string, payload: ReturnType<typeof toCompletionPayload> | null): Promise<void>;
  fail(runId: string, safeError: string, retryable: boolean): Promise<void>;
}

export const importedCandidates = z
  .array(
    discoveryCandidate.extend({
      phone: z
        .string()
        .regex(/^\+[1-9]\d{1,14}$/)
        .optional(),
    }),
  )
  .min(1)
  .max(200);

const providerTimeoutMs = 30_000;

/**
 * Executes one queued run in-process. It is safe to call repeatedly: finished runs are a no-op,
 * transient provider failures stay queued for a bounded retry, and admission is transactional.
 */
export async function executeRun(
  store: RunStore,
  runId: string,
  getProvider: (source: string) => DiscoveryProvider | null,
): Promise<ServiceResult<void>> {
  const loaded = await store.loadRun(runId);
  if (!loaded) return { ok: false, code: "NOT_FOUND" };
  const { run, config } = loaded;
  if (run.status !== "queued") return { ok: true, value: undefined };

  let candidates: ImportedCandidate[] | null = null;
  if (run.source === "csv") {
    const pending = importedCandidates.safeParse(await store.pendingCandidates(run.id));
    if (!pending.success) {
      await store.fail(run.id, "INVALID_INPUT", false);
      return { ok: false, code: "INVALID_INPUT" };
    }
  } else {
    const provider = getProvider(run.source);
    if (!provider) {
      await store.fail(run.id, "UNSUPPORTED_SOURCE", false);
      return { ok: false, code: "INVALID_INPUT" };
    }
    try {
      candidates = await provider.discover(
        {
          industryKey: config.industryKey,
          targetLocations: config.targetLocations,
          maximumLeads: config.maximumLeads,
          keywords: run.keywords,
          category: config.niche,
        },
        { signal: AbortSignal.timeout(providerTimeoutMs) },
      );
    } catch {
      await store.fail(run.id, "PROVIDER_UNAVAILABLE", true);
      return { ok: false, code: "PROVIDER_UNAVAILABLE" };
    }
  }

  try {
    await store.complete(
      run.id,
      candidates ? toCompletionPayload(groupCandidates(candidates)) : null,
    );
    return { ok: true, value: undefined };
  } catch (error) {
    // The transaction rolled back; the run stays queued and can be resumed from history.
    return { ok: false, code: error instanceof StoreError ? error.code : "PROVIDER_UNAVAILABLE" };
  }
}
