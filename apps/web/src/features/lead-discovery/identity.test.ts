import { describe, expect, it } from "vitest";

import { fixtureCandidates, fixtureTime } from "@/test/phase2-fixtures";

import { groupCandidates, identityKey, type ImportedCandidate } from "./identity";

describe("candidate identity", () => {
  it("collapses repeated observations of the same source identity and normalizes the name", () => {
    const groups = groupCandidates(fixtureCandidates);
    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({
      candidate: { externalId: "books-001", name: "Example Books" },
      occurrences: 2,
      hints: [],
    });
  });

  it("keeps the same external ID from different sources separate", () => {
    expect(identityKey({ source: "csv", externalId: "1" })).not.toBe(
      identityKey({ source: "fixture", externalId: "1" }),
    );
  });

  it("never merges businesses on a shared phone or similar name; it flags them for review", () => {
    const base = { source: "csv", observedAt: fixtureTime, city: "Example City" };
    const candidates: ImportedCandidate[] = [
      { ...base, externalId: "a", name: "Shared Desk A", phone: "+14155550100" },
      { ...base, externalId: "b", name: "Shared Desk B", phone: "+14155550100" },
      { ...base, externalId: "c", name: "Corner  Cafe" },
      { ...base, externalId: "d", name: "corner cafe" },
      { ...base, externalId: "e", name: "Unrelated" },
    ];
    const hints = Object.fromEntries(
      groupCandidates(candidates).map((group) => [group.candidate.externalId, group.hints]),
    );
    expect(hints).toEqual({
      a: ["shared_phone"],
      b: ["shared_phone"],
      c: ["similar_name"],
      d: ["similar_name"],
      e: [],
    });
  });
});
