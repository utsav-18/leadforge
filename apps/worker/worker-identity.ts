export function expectedWorkerRole(
  username: string | undefined,
  hostname: string | undefined,
  port: string | undefined,
): string | null {
  const parsed = /^([A-Za-z0-9_]{1,63})(?:\.([a-z0-9]{20}))?$/.exec(username ?? "");
  if (!parsed || parsed[0] !== username) return null;

  const pooler = /^[a-z0-9-]+\.pooler\.supabase\.com$/i.test(hostname ?? "");
  if (pooler !== Boolean(parsed[2]) || (pooler && port !== "5432")) return null;
  return parsed[1] ?? null;
}
