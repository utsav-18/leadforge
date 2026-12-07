"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { actOnDraft, editDraft, generateDraft } from "./actions";
import type { OutreachDraft } from "./data";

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
    actOnDraft.bind(null, draft.id, draft.version),
    initial,
  );
  const [clipboard, setClipboard] = useState("");
  const prepared = state.prepared;
  const available = !draft.suppressed && draft.consent;
  const submit = (value: string, label: string) => (
    <Button type="submit" name="action" value={value} variant="outline" disabled={pending}>
      {label}
    </Button>
  );
  return (
    <div className="grid gap-3 text-sm">
      {!draft.sent_at && (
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
          <details>
            <summary className="cursor-pointer">Edit draft</summary>
            <p className="my-2">Save edits before approving the message shown above.</p>
            <DraftEditor draft={draft} />
          </details>
        </>
      )}
      {draft.suppressed && <p role="status">Recipient is on the do-not-contact list.</p>}
      {!draft.consent && !draft.suppressed && !draft.sent_at && (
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
      {available && !draft.sent_at && !draft.approved_at && (
        <form action={action} className="flex flex-wrap items-center gap-2">
          <label>
            <input type="checkbox" name="confirm" required /> I reviewed this exact message and
            recipient
          </label>
          {submit("approve", "Approve version")}
        </form>
      )}
      {available && !draft.sent_at && draft.approved_at && (
        <form action={action}>{submit("copy", "Prepare approved copy")}</form>
      )}
      {prepared && available && !draft.sent_at && (
        <div className="grid gap-2 rounded-md border p-3">
          <p className="break-all">
            Send manually to {prepared.address} using{" "}
            {prepared.channel === "email" ? "email" : "WhatsApp"}.
          </p>
          <textarea
            aria-label="Approved message"
            className={field}
            readOnly
            rows={5}
            value={
              prepared.channel === "email"
                ? `Subject: ${prepared.subject}\n\n${prepared.body}`
                : prepared.body
            }
          />
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  prepared.channel === "email"
                    ? `Subject: ${prepared.subject}\n\n${prepared.body}`
                    : prepared.body,
                );
                setClipboard("Copied to clipboard.");
              } catch {
                setClipboard("Select the approved text and copy it manually.");
              }
            }}
          >
            Copy approved message
          </Button>
          {clipboard && <p role="status">{clipboard}</p>}
        </div>
      )}
      {available && draft.prepared_at && !draft.sent_at && (
        <form action={action} className="flex flex-wrap items-center gap-2">
          <label>
            <input type="checkbox" name="confirm" required /> I sent this message outside LeadForge
          </label>
          {submit("sent", "Mark sent")}
        </form>
      )}
      {draft.sent_at && !draft.response && (
        <form action={action}>{submit("replied", "Record reply")}</form>
      )}
      {available && draft.sent_at && !draft.response && (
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
