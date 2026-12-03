"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { BooksPayload } from "@/lib/books";

export type BooksResponse = {
  ok: boolean;
  source: "live" | "demo";
  syncedAt: string;
  warning?: string;
  books: BooksPayload;
  error?: string;
};

type BooksState = {
  data: BooksResponse | null;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
};

const BooksContext = createContext<BooksState | null>(null);
const CACHE = "ww-books-v1";

export function BooksProvider({ children }: { children: React.ReactNode }) {
  const [data, setData] = useState<BooksResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const flight = useRef<Promise<void> | null>(null);

  const load = useCallback(async (fresh: boolean) => {
    if (flight.current) return flight.current;
    const run = (async () => {
      setRefreshing(true);
      try {
        const res = await fetch(fresh ? "/api/books?fresh=1" : "/api/books", { cache: "no-store" });
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        const body = (await res.json()) as BooksResponse;
        if (!res.ok) throw new Error(body.error || "Could not load the books.");
        setData(body);
        setError(null);
        sessionStorage.setItem(CACHE, JSON.stringify(body));
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load the books.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    })();
    flight.current = run;
    try {
      await run;
    } finally {
      if (flight.current === run) flight.current = null;
    }
  }, []);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(CACHE);
      if (raw) {
        setData(JSON.parse(raw) as BooksResponse);
        setLoading(false);
      }
    } catch {
      /* ignore broken cache */
    }
    void load(false);
  }, [load]);

  const value = useMemo(
    () => ({ data, loading, refreshing, error, refresh: () => void load(true) }),
    [data, loading, refreshing, error, load],
  );

  return <BooksContext.Provider value={value}>{children}</BooksContext.Provider>;
}

export function useBooks() {
  const ctx = useContext(BooksContext);
  if (!ctx) throw new Error("Books are only available inside the app shell.");
  return ctx;
}
