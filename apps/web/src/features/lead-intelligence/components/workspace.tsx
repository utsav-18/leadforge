import Link from "next/link";
import type { ReactNode } from "react";

export const panel = "min-w-0 rounded-xl border bg-card p-5 shadow-sm sm:p-6";
export const field =
  "min-h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-brand";
export const inlineLink = "font-medium text-brand underline-offset-4 hover:underline";

export function WorkspaceHeading({
  title,
  children,
  index = false,
}: {
  title: string;
  children?: ReactNode;
  index?: boolean;
}) {
  return (
    <header className="grid gap-2">
      <nav aria-label="Breadcrumb" className="text-muted-foreground flex flex-wrap gap-2 text-sm">
        <Link href="/dashboard" className={inlineLink}>
          Dashboard
        </Link>
        {!index && (
          <>
            <span aria-hidden="true">/</span>
            <Link href="/leads" className={inlineLink}>
              Lead Intelligence
            </Link>
          </>
        )}
      </nav>
      <h1 className="text-foreground text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
      {children && <p className="text-muted-foreground text-sm">{children}</p>}
    </header>
  );
}

export function LoadingWorkspace({ label }: { label: string }) {
  return (
    <div role="status" className={panel}>
      <span className="text-muted-foreground text-sm">{label}</span>
      <div
        aria-hidden="true"
        className="bg-muted mt-3 h-20 animate-pulse rounded-lg motion-reduce:animate-none"
      />
    </div>
  );
}

export function label(value: string) {
  return value.replaceAll("_", " ");
}

export function dateLabel(value: string) {
  return new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" }).format(
    new Date(value),
  );
}

export function websiteLink(value: string | null): string | null {
  if (!value) return null;
  const url = URL.parse(value);
  if (!url || !["http:", "https:"].includes(url.protocol) || url.username || url.password)
    return null;
  return url.href;
}
