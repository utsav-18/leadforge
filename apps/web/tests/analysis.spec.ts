import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("automated analysis submissions require a session", async ({ request }) => {
  const response = await request.post(`/api/leads/${randomUUID()}/analyses`);
  expect(response.status()).toBe(401);
  expect(await response.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
});

test("an active member can read analysis history but cannot enqueue", async ({ page }) => {
  const email = process.env.LEADFORGE_E2E_ACTIVE_EMAIL;
  const password = process.env.LEADFORGE_E2E_PASSWORD;
  test.skip(!email || !password, "Requires isolated Supabase.");
  test.setTimeout(90_000);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const suffix = randomUUID();
  const name = `Module B persisted fixture ${suffix}`;
  const campaign = await page.request.post("/api/campaigns", {
    data: {
      name,
      niche: "Books",
      industryKey: "retail",
      discoverySource: "csv",
      targetLocations: ["Example City"],
      maximumLeads: 5,
    },
  });
  expect(campaign.status()).toBe(201);
  const { data: created } = await campaign.json();
  const campaignPath = `/api/campaigns/${created.id}`;
  const activated = await page.request.patch(campaignPath, {
    data: { status: "active", expectedUpdatedAt: created.updatedAt },
  });
  expect(activated.status()).toBe(200);
  const { data: active } = await activated.json();
  expect(
    (
      await page.request.post(campaignPath + "/imports", {
        headers: { "Idempotency-Key": suffix },
        data: {
          csv: `external_id,name,website\n${suffix},${name},https://analysis-fixture.example.invalid/\n`,
          expectedUpdatedAt: active.updatedAt,
        },
      })
    ).status(),
  ).toBe(202);

  const leads = await page.request.get(`/api/leads?q=${encodeURIComponent(name)}`);
  const {
    data: {
      items: [lead],
    },
  } = await leads.json();
  const leadApi = `/api/leads/${lead.id}`;
  const analyses = `${leadApi}/analyses`;
  await page.goto(`/leads/${lead.id}`);
  const history = page.getByRole("region", { name: "Analysis history" });
  await expect(history.getByText("Automated analysis unavailable")).toBeVisible();
  await expect(history.getByRole("button", { name: /^Request/ })).toHaveCount(0);

  const response = await page.request.post(analyses, {
    headers: { "Idempotency-Key": suffix },
    data: { expectedUpdatedAt: lead.updatedAt },
  });
  expect(response.status()).toBe(503);
  expect(await response.json()).toMatchObject({ error: { code: "PROVIDER_UNAVAILABLE" } });
  expect(response.headers()["cache-control"]).toBe("private, no-store");

  const result = await page.request.get(analyses);
  expect(result.status()).toBe(200);
  expect(await result.json()).toMatchObject({ data: { items: [], nextCursor: null } });
});
