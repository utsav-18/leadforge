import { id } from "../../../../../../packages/shared/phase2/schemas";
import { databaseErrorCode } from "@/lib/phase2/api-errors";
import type { LeadPatch } from "../lead-patch";
import type { MemberClient } from "./reads";

const patchColumns = "id,stage,score,assigned_to,updated_at,notes";

export async function listAssignees(client: MemberClient) {
  return client
    .from("profiles")
    .select("id,display_name")
    .eq("is_active", true)
    .order("display_name")
    .limit(100);
}

export async function patchLead(
  client: MemberClient,
  leadId: string,
  patch: LeadPatch,
  requestId: string,
) {
  if (!id.safeParse(leadId).success) return { ok: false, code: "INVALID_INPUT" } as const;

  if ("stage" in patch) {
    const { data, error } = await client
      .rpc("phase2_transition_lead", {
        p_lead_id: leadId,
        p_stage: patch.stage,
        p_expected_updated_at: patch.expectedUpdatedAt,
        p_request_id: requestId,
        p_manual_contact: patch.manualContact,
      })
      .select(patchColumns)
      .single();
    if (error) return { ok: false, code: databaseErrorCode(error.code) } as const;
    return { ok: true, lead: toPatchResult(data) } as const;
  }

  if (patch.assignedTo) {
    const assignee = await client
      .from("profiles")
      .select("id")
      .eq("id", patch.assignedTo)
      .eq("is_active", true)
      .maybeSingle();
    if (assignee.error) return { ok: false, code: databaseErrorCode(assignee.error.code) } as const;
    if (!assignee.data) return { ok: false, code: "INVALID_INPUT" } as const;
  }

  const { data, error } = await client
    .from("leads")
    .update({
      ...(patch.assignedTo !== undefined && { assigned_to: patch.assignedTo }),
      ...(patch.notes !== undefined && { notes: patch.notes || null }),
    })
    .eq("id", leadId)
    .eq("updated_at", patch.expectedUpdatedAt)
    .select(patchColumns)
    .maybeSingle();
  if (error) return { ok: false, code: databaseErrorCode(error.code) } as const;
  if (data) return { ok: true, lead: toPatchResult(data) } as const;

  const exists = await client.from("leads").select("id").eq("id", leadId).maybeSingle();
  if (exists.error) return { ok: false, code: databaseErrorCode(exists.error.code) } as const;
  return { ok: false, code: exists.data ? "STALE_VERSION" : "NOT_FOUND" } as const;
}

function toPatchResult(row: {
  id: string;
  stage: string;
  score: number | null;
  assigned_to: string | null;
  updated_at: string;
  notes: string | null;
}) {
  return {
    id: row.id,
    stage: row.stage,
    score: row.score,
    assignedTo: row.assigned_to,
    updatedAt: row.updated_at,
    notes: row.notes,
  };
}
