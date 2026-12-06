import Link from "next/link";
import type { readEvidenceInbox } from "../server/evidence";
import { EvidenceDecisionForm, EvidenceSubmissionForm } from "./evidence-forms";
import { dateLabel, inlineLink, label, panel } from "./workspace";

export function ManualEvidence({
  leadId,
  isOpen,
  inbox,
  paged,
}: {
  leadId: string;
  isOpen: boolean;
  inbox: Awaited<ReturnType<typeof readEvidenceInbox>>;
  paged: boolean;
}) {
  const current = `/leads/${leadId}`;
  return (
    <section className={panel} id="manual-evidence" aria-labelledby="manual-evidence-heading">
      <h2 id="manual-evidence-heading" className="font-semibold">
        Manual evidence
      </h2>
      {inbox ? (
        <>
          {isOpen && !paged && <EvidenceSubmissionForm leadId={leadId} />}
          {inbox.items.length ? (
            <ul className="mt-3 divide-y text-sm">
              {inbox.items.map((item) => (
                <li className="grid gap-1 py-3 break-words" key={item.id}>
                  <p className="font-medium capitalize">
                    {label(item.factor)} · {item.decision ?? "Pending"}
                  </p>
                  <p>
                    {label(item.source_kind)} · {dateLabel(item.submitted_at)}
                  </p>
                  <p>{item.source_reference}</p>
                  <p>{item.verification_note}</p>
                  {item.decision_note && <p>Decision: {item.decision_note}</p>}
                  {inbox.canApprove && !item.decision && (
                    <EvidenceDecisionForm id={item.id} leadId={leadId} />
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground mt-3 text-sm">No evidence submissions.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-4 text-sm">
            {paged && (
              <Link className={inlineLink} href={`${current}#manual-evidence`}>
                Latest evidence
              </Link>
            )}
            {inbox.next && (
              <Link
                className={inlineLink}
                href={`${current}?evidence=${inbox.next}#manual-evidence`}
              >
                Older evidence
              </Link>
            )}
          </div>
        </>
      ) : (
        <p role="status" className="text-muted-foreground mt-3 text-sm">
          Evidence inbox unavailable.
        </p>
      )}
    </section>
  );
}
