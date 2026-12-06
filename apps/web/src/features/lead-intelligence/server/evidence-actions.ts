"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { id } from "../../../../../../packages/shared/phase2/schemas";
import { requireIntelligenceMember } from "./access";

type State = { message: string; ok?: boolean };
const note = z.string().trim().min(25).max(1000);

function message(code: string) {
  switch (code) {
    case "42501":
      return "You do not have permission to perform this action.";
    case "23505":
      return "This source is already recorded or the decision is final.";
    case "22023":
      return "Check the provenance and decision details for this lead.";
    case "P0429":
      return "Too many submissions. Try again in a minute.";
    case "P0001":
    case "P0002":
      return "This lead or submission is no longer available for this action.";
    default:
      return "Evidence could not be saved. Try again shortly.";
  }
}

export async function submitEvidence(
  leadId: string,
  _state: State,
  form: FormData,
): Promise<State> {
  const source = form.get("source");
  const parsed = z
    .object({
      p_lead_id: id,
      p_factor: z.enum(["no_website", "review_pain_point"]),
      p_source_kind: z.enum(["business_statement", "business_directory", "customer_review"]),
      p_source_reference: z.string().trim().max(1024),
      p_verification_note: note,
    })
    .safeParse({
      p_lead_id: leadId,
      p_factor: source === "customer_review" ? "review_pain_point" : "no_website",
      p_source_kind: source,
      p_source_reference: form.get("reference"),
      p_verification_note: form.get("note"),
    });
  if (!parsed.success) return { message: "Complete the evidence and provenance fields." };
  const { client } = await requireIntelligenceMember();
  const { error } = await client.rpc("intelligence_submit_evidence", parsed.data);
  if (error) return { message: message(error.code) };
  revalidatePath(`/leads/${leadId}`);
  return { ok: true, message: "Evidence submitted for maintainer review." };
}

export async function decideEvidence(
  submissionId: string,
  leadId: string,
  _state: State,
  form: FormData,
): Promise<State> {
  const decision = form.get("decision");
  const decisionNote = note.safeParse(form.get("note"));
  if (
    !id.safeParse(submissionId).success ||
    !id.safeParse(leadId).success ||
    (decision !== "approve" && decision !== "reject") ||
    !decisionNote.success
  ) {
    return { message: "Record how you verified the evidence or why you rejected it." };
  }
  const { client } = await requireIntelligenceMember();
  const { error } = await client.rpc("intelligence_decide_evidence", {
    p_id: submissionId,
    p_approve: decision === "approve",
    p_note: decisionNote.data,
  });
  if (error) return { message: message(error.code) };
  revalidatePath("/leads");
  revalidatePath(`/leads/${leadId}`);
  return {
    ok: true,
    message:
      decision === "approve" ? "Evidence approved and score published." : "Evidence rejected.",
  };
}
