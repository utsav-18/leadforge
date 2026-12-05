import { z } from "zod";
import { jobRef } from "../../../../../../packages/shared/phase2/jobs";
import { id, scoreRevision, timestamp } from "../../../../../../packages/shared/phase2/schemas";
import { databaseErrorCode } from "@/lib/phase2/api-errors";
import type { MemberClient } from "./reads";

const cursorSchema = z.strictObject({ leadId: id, createdAt: timestamp, id });
const recommendations = z
  .array(
    z.strictObject({
      service: z.string().min(1).max(120),
      evidenceIds: z.array(id).min(1).max(10),
    }),
  )
  .max(10);

function decodeCursor(value: string, leadId: string) {
  if (value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  try {
    const result = cursorSchema.safeParse(
      JSON.parse(Buffer.from(value, "base64url").toString("utf8")),
    );
    return result.success && result.data.leadId === leadId ? result.data : null;
  } catch {
    return null;
  }
}

export async function submitAnalysis(
  client: MemberClient,
  leadId: string,
  expectedUpdatedAt: string,
  idempotencyKey: string,
  requestId: string,
) {
  if (!id.safeParse(leadId).success) return { ok: false, code: "INVALID_INPUT" } as const;
  const { data, error } = await client
    .rpc("intelligence_submit", {
      p_lead_id: leadId,
      p_expected_updated_at: expectedUpdatedAt,
      p_idempotency_key: idempotencyKey,
      p_request_id: requestId,
    })
    .single();
  if (error)
    return {
      ok: false,
      code: error.code === "P0429" ? "RATE_LIMITED" : databaseErrorCode(error.code),
    } as const;
  const job = jobRef.safeParse({
    id: data.id,
    kind: data.kind,
    status: data.status,
    resourceId: data.resource_id,
  });
  return job.success
    ? ({ ok: true, job: job.data } as const)
    : ({ ok: false, code: "PROVIDER_UNAVAILABLE" } as const);
}

export async function readAnalyses(
  client: MemberClient,
  leadId: string,
  limit: number,
  cursor?: string,
) {
  if (!id.safeParse(leadId).success) return { ok: false, code: "NOT_FOUND" } as const;
  const before = cursor ? decodeCursor(cursor, leadId) : null;
  if (cursor && !before) return { ok: false, code: "INVALID_INPUT" } as const;
  const { data, error } = await client.rpc("intelligence_history", {
    p_lead_id: leadId,
    p_limit: limit + 1,
    ...(before && { p_before: before.createdAt, p_before_id: before.id }),
  });
  if (error) return { ok: false, code: databaseErrorCode(error.code) } as const;
  const page = data.slice(0, limit);
  const last = page.at(-1);
  const items = page.map((row) => {
    const revision = scoreRevision.safeParse({
      leadId,
      score: row.score,
      factors: row.factors,
      scorerVersion: row.scorer_version,
      scoredAt: row.scored_at,
    });
    return {
      id: row.id,
      status: row.status,
      observationStatus: row.observation_status,
      observationReason: row.observation_reason,
      observedAt: row.observed_at,
      createdAt: row.created_at,
      opportunitySummary: row.opportunity_summary,
      evidenceIds: row.evidence_ids,
      recommendations: recommendations.safeParse(row.recommendations).data ?? [],
      score: revision.success ? revision.data : null,
    };
  });
  const nextCursor =
    data.length > limit && last
      ? Buffer.from(JSON.stringify({ leadId, createdAt: last.created_at, id: last.id })).toString(
          "base64url",
        )
      : null;
  return { ok: true, items, nextCursor } as const;
}
