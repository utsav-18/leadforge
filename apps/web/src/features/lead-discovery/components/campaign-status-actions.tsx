"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import { nextCampaignStatuses, type CampaignStatus, type CampaignSummary } from "../campaign";
import { updateCampaignRequest } from "../client/api";
import { primaryButtonClass } from "./styles";

const actionLabels: Record<CampaignStatus, string> = {
  draft: "Return to draft",
  active: "Activate",
  paused: "Pause",
  completed: "Mark completed",
  archived: "Archive",
};

export function CampaignStatusActions({ campaign }: { campaign: CampaignSummary }) {
  const router = useRouter();
  const [pending, setPending] = useState<CampaignStatus | null>(null);
  const [error, setError] = useState("");
  const next = nextCampaignStatuses(campaign.status);

  if (next.length === 0) {
    return <p className="text-muted-foreground text-sm">This campaign is archived.</p>;
  }

  async function transition(status: CampaignStatus) {
    setError("");
    setPending(status);
    const result = await updateCampaignRequest(campaign.id, {
      status,
      expectedUpdatedAt: campaign.updatedAt,
    });
    setPending(null);
    if (!result.ok) {
      setError(result.message);
      if (result.code === "STALE_VERSION") router.refresh();
      return;
    }
    router.refresh();
  }

  return (
    <div className="grid gap-2">
      <div className="grid gap-2">
        {next.map((status) => (
          <Button
            key={status}
            type="button"
            variant={status === "active" ? "default" : "outline"}
            className={status === "active" ? primaryButtonClass : undefined}
            disabled={pending !== null}
            onClick={() => transition(status)}
          >
            {pending === status
              ? "Saving…"
              : status === "active" && campaign.status === "paused"
                ? "Resume"
                : actionLabels[status]}
          </Button>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
