import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { analyzeWebsite } from "../web/src/features/lead-intelligence/server/analyze-website";
import type { WebsiteObservation } from "../web/src/features/lead-intelligence/server/website-observation";
import { configuredIntelligenceResolvers } from "../web/src/features/lead-intelligence/server/website-transport";
import { expectedWorkerRole } from "./worker-identity";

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
  if current_user <> session_user or current_user::text <> :'workerrole'
    or not pg_has_role(current_user, 'leadforge_intelligence_worker', 'USAGE')
    or exists (select 1 from pg_roles where rolname = current_user
      and (not rolcanlogin or rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication))
    or exists (select 1 from pg_auth_members m join pg_roles r on r.oid = m.roleid
      where m.member = current_user::regrole
        and (r.rolname <> 'leadforge_intelligence_worker' or m.admin_option))
    or exists (select 1 from pg_class t join pg_namespace n on n.oid = t.relnamespace
      where n.nspname in ('public','leadforge_private','auth') and t.relkind in ('r','p','v','m','f')
        and (has_any_column_privilege(current_user, t.oid, 'SELECT,INSERT,UPDATE,REFERENCES')
          or has_table_privilege(current_user, t.oid, 'DELETE,TRUNCATE,TRIGGER'))) then
    raise exception 'Expected a restricted Intelligence worker login';
  end if;
end
$$;`;

async function query(workerRole: string, sql: string, args: Record<string, string> = {}) {
  return new Promise<string>((resolve, reject) => {
    const env = { ...process.env };
    delete env.PGHOSTADDR;
    delete env.PGSERVICE;
    delete env.PGOPTIONS;
    if (env.LEADFORGE_INTELLIGENCE_MODE === "public") env.PGSSLMODE = "verify-full";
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
    // Base64 keeps untrusted values out of argv and SQL string syntax.
    const statement = `${roleCheck}\n${sql}`.replace(/:'([a-z]+)'/g, (_, key: string) => {
      const arg = key === "workerrole" ? workerRole : args[key];
      if (arg === undefined) throw new Error("Missing Intelligence database parameter");
      const encoded = Buffer.from(arg, "utf8").toString("base64");
      return `convert_from(decode('${encoded}','base64'),'UTF8')`;
    });
    command.stdin.end(
      `begin; set local search_path = pg_catalog; set local statement_timeout = '12s'; set local lock_timeout = '4s';\n${statement}\ncommit;\n`,
    );
  });
}

async function fixtureObservation(url: string | null): Promise<WebsiteObservation> {
  if (url === "https://analysis-fixture.example.invalid/") {
    return { status: "broken", sourceUrl: url, httpStatus: 404 };
  }
  return { status: "unavailable", reason: url ? "unsafe_destination" : "missing_url" };
}

async function runOnce(fixture: boolean, workerRole: string) {
  const line = await query(
    workerRole,
    "select row_to_json(c) from leadforge_private.intelligence_claim() c;",
  );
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
    await query(
      workerRole,
      "select leadforge_private.intelligence_complete(:'job'::uuid, :'lease'::uuid, :'outcome');",
      {
        job: claim.job_id,
        lease: claim.lease_id,
        outcome:
          transient || (opportunity && !opportunity.ok && opportunity.code === "PROVIDER_ERROR")
            ? "retry"
            : "failed",
      },
    );
    return true;
  }
  await query(
    workerRole,
    `select leadforge_private.intelligence_complete(
    :'job'::uuid, :'lease'::uuid, 'succeeded', :'observation', nullif(:'reason',''), nullif(:'url',''),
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
  const workerRole = expectedWorkerRole(process.env.PGUSER, process.env.PGHOST, process.env.PGPORT);
  if (
    !/^(?:[a-zA-Z0-9.-]+|::1)$/.test(process.env.PGHOST ?? "") ||
    !workerRole ||
    !/^\w+$/.test(process.env.PGDATABASE ?? "") ||
    !/^\d{1,5}$/.test(process.env.PGPORT ?? "") ||
    (container && (!fixture || !/^supabase_db_[\w-]+$/.test(container))) ||
    (fixture && !["127.0.0.1", "::1"].includes(process.env.PGHOST ?? "")) ||
    (!fixture &&
      (mode !== "public" ||
        process.env.LEADFORGE_INTELLIGENCE_EGRESS_READY !== "1" ||
        !configuredIntelligenceResolvers()))
  ) {
    throw new Error(
      "Configure a scoped worker login and either loopback fixture mode or approved isolated egress",
    );
  }
  if (process.argv.includes("--watch")) {
    for (;;) {
      try {
        if (await runOnce(fixture, workerRole)) continue;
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
  await runOnce(fixture, workerRole);
}

void main().catch((error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
