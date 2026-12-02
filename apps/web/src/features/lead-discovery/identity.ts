import type { DiscoveryCandidate } from "../../../../../packages/shared/phase2/contracts";
import { normalizeDisplayText } from "../../../../../packages/shared/phase2/contracts";

export type ImportedCandidate = DiscoveryCandidate & { phone?: string | undefined };

/** Hints are surfaced for human review only. They never merge distinct identities. */
export type ReviewHint = "shared_phone" | "similar_name";

export type IdentityGroup = {
  key: string;
  candidate: ImportedCandidate;
  occurrences: number;
  hints: ReviewHint[];
};

/** The only reliable identity is the approved source plus its external ID. */
export function identityKey(candidate: Pick<DiscoveryCandidate, "source" | "externalId">): string {
  return JSON.stringify([candidate.source.trim().toLowerCase(), candidate.externalId.trim()]);
}

function nameKey(candidate: ImportedCandidate): string {
  const text = `${candidate.name}|${candidate.city ?? ""}`;
  return normalizeDisplayText(text).toLowerCase();
}

/**
 * Collapses repeated observations of the same source identity (first observation wins) and flags
 * different identities that share a phone number or a normalized name and city.
 */
export function groupCandidates(candidates: readonly ImportedCandidate[]): IdentityGroup[] {
  const groups = new Map<string, IdentityGroup>();
  for (const candidate of candidates) {
    const key = identityKey(candidate);
    const existing = groups.get(key);
    if (existing) existing.occurrences += 1;
    else
      groups.set(key, {
        key,
        candidate: { ...candidate, name: normalizeDisplayText(candidate.name) },
        occurrences: 1,
        hints: [],
      });
  }

  const byPhone = new Map<string, IdentityGroup[]>();
  const byName = new Map<string, IdentityGroup[]>();
  for (const group of groups.values()) {
    if (group.candidate.phone) {
      byPhone.set(group.candidate.phone, [...(byPhone.get(group.candidate.phone) ?? []), group]);
    }
    const similar = nameKey(group.candidate);
    byName.set(similar, [...(byName.get(similar) ?? []), group]);
  }

  const flag = (index: Map<string, IdentityGroup[]>, hint: ReviewHint) => {
    for (const members of index.values()) {
      if (members.length < 2) continue;
      for (const member of members) if (!member.hints.includes(hint)) member.hints.push(hint);
    }
  };
  flag(byPhone, "shared_phone");
  flag(byName, "similar_name");

  return [...groups.values()];
}
