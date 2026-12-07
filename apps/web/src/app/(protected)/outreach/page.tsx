import Link from "next/link";
import { Suspense } from "react";
import { id } from "../../../../../../packages/shared/phase2/schemas";
import { DraftActions, GenerateDraftForm } from "@/features/ai-outreach/forms";
import { readOutreach } from "@/features/ai-outreach/data";
import { requireIntelligenceMember } from "@/features/lead-intelligence/server/access";
import { getLead, listLeads } from "@/features/lead-intelligence/server/reads";
import {
  inlineLink,
  LoadingWorkspace,
  panel,
  WorkspaceHeading,
} from "@/features/lead-intelligence/components/workspace";

type Props = { searchParams: Promise<{ lead?: string; q?: string }> };
const date = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Kolkata",
});

export default function OutreachPage({ searchParams }: Props) {
  return (
    <main className="grid gap-6">
      <WorkspaceHeading title="Outreach" index>
        Draft, approve, and record manual contact.
      </WorkspaceHeading>
      <Suspense fallback={<LoadingWorkspace label="Loading outreach" />}>
        <OutreachWorkspace searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function OutreachWorkspace({ searchParams }: Props) {
  const { client } = await requireIntelligenceMember();
  const params = await searchParams;
  const selected = id.safeParse(params.lead).data;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const [workspace, leads, lead] = await Promise.all([
    readOutreach(client, selected),
    listLeads(client, { limit: 15, ...(q && { q }) }),
    selected ? getLead(client, selected) : null,
  ]);
  if (!workspace) return <p role="alert">Outreach is unavailable. Try again shortly.</p>;
  return (
    <>
      <dl className="grid grid-cols-3 gap-3">
        {[
          ["Messages sent", workspace.sent],
          ["Leads replied", workspace.responded],
          ["Clients won", workspace.won],
        ].map(([label, count]) => (
          <div className={panel} key={label}>
            <dt className="text-sm">{label}</dt>
            <dd className="text-2xl font-semibold">{count}</dd>
          </div>
        ))}
      </dl>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel} aria-labelledby="outreach-leads">
          <h2 id="outreach-leads" className="mb-3 font-semibold">
            Start a draft
          </h2>
          <form action="/outreach" className="mb-3 flex flex-wrap items-end gap-2">
            <label className="grid gap-1 text-sm">
              Find a lead
              <input
                name="q"
                className="border-input rounded-md border px-2 py-1"
                defaultValue={q}
                maxLength={100}
              />
            </label>
            <button className={inlineLink}>Search</button>
          </form>
          {lead?.ok ? (
            <>
              <p className="mb-3 text-sm">
                For{" "}
                <Link href={`/leads/${lead.summary.id}`} className={inlineLink}>
                  {lead.summary.businessName}
                </Link>
                {" · "}
                <Link href="/outreach" className={inlineLink}>
                  Choose a different lead
                </Link>
              </p>
              {["won", "lost", "archived"].includes(lead.summary.stage) ? (
                <p className="text-sm">Closed leads cannot start outreach.</p>
              ) : (
                <GenerateDraftForm key={lead.summary.id} leadId={lead.summary.id} />
              )}
            </>
          ) : leads.ok && leads.items.length ? (
            <ul className="grid gap-1 text-sm">
              {leads.items.map(({ summary }) => (
                <li key={summary.id}>
                  <Link className={inlineLink} href={`/outreach?lead=${summary.id}`}>
                    {summary.businessName}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm">
              {leads.ok ? "No matching leads." : "Leads could not be loaded."}
            </p>
          )}
        </section>
        <section className={panel} aria-labelledby="outreach-follow-ups">
          <h2 id="outreach-follow-ups" className="font-semibold">
            Follow-ups
          </h2>
          {workspace.reminders.length ? (
            <ul className="mt-3 grid gap-2 text-sm">
              {workspace.reminders.map((reminder, index) => (
                <li key={`${reminder.lead_id}:${reminder.due_at}:${index}`}>
                  <Link
                    className={inlineLink}
                    href={`/outreach?lead=${reminder.lead_id}#outreach-drafts`}
                  >
                    {reminder.business_name}
                  </Link>
                  {" · "}
                  <time dateTime={reminder.due_at}>
                    {date.format(new Date(reminder.due_at))} IST
                  </time>
                  {reminder.isDue && " · Due"}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm">No follow-up reminders.</p>
          )}
        </section>
      </div>
      <section
        id="outreach-drafts"
        aria-labelledby="outreach-drafts-heading"
        className="grid gap-3"
      >
        <h2 id="outreach-drafts-heading" className="text-lg font-semibold">
          Drafts and contact actions
        </h2>
        {workspace.drafts.length ? (
          workspace.drafts.map((draft) => (
            <article
              key={`${draft.id}:${draft.version}`}
              className={`${panel} grid gap-3`}
              aria-label={`Outreach for ${draft.business_name}`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold">{draft.business_name}</h3>
                <p className="text-muted-foreground text-sm">
                  Version {draft.version} ·{" "}
                  {draft.handoff_state === "reconciled"
                    ? draft.sent_at
                      ? "Reconciled · user-reported send"
                      : "Reconciled · no send"
                    : draft.sent_at
                      ? "Sent manually"
                      : draft.handoff_state === "reconciliation_required"
                        ? "Reconciliation required"
                        : draft.handoff_state === "claimed"
                          ? "Claimed"
                          : draft.handoff_state === "released"
                            ? "Released without sending"
                            : draft.approved_at
                              ? "Approved"
                              : "Awaiting approval"}
                </p>
              </div>
              {draft.sent_at && (
                <p className="text-sm break-words">
                  {draft.subject} · {draft.channel} · {draft.address}
                </p>
              )}
              {draft.evidence_ids.length > 0 && (
                <ul
                  aria-label="Verified evidence"
                  className="text-muted-foreground flex flex-wrap gap-2 text-xs"
                >
                  {draft.evidence_ids.map((evidenceId, i) => (
                    <li key={evidenceId}>
                      <Link
                        className={inlineLink}
                        href={`/leads/${draft.lead_id}#evidence-${evidenceId}`}
                      >
                        Evidence {i + 1}
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <DraftActions key={draft.handoff_id ?? "unclaimed"} draft={draft} />
            </article>
          ))
        ) : (
          <p className="text-sm">No drafts to display.</p>
        )}
      </section>
      <section className={panel} aria-labelledby="outreach-history">
        <h2 id="outreach-history" className="font-semibold">
          Contact history
        </h2>
        {workspace.history.length ? (
          <ul className="mt-3 divide-y text-sm">
            {workspace.history.map((item, i) => (
              <li className="py-2" key={`${item.lead_id}:${item.sent_at}:${i}`}>
                <Link href={`/leads/${item.lead_id}`} className={inlineLink}>
                  {item.business_name}
                </Link>
                {" · "}
                {item.channel === "email" ? "Email" : "WhatsApp"} ·{" "}
                {date.format(new Date(item.sent_at))} IST
                {item.response && (item.response === "replied" ? " · Replied" : " · Opted out")}
                {item.handoff_state === "reconciled" && " · Reconciled user-reported send"}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm">No manual sends have been recorded.</p>
        )}
      </section>
    </>
  );
}
