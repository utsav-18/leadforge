import type { CampaignSummary, CreateCampaignInput, UpdateCampaignInput } from "../campaign";
import type { RunSummary } from "../run";

export type KeywordSuggestion = { keywords: string[]; rationale: string; fallback: boolean };
export type ApiOutcome<T> = { ok: true; data: T } | { ok: false; code: string; message: string };

async function call<T>(path: string, init: RequestInit): Promise<ApiOutcome<T>> {
  try {
    const response = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...init.headers },
    });
    const body = await response.json();
    if (response.ok && body && "data" in body) return { ok: true, data: body.data as T };
    return {
      ok: false,
      code: body?.error?.code ?? "PROVIDER_UNAVAILABLE",
      message: body?.error?.message ?? "The request could not be completed.",
    };
  } catch {
    return { ok: false, code: "PROVIDER_UNAVAILABLE", message: "Network error. Try again." };
  }
}

const campaignPath = (id: string) => `/api/campaigns/${encodeURIComponent(id)}`;

/** Callers keep one key per intended action and reuse it when retrying after a network error. */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function createCampaignRequest(input: CreateCampaignInput, idempotencyKey: string) {
  return call<CampaignSummary>("/api/campaigns", {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}

export function updateCampaignRequest(id: string, input: UpdateCampaignInput) {
  return call<CampaignSummary>(campaignPath(id), { method: "PATCH", body: JSON.stringify(input) });
}

export function suggestKeywordsRequest(id: string) {
  return call<KeywordSuggestion>(`${campaignPath(id)}/keywords`, { method: "POST", body: "{}" });
}

export function startRunRequest(
  id: string,
  input: { keywords: string[]; expectedUpdatedAt: string },
  idempotencyKey: string,
) {
  return call<RunSummary>(`${campaignPath(id)}/runs`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}

export function importCsvRequest(
  id: string,
  input: { csv: string; expectedUpdatedAt: string },
  idempotencyKey: string,
) {
  return call<RunSummary>(`${campaignPath(id)}/imports`, {
    method: "POST",
    headers: { "Idempotency-Key": idempotencyKey },
    body: JSON.stringify(input),
  });
}

export function resumeRunRequest(runId: string) {
  return call<RunSummary>(`/api/discovery-runs/${encodeURIComponent(runId)}/resume`, {
    method: "POST",
    body: "{}",
  });
}
