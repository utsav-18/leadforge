import { describe, expect, it } from "vitest";
import { fixtureIds, fixtureTime } from "@/test/phase2-fixtures";
import { analyzeWebsite } from "./analyze-website";

const input = {
  leadId: fixtureIds.lead,
  analysisId: fixtureIds.draft,
  evidenceId: fixtureIds.evidence,
  requestId: fixtureIds.request,
  websiteUrl: "https://www.example.com/",
};
const now = () => new Date(fixtureTime);

describe("website analysis", () => {
  it("links the observed response to the same analysis, score and recommendation", async () => {
    const result = await analyzeWebsite(
      input,
      async () => ({ status: "broken", sourceUrl: input.websiteUrl, httpStatus: 404 }),
      now,
    );
    expect(result).toMatchObject({
      website: { status: "broken" },
      observations: [
        {
          id: input.evidenceId,
          leadId: input.leadId,
          analysisId: input.analysisId,
          sourceRef: input.websiteUrl,
          observedAt: now().toISOString(),
        },
      ],
      intelligence: {
        ok: true,
        revision: { score: 55, factors: [{ evidenceIds: [input.evidenceId] }] },
        opportunity: { ok: true, value: { evidenceIds: [input.evidenceId] } },
        recommendations: [{ evidenceIds: [input.evidenceId] }],
      },
    });
  });

  it("records unavailability without treating a missing URL as evidence of a missing website", async () => {
    const result = await analyzeWebsite(
      { ...input, websiteUrl: null },
      async () => ({ status: "unavailable", reason: "missing_url" }),
      now,
    );
    expect(result).toMatchObject({
      website: { status: "unavailable", reason: "missing_url" },
      observations: [],
      intelligence: { ok: true, revision: null, recommendations: [] },
    });
  });
});
