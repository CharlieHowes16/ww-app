export const NET = {
  /** Opening the Drive folders. Long enough for a slow Google reply, short enough to end a hang. */
  start: 50_000,
  session: 25_000,
  /** One shot. If this PUT hangs, the photo is sent through the server instead. */
  put: 25_000,
  commit: 20_000,
  photo: 50_000,
  finish: 40_000,
} as const;

type FetchImpl = typeof fetch;

export type DeadlineOptions = {
  timeoutMs: number;
  /** Extra attempts after the first. Defaults to 1. */
  retries?: number;
  label: string;
  fetchImpl?: FetchImpl;
  sleep?: (ms: number) => Promise<void>;
  onAttempt?: (attempt: number) => void;
};

const RETRY_STATUSES = new Set([408, 429, 500, 502, 503, 504]);

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function failure(label: string, timeoutMs: number, timedOut: boolean, err: unknown): Error {
  if (timedOut) {
    const seconds = Math.max(1, Math.round(timeoutMs / 1000));
    const unit = seconds === 1 ? "second" : "seconds";
    return new Error(`${label} timed out after ${seconds} ${unit}. Your photos are still selected.`);
  }
  const detail = err instanceof Error && err.message ? err.message : "the connection failed";
  return new Error(`${label} failed (${detail}). Your photos are still selected.`);
}

/**
 * fetch that always settles. A hung connection rejects when the deadline fires,
 * even if the browser never rejects the underlying request.
 */
export async function fetchDeadline(url: string, init: RequestInit, options: DeadlineOptions): Promise<Response> {
  const retries = options.retries ?? 1;
  const fetchImpl = options.fetchImpl ?? fetch;
  const sleep = options.sleep ?? sleepMs;
  let last: Error | null = null;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    options.onAttempt?.(attempt);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs);
    const timed = new Promise<never>((_, reject) => {
      controller.signal.addEventListener(
        "abort",
        () => reject(new Error("timed out")),
        { once: true },
      );
    });
    void timed.catch(() => undefined);
    try {
      const res = await Promise.race([
        fetchImpl(url, { ...init, cache: "no-store", signal: controller.signal }),
        timed,
      ]);
      if (attempt < retries && RETRY_STATUSES.has(res.status)) {
        await res.body?.cancel().catch(() => undefined);
        await sleep(Math.min(1_500, 400 * 2 ** attempt));
        continue;
      }
      return res;
    } catch (err) {
      last = failure(options.label, options.timeoutMs, controller.signal.aborted, err);
      if (attempt >= retries) throw last;
      await sleep(Math.min(1_500, 400 * 2 ** attempt));
    } finally {
      clearTimeout(timer);
    }
  }
  throw last ?? new Error(`${options.label} failed. Your photos are still selected.`);
}
