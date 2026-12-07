import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

const email = process.env.LEADFORGE_E2E_ACTIVE_EMAIL;
const password = process.env.LEADFORGE_E2E_PASSWORD;

test("Intelligence pages and APIs require a session", async ({ page }) => {
  await page.goto("/leads");
  await expect(page).toHaveURL(/\/login$/);
  for (const path of ["/api/leads", "/api/leads/not-an-id", "/api/businesses/not-an-id"]) {
    const response = await page.request.get(path);
    expect(response.status()).toBe(401);
    expect(await response.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
    expect(response.headers()["cache-control"]).toBe("private, no-store");
  }
});

test("an admitted business appears in the lead pipeline and details", async ({ page }) => {
  test.skip(!email || !password, "Requires a disposable local Supabase account.");
  test.setTimeout(90_000);
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const suffix = randomUUID();
  const fixtureName = `Intelligence Books ${suffix}`;
  const created = await page.request.post("/api/campaigns", {
    data: {
      name: `Intelligence fixture ${suffix}`,
      niche: "Books",
      industryKey: "retail",
      discoverySource: "csv",
      targetLocations: ["Example City"],
      maximumLeads: 5,
    },
  });
  expect(created.status()).toBe(201);
  const { data: campaign } = await created.json();
  const path = `/api/campaigns/${campaign.id}`;
  const activated = await page.request.patch(path, {
    data: { status: "active", expectedUpdatedAt: campaign.updatedAt },
  });
  expect(activated.status()).toBe(200);
  const { data: active } = await activated.json();
  const imported = await page.request.post(path + "/imports", {
    headers: { "Idempotency-Key": suffix },
    data: {
      csv: `external_id,name\n${suffix}-1,${fixtureName} A\n${suffix}-2,${fixtureName} B\n`,
      expectedUpdatedAt: active.updatedAt,
    },
  });
  expect(imported.status()).toBe(202);

  const filters = new URLSearchParams({ q: fixtureName, stage: "new", sort: "score", limit: "1" });
  const first = await page.request.get(`/api/leads?${filters}`);
  expect(first.status()).toBe(200);
  const { data: firstPage } = await first.json();
  expect(firstPage.items).toHaveLength(1);
  const lead = firstPage.items[0];
  expect(lead).toMatchObject({ stage: "new", score: null });
  expect(firstPage.nextCursor).toBeTruthy();

  filters.set("cursor", firstPage.nextCursor);
  const next = await page.request.get(`/api/leads?${filters}`);
  expect(next.status()).toBe(200);
  const { data: nextPage } = await next.json();
  expect(nextPage.items).toHaveLength(1);
  expect(nextPage.items[0].id).not.toBe(lead.id);
  expect(nextPage.nextCursor).toBeNull();
  filters.set("stage", "lost");
  expect((await page.request.get(`/api/leads?${filters}`)).status()).toBe(400);
  expect((await page.request.get("/api/leads?limit=1&limit=5")).status()).toBe(400);
  expect((await page.request.get(`/api/leads/${randomUUID()}`)).status()).toBe(404);

  const detail = await page.request.get(`/api/leads/${lead.id}`);
  expect(detail.status()).toBe(200);
  expect((await detail.json()).data).toMatchObject({ lead, evidenceIds: [], scores: [] });
  const business = await page.request.get(`/api/businesses/${lead.businessId}`);
  expect(business.status()).toBe(200);
  expect((await business.json()).data).toMatchObject({
    business: { id: lead.businessId, name: lead.businessName },
    sources: ["csv"],
    leads: [lead],
  });

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/leads");
  await page.getByLabel("Business name").fill(fixtureName);
  await page.getByLabel("Stage").selectOption("new");
  await page.getByRole("button", { name: "Apply" }).click();
  const leadLink = page.getByRole("link", { name: lead.businessName });
  await expect(leadLink).toBeVisible();
  await leadLink.click();
  await expect(page.getByRole("heading", { name: "Opportunity score" })).toBeVisible();
  await expect(page.getByText("No score has been recorded for this lead.")).toBeVisible();
  await expect(page.getByText("No observations have been recorded.")).toBeVisible();
  const evidence = page.getByRole("region", { name: "Manual evidence" });
  await evidence
    .getByRole("combobox", { name: /Evidence source/i })
    .selectOption("business_statement");
  const source = "https://directory.example/business/" + suffix;
  await evidence.getByLabel("Evidence source permalink").fill(source);
  await evidence
    .getByLabel("Verification notes")
    .fill("Synthetic business statement documents absence of a website.");
  await evidence.getByRole("button", { name: "Submit evidence" }).click();
  await expect(evidence.getByText("No website · Pending")).toBeVisible();
  await expect(evidence.getByText(source)).toBeVisible();
  const leadPath = `/api/leads/${lead.id}`;
  const invalid = await page.request.patch(leadPath, {
    data: { stage: "won", expectedUpdatedAt: lead.updatedAt },
  });
  expect(invalid.status()).toBe(409);
  expect((await invalid.json()).error.code).toBe("INVALID_TRANSITION");

  await page.getByLabel("Next stage").selectOption("qualified");
  await page.getByRole("button", { name: "Update stage" }).click();
  await expect(
    page.getByLabel("Next stage").getByRole("option", { name: "contacted" }),
  ).toBeAttached();

  const stale = await page.request.patch(leadPath, {
    data: { notes: "Stale edit", expectedUpdatedAt: lead.updatedAt },
  });
  expect(stale.status()).toBe(409);
  expect((await stale.json()).error.code).toBe("STALE_VERSION");
  const current = (await (await page.request.get(leadPath)).json()).data.lead;
  const unconfirmed = await page.request.patch(leadPath, {
    data: { stage: "contacted", expectedUpdatedAt: current.updatedAt },
  });
  expect(unconfirmed.status()).toBe(409);
  expect((await unconfirmed.json()).error.code).toBe("INVALID_TRANSITION");

  const editor = page.getByRole("region", { name: "Manage lead" });
  const assignment = editor.getByLabel("Assigned to");
  await assignment.selectOption({ index: 1 });
  const assigneeId = await assignment.inputValue();
  await editor
    .getByRole("textbox", { name: "Notes", exact: true })
    .fill("Follow the synthetic lead through qualification.");
  await page.getByRole("button", { name: "Save details" }).click();
  await expect
    .poll(async () => (await (await page.request.get(leadPath)).json()).data.lead.assignedTo)
    .toBe(assigneeId);
  await page.reload();
  await expect(editor.getByRole("textbox", { name: "Notes", exact: true })).toHaveValue(
    "Follow the synthetic lead through qualification.",
  );
  await page.getByLabel("Next stage").selectOption("contacted");
  await page
    .getByRole("checkbox", { name: "I confirm that I already contacted this lead." })
    .check();
  await page.getByRole("button", { name: "Update stage" }).click();
  await expect(
    page.getByLabel("Next stage").getByRole("option", { name: "replied" }),
  ).toBeAttached();

  if (process.env.LEADFORGE_E2E_EVIDENCE_APPROVER === "1") {
    await evidence
      .getByLabel("Maintainer decision notes")
      .fill("Verified the synthetic statement and fixture source usage.");
    await evidence.getByRole("button", { name: "Approve and publish score" }).click();
    await expect(evidence.getByText("No website · approved")).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Opportunity score" }).getByText("65 / 100"),
    ).toBeVisible();
    const history = await page.request.get(`/api/leads/${lead.id}/analyses`);
    expect(history.status()).toBe(200);
    const { data: result } = await history.json();
    expect(result.items[0]).toMatchObject({
      score: { score: 65, factors: [{ key: "no_website", points: 65 }] },
      evidence: [{ source: "maintainer_verified" }],
    });
    expect(JSON.stringify(result)).not.toContain(source);
    const historyPanel = page.getByRole("region", { name: "Analysis history" });
    await expect(historyPanel.getByText("Automated analysis unavailable")).toBeVisible();
    await expect(historyPanel.getByRole("button", { name: /^Request/ })).toHaveCount(0);
  }

  await page.getByLabel("Next stage").selectOption("archived");
  await page.getByRole("button", { name: "Update stage" }).click();
  await expect(page.getByText("This lead is in a terminal stage.")).toBeVisible();
  const terminalLead = (await (await page.request.get(leadPath)).json()).data.lead;
  const terminalTransition = await page.request.patch(leadPath, {
    data: { stage: "qualified", expectedUpdatedAt: terminalLead.updatedAt },
  });
  expect(terminalTransition.status()).toBe(409);
  expect((await terminalTransition.json()).error.code).toBe("INVALID_TRANSITION");

  await page.getByRole("link", { name: "View business profile" }).click();
  await expect(page.getByRole("heading", { name: lead.businessName })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Associated leads" })).toBeVisible();
});
