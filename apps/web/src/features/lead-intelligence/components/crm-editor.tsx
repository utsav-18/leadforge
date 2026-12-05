"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import {
  canTransitionLead,
  leadStages,
  type LeadSummary,
} from "../../../../../../packages/shared/phase2/contracts";
import { field, label, panel } from "./workspace";

type Props = {
  lead: LeadSummary;
  notes: string;
  assignees: { id: string; display_name: string }[] | null;
};

const editableButton = "min-h-10 bg-brand text-brand-foreground hover:bg-brand/90";

export function CrmEditor({ lead, notes, assignees }: Props) {
  const router = useRouter();
  const [stage, setStage] = useState("");
  const [pending, setPending] = useState(false);
  const [stale, setStale] = useState(false);
  const [saved, setSaved] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const allowed = leadStages.filter((next) =>
    canTransitionLead(lead.stage, next, next === "contacted"),
  );
  const currentAssigneeUnavailable = Boolean(
    lead.assignedTo && !assignees?.some((profile) => profile.id === lead.assignedTo),
  );

  async function submit(event: FormEvent<HTMLFormElement>, operation: "stage" | "details") {
    event.preventDefault();
    if (pending || stale || saved) return;
    const form = new FormData(event.currentTarget);
    const selectedAssignee = form.get("assignedTo");
    const assignedTo = selectedAssignee || null;
    const nextNotes = form.get("notes");
    const patch =
      operation === "stage"
        ? { stage, manualContact: stage === "contacted" && form.has("manualContact") }
        : {
            ...(nextNotes !== notes && { notes: nextNotes }),
            ...(selectedAssignee !== null &&
              selectedAssignee !== "unchanged" &&
              assignedTo !== lead.assignedTo && { assignedTo }),
          };
    if (!Object.keys(patch).length) return;
    setPending(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/leads/${lead.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...patch, expectedUpdatedAt: lead.updatedAt }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.error?.code === "STALE_VERSION") setStale(true);
        setMessage(result.error?.message ?? "Unable to save this lead.");
        return;
      }
      setSaved(true);
      router.refresh();
    } catch {
      setMessage("Unable to save this lead. Try again shortly.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className={panel} aria-labelledby="crm-editor">
      <h2 className="font-semibold" id="crm-editor">
        Manage lead
      </h2>
      {message && (
        <p className="text-destructive mt-3 text-sm" role="alert">
          {message}
        </p>
      )}
      {stale && (
        <Button variant="outline" className="mt-3" onClick={() => router.refresh()}>
          Reload lead
        </Button>
      )}
      {saved && (
        <p className="mt-3 text-sm" role="status">
          Lead saved. Refreshing details…
        </p>
      )}
      <div className="mt-4 grid items-start gap-5 lg:grid-cols-2">
        <form onSubmit={(event) => void submit(event, "stage")} className="grid gap-3">
          {allowed.length ? (
            <>
              <label className="grid gap-1.5 text-sm font-medium">
                Next stage
                <select
                  className={`${field} capitalize`}
                  value={stage}
                  onChange={(event) => setStage(event.target.value)}
                  required
                >
                  <option value="">Choose a stage</option>
                  {allowed.map((option) => (
                    <option key={option} value={option}>
                      {label(option)}
                    </option>
                  ))}
                </select>
              </label>
              {stage === "contacted" && (
                <label className="flex items-start gap-2 text-sm">
                  <input className="mt-1" type="checkbox" name="manualContact" required />I confirm
                  that I already contacted this lead.
                </label>
              )}
              <Button
                type="submit"
                className={`${editableButton} justify-self-start`}
                disabled={pending || stale || saved || !stage}
              >
                Update stage
              </Button>
            </>
          ) : (
            <p className="text-muted-foreground text-sm">This lead is in a terminal stage.</p>
          )}
        </form>
        <form onSubmit={(event) => void submit(event, "details")} className="grid gap-3">
          {assignees ? (
            <label className="grid gap-1.5 text-sm font-medium">
              Assigned to
              <select
                name="assignedTo"
                className={field}
                defaultValue={currentAssigneeUnavailable ? "unchanged" : (lead.assignedTo ?? "")}
              >
                {currentAssigneeUnavailable && (
                  <option value="unchanged">Keep current assignment</option>
                )}
                <option value="">Unassigned</option>
                {assignees.map((person) => (
                  <option key={person.id} value={person.id}>
                    {person.display_name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="text-muted-foreground text-sm">Assignments could not be loaded.</p>
          )}
          <label className="grid gap-1.5 text-sm font-medium">
            Notes
            <textarea
              className={`${field} py-2`}
              name="notes"
              rows={3}
              defaultValue={notes}
              maxLength={3000}
            />
          </label>
          <Button
            type="submit"
            className={`${editableButton} justify-self-start`}
            disabled={pending || stale || saved}
          >
            Save details
          </Button>
        </form>
      </div>
    </section>
  );
}
