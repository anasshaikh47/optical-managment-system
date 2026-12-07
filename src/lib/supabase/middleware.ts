import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const DEFAULT_SUPABASE_URL = "https://lnwqzandufvjywgqbivj.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxud3F6YW5kdWZ2anl3Z3FiaXZqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM3MDY3MTIsImV4cCI6MjEwOTI4MjcxMn0.1S0yanvEFdgveFxL2QPvlhEf4cWGgbwX5zYbF9lk2U8";
const SUPABASE_AUTH_TIMEOUT_MS = 2500;

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const authCookie =
    request.cookies.get("sb-access-token") ||
    request.cookies.get("supabase-auth-token") ||
    request.cookies.getAll().find((c) => c.name.includes("-auth-token"));

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL;

  const rawKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const supabaseAnonKey =
    (rawKey && !rawKey.includes("placeholder") ? rawKey : "") ||
    DEFAULT_SUPABASE_ANON_KEY;

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // Strict timeout around Supabase auth check so cold-starting/slow Supabase never triggers a 504
  let user = null;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  try {
    const authResult = await Promise.race([
      supabase.auth.getUser().then(({ data: { user: authUser } }) => ({
        user: authUser,
        timedOut: false as const,
      })),
      new Promise<{ user: null; timedOut: true }>((resolve) => {
        timeoutId = setTimeout(() => {
          resolve({ user: null, timedOut: true });
        }, SUPABASE_AUTH_TIMEOUT_MS);
      }),
    ]);
    user = authResult.user;
  } catch {
    user = null;
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }

  return { supabaseResponse, user, hasAuthCookie: !!authCookie };
}
