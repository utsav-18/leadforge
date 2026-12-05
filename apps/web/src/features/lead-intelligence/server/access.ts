import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getActiveMemberContext } from "@/features/auth/server/membership";
import { apiError } from "@/lib/phase2/api-errors";
import type { MemberClient } from "./reads";

export async function requireIntelligenceMember() {
  await connection();
  const member = await getActiveMemberContext();
  if (!member.ok) {
    redirect(member.code === "INACTIVE_MEMBER" ? "/login?access=denied" : "/login");
  }
  return member;
}

export async function withIntelligenceMember(
  handler: (client: MemberClient, requestId: string) => Promise<Response>,
) {
  const requestId = crypto.randomUUID();
  try {
    const member = await getActiveMemberContext();
    if (!member.ok) return apiError(member.code, requestId);
    return await handler(member.client, requestId);
  } catch {
    return apiError("PROVIDER_UNAVAILABLE", requestId);
  }
}

export function intelligenceResponse<T>(data: T) {
  return Response.json({ data }, { headers: { "Cache-Control": "private, no-store" } });
}
