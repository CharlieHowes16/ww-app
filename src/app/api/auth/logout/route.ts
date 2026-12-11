import { clearSessionCookie, requestIsSecure } from "@/lib/session";

export async function POST(request: Request) {
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearSessionCookie(requestIsSecure(request)) } });
}
