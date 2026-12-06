"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

export function AnalysisControls({
  leadId,
  updatedAt,
  active,
  hasHistory,
}: {
  leadId: string;
  updatedAt: string;
  active: boolean;
  hasHistory: boolean;
}) {
  const router = useRouter();
  const key = useRef<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [queued, setQueued] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!active && !queued) return;
    const timer = window.setInterval(() => router.refresh(), 3000);
    return () => window.clearInterval(timer);
  }, [active, queued, router]);

  async function submit() {
    if (submitting || active || queued) return;
    key.current ??= crypto.randomUUID();
    setMessage(null);
    setSubmitting(true);
    try {
      const response = await fetch(`/api/leads/${leadId}/analyses`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": key.current },
        body: JSON.stringify({ expectedUpdatedAt: updatedAt }),
      });
      if (!response.ok) {
        const result = await response.json();
        if (response.status < 500) key.current = null;
        setMessage(result.error?.message ?? "Analysis could not be requested.");
        return;
      }
      key.current = null;
      setQueued(true);
      router.refresh();
    } catch {
      setMessage("The request could not be confirmed. Try again to recover it.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mt-3 grid justify-items-start gap-2">
      <Button onClick={() => void submit()} disabled={active || queued || submitting}>
        {submitting ? "Submitting…" : hasHistory ? "Request re-analysis" : "Request analysis"}
      </Button>
      {message && (
        <p role="alert" className="text-destructive text-sm">
          {message}
        </p>
      )}
      {(active || queued) && (
        <p role="status" className="text-muted-foreground text-sm">
          Analysis is in progress.
        </p>
      )}
    </div>
  );
}
