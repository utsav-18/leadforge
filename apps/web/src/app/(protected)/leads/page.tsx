import Link from "next/link";
import { Search } from "lucide-react";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { leadStages } from "../../../../../../packages/shared/phase2/contracts";
import {
  field,
  inlineLink,
  label,
  LoadingWorkspace,
  panel,
  WorkspaceHeading,
} from "@/features/lead-intelligence/components/workspace";
import { leadListQuery } from "@/features/lead-intelligence/query";
import { requireIntelligenceMember } from "@/features/lead-intelligence/server/access";
import { listLeads } from "@/features/lead-intelligence/server/reads";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function LeadListPage(props: Props) {
  return (
    <main className="grid gap-6">
      <WorkspaceHeading title="Lead Intelligence" index>
        Search discovered businesses and review their leads.
      </WorkspaceHeading>
      <Suspense fallback={<LoadingWorkspace label="Loading leads" />}>
        <LeadList {...props} />
      </Suspense>
    </main>
  );
}

async function LeadList({ searchParams }: Props) {
  const { client, actorId } = await requireIntelligenceMember();
  const params = await searchParams;
  const query = leadListQuery.safeParse(
    Object.fromEntries(Object.entries(params).filter(([, value]) => value !== "")),
  );
  if (!query.success || (query.data.assignedTo && query.data.assignedTo !== actorId)) {
    return (
      <p className={panel} role="alert">
        These filters are invalid.{" "}
        <Link className={inlineLink} href="/leads">
          Clear filters
        </Link>
      </p>
    );
  }
  const result = await listLeads(client, query.data);
  const next = new URLSearchParams();
  for (const [key, value] of Object.entries(query.data))
    if (value !== undefined && key !== "cursor") next.set(key, String(value));
  if (result.ok && result.nextCursor) next.set("cursor", result.nextCursor);

  return (
    <>
      <form
        action="/leads"
        method="get"
        role="search"
        className={`${panel} grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]`}
      >
        <label className="grid gap-1.5 text-sm font-medium">
          Business name
          <input name="q" maxLength={120} defaultValue={query.data.q} className={field} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Stage
          <select
            name="stage"
            defaultValue={query.data.stage ?? ""}
            className={`${field} capitalize`}
          >
            <option value="">All stages</option>
            {leadStages.map((stage) => (
              <option key={stage} value={stage}>
                {label(stage)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Assignment
          <select name="assignedTo" defaultValue={query.data.assignedTo ?? ""} className={field}>
            <option value="">Everyone</option>
            <option value={actorId}>Assigned to me</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Order
          <select name="sort" defaultValue={query.data.sort ?? "newest"} className={field}>
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="score">Highest score</option>
          </select>
        </label>
        <Button type="submit" className="bg-brand text-brand-foreground hover:bg-brand/90 min-h-10">
          <Search aria-hidden="true" /> Apply
        </Button>
      </form>
      {!result.ok ? (
        <p role="alert" className={panel}>
          {result.code === "INVALID_INPUT"
            ? "This page link does not match the current filters."
            : "Leads could not be loaded. Try again shortly."}{" "}
          <Link href="/leads" className={inlineLink}>
            Return to the first page
          </Link>
        </p>
      ) : result.items.length === 0 ? (
        <section className={panel}>
          <h2 className="font-semibold">No leads found</h2>
          <p className="text-muted-foreground mt-2 text-sm">
            {query.data.q || query.data.stage || query.data.assignedTo
              ? "Try clearing your filters."
              : "Leads admitted by Discovery appear here."}
          </p>
        </section>
      ) : (
        <section className={panel} aria-labelledby="lead-results">
          <h2 id="lead-results" className="font-semibold">
            Lead pipeline
          </h2>
          <ul className="mt-3 divide-y">
            {result.items.map(({ summary, city, category }) => (
              <li
                key={summary.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_9rem_8rem]"
              >
                <div className="min-w-0">
                  <Link href={`/leads/${summary.id}`} className={`${inlineLink} break-words`}>
                    {summary.businessName}
                  </Link>
                  {(city || category) && (
                    <p className="text-muted-foreground mt-1 text-sm">
                      {[category, city].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </div>
                <p className="text-sm capitalize">{label(summary.stage)}</p>
                <p className="text-muted-foreground text-sm tabular-nums">
                  {summary.score === null ? "Unscored" : `Score ${summary.score} / 100`}
                </p>
              </li>
            ))}
          </ul>
          {result.nextCursor && (
            <Link href={`/leads?${next}`} className={inlineLink}>
              Next page
            </Link>
          )}
        </section>
      )}
    </>
  );
}
