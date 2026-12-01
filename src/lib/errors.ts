/** Turn Google client errors into text that does not repeat file IDs or keys. */
export function friendlyGoogleError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  if (/invalid_grant|private key|invalid jwt|DECODER/i.test(msg)) {
    return "The service account key was rejected. Check GOOGLE_PRIVATE_KEY and GOOGLE_SERVICE_ACCOUNT_EMAIL.";
  }
  if (/permission|403|insufficient/i.test(msg)) {
    return "Google refused access. Share the sheet and both Drive folders with the service account as Editor.";
  }
  if (/not found|404/i.test(msg)) {
    return "Google could not find that file. Check the spreadsheet ID and the two folder IDs.";
  }
  if (/quota|rate limit|429/i.test(msg)) {
    return "Google is rate limiting requests. Wait a moment, then press Refresh.";
  }
  return "Could not reach Google. Press Refresh to try again.";
}
