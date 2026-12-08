import { passwordReady, readConfig } from "@/lib/config";
import { constantTimeEqual, newOwnerSession, requestIsSecure, sealSession, sessionCookie } from "@/lib/session";

const attempts = new Map<string, { count: number; reset: number }>();

export async function POST(request: Request) {
  const config = readConfig();
  const body = (await request.json().catch(() => ({}))) as { password?: string; demo?: boolean };
  if (!config.password) {
    if (body.demo) {
      return Response.json(
        { ok: true, mode: "demo" },
        { headers: { "Set-Cookie": sessionCookie("demo", requestIsSecure(request)) } },
      );
    }
    return Response.json({ error: "Set WW_APP_PASSWORD to open the live books. You can preview the sample." }, { status: 400 });
  }
  if (!passwordReady(config)) {
    return Response.json({ error: "Set WW_SESSION_SECRET as well as the password." }, { status: 500 });
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const current = attempts.get(ip);
  if (current && current.reset > now && current.count >= 8) {
    return Response.json({ error: "Too many attempts. Wait a few minutes." }, { status: 429 });
  }

  const password = String(body.password || "");
  if (!constantTimeEqual(password, config.password)) {
    const next = !current || current.reset <= now ? { count: 1, reset: now + 15 * 60 * 1000 } : { count: current.count + 1, reset: current.reset };
    attempts.set(ip, next);
    return Response.json({ error: "That password does not match." }, { status: 401 });
  }
  attempts.delete(ip);
  const token = await sealSession(newOwnerSession(), config.sessionSecret);
  return Response.json({ ok: true, mode: "live" }, { headers: { "Set-Cookie": sessionCookie(token, requestIsSecure(request)) } });
}
