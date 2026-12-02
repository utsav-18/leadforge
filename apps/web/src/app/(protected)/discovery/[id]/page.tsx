import { CircleAlert, History, Info } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  industryLabel,
  sourceLabel,
  type CampaignSummary,
} from "@/features/lead-discovery/campaign";
import { CampaignStatusActions } from "@/features/lead-discovery/components/campaign-status-actions";
import { CampaignStatusBadge } from "@/features/lead-discovery/components/campaign-status-badge";
import { CsvPreview } from "@/features/lead-discovery/components/csv-preview";
import { KeywordEditor } from "@/features/lead-discovery/components/keyword-editor";
import { PageHeader, Skeleton } from "@/features/lead-discovery/components/page-header";
import { RunHistory } from "@/features/lead-discovery/components/run-history";
import { panelClass } from "@/features/lead-discovery/components/styles";
import { pageInput } from "@/features/lead-discovery/run";
import { getCampaign } from "@/features/lead-discovery/server/campaign-service";
import { requireMemberClient } from "@/features/lead-discovery/server/member";
import { listRuns } from "@/features/lead-discovery/server/run-service";

type CampaignProps = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ runs?: string }>;
};

export default function CampaignPage(props: CampaignProps) {
  return (
    <main className="grid gap-8">
      <Suspense fallback={<Skeleton rows={4} label="Loading campaign" />}>
        <CampaignDetail {...props} />
      </Suspense>
    </main>
  );
}

function nextStep(campaign: CampaignSummary): string | null {
  const csv = campaign.discoverySource === "csv";
  switch (campaign.status) {
    case "draft":
      return "This campaign is a draft. Activate it to start discovery.";
    case "active":
      return csv
        ? "Choose a reviewed CSV file, check the preview, then import it."
        : "Suggest keywords, edit them, then start a discovery run.";
    case "paused":
      return "This campaign is paused. Resume it to run discovery again.";
    case "completed":
      return "This campaign is complete. Its configuration and history are read-only.";
    default:
      return null;
  }
}

async function CampaignDetail({ params, searchParams }: CampaignProps) {
  const client = await requireMemberClient();
  const result = await getCampaign(client, (await params).id);
  if (!result.ok) {
    if (result.code === "NOT_FOUND") notFound();
    return (
      <p role="alert" className="text-destructive flex items-center gap-2 text-sm">
        <CircleAlert className="size-4" aria-hidden="true" />
        This campaign could not be loaded. Try again shortly.
      </p>
    );
  }
  const campaign = result.value;
  const isCsv = campaign.discoverySource === "csv";
  const hint = nextStep(campaign);

  return (
    <>
      <PageHeader
        crumbs={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Lead Discovery", href: "/discovery" },
          { label: campaign.name },
        ]}
        title={campaign.name}
        badge={<CampaignStatusBadge status={campaign.status} />}
        description={`${campaign.niche} · ${industryLabel(campaign.industryKey)} · ${campaign.targetLocations.join(", ")}`}
      />

      {hint && (
        <p className="bg-brand-soft text-foreground flex items-start gap-2 rounded-lg px-4 py-3 text-sm">
          <Info className="text-brand mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {hint}
        </p>
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid gap-6">
          {isCsv ? (
            <section className={panelClass} aria-labelledby="csv">
              <h2 id="csv" className="font-semibold">
                CSV import
              </h2>
              <p className="text-muted-foreground mt-1 mb-5 text-sm">
                Review the preview, then import. The server re-checks every row before admission.
              </p>
              <CsvPreview campaign={campaign} />
            </section>
          ) : (
            <section className={panelClass} aria-labelledby="keywords">
              <h2 id="keywords" className="font-semibold">
                Search keywords
              </h2>
              <p className="text-muted-foreground mt-1 mb-5 text-sm">
                Suggestions come from the approved mock AI with a rule-based fallback. You decide
                what runs.
              </p>
              <KeywordEditor campaign={campaign} />
            </section>
          )}

          <section className={panelClass} aria-labelledby="runs">
            <h2 id="runs" className="mb-4 flex items-center gap-2 font-semibold">
              <History className="text-muted-foreground size-4" aria-hidden="true" />
              Run history
            </h2>
            <Suspense fallback={<Skeleton rows={2} label="Loading runs" />}>
              <Runs campaignId={campaign.id} searchParams={searchParams} />
            </Suspense>
          </section>
        </div>

        <aside className="grid gap-6">
          <section className={panelClass} aria-labelledby="lifecycle">
            <h2 id="lifecycle" className="mb-4 font-semibold">
              Lifecycle
            </h2>
            <CampaignStatusActions campaign={campaign} />
          </section>
          <section className={panelClass} aria-labelledby="settings">
            <h2 id="settings" className="mb-4 font-semibold">
              Settings
            </h2>
            <dl className="grid gap-3 text-sm">
              {[
                ["Niche", campaign.niche],
                ["Industry", industryLabel(campaign.industryKey)],
                ["Locations", campaign.targetLocations.join(", ")],
                ["Source", sourceLabel(campaign.discoverySource)],
                ["Leads per run", `Up to ${campaign.maximumLeads}`],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-muted-foreground text-xs">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>
      </div>
    </>
  );
}

async function Runs({
  campaignId,
  searchParams,
}: {
  campaignId: string;
  searchParams: CampaignProps["searchParams"];
}) {
  const client = await requireMemberClient();
  const page = pageInput.safeParse({ cursor: (await searchParams).runs });
  const result = page.success ? await listRuns(client, campaignId, page.data) : null;
  if (!result?.ok) {
    return (
      <p role="alert" className="text-destructive text-sm">
        Runs could not be loaded.{" "}
        <Link href={`/discovery/${campaignId}`} className="underline">
          Return to the latest runs
        </Link>
      </p>
    );
  }
  const next = result.value.nextCursor;
  return (
    <RunHistory
      runs={result.value.items}
      nextHref={next ? `/discovery/${campaignId}?${new URLSearchParams({ runs: next })}` : null}
    />
  );
}
