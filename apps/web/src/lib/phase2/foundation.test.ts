import { describe, expect, it } from "vitest";

import { createMockAiProvider } from "../../../../../packages/ai/mock-provider";
import { generateStructured } from "../../../../../packages/ai/structured-output";
import { createFakeDeliveryProvider } from "../../../../../packages/integrations/phase2/delivery";
import { createMockDiscoveryProvider } from "../../../../../packages/integrations/phase2/discovery";
import { canTransitionLead } from "../../../../../packages/shared/phase2/contracts";
import { enqueueInput, jobLeaseMs } from "../../../../../packages/shared/phase2/jobs";
import {
  campaignInput,
  draftInput,
  keywordOutput,
  opportunityOutput,
  suppressionKey,
} from "../../../../../packages/shared/phase2/schemas";
import {
  fixtureCandidates,
  fixtureDelivery,
  fixtureDeliveryAuthorization,
  fixtureEvidence,
  fixtureIds,
  fixtureJob,
  fixtureTime,
} from "@/test/phase2-fixtures";
import { createFakeClock, createLocalJobRunner, runLocalJob } from "@/test/phase2-helpers";

import { apiError, databaseErrorCode } from "./api-errors";
import { readPhase2Activity } from "./events";

const keywordRequest = {
  requestId: fixtureIds.request,
  promptVersion: "v1",
  operation: "discovery.keywords" as const,
  input: { niche: "Books", locations: ["Example City"] },
  resultSchema: keywordOutput,
};

describe("shared Foundation contracts", () => {
  it("normalizes display text and rejects unknown fields, blank locations and excessive limits", () => {
    const base = {
      name: " Example  Campaign ",
      niche: "Books",
      industryKey: "retail",
      discoverySource: "fixture",
      targetLocations: ["Example City"],
      maximumLeads: 5,
    };
    expect(campaignInput.parse(base).name).toBe("Example Campaign");
    expect(campaignInput.safeParse({ ...base, actorId: fixtureIds.actor }).success).toBe(false);
    expect(
      campaignInput.safeParse({ ...base, targetLocations: [" "], maximumLeads: 101 }).success,
    ).toBe(false);
  });

  it("normalizes suppression keys without removing aliases and excludes delivery jobs", () => {
    const draft = draftInput.parse({
      recipient: { channel: "email", address: " Reader+alias@Example.Invalid " },
      evidenceIds: [],
    });
    expect(suppressionKey(draft.recipient)).toBe("reader+alias@example.invalid");
    expect(enqueueInput.safeParse({ ...fixtureJob, kind: "outreach.deliver" }).success).toBe(false);
  });

  it("requires manual confirmation for contacted and denies reopening a terminal opportunity", () => {
    expect(canTransitionLead("new", "qualified")).toBe(true);
    expect(canTransitionLead("new", "won")).toBe(false);
    expect(canTransitionLead("qualified", "contacted")).toBe(false);
    expect(canTransitionLead("qualified", "contacted", true)).toBe(true);
    expect(canTransitionLead("won", "qualified")).toBe(false);
  });

  it("returns typed, non-cacheable public errors without reflecting request input or database details", async () => {
    const result = apiError(databaseErrorCode("40001"), "untrusted input");
    expect(result.status).toBe(409);
    expect(result.headers.get("Cache-Control")).toBe("private, no-store");
    const body = await result.json();
    expect(body.error.code).toBe("STALE_VERSION");
    expect(body.error.requestId).not.toBe("untrusted input");
    expect(databaseErrorCode("__proto__")).toBe("PROVIDER_UNAVAILABLE");
  });

  it("maps only versioned safe activity events and rejects hidden or malformed metadata", () => {
    const row = {
      id: fixtureIds.request,
      event_type: "lead.stage.changed",
      origin: "activity",
      actor_id: fixtureIds.actor,
      lead_id: fixtureIds.lead,
      request_id: fixtureIds.request,
      resource_id: fixtureIds.lead,
      version: 1,
      created_at: fixtureTime,
      metadata: { from: "new", to: "qualified", manualContact: false },
    };
    expect(readPhase2Activity(row)).toMatchObject({
      type: "lead.stage.changed",
      actorId: fixtureIds.actor,
    });
    expect(readPhase2Activity({ ...row, origin: "security_audit" })).toBeNull();
    expect(
      readPhase2Activity({ ...row, metadata: { ...row.metadata, message: "Unexpected field" } }),
    ).toBeNull();
  });
});

