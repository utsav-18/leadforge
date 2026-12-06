import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@leadforge/database";

import type { LeadSummary } from "../../../../../../packages/shared/phase2/contracts";
import { id, scoreRevision } from "../../../../../../packages/shared/phase2/schemas";
import type { LeadListQuery } from "../query";
import { encodeLeadCursor, leadCursorFilter } from "./lead-cursor";

type LeadRow = Database["public"]["Tables"]["leads"]["Row"];
export type MemberClient = SupabaseClient<Database>;

const leadColumns = "id,business_id,stage,score,assigned_to,updated_at,created_at";
const businessColumns =
  "id,name,category,city,state,country,website_url,website_status,source,rating,review_count";
const unavailable = { ok: false, code: "PROVIDER_UNAVAILABLE" } as const;
const missing = { ok: false, code: "NOT_FOUND" } as const;

function summarize(
  lead: Pick<LeadRow, "id" | "business_id" | "stage" | "score" | "assigned_to" | "updated_at">,
  businessName: string,
): LeadSummary {
  return {
    id: lead.id,
    businessId: lead.business_id,
    businessName,
    stage: lead.stage,
    score: lead.score,
    assignedTo: lead.assigned_to,
    updatedAt: lead.updated_at,
  };
}

export async function listLeads(client: MemberClient, query: LeadListQuery) {
  const limit = query.limit ?? 25;
  const ascending = query.sort === "oldest";
  let rows = client.from("leads").select(`${leadColumns},businesses!inner(name,city,category)`);
  if (query.stage) rows = rows.eq("stage", query.stage);
  if (query.assignedTo) rows = rows.eq("assigned_to", query.assignedTo);
  if (query.q) rows = rows.ilike("businesses.name", `%${query.q.replace(/[\\%_*]/g, "\\$&")}%`);
  if (query.cursor) {
    const after = leadCursorFilter(query.cursor, query);
    if (!after) return { ok: false, code: "INVALID_INPUT" } as const;
    rows = rows.or(after);
  }
  if (query.sort === "score") rows = rows.order("score", { ascending: false, nullsFirst: false });
  const { data, error } = await rows
    .order("created_at", { ascending })
    .order("id", { ascending })
    .limit(limit + 1);
  if (error) return unavailable;
  const page = data.slice(0, limit);
  const last = page.at(-1);
  return {
    ok: true,
    items: page.map((lead) => ({
      summary: summarize(lead, lead.businesses.name),
      city: lead.businesses.city,
      category: lead.businesses.category,
    })),
    nextCursor:
      data.length > limit && last
        ? encodeLeadCursor({ id: last.id, createdAt: last.created_at, score: last.score }, query)
        : null,
  } as const;
}

export async function getLead(client: MemberClient, leadId: string) {
  if (!id.safeParse(leadId).success) return missing;
  const { data, error } = await client
    .from("leads")
    .select(
      `${leadColumns},notes,businesses!inner(${businessColumns},email,phone),campaigns(id,name),profiles(display_name)`,
    )
    .eq("id", leadId)
    .maybeSingle();
  if (error) return unavailable;
  if (!data) return missing;

  const [signals, revisions] = await Promise.all([
    client
      .from("lead_signals")
      .select("id,signal_type,description,detected_at,source")
      .eq("lead_id", leadId)
      .order("detected_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(26),
    client
      .from("lead_score_versions")
      .select("score,scorer_version,scored_at,factors")
      .eq("lead_id", leadId)
      .order("scored_at", { ascending: false })
      .order("analysis_id", { ascending: false })
      .limit(25),
  ]);
  if (signals.error) return unavailable;
  const scores = (revisions.data ?? []).flatMap(({ score, scorer_version, scored_at, factors }) => {
    const result = scoreRevision.safeParse({
      leadId,
      score,
      scorerVersion: scorer_version,
      scoredAt: scored_at,
      factors,
    });
    return result.success ? [result.data] : [];
  });

  return {
    ok: true,
    summary: summarize(data, data.businesses.name),
    business: data.businesses,
    campaign: data.campaigns,
    assignee: data.profiles?.display_name ?? null,
    notes: data.notes,
    evidence: signals.data.slice(0, 25),
    hasMoreEvidence: signals.data.length > 25,
    scores,
  } as const;
}

export async function getBusiness(client: MemberClient, businessId: string) {
  if (!id.safeParse(businessId).success) return missing;
  const { data, error } = await client
    .from("businesses")
    .select(businessColumns)
    .eq("id", businessId)
    .maybeSingle();
  if (error) return unavailable;
  if (!data) return missing;
  const [leads, provenance] = await Promise.all([
    client
      .from("leads")
      .select(leadColumns)
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(26),
    client
      .from("business_source_identities")
      .select("source")
      .eq("business_id", businessId)
      .order("source")
      .limit(26),
  ]);
  if (leads.error || provenance.error) return unavailable;
  return {
    ok: true,
    business: data,
    sources: [
      ...new Set([data.source, ...provenance.data.slice(0, 25).map(({ source }) => source)]),
    ],
    leads: leads.data.slice(0, 25).map((lead) => summarize(lead, data.name)),
    hasMoreLeads: leads.data.length > 25,
  } as const;
}
