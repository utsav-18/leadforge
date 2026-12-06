import { analyzeObservations } from "./analyze-observations";
import type { ScoringInput } from "./scoring";
import type { WebsiteObservation } from "./website-observation";
import { observePublicWebsite } from "./website-transport";

type Input = Pick<ScoringInput, "leadId" | "analysisId"> & {
  websiteUrl: string | null;
  evidenceId: string;
  requestId: string;
};

function websiteEvidence(
  input: Input,
  website: WebsiteObservation,
  observedAt: string,
): ScoringInput["observations"] {
  if (website.status === "unavailable") return [];
  return [
    {
      id: input.evidenceId,
      leadId: input.leadId,
      analysisId: input.analysisId,
      observedAt,
      sourceKind: "website_observation",
      sourceRef: website.sourceUrl,
      observation: `The public page returned HTTP ${website.httpStatus}.`,
      factor: website.status === "broken" ? "broken_website" : null,
    },
  ];
}

/** Prepare publication data outside the database transaction. The worker owns the lease and write. */
export async function analyzeWebsite(
  input: Input,
  observe = observePublicWebsite,
  now = () => new Date(),
) {
  const website = await observe(input.websiteUrl);
  const observedAt = now().toISOString();
  const observations = websiteEvidence(input, website, observedAt);
  const intelligence = await analyzeObservations(
    { leadId: input.leadId, analysisId: input.analysisId, scoredAt: observedAt, observations },
    input.requestId,
  );
  return { website, observations, intelligence };
}
