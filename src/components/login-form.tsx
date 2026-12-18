"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Mark } from "./mark";
import { ThemeToggle } from "./ui";

const PIN_LENGTH = 4;

export function LoginForm({ initialTheme }: { initialTheme: "light" | "dark" }) {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    void fetch("/api/auth/status")
      .then((res) => res.json())
      .then((body) => {
        if (body.authenticated) router.replace("/");
        setDemo(Boolean(body.demoAvailable));
      });
  }, [router]);

  async function signIn(value: string) {
    if (inFlight.current || value.length !== PIN_LENGTH) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: value }),
      });
      const body = await res.json();
      if (!res.ok) {
        setError(body.error || "Could not sign in.");
        setPin("");
        return;
      }
      router.replace("/");
      router.refresh();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function onPinChange(raw: string) {
    if (busy) return;
    const next = raw.replace(/\D/g, "").slice(0, PIN_LENGTH);
    setPin(next);
    if (error) setError("");
    if (next.length === PIN_LENGTH) void signIn(next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (pin.length !== PIN_LENGTH || busy) return;
    await signIn(pin);
  }

  async function preview() {
    setBusy(true);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ demo: true }),
    });
    setBusy(false);
    if (res.ok) {
      router.replace("/");
      router.refresh();
    }
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center px-4 py-10" style={{ paddingTop: "max(2.5rem, env(safe-area-inset-top))", paddingBottom: "max(2.5rem, env(safe-area-inset-bottom))" }}>
      <div className="absolute top-4 right-4" style={{ top: "max(1rem, env(safe-area-inset-top))" }}>
        <ThemeToggle initial={initialTheme} />
      </div>
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex flex-col items-center text-center">
          <Mark className="h-16 w-16" />
          <div className="mt-4 text-[12px] font-semibold tracking-[0.28em]">WEARWHILE</div>
          <p className="mt-3 max-w-xs text-sm leading-6 text-muted">Revenue, stock, and the photo upload. One private app for the books.</p>
        </div>
        <form onSubmit={submit} className="lift rounded-[24px] border border-line bg-surface p-5">
          <label className="block text-[11px] font-medium uppercase tracking-[0.14em] text-muted" htmlFor="pin">
            PIN
          </label>
          <div className="relative mt-3">
            <div className="flex gap-2" aria-hidden="true">
              {Array.from({ length: PIN_LENGTH }, (_, index) => (
                <span
                  key={index}
                  className={`flex h-14 flex-1 items-center justify-center rounded-xl border bg-bg text-2xl ${index === pin.length ? "border-ink" : "border-line"}`}
                >
                  {pin[index] ? "•" : ""}
                </span>
              ))}
            </div>
            <input
              id="pin"
              name="pin"
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              enterKeyHint="done"
              maxLength={PIN_LENGTH}
              value={pin}
              onChange={(event) => onPinChange(event.target.value)}
              className="absolute inset-0 h-full w-full cursor-text rounded-xl bg-transparent text-center text-transparent caret-transparent outline-none"
              style={{ fontSize: 16 }}
              aria-describedby={error ? "pin-error" : undefined}
            />
          </div>
          {error ? <p id="pin-error" className="mt-3 text-sm text-bad">{error}</p> : null}
          <button type="submit" disabled={busy || pin.length !== PIN_LENGTH} className="mt-4 h-12 w-full rounded-xl bg-ink text-sm font-medium text-bg disabled:opacity-60">
            {busy ? "Checking…" : "Continue"}
          </button>
          {demo ? (
            <button type="button" onClick={() => void preview()} disabled={busy} className="mt-3 h-12 w-full rounded-xl border border-line text-sm text-soft hover:bg-surface-2">
              Preview with sample pairs
            </button>
          ) : null}
        </form>
        <p className="mt-4 text-center text-xs leading-5 text-muted">Live figures stay in your Google account. This screen is the only door.</p>
      </div>
    </main>
  );
}
