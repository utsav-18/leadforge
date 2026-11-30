"use client";

import { createBrowserClient } from "@supabase/ssr";

import type { Database } from "@leadforge/database";

import { getSupabaseConfig } from "./config";

export function createBrowserSupabaseClient() {
  const config = getSupabaseConfig();
  if (!config) throw new Error("LeadForge authentication configuration is missing or invalid.");
  return createBrowserClient<Database>(config.url, config.key);
}
