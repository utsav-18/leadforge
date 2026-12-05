import { describe, expect, it } from "vitest";
import { fixtureEvidence, fixtureIds, fixtureTime } from "@/test/phase2-fixtures";
import { scoreObservations } from "./scoring";

const context = { leadId: fixtureIds.lead, analysisId: fixtureIds.request, scoredAt: fixtureTime };
const observation = {
  ...fixtureEvidence,
  leadId: context.leadId,
  analysisId: context.analysisId,
  factor: "no_website",
  observation: "A verified source confirms this business has no website.",
};
const second = { ...observation, id: fixtureIds.draft };

describe("Intelligence scoring", () => {
  it("uses one versioned contribution per supported factor regardless of evidence order", () => {
    const review = {
      ...observation,
      id: fixtureIds.actor,
      factor: "review_pain_point",
      observation: "A synthetic review reports difficulty scheduling an appointment.",
    };
    const observations = [review, second, observation];
    const result = scoreObservations({ ...context, observations });
    expect(result).toEqual(
      scoreObservations({ ...context, observations: [...observations].reverse() }),
    );
    expect(result).toMatchObject({
      ok: true,
      revision: {
        score: 90,
        scorerVersion: "intelligence-v1",
        factors: [
          { key: "no_website", points: 65, evidenceIds: [fixtureIds.evidence, fixtureIds.draft] },
          { key: "review_pain_point", points: 25, evidenceIds: [fixtureIds.actor] },
        ],
      },
    });
  });

  it("leaves a lead unscored if evidence is absent or classified as unavailable", () => {
    expect(scoreObservations({ ...context, observations: [] })).toEqual({
      ok: true,
      revision: null,
    });
    expect(
      scoreObservations({ ...context, observations: [{ ...observation, factor: null }] }),
    ).toEqual({ ok: true, revision: null });
  });

  it("rejects mismatched scope, duplicates, contradictory claims and future observations", () => {
    for (const observations of [
      [{ ...observation, leadId: fixtureIds.business }],
      [{ ...observation, analysisId: fixtureIds.business }],
      [{ ...observation, observedAt: "2026-12-01T00:00:00Z" }],
      [{ ...observation, factor: "invented" }],
      [observation, observation],
      [observation, { ...second, factor: "broken_website" }],
    ]) {
      expect(scoreObservations({ ...context, observations })).toEqual({
        ok: false,
        code: "INVALID_INPUT",
      });
    }
  });
});
