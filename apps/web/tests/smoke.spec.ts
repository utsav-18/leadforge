import { expect, test } from "@playwright/test";

test("application and health endpoint load", async ({ page, request }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "LeadForge" })).toBeVisible();
  await expect(
    page.getByText("Internal lead generation and freelance operations platform"),
  ).toBeVisible();

  const health = await request.get("/api/health");
  expect(health.ok()).toBe(true);
  await expect(health.json()).resolves.toEqual({
    status: "ok",
    service: "leadforge-web",
  });
});
