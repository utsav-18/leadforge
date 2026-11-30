"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import { login } from "../server/actions";

export function LoginForm({ destination }: { destination: string }) {
  const [state, action, pending] = useActionState(login, { error: "" });

  return (
    <form action={action} className="mt-6 grid gap-4">
      <input type="hidden" name="next" value={destination} />
      <label className="grid gap-1 text-sm font-medium">
        Email
        <input
          name="email"
          type="email"
          autoComplete="username"
          required
          maxLength={254}
          className="border-input focus-visible:ring-ring rounded-md border px-3 py-2 focus-visible:ring-2"
        />
      </label>
      <label className="grid gap-1 text-sm font-medium">
        Password
        <input
          name="password"
          type="password"
          autoComplete="current-password"
          required
          maxLength={1024}
          className="border-input focus-visible:ring-ring rounded-md border px-3 py-2 focus-visible:ring-2"
        />
      </label>
      {state.error && (
        <p role="alert" className="text-destructive text-sm">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
