import { describe, expect, it } from "vitest";

import { createMockAiProvider } from "../../../../../../packages/ai/mock-provider";
import { fixtureIds } from "@/test/phase2-fixtures";

import { fallbackKeywords, suggestKeywords } from "./keywords";

const campaign = { niche: "Dental  clinics", targetLocations: ["Jaipur", "Pune"] };

describe("keyword suggestions", () => {
  it("returns validated provider output when the provider succeeds", async () => {
    await expect(suggestKeywords(campaign, fixtureIds.request)).resolves.toEqual({
      keywords: ["Dental clinics Jaipur", "Dental clinics Pune"],
      rationale: "Synthetic keywords based on the supplied campaign filters.",
      fallback: false,
    });
  });

  it.each(["invalid", "unavailable"] as const)(
    "falls back to deterministic keywords when AI is %s",
    async (scenario) => {
      const result = await suggestKeywords(
        campaign,
        fixtureIds.request,
        createMockAiProvider(scenario),
      );
      expect(result).toEqual(fallbackKeywords(campaign));
      expect(result).toMatchObject({
        keywords: ["Dental clinics", "Dental clinics Jaipur", "Dental clinics Pune"],
        fallback: true,
      });
    },
  );

  it("deduplicates and bounds fallback keywords", () => {
    const locations = Array.from({ length: 10 }, (_, index) => `City ${index}`);
    const result = fallbackKeywords({ niche: "Cafe", targetLocations: ["", ...locations] });
    expect(result.keywords).toHaveLength(10);
    expect(new Set(result.keywords.map((keyword) => keyword.toLowerCase())).size).toBe(10);
  });
});
