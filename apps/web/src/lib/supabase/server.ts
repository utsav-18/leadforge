import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

import type { Database } from "@leadforge/database";

import { getSupabaseConfig } from "./config";

export async function createServerSupabaseClient(writable = false) {
  const config = getSupabaseConfig();
  if (!config) return null;
  const cookieStore = await cookies();

  return createServerClient<Database>(config.url, config.key, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (updates) => {
        // Proxy handles refresh on requests rendered by Server Components.
        if (writable) {
          for (const { name, value, options } of updates) cookieStore.set(name, value, options);
        }
      },
    },
  });
}
