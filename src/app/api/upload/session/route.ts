import { googleHttpStatus } from "@/lib/errors";
import { createUploadSessions } from "@/lib/google";
import { acceptedOrigin } from "@/lib/upload-origin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    token?: string;
    index?: number;
    byteLength?: number;
    origin?: string;
  };
  const origin = acceptedOrigin({
    originHeader: request.headers.get("origin"),
    hostHeader: request.headers.get("x-forwarded-host") || request.headers.get("host"),
    claimed: body.origin,
  });
  try {
    const result = await createUploadSessions(String(body.token || ""), Number(body.index), Number(body.byteLength), origin);
    return Response.json({ ok: true, ...result });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not start the photo upload.";
    const status = /still over 1 MB|too large/i.test(error) ? 413 : googleHttpStatus(error, 400);
    return Response.json({ error }, { status });
  }
}
