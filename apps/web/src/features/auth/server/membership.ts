import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { z } from "zod";

import { createServerSupabaseClient } from "@/lib/supabase/server";

type ServerClient = NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>;

const activeProfile = z.object({ display_name: z.string(), is_active: z.literal(true) });

export async function getActiveProfile(client: ServerClient, userId: string) {
  const { data, error } = await client
    .from("profiles")
    .select("display_name, is_active")
    .eq("id", userId)
    .eq("is_active", true)
    .maybeSingle();

  if (error) return null;
  const profile = activeProfile.safeParse(data);
  return profile.success ? profile.data : null;
}

export const requireMember = cache(async () => {
  await connection();
  const client = await createServerSupabaseClient();
  if (!client) redirect("/login");

  const { data, error } = await client.auth.getUser();
  if (error || !data.user) redirect("/login");

  const profile = await getActiveProfile(client, data.user.id);
  if (!profile) redirect("/login?access=denied");

  return { displayName: profile.display_name, email: data.user.email };
});
