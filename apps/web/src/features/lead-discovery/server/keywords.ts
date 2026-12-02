import { z } from "zod";

import { createMockAiProvider } from "../../../../../../packages/ai/mock-provider";
import {
  generateStructured,
  type StructuredAiProvider,
} from "../../../../../../packages/ai/structured-output";
import { normalizeDisplayText } from "../../../../../../packages/shared/phase2/contracts";
import { keywordOutput } from "../../../../../../packages/shared/phase2/schemas";

import type { CampaignSummary } from "../campaign";

export type KeywordSuggestion = z.infer<typeof keywordOutput>;

export const keywordPromptVersion = "discovery-keywords-v1";
const timeoutMs = 10_000;

/** Only the deterministic mock is approved until the AI provider ADR is accepted. */
export function getKeywordProvider(): StructuredAiProvider {
  return createMockAiProvider();
}

/** Deterministic keywords used whenever the provider fails or returns invalid output. */
export function fallbackKeywords(campaign: Pick<CampaignSummary, "niche" | "targetLocations">) {
  const niche = normalizeDisplayText(campaign.niche);
  const candidates = [
    niche,
    ...campaign.targetLocations.map((location) => `${niche} ${normalizeDisplayText(location)}`),
  ].map((keyword) => keyword.slice(0, 120).trim());
  const keywords = [...new Set(candidates.map((keyword) => keyword.toLowerCase()))]
    .map((lower) => candidates.find((keyword) => keyword.toLowerCase() === lower)!)
    .slice(0, 10);
  return keywordOutput.parse({
    keywords,
    rationale: "Generated from the campaign niche and target locations without AI.",
    fallback: true,
  });
}

export async function suggestKeywords(
  campaign: Pick<CampaignSummary, "niche" | "targetLocations">,
  requestId: string,
  provider: StructuredAiProvider = getKeywordProvider(),
): Promise<KeywordSuggestion> {
  const result = await generateStructured(
    provider,
    {
      operation: "discovery.keywords",
      promptVersion: keywordPromptVersion,
      requestId,
      input: { niche: campaign.niche, locations: campaign.targetLocations },
      resultSchema: keywordOutput,
    },
    { signal: AbortSignal.timeout(timeoutMs) },
  );
  return result.ok ? result.value : fallbackKeywords(campaign);
}
