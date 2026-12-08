import { fetchDeadline, NET } from "./fetch-deadline";
import { PHOTO_MAX_UPLOAD_BYTES, photoTooBigMessage } from "./photo-prep";

export type DriveSession = {
  folderId: string;
  label: string;
  name: string;
  url: string;
  fileId: string;
  done: boolean;
};

export type SendResult = { token: string; via: "drive" | "server" };

type FetchImpl = typeof fetch;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function readUploadError(res: Response): Promise<string> {
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = asRecord(JSON.parse(text));
  } catch {
    parsed = {};
  }
  const message = typeof parsed.error === "string" ? parsed.error : "";
  if (message) return message;
  if (res.status === 413 || /payload too large|entity too large|function_payload/i.test(text)) {
    return "That photo is too large to send through the server (413). Compress it under 1 MB and try again. Your photos are still selected.";
  }
  if (res.status === 504 || res.status === 408) {
    return "The upload timed out before it finished. Your photos are still selected. Send again to continue.";
  }
  if (res.status === 429) {
    return "Google is rate limiting requests. Your photos are still selected. Wait a moment, then send again.";
  }
  return `The upload failed (${res.status}). Your photos are still selected.`;
}

async function postJson(
  fetchImpl: FetchImpl,
  url: string,
  body: unknown,
  label: string,
  timeoutMs: number,
): Promise<{ res: Response; json: Record<string, unknown> }> {
  const res = await fetchDeadline(
    url,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
    { timeoutMs, label, fetchImpl },
  );
  if (!res.ok) throw new Error(await readUploadError(res));
  return { res, json: asRecord(await res.json().catch(() => ({}))) };
}

/**
 * Send one prepared JPEG.
 * Live mode asks the server for a Drive resumable session and PUTs the bytes there,
 * so the photo never passes through the Vercel function. If that PUT cannot leave
 * the browser, the same small JPEG is posted to the server as a fallback.
 */
export async function sendPreparedPhoto(input: {
  token: string;
  index: number;
  blob: Blob;
  fetchImpl?: FetchImpl;
  onPhase?: (phase: "session" | "drive" | "server") => void;
  deadlines?: Partial<Record<"session" | "put" | "commit" | "photo", number>>;
}): Promise<SendResult> {
  if (input.blob.size > PHOTO_MAX_UPLOAD_BYTES || input.blob.size < 100) {
    throw new Error(photoTooBigMessage());
  }
  const fetchImpl = input.fetchImpl ?? fetch;
  const deadlines = {
    session: input.deadlines?.session ?? NET.session,
    put: input.deadlines?.put ?? NET.put,
    commit: input.deadlines?.commit ?? NET.commit,
    photo: input.deadlines?.photo ?? NET.photo,
  };
  if (input.token !== "demo") {
    try {
      return await sendDirect(input.token, input.index, input.blob, fetchImpl, deadlines, input.onPhase);
    } catch (err) {
      if (!canFallBack(err)) throw err;
    }
  }
  input.onPhase?.("server");
  const res = await fetchDeadline(
    "/api/upload/photo",
    {
      method: "POST",
      headers: {
        "Content-Type": "image/jpeg",
        "X-Upload-Token": input.token,
        "X-Photo-Index": String(input.index),
        "X-Upload-Mode": "replace",
      },
      body: input.blob,
    },
    { timeoutMs: deadlines.photo, label: "Sending the photo", fetchImpl },
  );
  if (!res.ok) throw new Error(await readUploadError(res));
  const json = asRecord(await res.json().catch(() => ({})));
  return { token: String(json.token || input.token), via: "server" };
}

function canFallBack(err: unknown): boolean {
  if (!(err instanceof Error)) return true;
  if (/rate limiting|too large|not a JPEG|out of range|Refusing|Posted|expired|Sign in/i.test(err.message)) return false;
  return true;
}

async function sendDirect(
  token: string,
  index: number,
  blob: Blob,
  fetchImpl: FetchImpl,
  deadlines: { session: number; put: number; commit: number },
  onPhase?: (phase: "session" | "drive" | "server") => void,
): Promise<SendResult> {
  onPhase?.("session");
  const origin = typeof location === "undefined" ? "" : location.origin;
  const started = await postJson(
    fetchImpl,
    "/api/upload/session",
    { token, index, byteLength: blob.size, origin },
    "Starting the photo upload",
    deadlines.session,
  );
  const sessions = Array.isArray(started.json.sessions) ? (started.json.sessions as DriveSession[]) : [];
  let next = String(started.json.token || token);
  if (!sessions.length) throw new Error("Drive did not start an upload session.");
  for (const session of sessions) {
    if (session.done && session.fileId) continue;
    if (!session.url) throw new Error("Drive did not start an upload session.");
    onPhase?.("drive");
    // No retry here. A hung PUT (Safari CORS preflight that never finishes) must fall back
    // to the server upload instead of sitting on the same request.
    const put = await fetchDeadline(
      session.url,
      {
        method: "PUT",
        headers: {
          "Content-Type": "image/jpeg",
          "Content-Range": `bytes 0-${blob.size - 1}/${blob.size}`,
        },
        body: blob,
      },
      { timeoutMs: deadlines.put, retries: 0, label: "Uploading the photo to Drive", fetchImpl },
    );
    if (!put.ok) throw new Error(await readUploadError(put));
    const meta = asRecord(await put.json().catch(() => ({})));
    const fileId = String(meta.id || "");
    if (!fileId) throw new Error("Drive did not return the new file.");
    const saved = await postJson(
      fetchImpl,
      "/api/upload/commit",
      { token: next, index, folderId: session.folderId, fileId },
      "Saving the photo",
      deadlines.commit,
    );
    next = String(saved.json.token || next);
  }
  return { token: next, via: "drive" };
}
