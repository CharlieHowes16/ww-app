import { googleHttpStatus } from "@/lib/errors";
import { finishUpload } from "@/lib/google";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { token?: string };
  try {
    const result = await finishUpload(String(body.token || ""));
    return Response.json({ ok: true, ...result });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not finish the upload.";
    return Response.json({ error }, { status: googleHttpStatus(error, 400) });
  }
}
