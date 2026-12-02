import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";
const testUrl = process.env.LEADFORGE_TEST_SUPABASE_URL;
const testKey = process.env.LEADFORGE_TEST_SUPABASE_PUBLISHABLE_KEY;
const fixtureCredentials = [
  process.env.LEADFORGE_E2E_ACTIVE_EMAIL,
  process.env.LEADFORGE_E2E_INACTIVE_EMAIL,
  process.env.LEADFORGE_E2E_PASSWORD,
];

if (testUrl || testKey || fixtureCredentials.some(Boolean)) {
  const parsed = testUrl ? URL.parse(testUrl) : null;
  if (
    !parsed ||
    parsed.protocol !== "http:" ||
    !["127.0.0.1", "[::1]"].includes(parsed.hostname) ||
    parsed.username ||
    parsed.password ||
    parsed.pathname !== "/" ||
    parsed.search ||
    parsed.hash ||
    !testKey ||
    !/^sb_publishable_[A-Za-z0-9_-]+$/.test(testKey)
  ) {
    throw new Error(
      "Playwright fixtures require an explicit loopback Supabase URL and publishable key.",
    );
  }
}

export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: "list",
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "node ./node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3100",
    env: {
      LEADFORGE_PLAYWRIGHT: "1",
      NEXT_PUBLIC_SUPABASE_URL: testUrl ?? "",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: testKey ?? "",
    },
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
