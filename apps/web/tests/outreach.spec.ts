import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";

test("outreach requires an active session", async ({ page }) => {
  await page.goto("/outreach");
  await expect(page).toHaveURL(/\/login$/);
});

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

async function createLead(page: Page) {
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
  return { leadId: leadPage.items[0].id as string, business, suffix };
}

test("an active member can approve and record a manual send without a worker", async ({ page }) => {
  const email = process.env.LEADFORGE_E2E_ACTIVE_EMAIL;
  const password = process.env.LEADFORGE_E2E_PASSWORD;
  test.skip(!email || !password, "Requires a disposable local account.");
  test.setTimeout(90_000);
  await signIn(page, email!, password!);
  const { leadId, business, suffix } = await createLead(page);
  await page.setViewportSize({ width: 390, height: 840 });
  await page.goto(`/outreach?lead=${leadId}`);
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
  await expect(card.getByRole("button", { name: "Claim handoff" })).toHaveCount(0);
  await card.getByRole("checkbox", { name: "I reviewed this exact message and recipient" }).check();
  await card.getByRole("button", { name: "Approve version" }).click();
  await card.getByRole("button", { name: "Claim handoff" }).click();
  await expect(card.getByRole("button", { name: "Copy approved message" })).toBeVisible();
  await expect(card.getByText("Edit draft", { exact: true })).toHaveCount(0);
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

test("concurrent claims have one owner and late suppression permits only historical reconciliation", async ({
  page,
}) => {
  const email = process.env.LEADFORGE_E2E_ACTIVE_EMAIL;
  const secondEmail = process.env.LEADFORGE_E2E_OUTREACH_SECOND_EMAIL;
  const password = process.env.LEADFORGE_E2E_PASSWORD;
  const url = process.env.LEADFORGE_TEST_SUPABASE_URL;
  const key = process.env.LEADFORGE_TEST_SUPABASE_PUBLISHABLE_KEY;
  test.skip(
    !email || !secondEmail || !password || !url || !key,
    "Requires two disposable active local accounts.",
  );
  test.setTimeout(90_000);
  await signIn(page, email!, password!);
  const { leadId, business, suffix } = await createLead(page);
  const clients = [email!, secondEmail!].map(() =>
    createClient(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } }),
  );
  const [first, second] = clients;
  if (!first || !second) throw new Error("Two clients required");
  for (const [client, address] of [
    [first, email!],
    [second, secondEmail!],
  ] as const)
    expect(
      (await client.auth.signInWithPassword({ email: address, password: password! })).error,
    ).toBeNull();

  async function draft(address: string) {
    const saved = await first!.rpc("outreach_save_draft", {
      p_lead: leadId,
      p_channel: "email",
      p_address: address,
      p_subject: "Concurrency fixture",
      p_body: "Synthetic copy",
    });
    expect(saved.error).toBeNull();
    const args = { p_draft: saved.data as string, p_version: 1 };
    expect(
      (
        await first!.rpc("outreach_action", {
          ...args,
          p_action: "consent",
          p_note: "Synthetic recipient granted permission.",
        })
      ).error,
    ).toBeNull();
    expect(
      (await first!.rpc("outreach_action", { ...args, p_action: "approve" })).error,
    ).toBeNull();
    return args;
  }

  const original = await draft(`outreach-${suffix}@example.test`);
  const claims = await Promise.all(
    clients.map((client) => client.rpc("outreach_action", { ...original, p_action: "claim" })),
  );
  expect(claims.filter((claim) => !claim.error)).toHaveLength(1);
  expect(claims.filter((claim) => claim.error?.code === "P0433")).toHaveLength(1);
  const winner = claims[0]?.error ? second : first;
  const loser = claims[0]?.error ? first : second;
  const handoff = (claims.find((claim) => !claim.error)?.data as { handoffId: string }).handoffId;
  const claimArgs = { ...original, p_handoff: handoff };
  expect((await winner.rpc("outreach_action", { ...original, p_action: "claim" })).data).toEqual({
    handoffId: handoff,
  });
  expect((await loser.rpc("outreach_action", { ...claimArgs, p_action: "copy" })).error?.code).toBe(
    "P0433",
  );
  expect((await loser.rpc("outreach_action", { ...claimArgs, p_action: "sent" })).error?.code).toBe(
    "P0433",
  );
  expect(
    (await winner.rpc("outreach_action", { ...claimArgs, p_action: "copy" })).data,
  ).toMatchObject({ body: "Synthetic copy" });
  const finishes = await Promise.all(
    [1, 2].map(() => winner.rpc("outreach_action", { ...claimArgs, p_action: "sent" })),
  );
  expect(finishes.every((result) => !result.error)).toBe(true);
  const workspace = await first.rpc("outreach_workspace", { p_lead: leadId });
  expect((workspace.data as { history: unknown[] }).history).toHaveLength(1);
  const completionEvents = await first
    .from("events")
    .select("id")
    .eq("lead_id", leadId)
    .eq("event_type", "outreach.delivery.recorded");
  expect(completionEvents.error).toBeNull();
  expect(completionEvents.data).toHaveLength(1);

  const late = await draft(`late-${suffix}@example.test`);
  const claim = await first.rpc("outreach_action", { ...late, p_action: "claim" });
  expect(claim.error).toBeNull();
  const lateArgs = { ...late, p_handoff: (claim.data as { handoffId: string }).handoffId };
  const when = (await first.rpc("outreach_workspace", { p_lead: leadId })).data as {
    drafts: { id: string; prepared_at: string }[];
  };
  const preparedAt = when.drafts.find((item) => item.id === late.p_draft)?.prepared_at;
  expect(preparedAt).toBeTruthy();
  expect(
    (await second.rpc("outreach_action", { ...late, p_action: "opted_out" })).error,
  ).toBeNull();
  expect((await first.rpc("outreach_action", { ...lateArgs, p_action: "copy" })).error?.code).toBe(
    "P0430",
  );
  expect((await first.rpc("outreach_action", { ...lateArgs, p_action: "sent" })).error?.code).toBe(
    "P0430",
  );
  await page.goto(`/outreach?lead=${leadId}`);
  const card = page
    .getByRole("article", { name: `Outreach for ${business}` })
    .filter({ hasText: "Reconciliation required" });
  await expect(card.getByText("Recipient is on the do-not-contact list.")).toBeVisible();
  await expect(card.getByRole("button", { name: "Copy approved message" })).toHaveCount(0);
  const localTime = new Date(Date.parse(preparedAt!) + 330 * 60_000).toISOString().slice(0, 19);
  await card.getByLabel("Reported send time (IST)").fill(localTime);
  await card
    .getByLabel("Resolution reason")
    .fill("Verified the earlier synthetic send in sent items.");
  await card.getByRole("checkbox", { name: "I verified this outcome outside LeadForge" }).check();
  await card.getByRole("button", { name: "Record historical send" }).click();
  await expect(page.getByRole("region", { name: "Contact history" })).toContainText(
    "Reconciled user-reported send",
  );
});
