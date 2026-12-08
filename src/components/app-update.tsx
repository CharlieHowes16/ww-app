"use client";

import { useCallback, useEffect, useState } from "react";
import { appBuild } from "@/lib/build";

const BUILD = appBuild();

export function BuildLabel({ className = "" }: { className?: string }) {
  return (
    <p data-testid="app-build" className={className}>
      Build {BUILD}
    </p>
  );
}

export function AppUpdate() {
  const [remote, setRemote] = useState("");

  const check = useCallback(async () => {
    try {
      const res = await fetch("/api/version", { cache: "no-store" });
      if (!res.ok) return;
      const body = (await res.json()) as { build?: string };
      const next = String(body.build || "");
      if (next && next !== BUILD) setRemote(next);
    } catch {
      /* The copy already on screen keeps working offline. */
    }
  }, []);

  useEffect(() => {
    void check();
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; build?: string } | null;
      const build = data && typeof data.build === "string" ? data.build : "";
      if (data?.type === "ww-build" && build && build !== BUILD) setRemote(build);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    navigator.serviceWorker?.addEventListener("message", onMessage);
    document.addEventListener("visibilitychange", onVisible);
    const pulse = window.setInterval(() => void check(), 5 * 60_000);
    return () => {
      navigator.serviceWorker?.removeEventListener("message", onMessage);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(pulse);
    };
  }, [check]);

  async function update() {
    const regs = (await navigator.serviceWorker?.getRegistrations()) ?? [];
    await Promise.all(regs.map((reg) => reg.unregister()));
    if ("caches" in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
    }
    const url = new URL(window.location.href);
    url.searchParams.set("ww", String(Date.now()));
    window.location.replace(url.toString());
  }

  if (!remote) return null;
  return (
    <div
      role="status"
      data-testid="app-update"
      className="fixed inset-x-0 top-0 z-[70] border-b border-line bg-ink px-4 py-3 text-bg"
      style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
    >
      <p className="text-sm font-medium">A new version of Wearwhile is ready.</p>
      <p className="mt-1 text-xs leading-5 text-bg/80">
        This copy is build {BUILD}. The latest is {remote}. Tap Update. If the build number does not change, delete the home-screen icon and add the site again from Safari.
      </p>
      <button type="button" onClick={() => void update()} className="mt-2 h-10 rounded-full bg-bg px-4 text-sm font-medium text-ink">
        Update
      </button>
    </div>
  );
}
