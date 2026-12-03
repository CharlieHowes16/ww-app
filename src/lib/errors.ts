import { googleMessage, isRetryableRateLimit } from "./google-quota";

export type GoogleErrorContext = "books" | "notes" | "upload";

/** Turn Google client errors into text that does not repeat file IDs or keys. */
export function friendlyGoogleError(err: unknown, context: GoogleErrorContext = "books"): string {
  const msg = googleMessage(err);
  if (isRetryableRateLimit(err) || /quota|rate limit|too many requests|\b429\b/i.test(msg)) {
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
  return "Could not reach Google. Press Refresh to try again.";
}

export function googleHttpStatus(message: string, fallback: number): number {
  return /rate limiting requests/i.test(message) ? 429 : fallback;
}
