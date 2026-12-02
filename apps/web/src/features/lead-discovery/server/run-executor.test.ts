import { describe, expect, it, vi } from "vitest";

import { createMockDiscoveryProvider } from "../../../../../../packages/integrations/phase2/discovery";
import { fixtureCandidates, fixtureIds, fixtureTime } from "@/test/phase2-fixtures";

import type { RunSummary } from "../run";
import { fixtureCatalog, getDiscoveryProvider } from "./fixture-catalog";
import { executeRun, StoreError, type RunConfig, type RunStore } from "./run-executor";

const config: RunConfig = {
  niche: "Books",
  industryKey: "retail",
  targetLocations: ["Example City"],
  maximumLeads: 5,
};

function summary(patch: Partial<RunSummary> = {}): RunSummary {
  return {
    id: fixtureIds.request,
    campaignId: fixtureIds.campaign,
    jobId: null,
    source: "fixture",
    keywords: ["books"],
    status: "queued",
    attempts: 0,
    safeError: null,
    counts: { discovered: 0, admitted: 0, existing: 0, duplicates: 0, suppressed: 0, skipped: 0 },
    createdAt: fixtureTime,
    finishedAt: null,
    ...patch,
  };
}

function fakeStore(run: RunSummary | null, pending: unknown = null) {
  return {
    loadRun: vi.fn<RunStore["loadRun"]>(async () => (run ? { run, config } : null)),
    pendingCandidates: vi.fn<RunStore["pendingCandidates"]>(async () => pending),
    complete: vi.fn<RunStore["complete"]>(async () => {}),
    fail: vi.fn<RunStore["fail"]>(async () => {}),
  } satisfies RunStore;
}

const provider = () => createMockDiscoveryProvider(fixtureCandidates);

describe("in-process discovery run executor", () => {
  it("collapses repeated identities and submits one transactional completion", async () => {
    const store = fakeStore(summary());
    await expect(executeRun(store, fixtureIds.request, provider)).resolves.toEqual({
      ok: true,
      value: undefined,
    });
    expect(store.complete).toHaveBeenCalledWith(fixtureIds.request, [
      {
        source: "fixture",
        externalId: "books-001",
        name: "Example Books",
        observedAt: fixtureTime,
        city: "Example City",
        category: "Retail",
        website: "https://books.example.invalid/",
        occurrences: 2,
        hints: [],
      },
    ]);
    expect(store.fail).not.toHaveBeenCalled();
  });

  it("is a no-op for finished runs and reports unknown runs", async () => {
    const finished = fakeStore(summary({ status: "succeeded" }));
    await expect(executeRun(finished, fixtureIds.request, provider)).resolves.toMatchObject({
      ok: true,
    });
    expect(finished.complete).not.toHaveBeenCalled();
    await expect(executeRun(fakeStore(null), fixtureIds.request, provider)).resolves.toEqual({
      ok: false,
      code: "NOT_FOUND",
    });
  });

  it("records a retryable failure when the provider is unavailable", async () => {
    const store = fakeStore(summary());
    const unavailable = () => createMockDiscoveryProvider(fixtureCandidates, "unavailable");
    await expect(executeRun(store, fixtureIds.request, unavailable)).resolves.toEqual({
      ok: false,
      code: "PROVIDER_UNAVAILABLE",
    });
    expect(store.fail).toHaveBeenCalledWith(fixtureIds.request, "PROVIDER_UNAVAILABLE", true);
    expect(store.complete).not.toHaveBeenCalled();
  });

  it("fails permanently for unsupported sources and malformed pending CSV rows", async () => {
    const unsupported = fakeStore(summary({ source: "scraper" }));
    await executeRun(unsupported, fixtureIds.request, () => null);
    expect(unsupported.fail).toHaveBeenCalledWith(fixtureIds.request, "UNSUPPORTED_SOURCE", false);

    const malformed = fakeStore(summary({ source: "csv" }), [{ source: "csv", externalId: "x" }]);
    await expect(executeRun(malformed, fixtureIds.request, provider)).resolves.toEqual({
      ok: false,
      code: "INVALID_INPUT",
    });
    expect(malformed.fail).toHaveBeenCalledWith(fixtureIds.request, "INVALID_INPUT", false);
  });

  it("admits reviewed CSV rows and flags shared phones without merging them", async () => {
    const rows = ["a", "b"].map((externalId) => ({
      source: "csv",
      externalId,
      name: `Desk ${externalId}`,
      observedAt: fixtureTime,
      phone: "+14155550100",
    }));
    const store = fakeStore(summary({ source: "csv", keywords: [] }), rows);
    await executeRun(store, fixtureIds.request, provider);
    const payload = store.complete.mock.calls[0]?.[1];
    expect(payload).toHaveLength(2);
    expect(payload?.map((item) => item.hints)).toEqual([["shared_phone"], ["shared_phone"]]);
  });

  it("leaves the run queued when the admission transaction fails", async () => {
    const store = fakeStore(summary());
    store.complete.mockRejectedValue(new StoreError("STALE_VERSION"));
    await expect(executeRun(store, fixtureIds.request, provider)).resolves.toEqual({
      ok: false,
      code: "STALE_VERSION",
    });
    expect(store.fail).not.toHaveBeenCalled();
  });
});

describe("synthetic fixture catalog", () => {
  it("is valid, fictional and only backs the fixture source", async () => {
    const adapter = getDiscoveryProvider("fixture");
    expect(adapter).not.toBeNull();
    expect(getDiscoveryProvider("csv")).toBeNull();
    const found = await adapter!.discover({
      industryKey: "health",
      targetLocations: ["jaipur"],
      maximumLeads: 10,
      keywords: ["dental"],
    });
    expect(found.map((candidate) => candidate.externalId)).toEqual([
      "dent-001",
      "dent-002",
      "dent-001",
    ]);
    for (const candidate of fixtureCatalog) {
      if (candidate.website) expect(candidate.website).toMatch(/\.example\.invalid\//);
    }
  });
});
