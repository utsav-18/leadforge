import { describe, expect, it, vi } from "vitest";
import { fixtureEvidence, fixtureIds, fixtureTime } from "@/test/phase2-fixtures";
import { createMockAiProvider } from "../../../../../../packages/ai/mock-provider";
import { analyzeObservations } from "./analyze-observations";
import type { ScoringInput } from "./scoring";

const input: ScoringInput = {
  leadId: fixtureIds.lead,
  analysisId: fixtureIds.request,
  scoredAt: fixtureTime,
  observations: [
    {
      ...fixtureEvidence,
      leadId: fixtureIds.lead,
      analysisId: fixtureIds.request,
      factor: "broken_website",
      observation: "A synthetic observation confirms the business home page is broken.",
    },
  ],
};

describe("analyzeObservations", () => {
  it("generates a repeatable score and evidence-linked review using the mock", async () => {
    const result = await analyzeObservations(input, fixtureIds.request);
    expect(result).toEqual(await analyzeObservations(input, fixtureIds.request));
    expect(result).toMatchObject({
      ok: true,
      revision: { score: 55 },
      opportunity: { ok: true, model: "mock-v1", value: { evidenceIds: [fixtureIds.evidence] } },
      recommendations: [
        { service: "Diagnose and repair the existing website", evidenceIds: [fixtureIds.evidence] },
      ],
    });
  });

  it("leaves unavailable observations unscored and makes no recommendation", async () => {
    const observations = input.observations.map((item) => ({ ...item, factor: null }));
    expect(await analyzeObservations({ ...input, observations }, fixtureIds.request)).toMatchObject(
      {
        ok: true,
        revision: null,
        opportunity: { ok: true, value: { evidenceIds: [] } },
        recommendations: [],
      },
    );
  });

  it("rejects malformed output and references unrelated to this analysis", async () => {
    const malformed = createMockAiProvider("invalid");
    const unsupported = {
      async generate() {
        return {
          output: { summary: "Unsupported opportunity", evidenceIds: [fixtureIds.business] },
          model: "mock-test",
          usage: { inputTokens: 0, outputTokens: 0 },
        };
      },
    };
    for (const provider of [malformed, unsupported]) {
      expect(await analyzeObservations(input, fixtureIds.request, { provider })).toMatchObject({
        ok: true,
        revision: { score: 55 },
        opportunity: { ok: false, code: "INVALID_OUTPUT" },
      });
    }
  });

  it.each([{ evidenceIds: [] }, { evidenceIds: [fixtureIds.evidence, fixtureIds.evidence] }])(
    "rejects incomplete or duplicate citations (%j)",
    async ({ evidenceIds }) => {
      const result = await analyzeObservations(input, fixtureIds.request, {
        provider: {
          async generate() {
            return {
              output: { summary: "Fixture review", evidenceIds },
              model: "mock-test",
              usage: { inputTokens: 0, outputTokens: 0 },
            };
          },
        },
      });
      expect(result).toMatchObject({ opportunity: { ok: false, code: "INVALID_OUTPUT" } });
    },
  );

  it("passes only evidence IDs and timestamps to the provider and contains provider failures", async () => {
    const generate = vi.fn(createMockAiProvider("unavailable").generate);
    const result = await analyzeObservations(input, fixtureIds.request, { provider: { generate } });
    expect(generate.mock.calls[0]?.[0].input).toEqual({
      evidence: [{ id: fixtureIds.evidence, observedAt: fixtureTime }],
    });
    expect(result).toMatchObject({
      revision: { score: 55 },
      opportunity: { ok: false, code: "PROVIDER_ERROR" },
    });
  });
});
