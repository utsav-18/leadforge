import { beforeEach, describe, expect, it, vi } from "vitest";

import { fixtureIds, fixtureTime } from "@/test/phase2-fixtures";

import { POST as importCsv } from "../imports/route";
import { GET, POST } from "./route";

const { getMember, startRun, listRuns } = vi.hoisted(() => ({
  getMember: vi.fn(),
  startRun: vi.fn(),
  listRuns: vi.fn(),
}));

vi.mock("@/features/auth/server/membership", () => ({ getActiveMemberContext: getMember }));
vi.mock("@/features/lead-discovery/server/run-service", () => ({ startRun, listRuns }));

const params = { params: Promise.resolve({ id: fixtureIds.campaign }) };
const run = { id: fixtureIds.request, status: "succeeded" };

function request(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`http://localhost/api/campaigns/${fixtureIds.campaign}/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

describe("discovery run routes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    getMember.mockResolvedValue({ ok: true, client: {}, actorId: fixtureIds.actor });
    startRun.mockResolvedValue({ ok: true, value: run });
  });

  it("denies inactive members before starting runs or imports", async () => {
    getMember.mockResolvedValue({ ok: false, code: "INACTIVE_MEMBER" });
    const body = { keywords: ["books"], expectedUpdatedAt: fixtureTime };
    expect((await POST(request("runs", body), params)).status).toBe(403);
    expect(
      (await importCsv(request("imports", { csv: "x", expectedUpdatedAt: fixtureTime }), params))
        .status,
    ).toBe(403);
    expect(startRun).not.toHaveBeenCalled();
  });

  it("returns 202 and forwards the caller's idempotency key", async () => {
    const response = await POST(
      request(
        "runs",
        { keywords: ["books"], expectedUpdatedAt: fixtureTime },
        {
          "Idempotency-Key": "run-key-1",
        },
      ),
      params,
    );
    expect(response.status).toBe(202);
    expect(await response.json()).toEqual({ data: run });
    expect(startRun).toHaveBeenCalledWith(
      {},
      fixtureIds.campaign,
      { keywords: ["books"], expectedUpdatedAt: fixtureTime },
      expect.objectContaining({ idempotencyKey: "run-key-1" }),
    );
  });

  it.each([
    ["no keywords", { keywords: [], expectedUpdatedAt: fixtureTime }, {}],
    ["too many keywords", { keywords: Array(11).fill("k"), expectedUpdatedAt: fixtureTime }, {}],
    ["missing version", { keywords: ["books"] }, {}],
    [
      "malformed key",
      { keywords: ["books"], expectedUpdatedAt: fixtureTime },
      { "Idempotency-Key": "bad key!" },
    ],
  ])("rejects %s", async (_case, body, headers) => {
    expect((await POST(request("runs", body, headers), params)).status).toBe(400);
    expect(startRun).not.toHaveBeenCalled();
  });

  it("maps database conflicts to typed errors", async () => {
    startRun.mockResolvedValue({ ok: false, code: "STALE_VERSION" });
    const response = await POST(
      request("runs", { keywords: ["books"], expectedUpdatedAt: fixtureTime }),
      params,
    );
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe("STALE_VERSION");
  });

  it("re-parses CSV on the server and rejects files with any row problem", async () => {
    const bad = "external_id,name,phone\na,Valid,\nb,Bad phone,12345";
    expect(
      (await importCsv(request("imports", { csv: bad, expectedUpdatedAt: fixtureTime }), params))
        .status,
    ).toBe(400);
    expect(startRun).not.toHaveBeenCalled();

    const good = "external_id,name,city\na,Fixture Books,Example City";
    const response = await importCsv(
      request("imports", { csv: good, expectedUpdatedAt: fixtureTime }),
      params,
    );
    expect(response.status).toBe(202);
    expect(startRun.mock.calls[0]?.[2]).toMatchObject({
      keywords: [],
      candidates: [{ source: "csv", externalId: "a", name: "Fixture Books", city: "Example City" }],
    });
  });

  it("validates run history pagination", async () => {
    listRuns.mockResolvedValue({ ok: true, value: { items: [], nextCursor: null } });
    const ok = await GET(new Request("http://localhost/x?limit=5"), params);
    expect(ok.status).toBe(200);
    expect(listRuns).toHaveBeenCalledWith({}, fixtureIds.campaign, { limit: 5 });
    expect((await GET(new Request("http://localhost/x?limit=0"), params)).status).toBe(400);
  });
});
