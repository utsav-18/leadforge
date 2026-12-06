import { z } from "zod";
import { id, timestamp } from "../../../../../../packages/shared/phase2/schemas";
import type { MemberClient } from "./reads";

const evidenceItem = z.object({
  id,
  factor: z.enum(["no_website", "review_pain_point"]),
  source_kind: z.enum(["business_statement", "business_directory", "customer_review"]),
  source_reference: z.string().max(1024),
  verification_note: z.string().max(1000),
  submitted_at: timestamp,
  decision: z.enum(["approved", "rejected"]).nullable(),
  decided_at: timestamp.nullable(),
  decision_note: z.string().max(1000).nullable(),
});

const inbox = z.object({ canApprove: z.boolean(), items: evidenceItem.array().max(21) });

export async function readEvidenceInbox(client: MemberClient, leadId: string, before?: string) {
  if (!id.safeParse(leadId).success || (before && !id.safeParse(before).success)) return null;
  const { data, error } = await client.rpc("intelligence_evidence_inbox", {
    p_lead_id: leadId,
    ...(before && { p_before: before }),
  });
  if (error) return null;
  const parsed = inbox.safeParse(data);
  if (!parsed.success) return null;
  const { canApprove, items } = parsed.data;
  return {
    canApprove,
    items: items.slice(0, 20),
    next: items.length > 20 ? (items[19]?.id ?? null) : null,
  };
}
