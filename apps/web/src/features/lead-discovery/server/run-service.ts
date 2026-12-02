import type { Page } from "../../../../../../packages/shared/phase2/contracts";
import { id } from "../../../../../../packages/shared/phase2/schemas";
import { databaseErrorCode } from "@/lib/phase2/api-errors";

import type { ImportedCandidate } from "../identity";
import {
  runColumns,
  toCandidateSummary,
  toRunSummary,
  type CandidateSummary,
  type RunSummary,
} from "../run";
import { fail, type MemberClient, type ServiceResult } from "./campaign-service";
import { decodeCursor, descendingAfter, encodeCursor } from "./cursor";
import { getDiscoveryProvider } from "./fixture-catalog";
import { executeRun, runConfig, StoreError, type RunStore } from "./run-executor";

export function createRunStore(client: MemberClient, actorId: string): RunStore {
  return {
    async loadRun(runId) {
      const { data, error } = await client
        .from("discovery_runs")
        .select(`${runColumns}, config, created_by`)
        .eq("id", runId)
        .maybeSingle();
      if (error) throw new StoreError(databaseErrorCode(error.code));
      if (!data) return null;
      if (data.created_by !== actorId) throw new StoreError("FORBIDDEN");
      const config = runConfig.safeParse(data.config);
      if (!config.success) throw new StoreError("PROVIDER_UNAVAILABLE");
      return { run: toRunSummary(data), config: config.data };
    },
    async pendingCandidates(runId) {
      const { data, error } = await client.rpc("discovery_pending_candidates", {
        p_run_id: runId,
      });
      if (error) throw new StoreError(databaseErrorCode(error.code));
      return data;
    },
    async complete(runId, payload) {
      const { error } = await client.rpc("discovery_complete_run", {
        p_run_id: runId,
        p_candidates: payload,
      });
      if (error) throw new StoreError(databaseErrorCode(error.code));
    },
    async fail(runId, safeError, retryable) {
      const { error } = await client.rpc("discovery_fail_run", {
        p_run_id: runId,
        p_safe_error: safeError,
        p_retryable: retryable,
      });
      if (error) throw new StoreError(databaseErrorCode(error.code));
    },
  };
}

export async function getRun(
  client: MemberClient,
  runId: string,
): Promise<ServiceResult<RunSummary>> {
  if (!id.safeParse(runId).success) return fail("NOT_FOUND");
  const { data, error } = await client
    .from("discovery_runs")
    .select(runColumns)
    .eq("id", runId)
    .maybeSingle();
  if (error) return fail(databaseErrorCode(error.code));
  return data ? { ok: true, value: toRunSummary(data) } : fail("NOT_FOUND");
}

export async function startRun(
  client: MemberClient,
  campaignId: string,
  input: { keywords: string[]; expectedUpdatedAt: string; candidates?: ImportedCandidate[] },
  options: { actorId: string; idempotencyKey: string; requestId: string },
): Promise<ServiceResult<RunSummary>> {
  if (!id.safeParse(campaignId).success) return fail("NOT_FOUND");
  const { data: runId, error } = await client.rpc("discovery_start_run", {
    p_campaign_id: campaignId,
    p_expected_updated_at: input.expectedUpdatedAt,
    p_keywords: input.keywords,
    p_idempotency_key: options.idempotencyKey,
    p_request_id: options.requestId,
    ...(input.candidates && { p_candidates: input.candidates }),
  });
  if (error) return fail(databaseErrorCode(error.code));
  return resumeRun(client, runId, options.actorId);
}

/** Executes a queued run (no-op when finished) and returns its current state. */
export async function resumeRun(
  client: MemberClient,
  runId: string,
  actorId: string,
): Promise<ServiceResult<RunSummary>> {
  if (!id.safeParse(runId).success) return fail("NOT_FOUND");
  try {
    const executed = await executeRun(createRunStore(client, actorId), runId, getDiscoveryProvider);
    if (!executed.ok && executed.code === "NOT_FOUND") return executed;
  } catch (error) {
    if (error instanceof StoreError && error.code === "FORBIDDEN") return fail(error.code);
    // Failure is reflected by the run remaining queued; report its current state below.
  }
  return getRun(client, runId);
}

export async function listRuns(
  client: MemberClient,
  campaignId: string,
  page: { limit: number; cursor?: string | undefined },
): Promise<ServiceResult<Page<RunSummary>>> {
  if (!id.safeParse(campaignId).success) return fail("NOT_FOUND");
  let request = client
    .from("discovery_runs")
    .select(runColumns)
    .eq("campaign_id", campaignId)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(page.limit + 1);
  if (page.cursor) {
    const cursor = decodeCursor(page.cursor, campaignId);
    const filter = cursor && descendingAfter(cursor);
    if (!filter) return fail("INVALID_INPUT");
    request = request.or(filter);
  }
  const { data, error } = await request;
  if (error) return fail(databaseErrorCode(error.code));
  const items = data.slice(0, page.limit).map(toRunSummary);
  const last = items.at(-1);
  return {
    ok: true,
    value: {
      items,
      nextCursor:
        data.length > page.limit && last
          ? encodeCursor({ createdAt: last.createdAt, id: last.id }, campaignId)
          : null,
    },
  };
}

export async function listCandidates(
  client: MemberClient,
  runId: string,
  page: { limit: number; cursor?: string | undefined },
): Promise<ServiceResult<Page<CandidateSummary>>> {
  if (!id.safeParse(runId).success) return fail("NOT_FOUND");
  // Candidates of one run share a transaction timestamp, so they page by ID.
  let request = client
    .from("discovery_candidates")
    .select("*")
    .eq("run_id", runId)
    .order("id", { ascending: true })
    .limit(page.limit + 1);
  if (page.cursor) {
    const cursor = decodeCursor(page.cursor, runId);
    if (!cursor) return fail("INVALID_INPUT");
    request = request.gt("id", cursor.id);
  }
  const { data, error } = await request;
  if (error) return fail(databaseErrorCode(error.code));
  const items = data.slice(0, page.limit).map(toCandidateSummary);
  const last = items.at(-1);
  return {
    ok: true,
    value: {
      items,
      nextCursor:
        data.length > page.limit && last
          ? encodeCursor({ createdAt: null, id: last.id }, runId)
          : null,
    },
  };
}
