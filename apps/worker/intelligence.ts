import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { analyzeWebsite } from "../web/src/features/lead-intelligence/server/analyze-website";
import type { WebsiteObservation } from "../web/src/features/lead-intelligence/server/website-observation";

type Claim = {
  job_id: string;
  lease_id: string;
  analysis_id: string;
  lead_id: string;
  request_id: string;
  website_url: string | null;
};

const roleCheck = `do $$
begin
  if not pg_has_role(current_user, 'leadforge_intelligence_worker', 'MEMBER')
    or exists (select 1 from pg_roles where rolname = current_user and (rolsuper or rolbypassrls or rolcreaterole))
    or has_table_privilege(current_user, 'public.leads', 'UPDATE')
    or has_table_privilege(current_user, 'public.phase2_jobs', 'UPDATE') then
    raise exception 'Expected a restricted Intelligence worker login';
  end if;
end
$$;`;

async function query(sql: string, args: Record<string, string> = {}) {
  return new Promise<string>((resolve, reject) => {
    const env = { ...process.env };
    delete env.PGHOSTADDR;
    delete env.PGSERVICE;
    const container = env.LEADFORGE_FIXTURE_PSQL_CONTAINER;
    const executable = container ? "docker" : (env.LEADFORGE_PSQL ?? "psql");
    const prefix = container ? ["exec", "-i", "--env", "PGPASSWORD", container, "psql"] : [];
    const command = spawn(
      executable,
      [
        ...prefix,
        "-X",
        "-qAtw",
        "-v",
        "ON_ERROR_STOP=1",
        "-v",
        "VERBOSITY=sqlstate",
        "-h",
        container ? "127.0.0.1" : env.PGHOST!,
        "-p",
        container ? "5432" : env.PGPORT!,
        "-U",
        env.PGUSER!,
        "-d",
        env.PGDATABASE!,
        ...Object.entries(args).flatMap(([key, value]) => ["-v", `${key}=${value}`]),
      ],
      {
        env,
        windowsHide: true,
        stdio: ["pipe", "pipe", "pipe"],
        signal: AbortSignal.timeout(15000),
      },
    );
    let stdout = "";
    command.stdout.setEncoding("utf8");
    command.stdout.on("data", (value: string) => {
      stdout += value;
      if (stdout.length > 8192) command.kill();
    });
    let databaseCode: string | undefined;
    command.stderr.setEncoding("utf8");
    command.stderr.on("data", (value: string) => {
      databaseCode ??= /(?:ERROR|FATAL):\s+([A-Z0-9]{5})\b/.exec(value)?.[1];
    });
    command.stdin.on("error", reject);
    command.once("error", reject);
    command.once("close", (code) => {
      if (code === 0) resolve(stdout.trim());
      else
        reject(
          new Error(
            `Restricted Intelligence database operation failed (${databaseCode ?? code ?? "signal"})`,
          ),
        );
    });
    command.stdin.end(`${roleCheck}\n${sql}\n`);
  });
}

async function fixtureObservation(url: string | null): Promise<WebsiteObservation> {
  if (url === "https://analysis-fixture.example.invalid/") {
    return { status: "broken", sourceUrl: url, httpStatus: 404 };
  }
  return { status: "unavailable", reason: url ? "unsafe_destination" : "missing_url" };
}

async function runOnce(fixture: boolean) {
  const line = await query("select row_to_json(c) from leadforge_private.intelligence_claim() c;");
  if (!line) return false;
  const claim: Claim = JSON.parse(line);
  const evidenceId = randomUUID();
  const result = await analyzeWebsite(
    {
      leadId: claim.lead_id,
      analysisId: claim.analysis_id,
      evidenceId,
      requestId: claim.request_id,
      websiteUrl: claim.website_url,
    },
    fixture ? fixtureObservation : undefined,
  );
  const { website, intelligence } = result;
  const opportunity = intelligence.ok ? intelligence.opportunity : null;
  const transient =
    website.status === "unavailable" &&
    ["transport_failure", "timeout", "busy"].includes(website.reason);
  if (transient || !opportunity?.ok) {
    await query("select leadforge_private.intelligence_complete(:'job', :'lease', :'outcome');", {
      job: claim.job_id,
      lease: claim.lease_id,
      outcome:
        transient || (opportunity && !opportunity.ok && opportunity.code === "PROVIDER_ERROR")
          ? "retry"
          : "failed",
    });
    return true;
  }
  await query(
    `select leadforge_private.intelligence_complete(
    :'job', :'lease', 'succeeded', :'observation', nullif(:'reason',''), nullif(:'url',''),
    nullif(:'status','')::integer, nullif(:'evidence','')::uuid, :'summary', :'references'::uuid[]
  );`,
    {
      job: claim.job_id,
      lease: claim.lease_id,
      observation: website.status,
      reason: website.status === "unavailable" ? website.reason : "",
      url: website.status === "unavailable" ? "" : website.sourceUrl,
      status: website.status === "unavailable" ? "" : String(website.httpStatus),
      evidence: website.status === "unavailable" ? "" : evidenceId,
      summary: opportunity.value.summary,
      references: `{${opportunity.value.evidenceIds.join(",")}}`,
    },
  );
  return true;
}

async function main() {
  const mode = process.env.LEADFORGE_INTELLIGENCE_MODE;
  const fixture = mode === "fixture";
  const container = process.env.LEADFORGE_FIXTURE_PSQL_CONTAINER;
  if (
    !process.env.PGHOST ||
    !process.env.PGUSER ||
    !/^\w+$/.test(process.env.PGDATABASE ?? "") ||
    !/^\d{1,5}$/.test(process.env.PGPORT ?? "") ||
    (container && (!fixture || !/^supabase_db_[\w-]+$/.test(container))) ||
    (fixture && !["127.0.0.1", "::1"].includes(process.env.PGHOST)) ||
    (!fixture && (mode !== "public" || process.env.LEADFORGE_INTELLIGENCE_EGRESS_READY !== "1"))
  ) {
    throw new Error(
      "Configure a scoped worker login and either loopback fixture mode or approved isolated egress",
    );
  }
  if (process.argv.includes("--watch")) {
    for (;;) {
      try {
        if (await runOnce(fixture)) continue;
      } catch (error) {
        const message =
          error instanceof Error &&
          error.message.startsWith("Restricted Intelligence database operation failed")
            ? error.message
            : "Intelligence worker operation failed";
        console.error(message);
      }
      await delay(3000);
    }
  }
  await runOnce(fixture);
}

void main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
