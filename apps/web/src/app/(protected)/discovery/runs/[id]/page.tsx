import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { PageHeader, Skeleton } from "@/features/lead-discovery/components/page-header";
import { ResumeRunButton } from "@/features/lead-discovery/components/resume-run-button";
import { formatTime, RunStatusBadge } from "@/features/lead-discovery/components/run-history";
import { panelClass } from "@/features/lead-discovery/components/styles";
import { requireMemberClient } from "@/features/lead-discovery/server/member";
import { pageInput, type CandidateDecision } from "@/features/lead-discovery/run";
import { getCampaign } from "@/features/lead-discovery/server/campaign-service";
import { getRun, listCandidates } from "@/features/lead-discovery/server/run-service";

type RunProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cursor?: string }>;
};

const decisionLabels: Record<CandidateDecision, string> = {
  admitted: "Admitted as new lead",
  existing_lead: "Already an open lead",
  suppressed: "Do not contact",
  skipped_limit: "Over the run limit",
};

const decisionTones: Record<CandidateDecision, string> = {
  admitted: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  existing_lead: "bg-sky-50 text-sky-800 ring-sky-200",
  suppressed: "bg-red-50 text-red-800 ring-red-200",
  skipped_limit: "bg-muted text-muted-foreground ring-border",
};

const hintLabels: Record<string, string> = {
  shared_phone: "Shared phone",
  similar_name: "Similar name",
};

export default function RunPage(props: RunProps) {
  return (
    <main className="grid gap-8">
      <Suspense fallback={<Skeleton rows={4} label="Loading run" />}>
        <RunDetail {...props} />
      </Suspense>
    </main>
  );
}

async function RunDetail({ params, searchParams }: RunProps) {
  const client = await requireMemberClient();
  const runId = (await params).id;
  const run = await getRun(client, runId);
  if (!run.ok) {
    if (run.code === "NOT_FOUND") notFound();
    return (
      <p role="alert" className="text-destructive text-sm">
        This run could not be loaded. Try again shortly.
      </p>
    );
  }
  const page = pageInput.safeParse({ cursor: (await searchParams).cursor });
  const candidates = page.success ? await listCandidates(client, runId, page.data) : null;
  const { counts } = run.value;
  const campaign = await getCampaign(client, run.value.campaignId);
  const campaignName = campaign.ok ? campaign.value.name : "Campaign";

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Lead Discovery", href: "/discovery" },
          { label: campaignName, href: `/discovery/${run.value.campaignId}` },
          { label: "Run" },
        ]}
        title="Discovery run"
        badge={<RunStatusBadge status={run.value.status} />}
        actions={run.value.status === "queued" ? <ResumeRunButton runId={run.value.id} /> : null}
        description={
          <>
            <p>
              Started {formatTime(run.value.createdAt)} UTC · source {run.value.source} · attempt{" "}
              {run.value.attempts}
              {run.value.safeError && ` · last error ${run.value.safeError}`}
            </p>
            {run.value.keywords.length > 0 && (
              <p className="mt-2 flex flex-wrap gap-1.5">
                {run.value.keywords.map((keyword) => (
                  <span key={keyword} className="bg-muted rounded-full px-2.5 py-0.5 text-xs">
                    {keyword}
                  </span>
                ))}
              </p>
            )}
          </>
        }
      />

      <section className={panelClass} aria-labelledby="counts">
        <h2 id="counts" className="sr-only">
          Counts
        </h2>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {(
            [
              ["Discovered", counts.discovered],
              ["Admitted", counts.admitted],
              ["Already open", counts.existing],
              ["Repeated rows", counts.duplicates],
              ["Suppressed", counts.suppressed],
              ["Over limit", counts.skipped],
            ] as const
          ).map(([label, value]) => (
            <div
              key={label}
              className={`rounded-lg px-4 py-3 ${label === "Admitted" ? "bg-brand-soft" : "bg-muted/60"}`}
            >
              <dt className="text-muted-foreground text-xs">{label}</dt>
              <dd
                className={`mt-1 text-2xl font-semibold tabular-nums ${label === "Admitted" ? "text-brand" : ""}`}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className={panelClass} aria-labelledby="decisions">
        <h2 id="decisions" className="mb-4 font-medium">
          Candidate decisions
        </h2>
        {!candidates?.ok ? (
          <p role="alert" className="text-destructive text-sm">
            Candidates could not be loaded.
          </p>
        ) : candidates.value.items.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {run.value.status === "queued"
              ? "This run has not finished. Resume it to admit candidates."
              : "No businesses matched this run."}
          </p>
        ) : (
          <div className="grid gap-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-border border-b">
                <tr>
                  <th className="py-2 pr-4 font-medium">Business</th>
                  <th className="py-2 pr-4 font-medium">City</th>
                  <th className="py-2 pr-4 font-medium">Decision</th>
                  <th className="py-2 font-medium">Review</th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {candidates.value.items.map((candidate) => (
                  <tr key={candidate.id}>
                    <td className="py-2 pr-4">
                      {candidate.name}
                      {candidate.occurrences > 1 && (
                        <span className="text-muted-foreground"> ×{candidate.occurrences}</span>
                      )}
                    </td>
                    <td className="py-2 pr-4">{candidate.city ?? "—"}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${decisionTones[candidate.decision]}`}
                      >
                        {decisionLabels[candidate.decision]}
                      </span>
                    </td>
                    <td className="py-2">
                      {candidate.reviewHints.length
                        ? candidate.reviewHints.map((hint) => hintLabels[hint] ?? hint).join(", ")
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {candidates.value.nextCursor && (
              <Link
                href={`/discovery/runs/${runId}?${new URLSearchParams({ cursor: candidates.value.nextCursor })}`}
                className="text-sm underline underline-offset-4"
              >
                More candidates
              </Link>
            )}
          </div>
        )}
      </section>
    </>
  );
}
