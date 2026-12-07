import { describe, expect, it, vi } from "vitest";
import type { MemberClient } from "@/features/lead-intelligence/server/reads";
import { readAnalyses } from "@/features/lead-intelligence/server/analyses";
import { generateOutreachDraft } from "./generate";

vi.mock("@/features/lead-intelligence/server/analyses", () => ({ readAnalyses: vi.fn() }));

const client = {} as MemberClient;
const leadId = "1a700000-0000-4000-8000-000000000001";
const evidenceId = "1a700000-0000-4000-8000-000000000002";
const analysisId = "1a700000-0000-4000-8000-000000000003";
const observedAt = "2026-12-07T00:00:00Z";

describe("outreach draft context", () => {
  it("uses verified citations for a channel-specific personalised draft", async () => {
    vi.mocked(readAnalyses).mockResolvedValueOnce({
      ok: true,
      nextCursor: null,
      items: [
        {
          id: analysisId,
          status: "succeeded",
          observationStatus: "unavailable",
          observationReason: "missing_url",
          observedAt,
          createdAt: observedAt,
          opportunitySummary: "A maintainer confirmed the business has no website.",
          recommendations: [],
          evidenceIds: [evidenceId],
          evidence: [
            {
              id: evidenceId,
              analysisId,
              observation: "Verified",
              observedAt,
              type: "no_website",
              source: "maintainer_verified",
            },
          ],
          score: {
            leadId,
            score: 65,
            scoredAt: observedAt,
            scorerVersion: "intelligence-v1",
            factors: [
              { key: "no_website", points: 65, rationale: "Verified", evidenceIds: [evidenceId] },
            ],
          },
        },
      ],
    });
    const result = await generateOutreachDraft(
      client,
      leadId,
      "Example Books",
      65,
      "whatsapp",
      "direct",
    );
    expect(result).toMatchObject({ ok: true, value: { evidenceIds: [evidenceId] } });
    if (!result.ok) throw new Error("Draft was not generated");
    expect(result.value.body).toContain("Example Books");
    expect(result.value.body).toContain("first website");
    expect(result.value.body).not.toContain("\n");
  });

  it("offers a neutral message when verified context is unavailable", async () => {
    vi.mocked(readAnalyses).mockResolvedValueOnce({ ok: true, items: [], nextCursor: null });
    const result = await generateOutreachDraft(
      client,
      leadId,
      "Example Books",
      null,
      "email",
      "warm",
    );
    expect(result).toMatchObject({ ok: true, value: { evidenceIds: [] } });
    if (!result.ok) throw new Error("Draft was not generated");
    expect(result.value.body).toContain("a small web or digital project");
    expect(result.value.body).not.toContain("first website");
  });
});
