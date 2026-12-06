import { ArrowRight, Brain, Building2, Layers, Radar, Send, Sparkles } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { getActiveMemberContext, requireMember } from "@/features/auth/server/membership";

type DashboardProps = {
  searchParams: Promise<{ logout?: string }>;
};

const modules = [
  {
    title: "Lead Discovery",
    owner: "Manish",
    text: "Campaigns, keyword runs and reviewed CSV imports that admit deduplicated leads.",
    icon: Radar,
    href: "/discovery",
    status: "Live",
  },
  {
    title: "Lead Intelligence",
    owner: "Muskan",
    text: "Lead review, CRM updates, and evidence-backed scores from fixture analyses.",
    icon: Brain,
    href: "/leads",
    status: "Preview",
  },
  {
    title: "AI Outreach",
    owner: "Utsav",
    text: "Grounded drafts, human approval, suppression checks and follow-up reminders.",
    icon: Send,
    href: null,
    status: "In development",
  },
] as const;

export default function DashboardPage({ searchParams }: DashboardProps) {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

function DashboardSkeleton() {
  return (
    <div role="status" aria-label="Loading dashboard" className="grid gap-6">
      <div className="bg-muted h-24 animate-pulse rounded-xl" />
      <div className="grid gap-4 sm:grid-cols-4">
        {[0, 1, 2, 3].map((key) => (
          <div key={key} className="bg-muted h-24 animate-pulse rounded-xl" />
        ))}
      </div>
    </div>
  );
}

async function DashboardContent({ searchParams }: DashboardProps) {
  const member = await requireMember();
  const params = await searchParams;
  const firstName = member.displayName.split(/\s+/)[0] ?? member.displayName;

  return (
    <main className="grid gap-8">
      <section className="bg-ink relative overflow-hidden rounded-2xl p-8 text-white">
        <div
          aria-hidden="true"
          className="bg-brand/30 pointer-events-none absolute -top-24 -right-16 size-72 rounded-full blur-3xl"
        />
        <div className="relative">
          <p className="text-brand text-sm font-semibold">LeadForge</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight">Welcome back, {firstName}</h1>
          <p className="mt-2 text-sm text-white/70">Signed in as {member.displayName}</p>
          {member.email && <p className="mt-0.5 text-sm break-all text-white/55">{member.email}</p>}
          <Link
            href="/discovery"
            className="bg-brand text-brand-foreground hover:bg-brand/90 mt-6 inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors"
          >
            Open Lead Discovery
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {params.logout === "failed" && (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border px-4 py-3 text-sm"
        >
          Sign-out failed. Please try again.
        </p>
      )}

      <Suspense
        fallback={
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((key) => (
              <div key={key} className="bg-muted h-24 animate-pulse rounded-xl" />
            ))}
          </div>
        }
      >
        <Stats />
      </Suspense>

      <section aria-labelledby="modules">
        <h2 id="modules" className="mb-4 font-semibold">
          Modules
        </h2>
        <ul className="grid gap-4 md:grid-cols-3">
          {modules.map(({ title, owner, text, icon: Icon, href, status }) => (
            <li key={title} className="bg-card flex flex-col rounded-xl border p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="bg-brand-soft text-brand inline-flex size-10 items-center justify-center rounded-xl">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${href ? "bg-emerald-100 text-emerald-900" : "bg-muted text-muted-foreground"}`}
                >
                  {status}
                </span>
              </div>
              <h3 className="mt-4 font-semibold">{title}</h3>
              <p className="text-muted-foreground mt-1 flex-1 text-sm">{text}</p>
              <div className="mt-4 flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Owner · {owner}</span>
                {href && (
                  <Link
                    href={href}
                    className="text-brand inline-flex items-center gap-1 font-medium hover:underline"
                  >
                    Open <ArrowRight className="size-3.5" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

async function Stats() {
  const member = await getActiveMemberContext();
  if (!member.ok) return null;
  const client = member.client;
  const head = { count: "exact", head: true } as const;
  const [campaigns, active, leads, runs] = await Promise.all([
    client.from("campaigns").select("id", head),
    client.from("campaigns").select("id", head).eq("status", "active"),
    client.from("leads").select("id", head).not("stage", "in", "(won,lost,archived)"),
    client.from("discovery_runs").select("id", head),
  ]);

  const stats = [
    { label: "Campaigns", value: campaigns.count, icon: Layers },
    { label: "Active campaigns", value: active.count, icon: Sparkles },
    { label: "Open leads", value: leads.count, icon: Building2 },
    { label: "Discovery runs", value: runs.count, icon: Radar },
  ];

  return (
    <section aria-label="Workspace totals">
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon }) => (
          <div key={label} className="bg-card rounded-xl border p-5 shadow-sm">
            <dt className="text-muted-foreground flex items-center gap-2 text-sm">
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </dt>
            <dd className="mt-2 text-3xl font-semibold tabular-nums">{value ?? "—"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
