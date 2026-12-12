"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import type { CampaignSummary } from "../campaign";
import {
  newIdempotencyKey,
  startRunRequest,
  suggestKeywordsRequest,
  type KeywordSuggestion,
} from "../client/api";
import type { RunSummary } from "../run";
import { fieldClass, primaryButtonClass } from "./styles";

const maxKeywords = 10;

type Props = { campaign: Pick<CampaignSummary, "id" | "status" | "updatedAt" | "discoverySource"> };

export function KeywordEditor({ campaign }: Props) {
  const router = useRouter();
  const [keywords, setKeywords] = useState<string[]>([]);
  const [suggestion, setSuggestion] = useState<KeywordSuggestion | null>(null);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState<"suggest" | "run" | null>(null);
  const [error, setError] = useState("");
  const [lastRun, setLastRun] = useState<RunSummary | null>(null);
  const [hasPhone, setHasPhone] = useState(false);
  const [hasWebsite, setHasWebsite] = useState(false);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const active = campaign.status === "active";

  async function suggest() {
    setError("");
    setPending("suggest");
    const result = await suggestKeywordsRequest(campaign.id);
    setPending(null);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setSuggestion(result.data);
    setKeywords(result.data.keywords);
  }

  function add() {
    const keyword = draft.trim().replace(/\s+/g, " ").slice(0, 120);
    const reservedFilters = Number(hasPhone) + Number(hasWebsite);
    if (!keyword || keywords.length >= maxKeywords - reservedFilters) return;
    if (!keywords.some((existing) => existing.toLowerCase() === keyword.toLowerCase())) {
      setKeywords([...keywords, keyword]);
    }
    setDraft("");
  }

  async function run() {
    setError("");
    setLastRun(null);
    const input = {
      keywords: [
        ...keywords,
        ...(hasPhone ? ["has_phone"] : []),
        ...(hasWebsite ? ["has_website"] : []),
      ],
      expectedUpdatedAt: campaign.updatedAt,
    };
    const payload = JSON.stringify(input);
    if (attempt.current?.payload !== payload) {
      attempt.current = { payload, key: newIdempotencyKey() };
    }
    setPending("run");
    const result = await startRunRequest(campaign.id, input, attempt.current.key);
    setPending(null);
    if (!result.ok) {
      setError(
        result.code === "STALE_VERSION"
          ? "The campaign changed. The page has been refreshed; start the run again."
          : result.message,
      );
      if (result.code === "STALE_VERSION") router.refresh();
      return;
    }
    attempt.current = null;
    setLastRun(result.data);
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" disabled={pending !== null} onClick={suggest}>
          {pending === "suggest"
            ? "Suggesting…"
            : suggestion
              ? "Suggest again"
              : "Suggest keywords"}
        </Button>
        {suggestion?.fallback && (
          <span className="text-muted-foreground text-xs">
            AI was unavailable; these are rule-based suggestions.
          </span>
        )}
      </div>
      {suggestion && <p className="text-muted-foreground text-sm">{suggestion.rationale}</p>}

      {keywords.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label="Selected keywords">
          {keywords.map((keyword) => (
            <li
              key={keyword}
              className="border-border flex items-center gap-1 rounded-full border py-1 pr-1 pl-3 text-sm"
            >
              {keyword}
              <button
                type="button"
                aria-label={`Remove ${keyword}`}
                className="hover:bg-muted rounded-full px-2"
                onClick={() => setKeywords(keywords.filter((item) => item !== keyword))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-sm">No keywords selected yet.</p>
      )}

      {campaign.discoverySource === "osm" && (
        <fieldset className="border-border grid gap-2 rounded-lg border p-3 text-sm">
          <legend className="px-1 font-medium">OSM contact filters</legend>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={hasPhone}
              disabled={!hasPhone && keywords.length >= maxKeywords - 1}
              onChange={(event) => setHasPhone(event.target.checked)}
            />
            Only businesses with a listed phone number
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={hasWebsite}
              disabled={!hasWebsite && keywords.length >= maxKeywords - 1}
              onChange={(event) => setHasWebsite(event.target.checked)}
            />
            Only businesses with a listed website
          </label>
          <p className="text-muted-foreground text-xs">
            A missing OSM website tag is unknown; it is never treated as proof that no website
            exists.
          </p>
        </fieldset>
      )}

      <form
        className="flex flex-wrap gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          add();
        }}
      >
        <label className="sr-only" htmlFor="keyword-draft">
          Add a keyword
        </label>
        <input
          id="keyword-draft"
          value={draft}
          maxLength={120}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Add a keyword"
          className={`${fieldClass} min-w-0 flex-1`}
        />
        <Button
          type="submit"
          variant="outline"
          disabled={keywords.length >= maxKeywords - Number(hasPhone) - Number(hasWebsite)}
        >
          Add
        </Button>
      </form>

      <div className="border-border flex flex-wrap items-center gap-3 border-t pt-4">
        <Button
          type="button"
          disabled={!active || keywords.length === 0 || pending !== null}
          onClick={run}
          className={primaryButtonClass}
        >
          {pending === "run" ? "Running discovery…" : "Start discovery run"}
        </Button>
        <span className="text-muted-foreground text-xs">
          {active
            ? `Uses the ${keywords.length} selected keyword(s). Up to ${maxKeywords}.`
            : "Activate the campaign to start runs."}
        </span>
      </div>

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      {lastRun && (
        <p role="status" className="text-sm">
          {lastRun.status === "succeeded"
            ? `Run finished: ${lastRun.counts.admitted} admitted, ${lastRun.counts.existing} already open, ${lastRun.counts.discovered} discovered.`
            : `Run is ${lastRun.status}${lastRun.safeError ? ` (${lastRun.safeError})` : ""}.`}{" "}
          <Link href={`/discovery/runs/${lastRun.id}`} className="underline underline-offset-4">
            View run
          </Link>
        </p>
      )}
    </div>
  );
}
