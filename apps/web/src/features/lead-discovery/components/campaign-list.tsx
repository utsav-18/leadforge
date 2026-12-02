import { ChevronRight, Inbox, MapPin } from "lucide-react";
import Link from "next/link";

import { industryLabel, sourceLabel, type CampaignSummary } from "../campaign";
import { CampaignStatusBadge } from "./campaign-status-badge";
import { EmptyState } from "./page-header";

export function CampaignList({
  items,
  nextHref,
  filtered,
}: {
  items: CampaignSummary[];
  nextHref: string | null;
  filtered: boolean;
}) {
  if (items.length === 0) {
    return filtered ? (
      <EmptyState icon={<Inbox className="size-5" />} title="No campaigns with this status">
        Choose another filter or view all campaigns.
      </EmptyState>
    ) : (
      <EmptyState icon={<Inbox className="size-5" />} title="No campaigns yet">
        Create a draft campaign to start discovering leads.
      </EmptyState>
    );
  }

  return (
    <div className="grid gap-3">
      <ul className="grid gap-2">
        {items.map((campaign) => (
          <li key={campaign.id}>
            <Link
              href={`/discovery/${campaign.id}`}
              className="group hover:border-brand/40 hover:bg-brand-soft/40 focus-visible:ring-ring/50 flex items-center gap-4 rounded-lg border px-4 py-3 transition-colors outline-none focus-visible:ring-3"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{campaign.name}</span>
                  <CampaignStatusBadge status={campaign.status} />
                </div>
                <p className="text-muted-foreground mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span>{campaign.niche}</span>
                  <span aria-hidden="true">·</span>
                  <span>{industryLabel(campaign.industryKey)}</span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="size-3.5" aria-hidden="true" />
                    {campaign.targetLocations.join(", ")}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{sourceLabel(campaign.discoverySource)}</span>
                </p>
              </div>
              <ChevronRight
                className="text-muted-foreground group-hover:text-foreground size-4 shrink-0"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
      {nextHref && (
        <Link href={nextHref} className="text-brand text-sm font-medium hover:underline">
          Older campaigns →
        </Link>
      )}
    </div>
  );
}
