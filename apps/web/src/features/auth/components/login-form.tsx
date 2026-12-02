"use client";

import { CircleAlert, Eye, EyeOff, LoaderCircle, Lock, Mail } from "lucide-react";
import { useActionState, useEffect, useRef, useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";

import { login } from "../server/actions";

const inputClass =
  "border-input bg-background placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:ring-brand/20 h-11 w-full rounded-lg border pr-3 pl-10 text-sm transition-shadow outline-none focus-visible:ring-4 aria-invalid:border-destructive";

export function LoginForm({ destination }: { destination: string }) {
  const [state, action, pending] = useActionState(login, { error: "" });
  const [visible, setVisible] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  // Controlled so the address survives React's form reset after a failed attempt.
  const [email, setEmail] = useState("");
  const failed = Boolean(state.error) && !pending;
  const passwordRef = useRef<HTMLInputElement>(null);

  // After a failed attempt, return focus to the password so the user can retry immediately.
  useEffect(() => {
    if (state.error) passwordRef.current?.focus();
  }, [state]);

  const trackCapsLock = (event: KeyboardEvent<HTMLInputElement>) =>
    setCapsLock(event.getModifierState("CapsLock"));

  return (
    <form action={action} className="grid gap-5">
      <input type="hidden" name="next" value={destination} />

      <div className="grid gap-1.5">
        <label htmlFor="login-email" className="text-sm font-medium">
          Email
        </label>
        <div className="relative">
          <Mail
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoFocus
            required
            maxLength={254}
            placeholder="you@example.com"
            aria-invalid={failed || undefined}
            aria-describedby={failed ? "login-error" : undefined}
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid gap-1.5">
        <label htmlFor="login-password" className="text-sm font-medium">
          Password
        </label>
        <div className="relative">
          <Lock
            aria-hidden="true"
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <input
            ref={passwordRef}
            id="login-password"
            name="password"
            type={visible ? "text" : "password"}
            autoComplete="current-password"
            required
            maxLength={1024}
            onKeyUp={trackCapsLock}
            onKeyDown={trackCapsLock}
            onBlur={() => setCapsLock(false)}
            aria-invalid={failed || undefined}
            aria-describedby={capsLock ? "caps-lock" : failed ? "login-error" : undefined}
            className={`${inputClass} pr-16`}
          />
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-pressed={visible}
            aria-controls="login-password"
            className="text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring/50 absolute top-1/2 right-1.5 inline-flex -translate-y-1/2 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium outline-none focus-visible:ring-3"
          >
            {visible ? (
              <EyeOff className="size-3.5" aria-hidden="true" />
            ) : (
              <Eye className="size-3.5" aria-hidden="true" />
            )}
            {visible ? "Hide" : "Show"}
          </button>
        </div>
        {capsLock && (
          <p id="caps-lock" className="text-xs font-medium text-amber-700 dark:text-amber-400">
            Caps Lock is on.
          </p>
        )}
      </div>

      {failed && (
        <div
          id="login-error"
          className="border-destructive/30 bg-destructive/5 text-destructive flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p role="alert">{state.error}</p>
        </div>
      )}

      <Button
        type="submit"
        disabled={pending}
        className="bg-brand text-brand-foreground hover:bg-brand/90 h-11 rounded-lg text-sm"
      >
        {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
