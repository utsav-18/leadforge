import { describe, expect, it } from "vitest";

import { loginDestination, loginInput } from "./validation";

describe("login validation", () => {
  it("trims the email and keeps the password unchanged", () => {
    expect(loginInput.parse({ email: " tester@example.invalid ", password: " password " })).toEqual(
      {
        email: "tester@example.invalid",
        password: " password ",
      },
    );
  });

  it.each([
    { email: "invalid", password: "password" },
    { email: "tester@example.invalid", password: "" },
    { email: "tester@example.invalid", password: "x".repeat(1025) },
    { email: null, password: "password" },
  ])("rejects invalid credentials input", (input) => {
    expect(loginInput.safeParse(input).success).toBe(false);
  });

  it.each(["/dashboard", "/", "//evil.invalid", "/\\evil.invalid", "https://evil.invalid", null])(
    "uses an implemented internal destination for %s",
    (destination) => expect(loginDestination(destination)).toBe("/dashboard"),
  );
});
