import { NextResponse, type NextRequest } from "next/server";
import { readConfig } from "@/lib/config";
import { openSession, readCookie } from "@/lib/session";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/api/auth/login" || pathname === "/api/auth/status" || pathname === "/api/version") {
    return NextResponse.next();
  }

  const config = readConfig();
  const token = readCookie(request.headers.get("cookie"));
  let ok = false;
  if (!config.password) ok = token === "demo";
  else if (config.sessionSecret) {
    const session = await openSession(token, config.sessionSecret);
    ok = session?.sub === "owner";
  }

  if (pathname === "/login") {
    if (ok) return NextResponse.redirect(new URL("/", request.url));
    return NextResponse.next();
  }
  if (!ok) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    return NextResponse.redirect(new URL("/login", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons|brand|manifest.webmanifest|sw.js|robots.txt).*)"],
};
