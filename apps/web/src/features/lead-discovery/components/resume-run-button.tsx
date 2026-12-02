"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { resumeRunRequest } from "../client/api";

export function ResumeRunButton({ runId }: { runId: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function resume() {
    setError("");
    setPending(true);
    const result = await resumeRunRequest(runId);
    setPending(false);
    if (!result.ok) setError(result.message);
    router.refresh();
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button type="button" size="sm" variant="outline" disabled={pending} onClick={resume}>
        {pending ? "Resuming…" : "Resume"}
      </Button>
      {error && (
        <span role="alert" className="text-destructive text-xs">
          {error}
        </span>
      )}
    </span>
  );
}
