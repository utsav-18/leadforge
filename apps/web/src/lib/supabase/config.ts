import { z } from "zod";

const schema = z.object({
  url: z.url({ protocol: /^https?$/ }),
  key: z.string().regex(/^sb_publishable_[A-Za-z0-9_-]+$/),
});

export function getSupabaseConfig() {
  const config = schema.safeParse({
    url: process.env.NEXT_PUBLIC_SUPABASE_URL,
    key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  return config.success ? config.data : null;
}
