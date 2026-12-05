import { describe, expect, it } from "vitest";
import { fixtureIds, fixtureTime } from "@/test/phase2-fixtures";
import { leadPatch } from "../lead-patch";
import { readLeadPatchBody } from "./json-body";

describe("lead patch input", () => {
  it("accepts one stage write or bounded notes and assignment with the observed timestamp", () => {
    expect(
      leadPatch.safeParse({ stage: "qualified", expectedUpdatedAt: fixtureTime }).success,
    ).toBe(true);
    expect(
      leadPatch.safeParse({
        notes: "Review",
        assignedTo: fixtureIds.actor,
        expectedUpdatedAt: fixtureTime,
      }).success,
    ).toBe(true);
    expect(leadPatch.safeParse({ assignedTo: null, expectedUpdatedAt: fixtureTime }).success).toBe(
      true,
    );
  });

  it("rejects missing timestamps, fabricated scores, unbounded notes and mixed operation types", () => {
    for (const data of [
      { stage: "qualified" },
      { expectedUpdatedAt: fixtureTime },
      { score: 100, notes: "", expectedUpdatedAt: fixtureTime },
      { notes: "a".repeat(3001), expectedUpdatedAt: fixtureTime },
      { stage: "qualified", notes: "Review", expectedUpdatedAt: fixtureTime },
    ]) {
      expect(leadPatch.safeParse(data).success).toBe(false);
    }
  });

  it("requires bounded UTF-8 JSON", async () => {
    const json = (body: string) =>
      new Request("http://127.0.0.1/", {
        method: "PATCH",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body,
      });
    expect(await readLeadPatchBody(json('{"notes":"Review"}'))).toEqual({ notes: "Review" });
    expect(await readLeadPatchBody(json("{"))).toBeNull();
    expect(await readLeadPatchBody(json("x".repeat(32_769)))).toBeNull();
    expect(
      await readLeadPatchBody(new Request("http://127.0.0.1/", { method: "PATCH", body: "{}" })),
    ).toBeNull();
  });
});
