import { googleHttpStatus } from "@/lib/errors";
import { addUploadPhoto } from "@/lib/google";
import { isJpeg } from "@/lib/upload";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { token?: string; index?: number; data?: string };
  const token = String(body.token || "");
  const index = Number(body.index);
  const raw = String(body.data || "").replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/=]+$/.test(raw)) return Response.json({ error: "Photo data was not a JPEG." }, { status: 400 });
  const bytes = Uint8Array.from(Buffer.from(raw, "base64"));
  if (!isJpeg(bytes)) return Response.json({ error: "A photo was not a JPEG." }, { status: 400 });
  try {
    const result = await addUploadPhoto(token, index, bytes);
    return Response.json({ ok: true, ...result });
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not save that photo.";
    return Response.json({ error }, { status: googleHttpStatus(error, 400) });
  }
}
