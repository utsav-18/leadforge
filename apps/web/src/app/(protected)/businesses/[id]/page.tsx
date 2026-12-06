import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import {
  inlineLink,
  label,
  LoadingWorkspace,
  panel,
  websiteLink,
  WorkspaceHeading,
} from "@/features/lead-intelligence/components/workspace";
import { requireIntelligenceMember } from "@/features/lead-intelligence/server/access";
import { getBusiness } from "@/features/lead-intelligence/server/reads";

type Props = { params: Promise<{ id: string }> };

export default function BusinessPage(props: Props) {
  return (
    <main className="grid gap-6">
      <Suspense fallback={<LoadingWorkspace label="Loading business profile" />}>
        <BusinessDetail {...props} />
      </Suspense>
    </main>
  );
}

async function BusinessDetail({ params }: Props) {
  const { client } = await requireIntelligenceMember();
  const result = await getBusiness(client, (await params).id);
  if (!result.ok) {
    if (result.code === "NOT_FOUND") notFound();
    return (
      <p role="alert" className={panel}>
        The business could not be loaded. Try again shortly.
      </p>
    );
  }
  const { business, leads, sources, hasMoreLeads } = result;
  const website = websiteLink(business.website_url);
  return (
    <>
      <WorkspaceHeading title={business.name}>
        {[business.category, business.city, business.state, business.country]
          .filter(Boolean)
          .join(" · ")}
      </WorkspaceHeading>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className={panel} aria-labelledby="business-profile">
          <h2 id="business-profile" className="font-semibold">
            Business profile
          </h2>
          <dl className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Sources</dt>
            <dd className="break-words">{sources.join(", ")}</dd>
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
            <dt className="text-muted-foreground">Imported website status</dt>
            <dd className="capitalize">{label(business.website_status)}</dd>
            {business.rating !== null && (
              <>
                <dt className="text-muted-foreground">Imported rating</dt>
                <dd>
                  {business.rating} / 5
                  {business.review_count !== null && ` (${business.review_count} reviews)`}
                </dd>
              </>
            )}
          </dl>
        </section>
        <section className={panel} aria-labelledby="associated-leads">
          <h2 id="associated-leads" className="font-semibold">
            Associated leads
          </h2>
          {!leads.length ? (
            <p className="text-muted-foreground mt-3 text-sm">
              No leads are associated with this business.
            </p>
          ) : (
            <ol className="mt-2 divide-y">
              {leads.map((lead) => (
                <li
                  key={lead.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <Link className={inlineLink} href={`/leads/${lead.id}`}>
                    Lead updated{" "}
                    {new Intl.DateTimeFormat("en", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "UTC",
                    }).format(new Date(lead.updatedAt))}
                  </Link>
                  <span className="text-muted-foreground capitalize">{label(lead.stage)}</span>
                </li>
              ))}
            </ol>
          )}
          {hasMoreLeads && (
            <p className="text-muted-foreground text-xs">Showing the latest 25 leads.</p>
          )}
        </section>
      </div>
    </>
  );
}
