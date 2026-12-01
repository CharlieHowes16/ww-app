import { finishUpload } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { token?: string };
  try {
    const result = await finishUpload(String(body.token || ""));
    return Response.json({ ok: true, ...result });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Could not finish the upload." }, { status: 400 });
  }
}
