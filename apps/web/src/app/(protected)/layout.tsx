import Link from "next/link";
import { Suspense } from "react";

import { NavLinks } from "@/components/app-shell/nav-links";
import { UserMenu } from "@/components/app-shell/user-menu";
import { Logo } from "@/components/brand/logo";
import { requireMember } from "@/features/auth/server/membership";

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <p role="status" className="text-muted-foreground flex items-center gap-3 text-sm">
            <span className="border-brand size-4 animate-spin rounded-full border-2 border-t-transparent" />
            Checking access…
          </p>
        </div>
      }
    >
      <MemberLayout>{children}</MemberLayout>
    </Suspense>
  );
}

async function MemberLayout({ children }: { children: React.ReactNode }) {
  const member = await requireMember();

  return (
    <div className="bg-muted/40 flex min-h-screen flex-col">
      <a
        href="#content"
        className="bg-background sr-only z-50 rounded-md px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <header className="bg-background/85 sticky top-0 z-40 border-b backdrop-blur">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-6 px-4 sm:px-6">
          <Link href="/dashboard" aria-label="LeadForge dashboard" className="shrink-0">
            <Logo />
          </Link>
          <nav aria-label="Main navigation" className="min-w-0 flex-1 overflow-x-auto">
            <NavLinks />
          </nav>
          <UserMenu displayName={member.displayName} />
        </div>
      </header>
      <div id="content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {children}
      </div>
      <footer className="text-muted-foreground mx-auto w-full max-w-6xl px-4 pb-6 text-xs sm:px-6">
        LeadForge · internal team workspace
      </footer>
    </div>
  );
}
