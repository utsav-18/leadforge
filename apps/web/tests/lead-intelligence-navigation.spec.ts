import { expect, test } from "@playwright/test";

test("Lead Intelligence is reachable from the dashboard and navigation on desktop and mobile", async ({
  page,
}) => {
  const email = process.env.LEADFORGE_E2E_ACTIVE_EMAIL;
  const password = process.env.LEADFORGE_E2E_PASSWORD;
  test.skip(!email || !password, "Requires an existing disposable local Supabase account.");
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const card = page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name: "Lead Intelligence", exact: true }),
  });
  const navigation = page.getByRole("navigation", { name: "Main navigation" });
  const dashboard = navigation.getByRole("link", { name: "Dashboard" });
  const intelligence = navigation.getByRole("link", { name: "Lead Intelligence" });
  await expect(card.getByText("Preview", { exact: true })).toBeVisible();
  await expect(dashboard).toHaveAttribute("aria-current", "page");
  await expect(intelligence).not.toHaveAttribute("aria-current", "page");
  await card.getByRole("link", { name: "Open", exact: true }).click();
  await expect(page).toHaveURL(/\/leads$/);
  await expect(intelligence).toHaveAttribute("aria-current", "page");

  await page.setViewportSize({ width: 390, height: 844 });
  await dashboard.click();
  await expect(dashboard).toHaveAttribute("aria-current", "page");
  await expect(card.getByRole("link", { name: "Open", exact: true })).toBeVisible();
  await expect(intelligence).toBeInViewport({ ratio: 1 });
  await intelligence.click();
  await expect(page).toHaveURL(/\/leads$/);
  await expect(intelligence).toHaveAttribute("aria-current", "page");
  await expect(dashboard).not.toHaveAttribute("aria-current", "page");

  const leads = await page.request.get("/api/leads?limit=1");
  expect(leads.ok()).toBe(true);
  const { data } = await leads.json();
  const lead = data.items[0];
  if (lead) {
    await page.goto(`/leads/${lead.id}`);
    await expect(intelligence).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: "View business profile" }).click();
    await expect(page).toHaveURL(new RegExp(`/businesses/${lead.businessId}$`));
    await expect(intelligence).toHaveAttribute("aria-current", "page");
  }
});
