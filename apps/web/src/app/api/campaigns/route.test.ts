import { beforeEach, describe, expect, it, vi } from "vitest";

import { fixtureIds, fixtureTime } from "@/test/phase2-fixtures";

import { GET, POST } from "./route";

const { getMember, createCampaign, listCampaigns } = vi.hoisted(() => ({
  getMember: vi.fn(),
  createCampaign: vi.fn(),
  listCampaigns: vi.fn(),
}));

vi.mock("@/features/auth/server/membership", () => ({ getActiveMemberContext: getMember }));
vi.mock("@/features/lead-discovery/server/campaign-service", () => ({
  createCampaign,
  listCampaigns,
}));

const validInput = {
  name: "Fixture campaign",
  niche: "Books",
  industryKey: "retail",
  discoverySource: "fixture",
  targetLocations: ["Example City"],
  maximumLeads: 5,
};
const summary = {
  id: fixtureIds.campaign,
  ...validInput,
  industryKey: "retail",
  status: "draft",
  createdAt: fixtureTime,
  updatedAt: fixtureTime,
};

function post(body: unknown, headers: Record<string, string> = {}) {
  return POST(
    new Request("http://localhost/api/campaigns", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

describe("/api/campaigns", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getMember.mockResolvedValue({ ok: true, client: {}, actorId: fixtureIds.actor });
  });

  it.each([
    ["UNAUTHENTICATED", 401],
    ["INACTIVE_MEMBER", 403],
  ] as const)("denies %s callers before touching data", async (code, status) => {
    getMember.mockResolvedValue({ ok: false, code });
    const response = await post(validInput);
    expect(response.status).toBe(status);
    expect((await response.json()).error.code).toBe(code);
    expect(createCampaign).not.toHaveBeenCalled();
  });

  it.each([
    ["malformed JSON", "{"],
    ["unknown fields", { ...validInput, createdBy: fixtureIds.actor }],
    ["unsupported provider", { ...validInput, discoverySource: "scraper" }],
    ["too many leads", { ...validInput, maximumLeads: 500 }],
  ])("rejects %s with INVALID_INPUT", async (_case, body) => {
    const response = await post(body);
    expect(response.status).toBe(400);
    expect(createCampaign).not.toHaveBeenCalled();
  });

  it("creates a draft campaign and echoes a supplied request ID on failure", async () => {
    createCampaign.mockResolvedValue({ ok: true, value: summary });
    const created = await post(validInput);
    expect(created.status).toBe(201);
    expect(created.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await created.json()).toEqual({ data: summary });

    createCampaign.mockResolvedValue({ ok: false, code: "FORBIDDEN" });
    const denied = await post(validInput, { "x-request-id": fixtureIds.request });
    expect(denied.status).toBe(403);
    expect((await denied.json()).error.requestId).toBe(fixtureIds.request);
  });

  it("scopes idempotent creates to the verified actor and returns 200 on replay", async () => {
    createCampaign.mockResolvedValue({ ok: true, value: { ...summary, replayed: true } });
    const replay = await post(validInput, { "Idempotency-Key": "create-1" });
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ data: summary });
    expect(createCampaign).toHaveBeenCalledWith({}, expect.anything(), {
      actorId: fixtureIds.actor,
      idempotencyKey: "create-1",
    });

    const malformed = await post(validInput, { "Idempotency-Key": "spaces are invalid" });
    expect(malformed.status).toBe(400);
  });

  it("validates list queries and returns a page", async () => {
    listCampaigns.mockResolvedValue({ ok: true, value: { items: [summary], nextCursor: null } });
    const response = await GET(new Request("http://localhost/api/campaigns?status=draft&limit=10"));
    expect(response.status).toBe(200);
    expect(listCampaigns).toHaveBeenCalledWith({}, { status: "draft", limit: 10 });

    const invalid = await GET(new Request("http://localhost/api/campaigns?limit=1000"));
    expect(invalid.status).toBe(400);
  });

  it("hides unexpected failures behind a safe 503", async () => {
    createCampaign.mockRejectedValue(new Error("connection string leaked here"));
    const response = await post(validInput);
    expect(response.status).toBe(503);
    expect(JSON.stringify(await response.json())).not.toContain("leaked");
  });
});
