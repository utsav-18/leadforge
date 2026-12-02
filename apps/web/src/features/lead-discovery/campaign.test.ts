import { describe, expect, it } from "vitest";

import { fixtureIds, fixtureTime } from "@/test/phase2-fixtures";

import {
  canTransitionCampaign,
  createCampaignInput,
  isCampaignConfigEditable,
  updateCampaignInput,
} from "./campaign";
import { decodeCursor, descendingAfter, encodeCursor } from "./server/cursor";

const base = {
  name: " Jaipur  Dentists ",
  niche: "Dental clinics",
  industryKey: "health",
  discoverySource: "fixture",
  targetLocations: ["Jaipur"],
  maximumLeads: 25,
};

describe("campaign contract", () => {
  it("normalizes names and accepts only allowlisted industries and sources", () => {
    expect(createCampaignInput.parse(base).name).toBe("Jaipur Dentists");
    expect(createCampaignInput.safeParse({ ...base, industryKey: "casinos" }).success).toBe(false);
    expect(createCampaignInput.safeParse({ ...base, discoverySource: "apify" }).success).toBe(
      false,
    );
    expect(createCampaignInput.safeParse({ ...base, status: "active" }).success).toBe(false);
  });

  it("follows the documented lifecycle and freezes closed configuration", () => {
    expect(canTransitionCampaign("draft", "active")).toBe(true);
    expect(canTransitionCampaign("draft", "completed")).toBe(false);
    expect(canTransitionCampaign("active", "paused")).toBe(true);
    expect(canTransitionCampaign("paused", "active")).toBe(true);
    expect(canTransitionCampaign("completed", "active")).toBe(false);
    expect(canTransitionCampaign("archived", "draft")).toBe(false);
    expect(isCampaignConfigEditable("paused")).toBe(true);
    expect(isCampaignConfigEditable("active")).toBe(false);
  });

  it("requires a version and at least one change for updates", () => {
    expect(updateCampaignInput.safeParse({ expectedUpdatedAt: fixtureTime }).success).toBe(false);
    expect(updateCampaignInput.safeParse({ status: "active" }).success).toBe(false);
    expect(
      updateCampaignInput.safeParse({ expectedUpdatedAt: fixtureTime, status: "active" }).success,
    ).toBe(true);
  });
});

describe("keyset cursor", () => {
  const last = { createdAt: "2026-12-02T10:00:00.123456+00:00", id: fixtureIds.campaign };

  it("round-trips and stays bound to the scope it was issued for", () => {
    const cursor = encodeCursor(last, "active");
    expect(decodeCursor(cursor, "active")).toEqual(last);
    expect(decodeCursor(cursor, null)).toBeNull();
    expect(decodeCursor(cursor, "draft")).toBeNull();
    expect(descendingAfter(last)).toBe(
      `created_at.lt."${last.createdAt}",and(created_at.eq."${last.createdAt}",id.lt.${last.id})`,
    );
  });

  it("rejects tampered values that could inject filter syntax", () => {
    const forged = Buffer.from(
      JSON.stringify({ c: "2026-12-02T10:00:00Z),id.gt.(0", i: fixtureIds.campaign, s: null }),
    ).toString("base64url");
    expect(decodeCursor(forged, null)).toBeNull();
    expect(decodeCursor("not-base64-json", null)).toBeNull();
  });
});
