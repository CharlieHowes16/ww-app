const COOKIE = "ww_session";
const MAX_AGE = 60 * 60 * 24 * 60;

export type Session = { sub: "owner" | "demo"; exp: number };

function bytesToB64Url(bytes: Uint8Array): string {
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function b64UrlToBytes(value: string): Uint8Array {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((value.length + 3) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return bytesToB64Url(new Uint8Array(sig));
}

export function constantTimeEqual(a: string, b: string): boolean {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  const len = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < len; i += 1) diff |= (left[i] || 0) ^ (right[i] || 0);
  return diff === 0;
}

export async function sealJson(value: unknown, secret: string): Promise<string> {
  const body = bytesToB64Url(new TextEncoder().encode(JSON.stringify(value)));
  const sig = await hmac(secret, body);
  return `${body}.${sig}`;
}

export async function openJson<T>(token: string | undefined, secret: string): Promise<T | null> {
  if (!token || !secret || !token.includes(".")) return null;
  const dot = token.indexOf(".");
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!body || !sig) return null;
  const expected = await hmac(secret, body);
  if (!constantTimeEqual(sig, expected)) return null;
  try {
    return JSON.parse(new TextDecoder().decode(b64UrlToBytes(body))) as T;
  } catch {
    return null;
  }
}

export async function sealSession(session: Session, secret: string): Promise<string> {
  return sealJson(session, secret);
}

export async function openSession(token: string | undefined, secret: string): Promise<Session | null> {
  const json = await openJson<Session>(token, secret);
  if (!json) return null;
  if ((json.sub !== "owner" && json.sub !== "demo") || typeof json.exp !== "number") return null;
  if (json.exp < Date.now()) return null;
  return json;
}

export function requestIsSecure(request: Request): boolean {
  const forwarded = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwarded) return forwarded === "https";
  return new URL(request.url).protocol === "https:";
}

export function sessionCookie(token: string, secure = process.env.NODE_ENV === "production"): string {
  const flag = secure ? "; Secure" : "";
  return `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${MAX_AGE}${flag}`;
}

export function clearSessionCookie(secure = process.env.NODE_ENV === "production"): string {
  const flag = secure ? "; Secure" : "";
  return `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${flag}`;
}

export function readCookie(header: string | null, name = COOKIE): string | undefined {
  if (!header) return undefined;
  const parts = header.split(";").map((part) => part.trim());
  const hit = parts.find((part) => part.startsWith(`${name}=`));
  return hit ? decodeURIComponent(hit.slice(name.length + 1)) : undefined;
}

export function newOwnerSession(): Session {
  return { sub: "owner", exp: Date.now() + MAX_AGE * 1000 };
}

export { COOKIE };
