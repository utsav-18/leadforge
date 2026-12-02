"use client";

import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";

import { createCampaignInput, discoverySources, industries } from "../campaign";
import { createCampaignRequest, newIdempotencyKey } from "../client/api";
import { fieldClass, primaryButtonClass } from "./styles";

export function CampaignForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  // One key per distinct payload, reused when retrying the same submission.
  const attempt = useRef<{ payload: string; key: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError("");
    const input = createCampaignInput.safeParse({
      name: form.get("name"),
      niche: form.get("niche"),
      industryKey: form.get("industryKey"),
      discoverySource: form.get("discoverySource"),
      targetLocations: String(form.get("targetLocations") ?? "")
        .split(/[\n,]/)
        .map((location) => location.trim())
        .filter(Boolean),
      maximumLeads: Number(form.get("maximumLeads")),
    });
    if (!input.success) {
      setError("Check the fields: 1–10 locations, up to 100 leads and names under 120 characters.");
      return;
    }
    const payload = JSON.stringify(input.data);
    if (attempt.current?.payload !== payload) {
      attempt.current = { payload, key: newIdempotencyKey() };
    }
    setPending(true);
    const result = await createCampaignRequest(input.data, attempt.current.key);
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.push(`/discovery/${result.data.id}`);
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <label className="grid gap-1.5 text-sm font-medium">
        Campaign name
        <input
          name="name"
          required
          maxLength={120}
          placeholder="Jaipur dentists"
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Niche
        <input
          name="niche"
          required
          maxLength={120}
          placeholder="Dental clinics"
          className={fieldClass}
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Industry
        <select name="industryKey" required className={fieldClass} defaultValue="">
          <option value="" disabled>
            Select an industry
          </option>
          {industries.map((industry) => (
            <option key={industry.key} value={industry.key}>
              {industry.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Source
        <select name="discoverySource" required className={fieldClass} defaultValue="fixture">
          {discoverySources.map((source) => (
            <option key={source.key} value={source.key}>
              {source.label}
            </option>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Target locations
        <textarea
          name="targetLocations"
          required
          rows={2}
          placeholder="Jaipur, Pune"
          className={fieldClass}
          aria-describedby="locations-hint"
        />
        <span id="locations-hint" className="text-muted-foreground text-xs font-normal">
          Separate up to 10 locations with commas or new lines.
        </span>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Maximum leads per run
        <input
          name="maximumLeads"
          type="number"
          min={1}
          max={100}
          defaultValue={25}
          required
          className={fieldClass}
        />
      </label>
      {error && (
        <p
          role="alert"
          className="border-destructive/30 bg-destructive/5 text-destructive rounded-lg border px-3 py-2.5 text-sm"
        >
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending} className={`${primaryButtonClass} h-10 w-full`}>
        {pending && <LoaderCircle className="animate-spin" aria-hidden="true" />}
        {pending ? "Creating…" : "Create draft campaign"}
      </Button>
    </form>
  );
}
