import type { ErrorCode, Page } from "../../../../../../packages/shared/phase2/contracts";
import { id } from "../../../../../../packages/shared/phase2/schemas";
import type { createServerSupabaseClient } from "@/lib/supabase/server";
import { databaseErrorCode } from "@/lib/phase2/api-errors";

import {
  canTransitionCampaign,
  hasConfigChanges,
  isCampaignConfigEditable,
  toCampaignSummary,
  type CampaignSummary,
  type CreateCampaignInput,
  type ListCampaignsQuery,
  type UpdateCampaignInput,
} from "../campaign";
import { decodeCursor, descendingAfter, encodeCursor } from "./cursor";

export type MemberClient = NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>;
export type ServiceResult<T> = { ok: true; value: T } | { ok: false; code: ErrorCode };

export const fail = (code: ErrorCode) => ({ ok: false, code }) as const;

export async function listCampaigns(
  client: MemberClient,
  query: ListCampaignsQuery,
): Promise<ServiceResult<Page<CampaignSummary>>> {
  const scope = query.status ?? null;
  let request = client
    .from("campaigns")
    .select("*")
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(query.limit + 1);
  if (query.status) request = request.eq("status", query.status);
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor, scope);
    const filter = cursor && descendingAfter(cursor);
    if (!filter) return fail("INVALID_INPUT");
    request = request.or(filter);
  }

  const { data, error } = await request;
  if (error) return fail(databaseErrorCode(error.code));
  const items = data.slice(0, query.limit).map(toCampaignSummary);
  const last = items.at(-1);
  const nextCursor =
    data.length > query.limit && last
      ? encodeCursor({ createdAt: last.createdAt, id: last.id }, scope)
      : null;
  return { ok: true, value: { items, nextCursor } };
}

export async function getCampaign(
  client: MemberClient,
  campaignId: string,
): Promise<ServiceResult<CampaignSummary>> {
  if (!id.safeParse(campaignId).success) return fail("NOT_FOUND");
  const { data, error } = await client
    .from("campaigns")
    .select("*")
    .eq("id", campaignId)
    .maybeSingle();
  if (error) return fail(databaseErrorCode(error.code));
  return data ? { ok: true, value: toCampaignSummary(data) } : fail("NOT_FOUND");
}

function sameCampaign(existing: CampaignSummary, input: CreateCampaignInput): boolean {
  return (
    existing.name === input.name &&
    existing.niche === input.niche &&
    existing.industryKey === input.industryKey &&
    existing.discoverySource === input.discoverySource &&
    existing.maximumLeads === input.maximumLeads &&
    JSON.stringify(existing.targetLocations) === JSON.stringify(input.targetLocations)
  );
}

export async function createCampaign(
  client: MemberClient,
  input: CreateCampaignInput,
  options: { actorId: string; idempotencyKey?: string | undefined },
): Promise<ServiceResult<CampaignSummary & { replayed: boolean }>> {
  const { data, error } = await client
    .from("campaigns")
    .insert({
      name: input.name,
      niche: input.niche,
      industry_key: input.industryKey,
      discovery_source: input.discoverySource,
      target_locations: input.targetLocations,
      maximum_leads: input.maximumLeads,
      ...(options.idempotencyKey && { create_key: options.idempotencyKey }),
    })
    .select("*")
    .single();
  if (!error) return { ok: true, value: { ...toCampaignSummary(data), replayed: false } };

  // A repeated key returns the original campaign when the payload matches.
  if (error.code === "23505" && options.idempotencyKey) {
    const existing = await client
      .from("campaigns")
      .select("*")
      .eq("created_by", options.actorId)
      .eq("create_key", options.idempotencyKey)
      .maybeSingle();
    if (existing.data) {
      const summary = toCampaignSummary(existing.data);
      return sameCampaign(summary, input)
        ? { ok: true, value: { ...summary, replayed: true } }
        : fail("IDEMPOTENCY_CONFLICT");
    }
  }
  return fail(databaseErrorCode(error.code));
}

export async function updateCampaign(
  client: MemberClient,
  campaignId: string,
  input: UpdateCampaignInput,
): Promise<ServiceResult<CampaignSummary>> {
  const current = await getCampaign(client, campaignId);
  if (!current.ok) return current;
  if (Date.parse(current.value.updatedAt) !== Date.parse(input.expectedUpdatedAt)) {
    return fail("STALE_VERSION");
  }

  const from = current.value.status;
  if (input.status && input.status !== from && !canTransitionCampaign(from, input.status)) {
    return fail("INVALID_TRANSITION");
  }
  // Configuration may change only while the campaign is not dispatching or closed.
  if (hasConfigChanges(input) && !isCampaignConfigEditable(input.status ?? from)) {
    return fail("INVALID_TRANSITION");
  }

  const { data, error } = await client
    .from("campaigns")
    .update({
      ...(input.name !== undefined && { name: input.name }),
      ...(input.niche !== undefined && { niche: input.niche }),
      ...(input.industryKey !== undefined && { industry_key: input.industryKey }),
      ...(input.discoverySource !== undefined && { discovery_source: input.discoverySource }),
      ...(input.targetLocations !== undefined && { target_locations: input.targetLocations }),
      ...(input.maximumLeads !== undefined && { maximum_leads: input.maximumLeads }),
      ...(input.status !== undefined && { status: input.status }),
    })
    .eq("id", campaignId)
    // Compare-and-set against the version the caller saw; a concurrent edit matches no row.
    .eq("updated_at", input.expectedUpdatedAt)
    .select("*")
    .maybeSingle();
  if (error) return fail(databaseErrorCode(error.code));
  return data ? { ok: true, value: toCampaignSummary(data) } : fail("STALE_VERSION");
}
