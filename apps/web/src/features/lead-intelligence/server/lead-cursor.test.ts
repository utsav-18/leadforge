import { describe, expect, it } from "vitest";
import { fixtureIds, fixtureTime } from "@/test/phase2-fixtures";
import { leadListQuery } from "../query";
import { encodeLeadCursor, leadCursorFilter } from "./lead-cursor";

const position = { id: fixtureIds.lead, createdAt: fixtureTime, score: 72 };

describe("lead list filters", () => {
  it("validates bounds and approved filter values", () => {
    expect(leadListQuery.parse({ limit: "100", stage: "new", q: " Books " })).toEqual({
      limit: 100,
      stage: "new",
      q: "Books",
    });
    for (const invalid of [
      { limit: "101" },
      { limit: "25.2" },
      { stage: "unknown" },
      { assignedTo: "any" },
      { sort: "unknown" },
      { q: " " },
      { extra: "ignored" },
    ]) {
      expect(leadListQuery.safeParse(invalid).success).toBe(false);
    }
  });

  it("rejects malformed or incompatible cursors", () => {
    const filters = { stage: "new", assignedTo: fixtureIds.actor, q: "Books" } as const;
    const cursor = encodeLeadCursor(position, filters);
    expect(leadCursorFilter(cursor, { ...filters, limit: 50 })).toContain("created_at.lt.");
    expect(leadCursorFilter(cursor, { ...filters, q: "Cafe" })).toBeNull();
    expect(leadCursorFilter(cursor, { ...filters, sort: "oldest" })).toBeNull();
    expect(leadCursorFilter("broken", filters)).toBeNull();
  });

  it("uses a stable tiebreaker and places unscored leads after scored leads", () => {
    expect(
      leadCursorFilter(encodeLeadCursor(position, { sort: "oldest" }), { sort: "oldest" }),
    ).toContain(`id.gt.${position.id}`);
    const filters = { sort: "score" } as const;
    expect(leadCursorFilter(encodeLeadCursor(position, filters), filters)).toContain(
      "score.lt.72,score.is.null,and(score.eq.72",
    );
    expect(
      leadCursorFilter(encodeLeadCursor({ ...position, score: null }, filters), filters),
    ).toMatch(/^and\(score\.is\.null,or\(created_at\.lt\./);
  });
});
