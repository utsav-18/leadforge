import Link from "next/link";
import { Suspense } from "react";

import { Button } from "@/components/ui/button";
import { logout } from "@/features/auth/server/actions";
import { requireMember } from "@/features/auth/server/membership";

export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-6">
          Checking access…
        </p>
      }
    >
      <MemberLayout>{children}</MemberLayout>
    </Suspense>
  );
}

async function MemberLayout({ children }: { children: React.ReactNode }) {
  await requireMember();

  return (
    <div className="mx-auto w-full max-w-4xl px-6 py-8">
      <header className="border-border mb-8 flex flex-wrap items-center justify-between gap-4 border-b pb-4">
        <nav aria-label="Main navigation">
          <Link href="/dashboard" className="font-medium underline-offset-4 hover:underline">
            Dashboard
          </Link>
        </nav>
        <form action={logout}>
          <Button type="submit" variant="outline">
            Sign out
          </Button>
        </form>
      </header>
      {children}
    </div>
  );
}
