import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-3xl items-center px-6 py-16">
      <section className="border-border bg-card w-full rounded-xl border p-8 shadow-sm">
        <p className="text-muted-foreground text-sm font-medium">Engineering foundation</p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight">LeadForge</h1>
        <p className="text-muted-foreground mt-4 max-w-xl text-lg">
          Internal lead generation and freelance operations platform
        </p>
        <div className="border-border mt-8 border-t pt-6">
          <Link href="/login" className="font-medium underline underline-offset-4">
            Sign in
          </Link>
        </div>
      </section>
    </main>
  );
}
