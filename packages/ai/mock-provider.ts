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
    case "outreach.draft": {
      const { businessName, channel, evidence, service, tone } = request.input;
      const services = {
        first_website: "planning a simple first website",
        website_repair: "diagnosing and repairing website issues",
        customer_experience: "improving the online customer experience",
      } as const;
      const offer =
        service && evidence.length ? services[service] : "a small web or digital project";
      const greeting = businessName ? `Hello ${businessName} team` : "Hello";
      const question =
        tone === "direct"
          ? "Would a short call be useful?"
          : "Would you be open to a brief conversation?";
      const body = `${greeting}, we’re Naam Aur Daam, a small freelance team. We can help with ${offer}. ${question}`;
      return {
        subject:
          service && evidence.length
            ? `An offer to help with ${offer}`
            : "A quick introduction from Naam Aur Daam",
        body: channel === "email" ? `${body}\n\nNaam Aur Daam` : body,
        evidenceIds: service ? evidence.map((item) => item.id) : [],
      };
    }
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
