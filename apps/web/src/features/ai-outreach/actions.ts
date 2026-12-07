"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { channel, id, recipient, version } from "../../../../../packages/shared/phase2/schemas";
import { requireIntelligenceMember } from "@/features/lead-intelligence/server/access";
import { getLead } from "@/features/lead-intelligence/server/reads";
import { generateOutreachDraft } from "./generate";
import { reportedSendTime } from "./handoff";

const preparedDraft = z.object({
  address: z.string(),
  subject: z.string(),
  body: z.string(),
  channel,
});
type State = { message: string; ok?: boolean; prepared?: z.infer<typeof preparedDraft> };

function failure(code: string): State {
  const messages: Record<string, string> = {
    P0430: "The recipient is on the do-not-contact list.",
    P0431: "Record consent before approving, copying, or scheduling.",
    P0432: "Resolve the current handoff before continuing.",
    P0433: "This handoff belongs to another member or has changed. Reload to see its status.",
    "40001": "The draft changed. Reload and try again.",
    "22023":
      "Check the entered details or choose a future date. Follow-ups stop on reply or opt-out.",
    P0001: "This action is unavailable for the current draft status.",
    P0002: "The selected lead or draft is unavailable.",
    "42501": "Active membership is required.",
  };
  return {
    message: Object.hasOwn(messages, code)
      ? messages[code]!
      : "Could not save the outreach change.",
  };
}

export async function generateDraft(leadId: string, _state: State, form: FormData): Promise<State> {
  const destination = recipient.safeParse({
    channel: form.get("channel"),
    address: form.get("address"),
  });
  const tone = z.enum(["warm", "direct"]).safeParse(form.get("tone"));
  if (!id.safeParse(leadId).success || !destination.success || !tone.success)
    return { message: "Choose a channel, enter a valid recipient, and select a tone." };
  const { client } = await requireIntelligenceMember();
  const lead = await getLead(client, leadId);
  if (!lead.ok) return failure("P0002");
  const draft = await generateOutreachDraft(
    client,
    leadId,
    lead.summary.businessName,
    lead.summary.score,
    destination.data.channel,
    tone.data,
  );
  if (!draft.ok) return { message: "A draft could not be generated. Try again." };
  const { error } = await client.rpc("outreach_save_draft", {
    p_lead: leadId,
    p_channel: destination.data.channel,
    p_address: destination.data.address,
    p_subject: draft.value.subject,
    p_body: draft.value.body,
    p_evidence: draft.value.evidenceIds,
  });
  if (error) return failure(error.code);
  revalidatePath("/outreach");
  return { ok: true, message: "Draft generated for review." };
}

export async function editDraft(
  leadId: string,
  draftId: string,
  draftVersion: number,
  _state: State,
  form: FormData,
): Promise<State> {
  const destination = recipient.safeParse({
    channel: form.get("channel"),
    address: form.get("address"),
  });
  const content = z
    .object({
      subject: z.string().trim().min(1).max(150),
      body: z.string().trim().min(1).max(3000),
    })
    .safeParse({ subject: form.get("subject"), body: form.get("body") });
  if (
    !destination.success ||
    !content.success ||
    !id.safeParse(leadId).success ||
    !id.safeParse(draftId).success ||
    !version.safeParse(draftVersion).success
  )
    return { message: "Enter a valid recipient, subject and message." };
  const { client } = await requireIntelligenceMember();
  const { error } = await client.rpc("outreach_save_draft", {
    p_lead: leadId,
    p_draft: draftId,
    p_version: draftVersion,
    p_address: destination.data.address,
    p_channel: destination.data.channel,
    p_subject: content.data.subject,
    p_body: content.data.body,
  });
  if (error) return failure(error.code);
  revalidatePath("/outreach");
  return { ok: true, message: "New version saved. Approve it before copying." };
}

const operations = {
  consent: "Consent recorded.",
  approve: "This version is approved.",
  claim: "Handoff claimed.",
  copy: "Approved message ready to copy.",
  sent: "Manual send recorded.",
  release: "Handoff released without sending.",
  uncertain: "Delivery marked uncertain and held for reconciliation.",
  reconcile_sent: "Historical send recorded as user-reported.",
  reconcile_unsent: "Handoff reconciled without a send.",
  remind: "Reminder saved.",
  dismiss: "Reminder dismissed.",
  replied: "Reply recorded. Follow-ups stopped.",
  opted_out: "Opt-out recorded.",
} as const;

export async function actOnDraft(
  draftId: string,
  draftVersion: number,
  handoffId: string | null,
  _state: State,
  form: FormData,
): Promise<State> {
  const action = form.get("action");
  if (
    typeof action !== "string" ||
    !Object.hasOwn(operations, action) ||
    !id.safeParse(draftId).success ||
    !version.safeParse(draftVersion).success
  )
    return { message: "Invalid outreach action." };
  const operation = action as keyof typeof operations;
  const note = (form.get("note") ?? "").toString().trim();
  const date = form.get("date");
  const reported = reportedSendTime(form.get("reported_at"));
  const resolution = operation === "reconcile_sent" || operation === "reconcile_unsent";
  if (
    (operation === "approve" ||
      operation === "sent" ||
      operation === "opted_out" ||
      operation === "release" ||
      resolution) &&
    form.get("confirm") !== "on"
  )
    return { message: "Confirm the action before continuing." };
  if (operation === "remind" && (typeof date !== "string" || !z.iso.date().safeParse(date).success))
    return { message: "Choose a follow-up date." };
  if (operation === "reconcile_sent" && !reported)
    return { message: "Enter the reported send date and time in IST." };
  const { client } = await requireIntelligenceMember();
  const { data, error } = await client.rpc("outreach_action", {
    p_draft: draftId,
    p_version: draftVersion,
    p_action: operation,
    ...(handoffId && { p_handoff: handoffId }),
    ...((operation === "consent" ||
      operation === "release" ||
      operation === "uncertain" ||
      resolution) && { p_note: note }),
    ...(operation === "remind" && { p_due: `${date}T09:00:00+05:30` }),
    ...(operation === "reconcile_sent" && reported && { p_reported_at: reported }),
  });
  if (error) return failure(error.code);
  const prepared = operation === "copy" ? preparedDraft.safeParse(data).data : undefined;
  revalidatePath("/outreach");
  return { ok: true, message: operations[operation], ...(prepared && { prepared }) };
}
