import { createMockAiProvider } from "../../../../../../packages/ai/mock-provider";
import {
  generateStructured,
  type StructuredAiProvider,
} from "../../../../../../packages/ai/structured-output";
import { opportunityOutput } from "../../../../../../packages/shared/phase2/schemas";
import { scoreObservations, type ScoringInput } from "./scoring";

const services = new Map([
  ["no_website", "Design and build a business website"],
  ["broken_website", "Diagnose and repair the existing website"],
  ["review_pain_point", "Review the customer feedback and scope a digital improvement"],
]);

/** Prepare a review from classified observations. The caller owns observation and persistence. */
export async function analyzeObservations(
  input: ScoringInput,
  requestId: string,
  {
    provider = createMockAiProvider(),
    signal,
  }: {
    provider?: StructuredAiProvider;
    signal?: AbortSignal;
  } = {},
) {
  const scoring = scoreObservations(input);
  if (!scoring.ok) return scoring;

  const factors = scoring.revision?.factors ?? [];
  const supportingIds = [...new Set(factors.flatMap((factor) => factor.evidenceIds))].slice(0, 10);
  const observedAtById = new Map(input.observations.map(({ id, observedAt }) => [id, observedAt]));
  const evidence = supportingIds.flatMap((id) => {
    const observedAt = observedAtById.get(id);
    return observedAt ? [{ id, observedAt }] : [];
  });
  const generated = await generateStructured(
    provider,
    {
      operation: "intelligence.opportunity",
      promptVersion: "intelligence-v1",
      requestId,
      input: { evidence },
      resultSchema: opportunityOutput,
    },
    signal ? { signal } : {},
  );
  // A partial or duplicate citation would disagree with the publication transaction.
  const opportunity =
    generated.ok &&
    (generated.value.evidenceIds.length !== supportingIds.length ||
      new Set(generated.value.evidenceIds).size !== supportingIds.length)
      ? ({ ok: false, code: "INVALID_OUTPUT" } as const)
      : generated;

  const recommendations = factors.flatMap(({ key, evidenceIds }) => {
    const service = services.get(key);
    return service ? [{ service, evidenceIds }] : [];
  });
  return { ok: true, revision: scoring.revision, opportunity, recommendations } as const;
}
