import { z } from "zod";
import type { ScoreRevision } from "../../../../../../packages/shared/phase2/contracts";
import {
  evidence,
  id,
  scoreRevision,
  timestamp,
} from "../../../../../../packages/shared/phase2/schemas";

const scorerVersion = "intelligence-v1";

const factors = {
  no_website: { points: 65, rationale: "Recorded evidence confirms the business has no website." },
  broken_website: {
    points: 55,
    rationale: "Recorded evidence confirms the listed website is broken.",
  },
  review_pain_point: {
    points: 25,
    rationale: "A recorded review identifies a relevant business problem.",
  },
} as const;
const factorKey = z.enum(
  Object.keys(factors) as [keyof typeof factors, ...(keyof typeof factors)[]],
);

const scoringInput = z.strictObject({
  leadId: id,
  analysisId: id,
  scoredAt: timestamp,
  observations: z
    .array(
      evidence.extend({
        leadId: id,
        factor: factorKey.nullable(),
      }),
    )
    .max(40),
});

export type ScoringInput = z.input<typeof scoringInput>;

type ScoringResult =
  { ok: true; revision: ScoreRevision | null } | { ok: false; code: "INVALID_INPUT" };

/** Score internal, classified evidence for one lead and analysis. This function has no write access. */
export function scoreObservations(input: unknown): ScoringResult {
  const parsed = scoringInput.safeParse(input);
  if (!parsed.success) return { ok: false, code: "INVALID_INPUT" };
  const { leadId, analysisId, scoredAt, observations } = parsed.data;
  const ids = new Set<string>();
  const evidenceByFactor = new Map<keyof typeof factors, string[]>();
  for (const item of observations) {
    if (
      item.leadId !== leadId ||
      item.analysisId !== analysisId ||
      Date.parse(item.observedAt) > Date.parse(scoredAt) ||
      ids.has(item.id)
    )
      return { ok: false, code: "INVALID_INPUT" };
    ids.add(item.id);
    if (item.factor) {
      const references = evidenceByFactor.get(item.factor) ?? [];
      references.push(item.id);
      evidenceByFactor.set(item.factor, references);
    }
  }
  if (evidenceByFactor.has("no_website") && evidenceByFactor.has("broken_website")) {
    return { ok: false, code: "INVALID_INPUT" };
  }
  const breakdown = factorKey.options.flatMap((key) => {
    const references = evidenceByFactor.get(key);
    return references
      ? [{ key, ...factors[key], evidenceIds: references.sort().slice(0, 10) }]
      : [];
  });
  if (!breakdown.length) return { ok: true, revision: null };

  const revision = scoreRevision.safeParse({
    leadId,
    score: breakdown.reduce((sum, factor) => sum + factor.points, 0),
    scorerVersion,
    scoredAt,
    factors: breakdown,
  });
  return revision.success
    ? { ok: true, revision: revision.data }
    : { ok: false, code: "INVALID_INPUT" };
}
