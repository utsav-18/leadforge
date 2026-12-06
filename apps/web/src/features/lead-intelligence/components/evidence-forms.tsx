"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { decideEvidence, submitEvidence } from "../server/evidence-actions";

const field = "border-input w-full rounded-md border bg-background px-3 py-2 text-sm";

export function EvidenceSubmissionForm({ leadId }: { leadId: string }) {
  const [state, action, pending] = useActionState(submitEvidence.bind(null, leadId), {
    message: "",
  });
  return (
    <form action={action} className="mt-4 grid gap-3 text-sm">
      <label className="grid gap-1">
        Evidence source
        <select className={field} name="source" defaultValue="" required>
          <option value="" disabled>
            Choose a source
          </option>
          <option value="business_statement">Missing website · business statement</option>
          <option value="business_directory">Missing website · reliable business directory</option>
          <option value="customer_review">Review pain point · genuine customer review</option>
        </select>
      </label>
      <label className="grid gap-1">
        Evidence source permalink
        <input className={field} type="url" name="reference" required maxLength={1024} />
      </label>
      <label className="grid gap-1">
        Verification notes
        <textarea className={field} name="note" required minLength={25} maxLength={1000} />
      </label>
      <p className="text-muted-foreground">
        Explain what you verified, how it relates to this business, and why reuse is permitted.
        Summarize reviews without names, contact details, or copied review text.
      </p>
      <Button className="justify-self-start" type="submit" disabled={pending}>
        Submit evidence
      </Button>
      <p role={state.ok ? "status" : "alert"}>{state.message}</p>
    </form>
  );
}

export function EvidenceDecisionForm({ id, leadId }: { id: string; leadId: string }) {
  const [state, action, pending] = useActionState(decideEvidence.bind(null, id, leadId), {
    message: "",
  });
  return (
    <form action={action} className="mt-2 grid gap-2">
      <label className="grid gap-1">
        Maintainer decision notes
        <textarea className={field} name="note" required minLength={25} maxLength={1000} />
      </label>
      <p className="text-muted-foreground">
        Before approving, independently verify the source, its permitted use, and the finding.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="approve" disabled={pending}>
          Approve and publish score
        </Button>
        <Button type="submit" name="decision" value="reject" variant="outline" disabled={pending}>
          Reject evidence
        </Button>
      </div>
      <p role={state.ok ? "status" : "alert"}>{state.message}</p>
    </form>
  );
}
