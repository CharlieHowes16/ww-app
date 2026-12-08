import { googleHttpStatus } from "@/lib/errors";
import { addUploadPhoto } from "@/lib/google";
import { PHOTO_MAX_UPLOAD_BYTES, photoTooBigMessage } from "@/lib/photo-prep";
import { isJpeg } from "@/lib/upload";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(request: Request) {
  const length = Number(request.headers.get("content-length") || "0");
  if (length > PHOTO_MAX_UPLOAD_BYTES) {
    return Response.json({ error: photoTooBigMessage() }, { status: 413 });
  }
  const type = request.headers.get("content-type") || "";
  try {
    if (type.includes("application/json")) return await fromJson(request);
    return await fromRaw(request);
  } catch (err) {
    const error = err instanceof Error ? err.message : "Could not save that photo.";
    const status = /still over 1 MB|too large/i.test(error) ? 413 : googleHttpStatus(error, 400);
    return Response.json({ error }, { status });
  }
}

async function fromRaw(request: Request) {
  const token = request.headers.get("x-upload-token") || "";
  const index = Number(request.headers.get("x-photo-index"));
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > PHOTO_MAX_UPLOAD_BYTES) {
    return Response.json({ error: photoTooBigMessage() }, { status: 413 });
  }
  if (!isJpeg(bytes)) return Response.json({ error: "That photo was not a JPEG. Add it again." }, { status: 400 });
  const checkExisting = request.headers.get("x-upload-mode") === "replace";
  const result = await addUploadPhoto(token, index, bytes, checkExisting);
  return Response.json({ ok: true, ...result });
}

async function fromJson(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { token?: string; index?: number; data?: string };
  const token = String(body.token || "");
  const index = Number(body.index);
  const raw = String(body.data || "").replace(/\s+/g, "");
  if (!/^[A-Za-z0-9+/=]+$/.test(raw)) {
    return Response.json({ error: "Photo data was not a JPEG." }, { status: 400 });
  }
  const bytes = Uint8Array.from(Buffer.from(raw, "base64"));
  if (bytes.length > PHOTO_MAX_UPLOAD_BYTES) {
    return Response.json({ error: photoTooBigMessage() }, { status: 413 });
  }
  const result = await addUploadPhoto(token, index, bytes);
  return Response.json({ ok: true, ...result });
}
