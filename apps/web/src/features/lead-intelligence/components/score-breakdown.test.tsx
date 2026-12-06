import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { fixtureIds, fixtureTime } from "@/test/phase2-fixtures";
import { ScoreBreakdown } from "./score-breakdown";

describe("opportunity score", () => {
  it("distinguishes an unscored lead from a legacy score of zero", () => {
    const unscored = renderToStaticMarkup(createElement(ScoreBreakdown, { score: null }));
    const legacy = renderToStaticMarkup(createElement(ScoreBreakdown, { score: 0 }));

    expect(unscored).toContain("Unscored");
    expect(legacy).toContain("0 / 100");
    expect(legacy).toContain("no recorded breakdown");
  });

  it("shows revision metadata, factor explanations, and evidence links", () => {
    const html = renderToStaticMarkup(
      createElement(ScoreBreakdown, {
        score: 20,
        revision: {
          leadId: fixtureIds.lead,
          score: 20,
          scorerVersion: "fixture-v1",
          scoredAt: fixtureTime,
          factors: [
            {
              key: "example_factor",
              points: 20,
              rationale: "Supported by a synthetic observation.",
              evidenceIds: [fixtureIds.evidence],
            },
          ],
        },
      }),
    );

    expect(html).toContain("20 / 100");
    expect(html).toContain("fixture-v1");
    expect(html).toContain("+20");
    expect(html).toContain("Supported by a synthetic observation.");
    expect(html).toContain(`href="#evidence-${fixtureIds.evidence}"`);
  });
});
