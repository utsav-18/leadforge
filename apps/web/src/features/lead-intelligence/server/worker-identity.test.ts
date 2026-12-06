import { describe, expect, it } from "vitest";
import { expectedWorkerRole } from "../../../../../worker/worker-identity";

const pooler = "aws-0-ap-south-1.pooler.supabase.com";
const role = "leadforge_intelligence_login";
const projectRef = "abcdefghijklmnopqrst";
const username = `${role}.${projectRef}`;

describe("Intelligence worker identity", () => {
  it("uses the custom login as the expected PostgreSQL identity through the session pooler", () => {
    expect(expectedWorkerRole(username, pooler, "5432")).toBe(role);
  });

  it("keeps direct and loopback logins working", () => {
    expect(expectedWorkerRole(role, "db.example.com", "5432")).toBe(role);
    expect(expectedWorkerRole(role, "127.0.0.1", "55322")).toBe(role);
  });

  it("rejects the wrong pooler endpoint, port, or missing project reference", () => {
    expect(expectedWorkerRole(username, `${pooler}.example.com`, "5432")).toBeNull();
    expect(expectedWorkerRole(username, pooler, "6543")).toBeNull();
    expect(expectedWorkerRole(role, pooler, "5432")).toBeNull();
  });

  it.each([
    `-${username}`,
    `${username}@supabase.com`,
    `${username}.extra`,
    `${role}.short`,
    `${username}\n`,
    `${role}.${projectRef.toUpperCase()}`,
  ])("rejects malformed pooler identity %j", (input) => {
    expect(expectedWorkerRole(input, pooler, "5432")).toBeNull();
  });
});
