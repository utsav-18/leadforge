import type { AiRequest, StructuredAiProvider } from "./structured-output";

function mockOutput(request: AiRequest): unknown {
  switch (request.operation) {
    case "discovery.keywords":
      return {
        keywords: request.input.locations.map((location) =>
          `${request.input.niche} ${location}`.slice(0, 120),
        ),
        rationale: "Synthetic keywords based on the supplied campaign filters.",
        fallback: false,
      };
    case "intelligence.opportunity":
      return {
        summary: request.input.evidence.length
          ? "Review the cited observations before proposing changes."
          : "Available information does not support a service recommendation.",
        evidenceIds: request.input.evidence.map((evidence) => evidence.id),
      };
    case "outreach.draft":
      return {
        subject: "A conversation about your website",
        body: "Hello, would you be open to discussing improvements to your website?",
        evidenceIds: [],
      };
  }
}

export function createMockAiProvider(
  scenario: "valid" | "invalid" | "unavailable" = "valid",
): StructuredAiProvider {
  return {
    async generate(request, { signal }) {
      signal?.throwIfAborted();
      if (scenario === "unavailable") throw new Error("Mock provider unavailable");
      return {
        output: scenario === "valid" ? mockOutput(request) : { unexpected: true },
        model: "mock-v1",
        usage: { inputTokens: 0, outputTokens: 0 },
      };
    },
  };
}
