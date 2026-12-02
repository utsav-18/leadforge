import { Brain, CircleAlert, Radar, Send, ShieldCheck } from "lucide-react";
import { Suspense } from "react";

import { Logo } from "@/components/brand/logo";
import { LoginForm } from "@/features/auth/components/login-form";
import { loginDestination } from "@/features/auth/validation";
import { getSupabaseConfig } from "@/lib/supabase/config";

type LoginPageProps = {
  searchParams: Promise<{ next?: string | string[]; access?: string }>;
};

const workflow = [
  {
    icon: Radar,
    title: "Discover",
    text: "Find businesses that may need a website or digital help.",
  },
  {
    icon: Brain,
    title: "Analyse",
    text: "Score opportunities with transparent, evidence-backed signals.",
  },
  {
    icon: Send,
    title: "Reach out",
    text: "Prepare personalised outreach that a person always approves.",
  },
];

export default function LoginPage({ searchParams }: LoginPageProps) {
  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <BrandPanel />
      <section className="flex items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          <Suspense
            fallback={
              <p role="status" className="text-muted-foreground text-sm">
                Loading sign-in…
              </p>
            }
          >
            <LoginContent searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </main>
  );
}

function BrandPanel() {
  return (
    <aside className="bg-ink relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col">
      <div
        aria-hidden="true"
        className="bg-brand/35 pointer-events-none absolute -top-32 -right-24 size-[28rem] rounded-full blur-3xl"
      />
      <div
        aria-hidden="true"
        className="bg-brand/15 pointer-events-none absolute -bottom-40 -left-24 size-[24rem] rounded-full blur-3xl"
      />
      <div className="relative">
        <Logo inverted />
      </div>
      <div className="relative mt-auto mb-auto max-w-md pt-16">
        <p className="text-brand text-sm font-semibold tracking-wide uppercase">Team workspace</p>
        <p className="mt-3 text-4xl leading-tight font-semibold tracking-tight">
          Find the right clients. Send outreach worth reading.
        </p>
        <ul className="mt-10 grid gap-6">
          {workflow.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span>
                <span className="block font-medium">{title}</span>
                <span className="block text-sm text-white/65">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <p className="relative flex items-center gap-2 text-xs text-white/55">
        <ShieldCheck className="size-4" aria-hidden="true" />
        Private internal tool · access by invitation only
      </p>
    </aside>
  );
}

async function LoginContent({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const configured = getSupabaseConfig();

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">Sign in to LeadForge</h1>
      {configured ? (
        <>
          <p className="text-muted-foreground mt-2 text-sm">
            Welcome back. Use the account your team maintainer created for you.
          </p>
          {params.access === "denied" && (
            <div className="mt-6 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2.5 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p role="alert">Access denied. Contact the team administrator.</p>
            </div>
          )}
          <div className="mt-8">
            <LoginForm
              destination={loginDestination(typeof params.next === "string" ? params.next : null)}
            />
          </div>
          <p className="text-muted-foreground mt-8 border-t pt-6 text-xs leading-relaxed">
            New to the team? LeadForge has no public sign-up. Ask the maintainer to create and
            activate your account, then sign in here. Forgotten passwords are reset by the
            maintainer.
          </p>
        </>
      ) : (
        <div className="bg-muted mt-6 rounded-lg px-4 py-3">
          <p role="status" className="text-muted-foreground text-sm">
            Sign-in is unavailable. Contact the team administrator.
          </p>
        </div>
      )}
    </>
  );
}
