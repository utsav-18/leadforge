import { CircleAlert, Plus } from "lucide-react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { campaignStatuses, listCampaignsQuery } from "@/features/lead-discovery/campaign";
import { CampaignForm } from "@/features/lead-discovery/components/campaign-form";
import { CampaignList } from "@/features/lead-discovery/components/campaign-list";
import { PageHeader, Skeleton } from "@/features/lead-discovery/components/page-header";
import { panelClass } from "@/features/lead-discovery/components/styles";
import { listCampaigns } from "@/features/lead-discovery/server/campaign-service";
import { requireMemberClient } from "@/features/lead-discovery/server/member";

type DiscoveryProps = { searchParams: Promise<{ status?: string; cursor?: string }> };

export default function DiscoveryPage({ searchParams }: DiscoveryProps) {
  return (
    <main className="grid gap-8">
      <PageHeader
        crumbs={[{ label: "Dashboard", href: "/dashboard" }, { label: "Lead Discovery" }]}
        title="Lead Discovery"
        description="Configure campaigns, review search keywords and import candidate businesses. Every admitted business becomes one open lead."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section className={panelClass} aria-labelledby="campaigns">
          <h2 id="campaigns" className="mb-4 font-semibold">
            Campaigns
          </h2>
          <Suspense fallback={<Skeleton rows={4} label="Loading campaigns" />}>
            <Campaigns searchParams={searchParams} />
          </Suspense>
        </section>
        <section className={`${panelClass} lg:sticky lg:top-20`} aria-labelledby="new-campaign">
          <h2 id="new-campaign" className="flex items-center gap-2 font-semibold">
            <Plus className="text-brand size-4" aria-hidden="true" />
            New campaign
          </h2>
          <p className="text-muted-foreground mt-1 mb-5 text-sm">
            Campaigns start as drafts. Activate one when you are ready to run it.
          </p>
          <CampaignForm />
        </section>
      </div>
    </main>
  );
}

async function Campaigns({ searchParams }: DiscoveryProps) {
  const client = await requireMemberClient();
  const params = await searchParams;
  const query = listCampaignsQuery.safeParse({ status: params.status, cursor: params.cursor });
  if (!query.success) redirect("/discovery");

  const result = await listCampaigns(client, query.data);
  if (!result.ok) {
    return (
      <p
        role="alert"
        className="border-destructive/30 bg-destructive/5 text-destructive flex items-center gap-2 rounded-lg border px-3 py-2.5 text-sm"
      >
        <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
        {result.code === "INVALID_INPUT" ? (
          <span>
            That page link has expired.{" "}
            <Link href="/discovery" className="underline">
              Return to the first page
            </Link>
            .
          </span>
        ) : (
          "Campaigns could not be loaded. Try again shortly."
        )}
      </p>
    );
  }

  const status = query.data.status;
  const nextHref = result.value.nextCursor
    ? `/discovery?${new URLSearchParams({
        ...(status && { status }),
        cursor: result.value.nextCursor,
      })}`
    : null;

  return (
    <div className="grid gap-4">
      <nav aria-label="Filter by status">
        <ul className="flex flex-wrap gap-1.5">
          {[undefined, ...campaignStatuses].map((option) => (
            <li key={option ?? "all"}>
              <Link
                href={option ? `/discovery?status=${option}` : "/discovery"}
                aria-current={option === status ? "page" : undefined}
                className="text-muted-foreground hover:bg-muted hover:text-foreground aria-[current=page]:bg-ink inline-flex rounded-full border px-3 py-1 text-xs font-medium capitalize transition-colors aria-[current=page]:border-transparent aria-[current=page]:text-white"
              >
                {option ?? "All"}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <CampaignList items={result.value.items} nextHref={nextHref} filtered={Boolean(status)} />
    </div>
  );
}
