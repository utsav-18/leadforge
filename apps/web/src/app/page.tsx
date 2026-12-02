import { ArrowRight, ShieldCheck } from "lucide-react";
import Link from "next/link";

import { LogoMark } from "@/components/brand/logo";

export default function Home() {
  return (
    <main className="bg-ink relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-16 text-white">
      <div
        aria-hidden="true"
        className="bg-brand/30 pointer-events-none absolute -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full blur-3xl"
      />
      <section className="relative flex max-w-xl flex-col items-center text-center">
        <LogoMark className="size-14" />
        <h1 className="mt-6 text-5xl font-semibold tracking-tight">LeadForge</h1>
        <p className="mt-4 text-lg text-white/70">
          Internal lead generation and freelance operations platform
        </p>
        <Link
          href="/login"
          className="bg-brand text-brand-foreground hover:bg-brand/90 focus-visible:ring-brand/40 mt-10 inline-flex h-11 items-center gap-2 rounded-lg px-6 text-sm font-medium transition-colors outline-none focus-visible:ring-4"
        >
          Sign in
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        <p className="mt-6 flex items-center gap-2 text-xs text-white/50">
          <ShieldCheck className="size-4" aria-hidden="true" />
          For the LeadForge team only
        </p>
      </section>
    </main>
  );
}
