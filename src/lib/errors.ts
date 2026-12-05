import { googleMessage, googleStatus, isRetryableRateLimit } from "./google-quota";

export type GoogleErrorContext = "books" | "notes" | "upload";

function redact(msg: string): string {
  return msg
    .replace(/[A-Za-z0-9_-]{24,}/g, "…")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
}

function isPayloadTooLarge(status: number | undefined, msg: string): boolean {
  return status === 413 || /payload too large|entity too large|function_payload|request entity too large|\b413\b/i.test(msg);
}

function isTimeout(status: number | undefined, msg: string): boolean {
  return status === 504 || status === 408 || /timed out|timeout|deadline exceeded|etimedout|\b504\b|\b408\b/i.test(msg);
}

/** Turn Google client errors into text that does not repeat file IDs or keys. */
export function friendlyGoogleError(err: unknown, context: GoogleErrorContext = "books"): string {
  const msg = googleMessage(err);
  const status = googleStatus(err);
  if (isPayloadTooLarge(status, msg)) {
    return "That photo is too large to send through the server. Compress it under 1 MB and send one photo at a time. Your photos are still selected.";
  }
  if (isTimeout(status, msg)) {
    if (context === "upload") {
      return "The upload timed out before it finished. Your photos are still selected. Send again to continue.";
    }
    return "Google took too long to answer. Press Refresh to try again.";
  }
  if (isRetryableRateLimit(err)) {
    if (context === "upload") {
      return "Google is rate limiting requests. Your photos are still selected. Wait a moment, then send again.";
    }
    if (context === "notes") {
      return "Google is rate limiting requests. Wait a moment, then try again.";
    }
    return "Google is rate limiting requests. Wait a moment, then press Refresh.";
  }
  if (/invalid_grant|private key|invalid jwt|DECODER/i.test(msg)) {
    return "The service account key was rejected. Check GOOGLE_PRIVATE_KEY and GOOGLE_SERVICE_ACCOUNT_EMAIL.";
  }
  if (/permission|insufficient|\b403\b/i.test(msg)) {
    return "Google refused access. Share the sheet and both Drive folders with the service account as Editor.";
  }
  if (/not found|\b404\b/i.test(msg)) {
    return "Google could not find that file. Check the spreadsheet ID and the two folder IDs.";
  }
  if (context === "upload") {
    const safe = redact(msg);
    if (safe && !/^error$/i.test(safe)) return `${safe} Your photos are still selected.`;
    return "The upload failed. Your photos are still selected. Send again to continue.";
  }
  return "Could not reach Google. Press Refresh to try again.";
}

export function googleHttpStatus(message: string, fallback: number): number {
  return /rate limiting requests/i.test(message) ? 429 : fallback;
}
