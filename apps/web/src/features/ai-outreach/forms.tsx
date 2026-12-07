"use client";

import { useActionState, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { actOnDraft, editDraft, generateDraft } from "./actions";
import type { OutreachDraft } from "./data";
import { handoffControls } from "./handoff";

const field = "border-input bg-background w-full rounded-md border px-3 py-2";
const initial = { message: "" };

function Result({ state }: { state: { message: string; ok?: boolean } }) {
  return state.message ? <p role={state.ok ? "status" : "alert"}>{state.message}</p> : null;
}

function Destination({ channel = "email", address = "" }: { channel?: string; address?: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[10rem_1fr]">
      <label className="grid gap-1">
        Channel
        <select className={field} name="channel" defaultValue={channel}>
          <option value="email">Email</option>
          <option value="whatsapp">WhatsApp</option>
        </select>
      </label>
      <label className="grid gap-1">
        Recipient
        <input
          className={field}
          name="address"
          defaultValue={address}
          placeholder="Email address or international phone number"
          required
          maxLength={254}
        />
      </label>
    </div>
  );
}

export function GenerateDraftForm({ leadId }: { leadId: string }) {
  const [state, action, pending] = useActionState(generateDraft.bind(null, leadId), initial);
  return (
    <form action={action} className="grid gap-3 text-sm">
      <Destination />
      <label className="grid gap-1">
        Tone
        <select className={field} name="tone">
          <option value="warm">Warm</option>
          <option value="direct">Direct</option>
        </select>
      </label>
      <Button type="submit" className="justify-self-start" disabled={pending}>
        Generate draft
      </Button>
      <Result state={state} />
    </form>
  );
}

function DraftEditor({ draft }: { draft: OutreachDraft }) {
  const [state, action, pending] = useActionState(
    editDraft.bind(null, draft.lead_id, draft.id, draft.version),
    initial,
  );
  return (
    <form action={action} className="grid gap-3 text-sm">
      <Destination channel={draft.channel} address={draft.address} />
      <label className="grid gap-1">
        Subject
        <input
          className={field}
          name="subject"
          defaultValue={draft.subject}
          required
          maxLength={150}
        />
      </label>
      <label className="grid gap-1">
        Message
        <textarea
          className={field}
          name="body"
          defaultValue={draft.body}
          required
          maxLength={3000}
          rows={5}
        />
      </label>
      <Button type="submit" variant="outline" className="justify-self-start" disabled={pending}>
        Save edits
      </Button>
      <Result state={state} />
    </form>
  );
}

export function DraftActions({ draft }: { draft: OutreachDraft }) {
  const [state, action, pending] = useActionState<Awaited<ReturnType<typeof actOnDraft>>, FormData>(
    actOnDraft.bind(null, draft.id, draft.version, draft.handoff_id),
    initial,
  );
  const [clipboard, setClipboard] = useState(initial);
  const [copying, copy] = useTransition();
  const { available, canClaim, unresolved, canSend, canResolve, canReconcile, terminal } =
    handoffControls(draft);
  const note = (
    <label className="grid gap-1">
      Resolution reason
      <textarea className={field} name="note" required minLength={10} maxLength={500} rows={2} />
    </label>
  );
  const submit = (value: string, label: string) => (
    <Button type="submit" name="action" value={value} variant="outline" disabled={pending}>
      {label}
    </Button>
  );
  return (
    <div className="grid gap-3 text-sm">
      {!terminal && (
        <>
          <div className="grid gap-1 rounded-md border p-3" aria-label="Saved message">
            <p className="break-all">
              {draft.channel === "email" ? "Email" : "WhatsApp"} · {draft.address}
            </p>
            {draft.channel === "email" && (
              <p className="font-medium break-words">{draft.subject}</p>
            )}
            <p className="break-words whitespace-pre-wrap">{draft.body}</p>
          </div>
          {canClaim && (
            <details>
              <summary className="cursor-pointer">Edit draft</summary>
              <p className="my-2">Save edits before approving the message shown above.</p>
              <DraftEditor draft={draft} />
            </details>
          )}
        </>
      )}
      {draft.suppressed && <p role="status">Recipient is on the do-not-contact list.</p>}
      {unresolved && (
        <p role="status">
          {draft.owns_handoff
            ? "You own this handoff."
            : `Handoff owned by ${draft.handoff_owner ?? "another member"}.`}{" "}
          Resolve it before editing or starting another handoff.
        </p>
      )}
      {!draft.consent && !draft.suppressed && canClaim && (
        <form action={action} className="grid gap-2">
          <label className="grid gap-1">
            Consent basis
            <input
              className={field}
              name="note"
              required
              minLength={10}
              maxLength={500}
              placeholder="Where and when the recipient granted permission"
            />
          </label>
          <div>{submit("consent", "Record consent")}</div>
        </form>
      )}
      {available && canClaim && !draft.approved_at && (
        <form action={action} className="flex flex-wrap items-center gap-2">
          <label>
            <input type="checkbox" name="confirm" required /> I reviewed this exact message and
            recipient
          </label>
          {submit("approve", "Approve version")}
        </form>
      )}
      {available && canClaim && draft.approved_at && (
        <form action={action}>{submit("claim", "Claim handoff")}</form>
      )}
      {canSend && (
        <div className="grid gap-2 rounded-md border p-3">
          <p className="break-all">
            Send manually to {draft.address} using{" "}
            {draft.channel === "email" ? "email" : "WhatsApp"}.
          </p>
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            disabled={pending || copying}
            onClick={() =>
              copy(async () => {
                const form = new FormData();
                form.set("action", "copy");
                const result = await actOnDraft(
                  draft.id,
                  draft.version,
                  draft.handoff_id,
                  initial,
                  form,
                );
                if (!result.prepared) {
                  setClipboard({ message: result.message });
                  return;
                }
                const { channel, subject, body } = result.prepared;
                try {
                  await navigator.clipboard.writeText(
                    channel === "email" ? `Subject: ${subject}\n\n${body}` : body,
                  );
                  setClipboard({ message: "Copied to clipboard." });
                } catch {
                  setClipboard({
                    message: "Allow browser clipboard access, then retry Copy approved message.",
                  });
                }
              })
            }
          >
            Copy approved message
          </Button>
          {clipboard.message && <p role="status">{clipboard.message}</p>}
        </div>
      )}
      {canSend && (
        <form action={action} className="flex flex-wrap items-center gap-2">
          <label>
            <input type="checkbox" name="confirm" required /> I sent this message outside LeadForge
          </label>
          {submit("sent", "Mark sent")}
        </form>
      )}
      {canResolve && (
        <details>
          <summary className="cursor-pointer">Resolve handoff</summary>
          <form action={action} className="mt-2 grid gap-2">
            {note}
            <label>
              <input type="checkbox" name="confirm" /> I confirm nothing was sent
            </label>
            <div className="flex flex-wrap gap-2">
              {submit("release", "Release without sending")}
              {submit("uncertain", "Report uncertain outcome")}
            </div>
          </form>
        </details>
      )}
      {canReconcile && (
        <form action={action} className="grid gap-2 rounded-md border p-3">
          <p>Reconciliation records past activity. Sending remains unavailable.</p>
          {note}
          <label className="grid gap-1">
            Reported send time (IST)
            <input className={field} type="datetime-local" step="1" name="reported_at" />
          </label>
          <label>
            <input type="checkbox" name="confirm" required /> I verified this outcome outside
            LeadForge
          </label>
          <div className="flex flex-wrap gap-2">
            {submit("reconcile_sent", "Record historical send")}
            {submit("reconcile_unsent", "Reconcile without a send")}
          </div>
        </form>
      )}
      {draft.sent_at && !draft.response && (
        <form action={action}>{submit("replied", "Record reply")}</form>
      )}
      {available && draft.handoff_state === "sent" && !draft.response && (
        <div className="flex flex-wrap items-end gap-2">
          <form action={action} className="flex flex-wrap items-end gap-2">
            <label className="grid gap-1">
              Follow-up date (9 am IST)
              <input className={field} type="date" name="date" required />
            </label>
            {submit("remind", "Save reminder")}
          </form>
          <form action={action}>{submit("dismiss", "Dismiss reminder")}</form>
        </div>
      )}
      {!draft.suppressed && (
        <form action={action} className="flex flex-wrap items-center gap-2">
          <label>
            <input type="checkbox" name="confirm" required /> Confirm recipient opted out
          </label>
          {submit("opted_out", "Record opt-out")}
        </form>
      )}
      <Result state={state} />
    </div>
  );
}
