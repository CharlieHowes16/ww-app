import { googleHttpStatus } from "@/lib/errors";
import { recordUploadedFile } from "@/lib/google";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    token?: string;
    index?: number;
    folderId?: string;
    fileId?: string;
  };
  try {
    const result = await recordUploadedFile(
      String(body.token || ""),
      Number(body.index),
      String(body.folderId || ""),
      String(body.fileId || ""),
    );
    return Response.json({ ok: true, ...result });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not record that photo.";
    return Response.json({ error }, { status: googleHttpStatus(error, 400) });
  }
}
