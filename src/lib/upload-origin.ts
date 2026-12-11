/**
 * Origin to bind onto a Drive resumable session.
 * Google only sends CORS headers for the origin that started the session.
 * Anything that does not match this request's host is dropped.
 */
export function acceptedOrigin(input: {
  originHeader: string | null;
  hostHeader: string | null;
  claimed?: unknown;
}): string {
  const header = (input.originHeader || "").trim();
  const claimed = typeof input.claimed === "string" ? input.claimed.trim() : "";
  const candidate = header || claimed;
  if (!candidate) return "";
  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return "";
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || candidate !== url.origin) return "";
  const host = (input.hostHeader || "").split(",")[0]?.trim().toLowerCase() || "";
  if (host && url.host.toLowerCase() !== host) return "";
  return url.origin;
}
