import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/auth/login/route";

const savedPassword = process.env.WW_APP_PASSWORD;
const savedSecret = process.env.WW_SESSION_SECRET;

afterEach(() => {
  if (savedPassword === undefined) delete process.env.WW_APP_PASSWORD;
  else process.env.WW_APP_PASSWORD = savedPassword;
  if (savedSecret === undefined) delete process.env.WW_SESSION_SECRET;
  else process.env.WW_SESSION_SECRET = savedSecret;
});

function login(pin: string, ip: string) {
  return POST(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ password: pin }),
    }),
  );
}

describe("PIN login", () => {
  it("accepts only the PIN stored in WW_APP_PASSWORD and keeps the session cookie", async () => {
    process.env.WW_APP_PASSWORD = "2468";
    process.env.WW_SESSION_SECRET = "test-session-secret";

    const wrong = await login("0000", "203.0.113.21");
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual({ error: "That PIN does not match." });
    expect(wrong.headers.get("set-cookie")).toBeNull();

    const right = await login("2468", "203.0.113.22");
    expect(right.status).toBe(200);
    expect(await right.json()).toEqual({ ok: true, mode: "live" });
    const cookie = right.headers.get("set-cookie") || "";
    expect(cookie).toContain("ww_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).not.toContain("2468");
  });
});
