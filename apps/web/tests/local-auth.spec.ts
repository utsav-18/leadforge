import { expect, test } from "@playwright/test";

const activeEmail = process.env.LEADFORGE_E2E_ACTIVE_EMAIL;
const inactiveEmail = process.env.LEADFORGE_E2E_INACTIVE_EMAIL;
const password = process.env.LEADFORGE_E2E_PASSWORD;

test("a provisioned active member can sign in and sign out", async ({ page }) => {
  test.skip(!activeEmail || !password, "Requires disposable local Supabase accounts.");

  await page.goto("/login?next=https://example.invalid");
  await page.getByLabel("Email").fill(activeEmail!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText(activeEmail!, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText(activeEmail!, { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});

test("valid credentials are insufficient for an inactive member", async ({ page }) => {
  test.skip(!inactiveEmail || !password, "Requires disposable local Supabase accounts.");

  await page.goto("/login");
  await page.getByLabel("Email").fill(inactiveEmail!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Sign-in failed. Check your credentials or contact the team administrator.",
  );
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login$/);
});
