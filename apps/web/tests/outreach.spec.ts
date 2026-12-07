import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("outreach requires an active session", async ({ page }) => {
  await page.goto("/outreach");
  await expect(page).toHaveURL(/\/login$/);
});

test("an active member can approve and record a manual send without a worker", async ({ page }) => {
  const email = process.env.LEADFORGE_E2E_ACTIVE_EMAIL;
  const password = process.env.LEADFORGE_E2E_PASSWORD;
  test.skip(!email || !password, "Requires a disposable local account.");
  test.setTimeout(90_000);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const suffix = randomUUID();
  const business = `Outreach Books ${suffix}`;
  const campaignRequest = await page.request.post("/api/campaigns", {
    data: {
      name: `Outreach fixture ${suffix}`,
      niche: "Books",
      industryKey: "retail",
      discoverySource: "csv",
      targetLocations: ["Example City"],
      maximumLeads: 5,
    },
  });
  expect(campaignRequest.status()).toBe(201);
  const { data: campaign } = await campaignRequest.json();
  const campaignPath = `/api/campaigns/${campaign.id}`;
  const activation = await page.request.patch(campaignPath, {
    data: { status: "active", expectedUpdatedAt: campaign.updatedAt },
  });
  expect(activation.status()).toBe(200);
  const { data: active } = await activation.json();
  const admission = await page.request.post(`${campaignPath}/imports`, {
    headers: { "Idempotency-Key": suffix },
    data: { csv: `external_id,name\n${suffix},${business}\n`, expectedUpdatedAt: active.updatedAt },
  });
  expect(admission.status()).toBe(202);
  const leads = await page.request.get(`/api/leads?q=${encodeURIComponent(business)}`);
  const { data: leadPage } = await leads.json();
  await page.setViewportSize({ width: 390, height: 840 });
  await page.goto(`/outreach?lead=${leadPage.items[0].id}`);
  const generate = page.getByRole("region", { name: "Start a draft" });
  await generate.getByRole("textbox", { name: "Recipient" }).fill(`hello-${suffix}@example.test`);
  await generate.getByRole("button", { name: "Generate draft" }).click();

  const card = page.getByRole("article", { name: `Outreach for ${business}` });
  await expect(card.getByLabel("Saved message")).toContainText("Naam Aur Daam");
  await expect(card.getByRole("button", { name: "Approve version" })).toHaveCount(0);
  await card
    .getByRole("textbox", { name: "Consent basis" })
    .fill("Synthetic recipient gave permission in the test fixture.");
  await card.getByRole("button", { name: "Record consent" }).click();
  await card.getByRole("checkbox", { name: "I reviewed this exact message and recipient" }).check();
  await card.getByRole("button", { name: "Approve version" }).click();
  await expect(card.getByText("Version 1 · Approved")).toBeVisible();

  await card.getByText("Edit draft", { exact: true }).click();
  await card.getByRole("textbox", { name: "Message" }).fill("A manually edited fixture message.");
  await card.getByRole("button", { name: "Save edits" }).click();
  await expect(card.getByText("Version 2 · Awaiting approval")).toBeVisible();
  await expect(card.getByRole("button", { name: "Prepare approved copy" })).toHaveCount(0);
  await card.getByRole("checkbox", { name: "I reviewed this exact message and recipient" }).check();
  await card.getByRole("button", { name: "Approve version" }).click();
  await card.getByRole("button", { name: "Prepare approved copy" }).click();
  await expect(card.getByRole("textbox", { name: "Approved message" })).toHaveValue(
    /A manually edited fixture message/,
  );
  await card.getByRole("checkbox", { name: "I sent this message outside LeadForge" }).check();
  await card.getByRole("button", { name: "Mark sent" }).click();
  await expect(card.getByText("Version 2 · Sent manually")).toBeVisible();

  const followups = page.getByRole("region", { name: "Follow-ups" });
  await card
    .getByLabel("Follow-up date (9 am IST)")
    .fill(new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10));
  await card.getByRole("button", { name: "Save reminder" }).click();
  await expect(followups.getByRole("link", { name: business })).toBeVisible();
  await card.getByRole("button", { name: "Record reply" }).click();
  await expect(followups.getByRole("link", { name: business })).toHaveCount(0);
  const history = page.getByRole("region", { name: "Contact history" });
  await expect(history.getByText("Replied", { exact: false })).toBeVisible();
});
