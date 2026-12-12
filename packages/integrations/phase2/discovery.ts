import type { DiscoveryCandidate } from "../../shared/phase2/contracts";
import { discoveryCandidate, type CampaignInput } from "../../shared/phase2/schemas";

export type DiscoveryRequest = Pick<
  CampaignInput,
  "targetLocations" | "maximumLeads" | "industryKey"
> & {
  keywords: string[];
  /** Optional source-specific category and contact-availability filters. */
  category?: string;
  filters?: { hasPhone?: boolean; hasWebsite?: boolean };
};

export interface DiscoveryProvider {
  discover(
    request: DiscoveryRequest,
    options?: { signal?: AbortSignal },
  ): Promise<DiscoveryCandidate[]>;
}

export function createMockDiscoveryProvider(
  fixtures: readonly DiscoveryCandidate[],
  scenario: "available" | "unavailable" = "available",
): DiscoveryProvider {
  const candidates = fixtures.map((candidate) => discoveryCandidate.parse(candidate));
  return {
    async discover(request, { signal } = {}) {
      signal?.throwIfAborted();
      if (scenario === "unavailable") throw new Error("Mock discovery unavailable");

      const locations = new Set(request.targetLocations.map((location) => location.toLowerCase()));
      const keywords = request.keywords.map((keyword) => keyword.toLowerCase());
      return candidates
        .filter((candidate) => {
          const businessText =
            `${candidate.name} ${candidate.category ?? ""} ${candidate.city ?? ""}`.toLowerCase();
          return (
            !!candidate.city &&
            locations.has(candidate.city.toLowerCase()) &&
            candidate.industryKey === request.industryKey &&
            (!request.category || businessText.includes(request.category.toLowerCase())) &&
            (keywords.length === 0 || keywords.some((keyword) => businessText.includes(keyword)))
          );
        })
        .slice(0, Math.max(0, Math.min(100, request.maximumLeads)))
        .map((candidate) => ({ ...candidate }));
    },
  };
}
