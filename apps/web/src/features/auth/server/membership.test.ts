import { beforeEach, describe, expect, it, vi } from "vitest";

import { getActiveMemberContext, requireMember } from "./membership";

const { createClient, getUser, maybeSingle } = vi.hoisted(() => ({
  createClient: vi.fn(),
  getUser: vi.fn(),
  maybeSingle: vi.fn(),
}));

vi.mock("react", () => ({ cache: (callback: unknown) => callback }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  redirect: (destination: string) => {
    throw new Error(destination);
  },
}));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: createClient }));

describe("server authorization with a mocked provider", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    const query = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle,
    };
    createClient.mockResolvedValue({ auth: { getUser }, from: () => query });
    getUser.mockResolvedValue({ data: { user: { id: "fixture-user" } }, error: null });
  });

  it("denies requests when configuration is unavailable", async () => {
    createClient.mockResolvedValue(null);
    await expect(requireMember()).rejects.toThrow(/^\/login$/);
    expect(getUser).not.toHaveBeenCalled();
  });

  it("denies expired or invalid sessions before querying membership", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: new Error("expired") });
    await expect(requireMember()).rejects.toThrow(/^\/login$/);
    expect(maybeSingle).not.toHaveBeenCalled();
  });

  it.each([null, { display_name: "Inactive", is_active: false }])(
    "denies users without an active membership row",
    async (data) => {
      maybeSingle.mockResolvedValue({ data, error: null });
      await expect(requireMember()).rejects.toThrow("/login?access=denied");
    },
  );

  it("denies access when the membership lookup fails", async () => {
    maybeSingle.mockResolvedValue({ data: null, error: new Error("unavailable") });
    await expect(requireMember()).rejects.toThrow("/login?access=denied");
  });

  it("returns an active member's display name", async () => {
    maybeSingle.mockResolvedValue({
      data: { display_name: "Developer", is_active: true },
      error: null,
    });
    await expect(requireMember()).resolves.toMatchObject({ displayName: "Developer" });
  });

  it("returns a verified actor for APIs and a typed inactive result for denied members", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: null }).mockResolvedValueOnce({
      data: { display_name: "Developer", is_active: true },
      error: null,
    });
    await expect(getActiveMemberContext()).resolves.toEqual({ ok: false, code: "INACTIVE_MEMBER" });
    await expect(getActiveMemberContext()).resolves.toMatchObject({
      ok: true,
      actorId: "fixture-user",
    });
    expect(getUser).toHaveBeenCalledTimes(2);
  });
});
