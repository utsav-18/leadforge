import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";

import type { Database } from "@leadforge/database";
import { getSupabaseConfig } from "@/lib/supabase/config";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const config = getSupabaseConfig();

  let hasVerifiedSession = false;
  if (config) {
    const supabase = createServerClient<Database>(config.url, config.key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (updates, headers) => {
          for (const { name, value } of updates) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of updates) {
            response.cookies.set(name, value, options);
          }
          for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
        },
      },
    });
    const { data, error } = await supabase.auth.getClaims();
    hasVerifiedSession = !error && typeof data?.claims.sub === "string";
  }

  if (
    !hasVerifiedSession &&
    protectedPages.some((path) => request.nextUrl.pathname.startsWith(path)) &&
    (request.method === "GET" || request.method === "HEAD")
  ) {
    const login = NextResponse.redirect(new URL("/login", request.url));
    for (const cookie of response.cookies.getAll()) login.cookies.set(cookie);
    response = login;
  }

  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

const protectedPages = ["/dashboard", "/discovery", "/leads", "/businesses", "/outreach"];

// API routes are matched so sessions refresh; they authorize themselves and return JSON errors.
export const config = {
  matcher: [
    "/login",
    "/dashboard/:path*",
    "/discovery/:path*",
    "/leads/:path*",
    "/businesses/:path*",
    "/outreach/:path*",
    "/api/campaigns/:path*",
    "/api/discovery-runs/:path*",
    "/api/leads/:path*",
    "/api/businesses/:path*",
  ],
};
