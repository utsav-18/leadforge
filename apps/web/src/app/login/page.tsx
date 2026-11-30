import { Suspense } from "react";

import { LoginForm } from "@/features/auth/components/login-form";
import { loginDestination } from "@/features/auth/validation";
import { getSupabaseConfig } from "@/lib/supabase/config";

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[]; access?: string }>;
};

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <Suspense
      fallback={
        <p role="status" className="p-6">
          Loading sign-in…
        </p>
      }
    >
      <LoginContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const configured = getSupabaseConfig();

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md items-center px-6 py-16">
      <section className="border-border bg-card w-full rounded-xl border p-8 shadow-sm">
        <h1 className="text-3xl font-semibold tracking-tight">Sign in to LeadForge</h1>
        {configured ? (
          <>
            <p className="text-muted-foreground mt-2 text-sm">Use your internal team account.</p>
            {params.access === "denied" && (
              <p role="alert" className="text-destructive mt-3 text-sm">
                Access denied. Contact the team administrator.
              </p>
            )}
            <LoginForm
              destination={loginDestination(typeof params.next === "string" ? params.next : null)}
            />
          </>
        ) : (
          <p role="status" className="text-muted-foreground mt-4 text-sm">
            Sign-in is unavailable. Contact the team administrator.
          </p>
        )}
      </section>
    </main>
  );
}