describe("offline provider seams", () => {
  it("returns deterministic validated keywords", async () => {
    const provider = createMockAiProvider();
    const expected = await generateStructured(provider, keywordRequest);
    expect(expected).toMatchObject({ ok: true, value: { keywords: ["Books Example City"] } });
    expect(await generateStructured(provider, keywordRequest)).toEqual(expected);
  });

  it.each([
    ["invalid", "INVALID_OUTPUT"],
    ["unavailable", "PROVIDER_ERROR"],
  ] as const)("returns a safe result for %s AI", async (scenario, code) => {
    expect(await generateStructured(createMockAiProvider(scenario), keywordRequest)).toEqual({
      ok: false,
      code,
    });
  });

  it("rejects schema-valid AI output with unsupported evidence", async () => {
    const provider = {
      async generate() {
        return {
          output: { summary: "Unverified claim", evidenceIds: [fixtureIds.business] },
          model: "fixture",
          usage: { inputTokens: 0, outputTokens: 0 },
        };
      },
    };
    const result = await generateStructured(provider, {
      ...keywordRequest,
      operation: "intelligence.opportunity",
      input: { evidence: [fixtureEvidence] },
      resultSchema: opportunityOutput,
    });
    expect(result).toEqual({ ok: false, code: "INVALID_OUTPUT" });
  });

  it("uses synthetic location, industry and keyword criteria and retains duplicate identities for admission tests", async () => {
    const adapter = createMockDiscoveryProvider(fixtureCandidates);
    const request = {
      targetLocations: ["example city"],
      industryKey: "retail",
      maximumLeads: 2,
      keywords: ["books"],
    };
    const result = await adapter.discover(request);
    expect(result.map((candidate) => candidate.externalId)).toEqual(["books-001", "books-001"]);
    expect(result.map((candidate) => candidate.name)).toEqual(["Example Books", "Example Books"]);
    expect(await adapter.discover({ ...request, industryKey: "food" })).toEqual([]);
  });

  it.each([
    [{ active: false }, "APPROVAL_REQUIRED"],
    [{ suppressed: true }, "SUPPRESSED"],
    [{ consentGranted: false }, "CONSENT_REQUIRED"],
  ] as const)("rejects missing authorization before fake delivery", async (patch, safeCode) => {
    const provider = createFakeDeliveryProvider(async () => ({
      ...fixtureDeliveryAuthorization,
      ...patch,
    }));
    await expect(provider.deliver(fixtureDelivery)).resolves.toEqual({
      outcome: "blocked",
      safeCode,
    });
  });

  it("blocks edited content and changed recipients even when the draft id and version match", async () => {
    const provider = createFakeDeliveryProvider(async () => fixtureDeliveryAuthorization);
    await expect(
      provider.deliver({ ...fixtureDelivery, contentFingerprint: "b".repeat(64) }),
    ).resolves.toMatchObject({ outcome: "blocked", safeCode: "APPROVAL_REQUIRED" });
    await expect(
      provider.deliver({
        ...fixtureDelivery,
        destination: { channel: "email", address: "other@example.invalid" },
      }),
    ).resolves.toMatchObject({ outcome: "blocked", safeCode: "APPROVAL_REQUIRED" });
  });

  it("keeps one fake receipt across concurrent retries and rechecks suppression on replay", async () => {
    let suppressed = false;
    const provider = createFakeDeliveryProvider(async () => ({
      ...fixtureDeliveryAuthorization,
      suppressed,
    }));
    const result = await Promise.all([
      provider.deliver(fixtureDelivery),
      provider.deliver(fixtureDelivery),
    ]);
    expect(result).toEqual([
      { outcome: "accepted", providerRef: "fake-1" },
      { outcome: "accepted", providerRef: "fake-1" },
    ]);
    suppressed = true;
    await expect(provider.deliver(fixtureDelivery)).resolves.toEqual({
      outcome: "blocked",
      safeCode: "SUPPRESSED",
    });
  });

  it("keeps an uncertain delivery terminal across repeated fake requests", async () => {
    const provider = createFakeDeliveryProvider(
      async () => fixtureDeliveryAuthorization,
      "uncertain",
    );
    await expect(provider.deliver(fixtureDelivery)).resolves.toEqual({
      outcome: "uncertain",
      safeCode: "OUTCOME_UNKNOWN",
    });
    await expect(provider.deliver(fixtureDelivery)).resolves.toEqual({
      outcome: "uncertain",
      safeCode: "OUTCOME_UNKNOWN",
    });
  });
});

describe("in-process local job runner", () => {
  it("deduplicates inputs and serializes leases before a terminal completion", async () => {
    const runner = createLocalJobRunner(createFakeClock(Date.parse(fixtureTime)));
    const first = runner.enqueue(fixtureJob);
    expect(runner.enqueue(fixtureJob)).toEqual(first);
    expect(() => runner.enqueue({ ...fixtureJob, resourceId: fixtureIds.business })).toThrow(
      "IDEMPOTENCY_CONFLICT",
    );
    const [lease, duplicate] = await Promise.all([
      runner.claim(fixtureJob.kind),
      runner.claim(fixtureJob.kind),
    ]);
    expect(duplicate).toBeNull();
    expect(lease?.jobId).toBe(first.id);
    expect(await runner.complete(lease!, "succeeded")).toBe("succeeded");
    await expect(runner.complete(lease!, "succeeded")).rejects.toThrow("STALE_VERSION");
  });

  it("honors retry delay, stale leases and the attempt cap", async () => {
    const clock = createFakeClock(Date.parse(fixtureTime));
    const runner = createLocalJobRunner(clock);
    runner.enqueue(fixtureJob);
    const first = await runner.claim(fixtureJob.kind);
    clock.advance(jobLeaseMs);
    await expect(runner.complete(first!, "succeeded")).rejects.toThrow("STALE_VERSION");
    const second = await runner.claim(fixtureJob.kind);
    expect(second?.attempt).toBe(2);
    expect(await runner.complete(second!, "retry")).toBe("queued");
    expect(await runner.claim(fixtureJob.kind)).toBeNull();
    clock.advance(10_000);
    const third = await runner.claim(fixtureJob.kind);
    expect(third?.attempt).toBe(3);
    expect(await runner.complete(third!, "retry")).toBe("failed");
    expect(await runner.claim(fixtureJob.kind)).toBeNull();
  });

  it("executes a synthetic handler once and marks an unexpected exception failed", async () => {
    const runner = createLocalJobRunner(createFakeClock(Date.parse(fixtureTime)));
    runner.enqueue(fixtureJob);
    const handler = async () => {
      throw new Error("Fixture failure");
    };
    expect(await runLocalJob(runner, fixtureJob.kind, handler)).toBe("failed");
    expect(await runLocalJob(runner, fixtureJob.kind, handler)).toBeNull();
  });
});
