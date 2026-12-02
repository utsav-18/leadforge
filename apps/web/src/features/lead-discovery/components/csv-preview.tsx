"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import type { CampaignSummary } from "../campaign";
import { importCsvRequest, newIdempotencyKey } from "../client/api";
import { csvLimits, parseCandidateCsv, type CsvIssue } from "../csv-import";
import { groupCandidates, type IdentityGroup, type ReviewHint } from "../identity";
import type { RunSummary } from "../run";
import { primaryButtonClass } from "./styles";

const hintLabels: Record<ReviewHint, string> = {
  shared_phone: "Shares a phone with another business",
  similar_name: "Similar name and city to another business",
};

type Props = {
  campaign: Pick<CampaignSummary, "id" | "status" | "updatedAt" | "discoverySource">;
};

export function CsvPreview({ campaign }: Props) {
  const router = useRouter();
  const [text, setText] = useState<string | null>(null);
  const [groups, setGroups] = useState<IdentityGroup[] | null>(null);
  const [issues, setIssues] = useState<CsvIssue[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [lastRun, setLastRun] = useState<RunSummary | null>(null);
  const attempt = useRef<{ payload: string; key: string } | null>(null);
  const canImport = campaign.discoverySource === "csv" && campaign.status === "active";

  async function load(file: File | undefined) {
    setGroups(null);
    setIssues([]);
    setText(null);
    setError("");
    setLastRun(null);
    if (!file) return;
    if (file.size > csvLimits.maxBytes) {
      setIssues([{ row: 0, message: "The file is larger than 256 KB." }]);
      return;
    }
    const content = await file.text();
    const result = parseCandidateCsv(content, new Date().toISOString());
    setIssues(result.issues);
    setGroups(groupCandidates(result.candidates));
    setText(content);
  }

  async function submit() {
    if (!text) return;
    setError("");
    const input = { csv: text, expectedUpdatedAt: campaign.updatedAt };
    const payload = JSON.stringify(input);
    if (attempt.current?.payload !== payload) {
      attempt.current = { payload, key: newIdempotencyKey() };
    }
    setPending(true);
    const result = await importCsvRequest(campaign.id, input, attempt.current.key);
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      if (result.code === "STALE_VERSION") router.refresh();
      return;
    }
    attempt.current = null;
    setLastRun(result.data);
    router.refresh();
  }

  return (
    <div className="grid gap-4">
      <label className="grid gap-1 text-sm font-medium">
        CSV file
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => load(event.target.files?.[0])}
          className="text-sm"
          aria-describedby="csv-hint"
        />
        <span id="csv-hint" className="text-muted-foreground text-xs font-normal">
          Columns: external_id, name, and optionally city, category, industry_key, website, phone
          (E.164). Up to {csvLimits.maxRows} rows.
        </span>
      </label>

      {issues.length > 0 && (
        <div role="alert" className="text-destructive grid gap-1 text-sm">
          <p className="font-medium">
            {issues.length} problem(s) found. Fix the file to import it:
          </p>
          <ul className="list-inside list-disc">
            {issues.slice(0, 20).map((issue, index) => (
              <li key={index}>
                {issue.row > 0 ? `Row ${issue.row}: ` : ""}
                {issue.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {groups && groups.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="text-muted-foreground mb-2 text-left text-xs">
              {groups.length} distinct businesses. Review hints never merge records.
            </caption>
            <thead className="border-border border-b">
              <tr>
                <th className="py-2 pr-4 font-medium">Business</th>
                <th className="py-2 pr-4 font-medium">City</th>
                <th className="py-2 pr-4 font-medium">Seen</th>
                <th className="py-2 font-medium">Review</th>
              </tr>
            </thead>
            <tbody className="divide-border divide-y">
              {groups.map((group) => (
                <tr key={group.key}>
                  <td className="py-2 pr-4">{group.candidate.name}</td>
                  <td className="py-2 pr-4">{group.candidate.city ?? "—"}</td>
                  <td className="py-2 pr-4">{group.occurrences}×</td>
                  <td className="py-2">
                    {group.hints.length
                      ? group.hints.map((hint) => hintLabels[hint]).join("; ")
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {groups && groups.length > 0 && issues.length === 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            disabled={!canImport || pending}
            onClick={submit}
            className={primaryButtonClass}
          >
            {pending ? "Importing…" : `Import ${groups.length} businesses`}
          </Button>
          {!canImport && (
            <span className="text-muted-foreground text-xs">
              {campaign.discoverySource === "csv"
                ? "Activate the campaign to import."
                : "Imports require a campaign whose source is Reviewed CSV import."}
            </span>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      {lastRun && (
        <p role="status" className="text-sm">
          Import {lastRun.status}: {lastRun.counts.admitted} admitted, {lastRun.counts.existing}{" "}
          already open, {lastRun.counts.suppressed} suppressed.{" "}
          <Link href={`/discovery/runs/${lastRun.id}`} className="underline underline-offset-4">
            View run
          </Link>
        </p>
      )}
    </div>
  );
}
