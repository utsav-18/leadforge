import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("Discovery admission flows through Intelligence publication, CRM and re-analysis", async ({
  page,
}) => {
  const email = process.env.LEADFORGE_E2E_ACTIVE_EMAIL;
  const password = process.env.LEADFORGE_E2E_PASSWORD;
  test.skip(
    !email || !password || process.env.LEADFORGE_E2E_INTELLIGENCE !== "1",
    "Requires isolated Supabase and the restricted fixture worker.",
  );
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
  await page.getByRole("button", { name: "Request analysis", exact: true }).click();
  await expect(
    page.getByText("Diagnose and repair the existing website", { exact: true }),
  ).toBeVisible({ timeout: 25_000 });
  const { data: published } = await (await page.request.get(leadApi)).json();
  expect(published.lead.score).toBe(55);
  expect(published.scores[0].factors[0].evidenceIds).toEqual(published.evidenceIds);
  const { data: history } = await (await page.request.get(analyses)).json();
  expect(history.items[0]).toMatchObject({
    status: "succeeded",
    observationStatus: "broken",
    recommendations: [{ evidenceIds: published.evidenceIds }],
    evidence: [
      {
        id: published.evidenceIds[0],
        analysisId: history.items[0].id,
        observation: "The public page returned HTTP 404.",
        source: "website_observation",
      },
    ],
  });
  expect(history.items[0].evidence[0]).not.toHaveProperty("sourceUrl");
  await expect(
    page
      .getByRole("region", { name: "Evidence history", exact: true })
      .getByText("The public page returned HTTP 404."),
  ).toBeVisible();
  const analysisHistory = page.getByRole("region", { name: "Analysis history" });
  const evidenceLink = analysisHistory.getByRole("link", { name: /^Evidence / }).first();
  await evidenceLink.click();
  await expect(page.locator(":target")).toContainText("The public page returned HTTP 404.");

  const stale = await page.request.patch(leadApi, {
    data: {
      stage: "qualified",
      expectedUpdatedAt: lead.updatedAt,
    },
  });
  expect(stale.status()).toBe(409);
  expect((await stale.json()).error.code).toBe("STALE_VERSION");
  await page.getByLabel("Next stage").selectOption("qualified");
  await page.getByRole("button", { name: "Update stage" }).click();
  await expect
    .poll(async () => (await (await page.request.get(leadApi)).json()).data.lead.stage)
    .toBe("qualified");
  const current = (await (await page.request.get(leadApi)).json()).data.lead;
  const invalid = await page.request.patch(leadApi, {
    data: {
      stage: "won",
      expectedUpdatedAt: current.updatedAt,
    },
  });
  expect(invalid.status()).toBe(409);
  expect((await invalid.json()).error.code).toBe("INVALID_TRANSITION");

  const repeat = {
    headers: { "Idempotency-Key": randomUUID() },
    data: { expectedUpdatedAt: current.updatedAt },
  };
  const [first, second] = await Promise.all([
    page.request.post(analyses, repeat),
    page.request.post(analyses, repeat),
  ]);
  expect(first.status()).toBe(202);
  expect(second.status()).toBe(202);
  expect((await first.json()).data.id).toBe((await second.json()).data.id);
  await expect
    .poll(
      async () => {
        const revision = await page.request.get(`${analyses}?limit=1`);
        return (await revision.json()).data?.items[0]?.status;
      },
      { timeout: 25_000 },
    )
    .toBe("succeeded");
  const { data: recent } = await (await page.request.get(`${analyses}?limit=1`)).json();
  expect(recent.nextCursor).toBeTruthy();
  const earlier = await page.request.get(`${analyses}?limit=1&cursor=${recent.nextCursor}`);
  expect((await earlier.json()).data.items[0].id).toBe(history.items[0].id);
  expect((await (await page.request.get(leadApi)).json()).data.scores).toHaveLength(2);
});
