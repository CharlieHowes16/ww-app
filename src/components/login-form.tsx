"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Mark } from "./mark";
import { ThemeToggle } from "./ui";

export function LoginForm({ initialTheme }: { initialTheme: "light" | "dark" }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [demo, setDemo] = useState(false);

  useEffect(() => {
    void fetch("/api/auth/status")
      .then((res) => res.json())
      .then((body) => {
        if (body.authenticated) router.replace("/");
        setDemo(Boolean(body.demoAvailable));
      });
  }, [router]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password }),
    });
    const body = await res.json();
    setBusy(false);
    if (!res.ok) {
      setError(body.error || "Could not sign in.");
      return;
    }
    router.replace("/");
    router.refresh();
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
          <label className="block text-[11px] font-medium uppercase tracking-[0.14em] text-muted" htmlFor="password">
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-2 h-12 w-full rounded-xl border border-line bg-bg px-3 text-base outline-none focus:border-ink"
            placeholder="Password or PIN"
          />
          {error ? <p className="mt-3 text-sm text-bad">{error}</p> : null}
          <button type="submit" disabled={busy} className="mt-4 h-12 w-full rounded-xl bg-ink text-sm font-medium text-bg disabled:opacity-60">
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
