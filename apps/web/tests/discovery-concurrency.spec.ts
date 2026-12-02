import { randomUUID } from "node:crypto";

import { expect, test } from "@playwright/test";

const email = process.env.LEADFORGE_E2E_ACTIVE_EMAIL;
const password = process.env.LEADFORGE_E2E_PASSWORD;

test("concurrent retries admit one reviewed CSV result", async ({ page }) => {
  test.skip(!email || !password, "Requires a disposable local Supabase account.");

  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const suffix = randomUUID();
  const created = await page.request.post("/api/campaigns", {
    data: {
      name: "Concurrent import " + suffix,
      niche: "Books",
      industryKey: "retail",
      discoverySource: "csv",
      targetLocations: ["Example City"],
      maximumLeads: 5,
    },
  });
  expect(created.status()).toBe(201);
  const { data: campaign } = await created.json();
  const path = "/api/campaigns/" + campaign.id;
  const activated = await page.request.patch(path, {
    data: { status: "active", expectedUpdatedAt: campaign.updatedAt },
  });
  expect(activated.status()).toBe(200);
  const { data: active } = await activated.json();
  const input = {
    headers: { "Idempotency-Key": suffix },
    data: {
      csv: "external_id,name\n" + suffix + ",Reviewed Fixture Books\n",
      expectedUpdatedAt: active.updatedAt,
    },
  };
  const responses = await Promise.all([
    page.request.post(path + "/imports", input),
    page.request.post(path + "/imports", input),
  ]);
  expect(responses.map((response) => response.status())).toEqual([202, 202]);
  const results = await Promise.all(
    responses.map(async (response) => (await response.json()).data),
  );
  expect(results[0].id).toBe(results[1].id);
  expect(results[0].jobId).toBe(results[1].jobId);

  const runPath = "/api/discovery-runs/" + results[0].id;
  const replay = await page.request.post(runPath + "/resume");
  expect(replay.status()).toBe(202);
  const history = await page.request.get(path + "/runs");
  expect(history.status()).toBe(200);
  expect((await history.json()).data.items).toHaveLength(1);
  const detail = await page.request.get(runPath);
  expect(detail.status()).toBe(200);
  const { data } = await detail.json();
  expect(data.run).toMatchObject({ status: "succeeded", attempts: 1, counts: { admitted: 1 } });
  expect(data.candidates.items).toHaveLength(1);
  expect(data.candidates.items[0]).toMatchObject({ name: "Reviewed Fixture Books" });
});
