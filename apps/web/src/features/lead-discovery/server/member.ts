import { redirect } from "next/navigation";
import { connection } from "next/server";

import { getActiveMemberContext } from "@/features/auth/server/membership";

/**
 * Page-side member lookup for Discovery data components. Like `requireMember`, it opts the render
 * into request time first so session checks never run during prerendering.
 */
export async function requireMemberClient() {
  await connection();
  const member = await getActiveMemberContext();
  if (!member.ok) {
    redirect(member.code === "INACTIVE_MEMBER" ? "/login?access=denied" : "/login");
  }
  return member.client;
}
