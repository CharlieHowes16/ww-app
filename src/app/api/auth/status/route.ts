import { googleReady, readConfig } from "@/lib/config";
import { openSession, readCookie } from "@/lib/session";

export async function GET(request: Request) {
  const config = readConfig();
  const token = readCookie(request.headers.get("cookie"));
  let mode: "owner" | "demo" | null = null;
  if (!config.password && token === "demo") mode = "demo";
  else if (config.password && config.sessionSecret) {
    const session = await openSession(token, config.sessionSecret);
    if (session?.sub === "owner") mode = "owner";
  }
  return Response.json({
    authenticated: Boolean(mode),
    mode,
    demoAvailable: !config.password,
    google: googleReady(config),
  });
}
