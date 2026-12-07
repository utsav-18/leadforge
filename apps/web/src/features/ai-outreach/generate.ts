import { createMockAiProvider } from "../../../../../packages/ai/mock-provider";
import { generateStructured } from "../../../../../packages/ai/structured-output";
import { draftOutput } from "../../../../../packages/shared/phase2/schemas";
import { readAnalyses } from "@/features/lead-intelligence/server/analyses";
import type { MemberClient } from "@/features/lead-intelligence/server/reads";

const services = {
  no_website: "first_website",
  broken_website: "website_repair",
  review_pain_point: "customer_experience",
} as const;

export async function generateOutreachDraft(
  client: MemberClient,
  leadId: string,
  businessName: string,
  score: number | null,
  channel: "email" | "whatsapp",
  tone: "warm" | "direct",
) {
  const history = await readAnalyses(client, leadId, 10);
  const latest = history.ok ? history.items.find((item) => item.status === "succeeded") : undefined;
  const factor =
    latest?.score && latest.score.score === score
      ? latest.score.factors.find(({ key }) => Object.hasOwn(services, key))
      : undefined;
  const service = factor && services[factor.key as keyof typeof services];
  const evidence = (latest?.evidence ?? [])
    .filter((item) => factor?.evidenceIds.includes(item.id))
    .map((item) => ({ id: item.id, observedAt: item.observedAt }));
  return generateStructured(createMockAiProvider(), {
    operation: "outreach.draft",
    requestId: crypto.randomUUID(),
    promptVersion: "outreach-manual-v1",
    input: { tone, channel, businessName, evidence, ...(service && { service }) },
    resultSchema: draftOutput,
  });
}
