import { z } from "zod";
import { channel, id, timestamp, version } from "../../../../../packages/shared/phase2/schemas";
import type { MemberClient } from "@/features/lead-intelligence/server/reads";

const business = z.object({ lead_id: id, business_name: z.string() });
const response = z.enum(["replied", "opted_out"]).nullable();
const handoffState = z.enum([
  "available",
  "claimed",
  "released",
  "reconciliation_required",
  "sent",
  "reconciled",
]);
const workspace = z.object({
  sent: z.number(),
  responded: z.number(),
  won: z.number(),
  reminders: business.extend({ due_at: timestamp }).array(),
  history: business
    .extend({ channel, sent_at: timestamp, response, handoff_state: handoffState })
    .array(),
  drafts: business
    .extend({
      id,
      version,
      channel,
      address: z.string(),
      subject: z.string(),
      body: z.string(),
      evidence_ids: id.array(),
      approved_at: timestamp.nullable(),
      prepared_at: timestamp.nullable(),
      handoff_id: id.nullable(),
      handoff_state: handoffState,
      owns_handoff: z.boolean(),
      handoff_owner: z.string().nullable(),
      sent_at: timestamp.nullable(),
      consent: z.boolean(),
      suppressed: z.boolean(),
      response,
    })
    .array(),
});

export type OutreachDraft = z.infer<typeof workspace>["drafts"][number];

export async function readOutreach(client: MemberClient, lead?: string) {
  const { data, error } = await client.rpc("outreach_workspace", lead ? { p_lead: lead } : {});
  if (error) return null;
  const result = workspace.safeParse(data);
  if (!result.success) return null;
  const now = Date.now();
  return {
    ...result.data,
    reminders: result.data.reminders.map((reminder) => ({
      ...reminder,
      isDue: Date.parse(reminder.due_at) <= now,
    })),
  };
}
