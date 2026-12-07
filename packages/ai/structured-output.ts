import type { EvidenceRef } from "../shared/phase2/contracts";

export type AiInput =
  | { operation: "discovery.keywords"; input: { niche: string; locations: string[] } }
  | { operation: "intelligence.opportunity"; input: { evidence: EvidenceRef[] } }
  | {
      operation: "outreach.draft";
      input: {
        evidence: EvidenceRef[];
        tone: string;
        channel?: "email" | "whatsapp";
        businessName?: string;
        service?: "first_website" | "website_repair" | "customer_experience";
      };
    };

export type AiRequest = AiInput & { requestId: string; promptVersion: string };
export type ProviderOptions = { signal?: AbortSignal };
export type AiUsage = { inputTokens: number; outputTokens: number };

export interface StructuredAiProvider {
  generate(
    request: AiRequest,
    options: ProviderOptions,
  ): Promise<{
    output: unknown;
    model: string;
    usage: AiUsage;
  }>;
}

type OutputSchema<T> = {
  safeParse(input: unknown): { success: true; data: T } | { success: false };
};
type AiFailure = "INVALID_OUTPUT" | "PROVIDER_ERROR" | "ABORTED";
export type StructuredResult<T> =
  { ok: true; value: T; model: string; usage: AiUsage } | { ok: false; code: AiFailure };

export async function generateStructured<T>(
  provider: StructuredAiProvider,
  request: AiRequest & { resultSchema: OutputSchema<T> },
  options: ProviderOptions = {},
): Promise<StructuredResult<T>> {
  if (options.signal?.aborted) return { ok: false, code: "ABORTED" };
  const { resultSchema, ...input } = request;
  try {
    const result = await provider.generate(input, options);
    if (options.signal?.aborted) return { ok: false, code: "ABORTED" };
    const output = resultSchema.safeParse(result.output);
    if (!output.success) return { ok: false, code: "INVALID_OUTPUT" };
    if (input.operation !== "discovery.keywords") {
      const allowed = new Set(input.input.evidence.map((item) => item.id));
      const value = output.data;
      if (
        !value ||
        typeof value !== "object" ||
        !("evidenceIds" in value) ||
        !Array.isArray(value.evidenceIds) ||
        value.evidenceIds.some((reference) => !allowed.has(reference))
      )
        return { ok: false, code: "INVALID_OUTPUT" };
    }
    return { ok: true, value: output.data, model: result.model, usage: result.usage };
  } catch {
    return { ok: false, code: options.signal?.aborted ? "ABORTED" : "PROVIDER_ERROR" };
  }
}
