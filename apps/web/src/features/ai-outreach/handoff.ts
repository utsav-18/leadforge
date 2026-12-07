import { z } from "zod";
import type { OutreachDraft } from "./data";

export function handoffControls(
  draft: Pick<OutreachDraft, "handoff_state" | "owns_handoff" | "consent" | "suppressed">,
) {
  const available = draft.consent && !draft.suppressed;
  const claimed = draft.handoff_state === "claimed";
  return {
    available,
    canClaim: draft.handoff_state === "available" || draft.handoff_state === "released",
    unresolved: claimed || draft.handoff_state === "reconciliation_required",
    canSend: available && claimed && draft.owns_handoff,
    canResolve: claimed && draft.owns_handoff,
    canReconcile: draft.handoff_state === "reconciliation_required" && draft.owns_handoff,
    terminal: draft.handoff_state === "sent" || draft.handoff_state === "reconciled",
  };
}

export function reportedSendTime(input: unknown) {
  if (typeof input !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d)?$/.test(input))
    return null;
  const value = `${input.length === 16 ? `${input}:00` : input}+05:30`;
  return z.iso.datetime({ offset: true }).safeParse(value).data ?? null;
}
