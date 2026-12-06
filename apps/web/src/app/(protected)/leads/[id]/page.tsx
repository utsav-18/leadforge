import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { CrmEditor } from "@/features/lead-intelligence/components/crm-editor";
import { AnalysisHistory } from "@/features/lead-intelligence/components/analysis-history";
import { readAnalyses } from "@/features/lead-intelligence/server/analyses";
import { listAssignees } from "@/features/lead-intelligence/server/crm";
import { ManualEvidence } from "@/features/lead-intelligence/components/manual-evidence";
import { readEvidenceInbox } from "@/features/lead-intelligence/server/evidence";
import { ScoreBreakdown } from "@/features/lead-intelligence/components/score-breakdown";
import {
  dateLabel,
  inlineLink,
  label,
  LoadingWorkspace,
  panel,
  websiteLink,
  WorkspaceHeading,
} from "@/features/lead-intelligence/components/workspace";
import { requireIntelligenceMember } from "@/features/lead-intelligence/server/access";
import { getLead } from "@/features/lead-intelligence/server/reads";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ history?: string; evidence?: string }>;
};

export default function LeadPage(props: Props) {
  return (
    <main className="grid gap-6">
      <Suspense fallback={<LoadingWorkspace label="Loading lead" />}>
        <LeadDetail {...props} />
      </Suspense>
    </main>
  );
}

async function LeadDetail({ params, searchParams }: Props) {
  const { client } = await requireIntelligenceMember();
  const { id } = await params;
  const query = await searchParams;
  const cursor = typeof query.history === "string" ? query.history : undefined;
  const evidenceCursor = typeof query.evidence === "string" ? query.evidence : undefined;
  const [result, assignees, history, inbox] = await Promise.all([
    getLead(client, id),
    listAssignees(client),
    readAnalyses(client, id, 5, cursor),
    readEvidenceInbox(client, id, evidenceCursor),
  ]);
  if (!result.ok) {
    if (result.code === "NOT_FOUND") notFound();
    return (
      <p role="alert" className={panel}>
        The lead could not be loaded. Try again shortly.
      </p>
    );
  }

  const { business, summary, assignee, notes, campaign } = result;
  const website = websiteLink(business.website_url);

  return (
    <>
      <WorkspaceHeading title={summary.businessName}>
        {[business.category, business.city].filter(Boolean).join(" · ")}
      </WorkspaceHeading>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel} aria-labelledby="lead-details">
          <h2 id="lead-details" className="font-semibold">
            Lead details
          </h2>
          <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Stage</dt>
            <dd className="capitalize">{label(summary.stage)}</dd>
            <dt className="text-muted-foreground">Assigned to</dt>
            <dd>
              {assignee ?? (summary.assignedTo ? "Assigned member unavailable" : "Unassigned")}
            </dd>
            <dt className="text-muted-foreground">Campaign</dt>
            <dd>
              {campaign ? (
                <Link className={inlineLink} href={`/discovery/${campaign.id}`}>
                  {campaign.name}
                </Link>
              ) : (
                "None"
              )}
            </dd>
            <dt className="text-muted-foreground">Updated</dt>
            <dd>
              <time dateTime={summary.updatedAt}>{dateLabel(summary.updatedAt)}</time>
            </dd>
            <dt className="text-muted-foreground">Website</dt>
            <dd className="break-all">
              {website ? (
                <a className={inlineLink} href={website} rel="noreferrer">
                  {website}
                </a>
              ) : (
                "Unavailable"
              )}
            </dd>
            {business.email && (
              <>
                <dt className="text-muted-foreground">Email</dt>
                <dd className="break-all">{business.email}</dd>
              </>
            )}
            {business.phone && (
              <>
                <dt className="text-muted-foreground">Phone</dt>
                <dd>{business.phone}</dd>
              </>
            )}
          </dl>
          {notes && <p className="mt-4 text-sm break-words whitespace-pre-wrap">{notes}</p>}
          <Link
            className={`${inlineLink} mt-4 inline-block text-sm`}
            href={`/businesses/${business.id}`}
          >
            View business profile
          </Link>
        </section>
        <ScoreBreakdown
          score={summary.score}
          revision={summary.score === null ? undefined : result.scores[0]}
        />
      </div>
      <CrmEditor
        key={summary.updatedAt}
        lead={summary}
        notes={notes ?? ""}
        assignees={assignees.data}
      />
      <AnalysisHistory
        leadId={id}
        updatedAt={summary.updatedAt}
        stage={summary.stage}
        history={history}
        paged={Boolean(cursor)}
      />
      <ManualEvidence
        leadId={id}
        isOpen={!["won", "lost", "archived"].includes(summary.stage)}
        inbox={inbox}
        paged={Boolean(evidenceCursor)}
      />
      <section className={panel} aria-labelledby="evidence-history">
        <h2 className="font-semibold" id="evidence-history">
          Evidence history
        </h2>
        {!result.evidence.length ? (
          <p className="text-muted-foreground mt-3 text-sm">No observations have been recorded.</p>
        ) : (
          <ul className="mt-2 divide-y">
            {result.evidence.map((record) => (
              <li
                key={record.id}
                id={`evidence-${record.id}`}
                className="scroll-mt-20 py-3 text-sm"
              >
                <p className="font-medium capitalize">{label(record.signal_type)}</p>
                <p className="mt-1 break-words">{record.description}</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {record.source} ·{" "}
                  <time dateTime={record.detected_at}>{dateLabel(record.detected_at)}</time>
                </p>
              </li>
            ))}
          </ul>
        )}
        {result.hasMoreEvidence && (
          <p className="text-muted-foreground text-xs">Showing the latest 25 observations.</p>
        )}
      </section>
    </>
  );
}
