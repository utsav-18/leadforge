import { expect, test } from "@playwright/test";

test("discovery pages redirect a visitor without a verified session to login", async ({ page }) => {
  for (const path of ["/discovery", "/discovery/runs/31000000-0000-4000-8000-000000000001"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
  await expect(page.getByRole("heading", { name: "Sign in to LeadForge" })).toBeVisible();
});

test("discovery APIs return typed 401 errors without a session", async ({ request }) => {
  const list = await request.get("/api/campaigns");
  expect(list.status()).toBe(401);
  expect(list.headers()["cache-control"]).toContain("no-store");
  expect((await list.json()).error.code).toBe("UNAUTHENTICATED");

  const run = await request.post("/api/campaigns/31000000-0000-4000-8000-000000000004/runs", {
    data: { keywords: ["books"], expectedUpdatedAt: "2026-12-01T00:00:00Z" },
  });
  expect(run.status()).toBe(401);
});
