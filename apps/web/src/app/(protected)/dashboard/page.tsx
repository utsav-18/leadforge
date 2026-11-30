import { Suspense } from "react";

import { requireMember } from "@/features/auth/server/membership";

const plannedModules = [
  "Lead Discovery",
  "Leads",
  "Campaigns",
  "Outreach",
  "Demo Websites",
  "Settings",
];

type DashboardProps = {
  searchParams: Promise<{ logout?: string }>;
};

export default function DashboardPage({ searchParams }: DashboardProps) {
  return (
    <Suspense fallback={<p role="status">Loading dashboard…</p>}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

async function DashboardContent({ searchParams }: DashboardProps) {
  const member = await requireMember();
  const params = await searchParams;

  return (
    <main className="border-border bg-card rounded-xl border p-8 shadow-sm">
      <h1 className="text-4xl font-semibold tracking-tight">LeadForge</h1>
      <p className="mt-4 font-medium">Signed in as {member.displayName}</p>
      {member.email && (
        <p className="text-muted-foreground mt-1 text-sm break-all">{member.email}</p>
      )}
      {params.logout === "failed" && (
        <p role="alert" className="text-destructive mt-4">
          Sign-out failed. Please try again.
        </p>
      )}
      <section className="border-border mt-8 border-t pt-6">
        <h2 className="font-medium">Planned modules</h2>
        <ul className="text-muted-foreground mt-3 grid list-inside list-disc gap-2 text-sm sm:grid-cols-2">
          {plannedModules.map((module) => (
            <li key={module}>{module}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
