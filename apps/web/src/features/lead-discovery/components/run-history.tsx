import { ChevronRight, History } from "lucide-react";
import Link from "next/link";

import type { RunStatus, RunSummary } from "../run";
import { EmptyState } from "./page-header";
import { ResumeRunButton } from "./resume-run-button";

const statusTones: Record<RunStatus, string> = {
  queued:
    "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950 dark:text-amber-200 dark:ring-amber-900",
  succeeded:
    "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950 dark:text-emerald-200 dark:ring-emerald-900",
  failed: "bg-red-50 text-red-800 ring-red-200 dark:bg-red-950 dark:text-red-200 dark:ring-red-900",
};

export function RunStatusBadge({ status }: { status: RunStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ring-inset ${statusTones[status]}`}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-current opacity-70" />
      {status}
    </span>
  );
}

export function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "UTC",
  }).format(new Date(value));
}

function Count({
  value,
  label,
  strong = false,
}: {
  value: number;
  label: string;
  strong?: boolean;
}) {
  return (
    <span className={strong ? "text-foreground font-medium" : undefined}>
      <span className="tabular-nums">{value}</span> {label}
    </span>
  );
}

export function RunHistory({ runs, nextHref }: { runs: RunSummary[]; nextHref: string | null }) {
  if (runs.length === 0) {
    return (
      <EmptyState icon={<History className="size-5" />} title="No runs yet">
        Runs and their results appear here once you start discovery.
      </EmptyState>
    );
  }

  return (
    <div className="grid gap-3">
      <ul className="grid gap-2">
        {runs.map((run) => (
          <li
            key={run.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3"
          >
            <div className="grid min-w-0 gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href={`/discovery/runs/${run.id}`}
                  className="inline-flex items-center gap-1 font-medium hover:underline"
                >
                  {formatTime(run.createdAt)} UTC
                  <ChevronRight className="size-3.5" aria-hidden="true" />
                </Link>
                <RunStatusBadge status={run.status} />
                {run.safeError && (
                  <span className="text-muted-foreground font-mono text-xs">{run.safeError}</span>
                )}
              </div>
              <p className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-sm">
                <Count value={run.counts.discovered} label="discovered" />
                <Count value={run.counts.admitted} label="admitted" strong />
                <Count value={run.counts.existing} label="already open" />
                <Count value={run.counts.suppressed} label="suppressed" />
                <Count value={run.counts.skipped} label="over limit" />
              </p>
            </div>
            {run.status === "queued" && <ResumeRunButton runId={run.id} />}
          </li>
        ))}
      </ul>
      {nextHref && (
        <Link href={nextHref} className="text-brand text-sm font-medium hover:underline">
          Older runs →
        </Link>
      )}
    </div>
  );
}
