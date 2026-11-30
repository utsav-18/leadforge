"use server";

import { redirect } from "next/navigation";

import { createServerSupabaseClient } from "@/lib/supabase/server";

import { loginDestination, loginInput } from "../validation";
import { getActiveProfile } from "./membership";

const loginFailure = {
  error: "Sign-in failed. Check your credentials or contact the team administrator.",
};

export async function login(_state: { error: string }, formData: FormData) {
  const input = loginInput.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!input.success) return { error: "Enter a valid email address and password." };

  const client = await createServerSupabaseClient(true);
  if (!client) return { error: "Sign-in is unavailable. Contact the team administrator." };

  const { data, error } = await client.auth.signInWithPassword(input.data);
  if (error || !data.user) return loginFailure;

  if (!(await getActiveProfile(client, data.user.id))) {
    await client.auth.signOut({ scope: "local" });
    return loginFailure;
  }

  redirect(loginDestination(formData.get("next")));
}

export async function logout() {
  const client = await createServerSupabaseClient(true);
  if (client) {
    const { error } = await client.auth.signOut({ scope: "local" });
    if (error) redirect("/dashboard?logout=failed");
  }
  redirect("/login");
}
