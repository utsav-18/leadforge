import { describe, expect, it } from "vitest";
import { GET, healthResponseSchema } from "./route";

describe("GET /api/health", () => {
  it("returns a typed successful response", async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: "ok",
      service: "leadforge-web",
    });
  });

  it("validates the health response shape", () => {
    expect(
      healthResponseSchema.safeParse({
        status: "ok",
        service: "leadforge-web",
      }).success,
    ).toBe(true);
  });
});
