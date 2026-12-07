import { NextResponse, type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";

const MIDDLEWARE_AUTH_TIMEOUT_MS = 3000;

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Static assets, API routes, and auth callback bypass
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/auth/callback") ||
    pathname.includes(".") ||
    pathname === "/manifest.json" ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  try {
    // Update session and retrieve authenticated user with strict 3000ms timeout
    const { supabaseResponse, user, hasAuthCookie } = await Promise.race([
      updateSession(request),
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(new Error("Middleware auth verification timed out"));
        }, MIDDLEWARE_AUTH_TIMEOUT_MS);
      }),
    ]);

    const isAuthenticated = !!user || hasAuthCookie;
    const isLoginPage = pathname === "/login";
    const isSwitchAccount =
      isLoginPage && request.nextUrl.searchParams.get("switch") === "true";

    // If user is not authenticated and trying to access dashboard/pos/protected pages
    if (!isAuthenticated && !isLoginPage) {
      const loginUrl = new URL("/login", request.url);
      loginUrl.searchParams.set("redirect", pathname);
      return NextResponse.redirect(loginUrl);
    }

    // If user is already authenticated and visits /login, redirect to dashboard
    if (isAuthenticated && isLoginPage && !isSwitchAccount) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }

    return supabaseResponse;
  } catch (error) {
    console.warn("Middleware auth timeout/error fallback:", error);
    return NextResponse.next();
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.json|api/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
