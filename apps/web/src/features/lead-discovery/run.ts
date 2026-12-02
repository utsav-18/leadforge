import { z } from "zod";

import type { Database } from "@leadforge/database";

import { runInput, timestamp } from "../../../../../packages/shared/phase2/schemas";

import { csvLimits } from "./csv-import";
import type { IdentityGroup } from "./identity";

type RunRow = Database["public"]["Tables"]["discovery_runs"]["Row"];
type CandidateRow = Database["public"]["Tables"]["discovery_candidates"]["Row"];

export const runStatuses = ["queued", "succeeded", "failed"] as const;
export type RunStatus = (typeof runStatuses)[number];
export const candidateDecisions = [
  "admitted",
  "existing_lead",
  "suppressed",
  "skipped_limit",
] as const;
export type CandidateDecision = (typeof candidateDecisions)[number];

/** Columns members may read; pending CSV rows are only available to the trusted executor. */
export const runColumns =
  "id, campaign_id, job_id, source, keywords, status, attempts, safe_error, discovered, admitted, existing, duplicates, suppressed, skipped, created_at, finished_at";

export const startRunInput = runInput;
export const importRunInput = z.strictObject({
  expectedUpdatedAt: timestamp,
  csv: z.string().min(1).max(csvLimits.maxBytes),
});

export const pageInput = z.strictObject({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().min(1).max(512).optional(),
});

export type RunSummary = {
  id: string;
  campaignId: string;
  jobId: string | null;
  source: string;
  keywords: string[];
  status: RunStatus;
  attempts: number;
  safeError: string | null;
  counts: {
    discovered: number;
    admitted: number;
    existing: number;
    duplicates: number;
    suppressed: number;
    skipped: number;
  };
  createdAt: string;
  finishedAt: string | null;
};

export type CandidateSummary = {
  id: string;
  externalId: string;
  name: string;
  city: string | null;
  category: string | null;
  occurrences: number;
  decision: CandidateDecision;
  reviewHints: string[];
  businessId: string | null;
  leadId: string | null;
};

type RunColumns = Pick<
  RunRow,
  | "id"
  | "campaign_id"
  | "job_id"
  | "source"
  | "keywords"
  | "status"
  | "attempts"
  | "safe_error"
  | "discovered"
  | "admitted"
  | "existing"
  | "duplicates"
  | "suppressed"
  | "skipped"
  | "created_at"
  | "finished_at"
>;

export function toRunSummary(row: RunColumns): RunSummary {
  return {
    id: row.id,
    campaignId: row.campaign_id,
    jobId: row.job_id,
    source: row.source,
    keywords: row.keywords,
    status: z.enum(runStatuses).parse(row.status),
    attempts: row.attempts,
    safeError: row.safe_error,
    counts: {
      discovered: row.discovered,
      admitted: row.admitted,
      existing: row.existing,
      duplicates: row.duplicates,
      suppressed: row.suppressed,
      skipped: row.skipped,
    },
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  };
}

export function toCandidateSummary(row: CandidateRow): CandidateSummary {
  return {
    id: row.id,
    externalId: row.external_id,
    name: row.name,
    city: row.city,
    category: row.category,
    occurrences: row.occurrences,
    decision: z.enum(candidateDecisions).parse(row.decision),
    reviewHints: row.review_hints,
    businessId: row.business_id,
    leadId: row.lead_id,
  };
}

/** Wire shape accepted by `discovery_complete_run`. Hints are advisory and never merge records. */
export function toCompletionPayload(groups: readonly IdentityGroup[]) {
  return groups.map(({ candidate, occurrences, hints }) => ({
    source: candidate.source,
    externalId: candidate.externalId,
    name: candidate.name,
    observedAt: candidate.observedAt,
    ...(candidate.city && { city: candidate.city }),
    ...(candidate.category && { category: candidate.category }),
    ...(candidate.website && { website: candidate.website }),
    ...(candidate.phone && { phone: candidate.phone }),
    occurrences,
    hints,
  }));
}
