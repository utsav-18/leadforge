import { expect, test } from "@playwright/test";

test("dashboard redirects a visitor without a verified session to login", async ({ page }) => {
  await page.goto("/dashboard");

  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to LeadForge" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0);
});

test("the application has no public signup route", async ({ request }) => {
  const response = await request.get("/signup");
  expect(response.status()).toBe(404);
});
