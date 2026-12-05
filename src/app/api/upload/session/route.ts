import { googleHttpStatus } from "@/lib/errors";
import { createUploadSessions } from "@/lib/google";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { token?: string; index?: number; byteLength?: number };
  try {
    const result = await createUploadSessions(String(body.token || ""), Number(body.index), Number(body.byteLength));
    return Response.json({ ok: true, ...result });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not start the photo upload.";
    const status = /still over 1 MB|too large/i.test(error) ? 413 : googleHttpStatus(error, 400);
    return Response.json({ error }, { status });
  }
}
