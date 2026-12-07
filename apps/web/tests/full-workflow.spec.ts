import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

// One synthetic lead through Discovery → Intelligence → Outreach → CRM conversion, using only the UI.
const email = process.env.LEADFORGE_E2E_ACTIVE_EMAIL;
const password = process.env.LEADFORGE_E2E_PASSWORD;
const approver = process.env.LEADFORGE_E2E_EVIDENCE_APPROVER === "1";

async function wonCount(page: Page) {
  await page.goto("/outreach");
  const label = page.getByText("Clients won", { exact: true });
  await expect(label).toBeVisible();
  return Number(await label.locator("xpath=following-sibling::dd[1]").innerText());
}

async function advance(page: Page, stage: string, confirmContact = false) {
  await page.getByLabel("Next stage").selectOption(stage);
  if (confirmContact) {
    await page
      .getByRole("checkbox", { name: "I confirm that I already contacted this lead." })
      .check();
  }
  await page.getByRole("button", { name: "Update stage" }).click();
}

test("a discovered lead is scored, contacted manually and converted", async ({ page }) => {
  test.skip(
    !email || !password || !approver,
    "Requires a disposable local active account that is the evidence approver.",
  );
  test.setTimeout(150_000);
  const suffix = randomUUID().slice(0, 8);
  const business = `Workflow Studio ${suffix}`;

  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const wonBefore = await wonCount(page);

  // Discovery: create, activate and import one reviewed CSV row.
  await page.goto("/discovery");
  await page.getByLabel("Campaign name").fill(`Workflow ${suffix}`);
  await page.getByLabel("Niche").fill("Design studios");
  await page.getByLabel("Industry").selectOption("professional-services");
  await page.getByLabel("Source").selectOption("csv");
  await page.getByLabel("Target locations").fill("Example City");
  await page.getByRole("button", { name: "Create draft campaign" }).click();
  await expect(page).toHaveURL(/\/discovery\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Activate" }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  const csv = join(tmpdir(), `leadforge-workflow-${suffix}.csv`);
  writeFileSync(csv, `external_id,name,city\nwf-${suffix},${business},Example City\n`);
  await page.getByLabel("CSV file").setInputFiles(csv);
  await page.getByRole("button", { name: "Import 1 businesses" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Import succeeded: 1 admitted" }),
  ).toBeVisible();

  // Intelligence: find the lead, submit evidence, approve it and see the published score.
  await page.goto("/leads");
  await page.getByLabel("Business name").fill(business);
  await page.getByRole("button", { name: "Apply" }).click();
  await page.getByRole("link", { name: business }).click();
  await expect(page).toHaveURL(/\/leads\/[0-9a-f-]{36}$/);
  const leadUrl = page.url();
  const evidence = page.getByRole("region", { name: "Manual evidence" });
  await evidence
    .getByRole("combobox", { name: /Evidence source/i })
    .selectOption("business_statement");
  await evidence
    .getByLabel("Evidence source permalink")
    .fill(`https://directory.example/business/${suffix}`);
  await evidence
    .getByLabel("Verification notes")
    .fill("Synthetic business statement documents absence of a website.");
  await evidence.getByRole("button", { name: "Submit evidence" }).click();
  await evidence
    .getByLabel("Maintainer decision notes")
    .fill("Verified the synthetic statement and fixture source usage.");
  await evidence.getByRole("button", { name: "Approve and publish score" }).click();
  await expect(
    page.getByRole("region", { name: "Opportunity score" }).getByText("65 / 100"),
  ).toBeVisible();

  // Outreach: the draft uses the approved Intelligence factor, then manual handoff and reply.
  await page.getByRole("link", { name: "Outreach", exact: true }).click();
  await page.getByLabel("Find a lead").fill(business);
  await page.getByRole("button", { name: "Search" }).click();
  await page
    .getByRole("region", { name: "Start a draft" })
    .getByRole("link", { name: business })
    .click();
  const generate = page.getByRole("region", { name: "Start a draft" });
  await generate.getByRole("textbox", { name: "Recipient" }).fill(`owner-${suffix}@example.test`);
  await generate.getByRole("button", { name: "Generate draft" }).click();
  const card = page.getByRole("article", { name: `Outreach for ${business}` });
  await expect(card.getByLabel("Saved message")).toContainText("planning a simple first website");
  await card
    .getByRole("textbox", { name: "Consent basis" })
    .fill("Synthetic recipient asked for a website proposal in the test fixture.");
  await card.getByRole("button", { name: "Record consent" }).click();
  await card.getByRole("checkbox", { name: "I reviewed this exact message and recipient" }).check();
  await card.getByRole("button", { name: "Approve version" }).click();
  await card.getByRole("button", { name: "Claim handoff" }).click();
  await card.getByRole("checkbox", { name: "I sent this message outside LeadForge" }).check();
  await card.getByRole("button", { name: "Mark sent" }).click();
  await expect(card.getByText("Version 1 · Sent manually")).toBeVisible();
  await card
    .getByLabel("Follow-up date (9 am IST)")
    .fill(new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10));
  await card.getByRole("button", { name: "Save reminder" }).click();
  const followups = page.getByRole("region", { name: "Follow-ups" });
  await expect(followups.getByRole("link", { name: business })).toBeVisible();
  await card.getByRole("button", { name: "Record reply" }).click();
  await expect(followups.getByRole("link", { name: business })).toHaveCount(0);

  // CRM: record the conversation outcome through the existing lead lifecycle.
  await page.goto(leadUrl);
  for (const [stage, contact] of [
    ["qualified", false],
    ["contacted", true],
    ["replied", false],
    ["interested", false],
    ["proposal_sent", false],
    ["won", false],
  ] as const) {
    await advance(page, stage, contact);
    if (stage !== "won") {
      await expect(page.getByLabel("Next stage")).not.toHaveValue(stage);
    }
  }
  await expect(page.getByText("This lead is in a terminal stage.")).toBeVisible();

  expect(await wonCount(page)).toBeGreaterThanOrEqual(wonBefore + 1);
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: /Welcome back/ })).toBeVisible();
});
