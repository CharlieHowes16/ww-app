/**
 * Short-lived caches, in-flight dedupe, Drive pacing, and rate-limit retry.
 * Google Sheets allows about 60 reads per minute per user. Drive fails bursts
 * with 403 userRateLimitExceeded / rateLimitExceeded and HTTP 429.
 */

export const retryPolicy = {
  baseMs: 400,
  capMs: 8_000,
  maxAttempts: 4,
};

export const drivePace = {
  minGapMs: 150,
  maxConcurrent: 2,
};

const RETRYABLE_REASONS = new Set([
  "rateLimitExceeded",
  "userRateLimitExceeded",
  "quotaExceeded",
  "sharingRateLimitExceeded",
]);

type HeaderBag = { get?: (name: string) => string | null | undefined; [key: string]: unknown };

function asRecord(err: unknown): Record<string, unknown> | null {
  if (!err || typeof err !== "object") return null;
  return err as Record<string, unknown>;
}

export function googleStatus(err: unknown): number | undefined {
  const record = asRecord(err);
  if (!record) return undefined;
  const response = asRecord(record.response);
  const candidates = [record.status, record.code, response?.status];
  for (const value of candidates) {
    if (typeof value === "number" && value >= 100 && value <= 599) return value;
    if (typeof value === "string" && /^\d{3}$/.test(value)) return Number(value);
  }
  return undefined;
}

export function googleReasons(err: unknown): string[] {
  const record = asRecord(err);
  if (!record) return [];
  const reasons: string[] = [];
  const top = record.errors;
  if (Array.isArray(top)) {
    for (const item of top) {
      const reason = asRecord(item)?.reason;
      if (typeof reason === "string") reasons.push(reason);
    }
  }
  const response = asRecord(record.response);
  const data = asRecord(response?.data);
  const inner = asRecord(data?.error);
  if (typeof inner?.status === "string") reasons.push(inner.status);
  if (Array.isArray(inner?.errors)) {
    for (const item of inner.errors) {
      const reason = asRecord(item)?.reason;
      if (typeof reason === "string") reasons.push(reason);
    }
  }
  return reasons;
}

export function googleMessage(err: unknown): string {
  const parts: string[] = [];
  if (err instanceof Error && err.message) parts.push(err.message);
  else {
    const record = asRecord(err);
    if (typeof record?.message === "string" && record.message) parts.push(record.message);
  }
  const record = asRecord(err);
  const response = asRecord(record?.response);
  const data = asRecord(response?.data);
  const inner = asRecord(data?.error);
  if (typeof inner?.message === "string" && inner.message) parts.push(inner.message);
  if (!parts.length) parts.push(String(err ?? ""));
  return parts.join(" ");
}

/** Per-minute quotas are worth retrying. A daily cap will not recover in a few seconds. */
export function isRetryableRateLimit(err: unknown): boolean {
  const message = `${googleMessage(err)} ${googleReasons(err).join(" ")}`;
  if (/dailyLimitExceeded|daily limit|per day|daily quota/i.test(message)) return false;
  if (googleStatus(err) === 429) return true;
  if (googleReasons(err).some((reason) => RETRYABLE_REASONS.has(reason))) return true;
  if (/rate[\s_-]*limit|userRateLimit|quotaExceeded|too many requests|resource_exhausted/i.test(message)) return true;
  if (googleStatus(err) === 403 && /quota|rate/i.test(message)) return true;
  return false;
}

export function retryAfterMs(err: unknown, now = Date.now()): number | undefined {
  const record = asRecord(err);
  const response = asRecord(record?.response);
  const headers = response?.headers as HeaderBag | undefined;
  if (!headers) return undefined;
  const raw = typeof headers.get === "function" ? headers.get("retry-after") : headers["retry-after"] ?? headers["Retry-After"];
  if (typeof raw !== "string" && typeof raw !== "number") return undefined;
  const text = String(raw).trim();
  if (!text) return undefined;
  const seconds = Number(text);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const when = Date.parse(text);
  if (Number.isFinite(when)) return Math.max(0, when - now);
  return undefined;
}

export function retryDelayMs(
  attempt: number,
  random: () => number = Math.random,
  policy: { baseMs: number; capMs: number } = retryPolicy,
): number {
  const exp = Math.min(policy.capMs, policy.baseMs * 2 ** Math.max(0, attempt));
  const floor = exp * 0.5;
  return Math.round(floor + Math.max(0, Math.min(1, random())) * (exp - floor));
}

export function rateLimitWaitMs(
  err: unknown,
  attempt: number,
  random: () => number = Math.random,
  now: () => number = Date.now,
  policy: { baseMs: number; capMs: number } = retryPolicy,
): number {
  const header = retryAfterMs(err, now());
  const backoff = retryDelayMs(attempt, random, policy);
  return Math.min(policy.capMs, Math.max(backoff, header ?? 0));
}

export async function withGoogleRetry<T>(
  fn: () => Promise<T>,
  options?: {
    maxAttempts?: number;
    sleep?: (ms: number) => Promise<void>;
    random?: () => number;
    now?: () => number;
    policy?: { baseMs: number; capMs: number; maxAttempts?: number };
  },
): Promise<T> {
  const policy = options?.policy ?? retryPolicy;
  const maxAttempts = options?.maxAttempts ?? policy.maxAttempts ?? retryPolicy.maxAttempts;
  const sleep = options?.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const random = options?.random ?? Math.random;
  const now = options?.now ?? Date.now;
  let last: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      if (!isRetryableRateLimit(err) || attempt === maxAttempts - 1) throw err;
      await sleep(rateLimitWaitMs(err, attempt, random, now, policy));
    }
  }
  throw last;
}

export class TtlCache<T> {
  private values = new Map<string, { at: number; value: T }>();
  private inflight = new Map<string, Promise<T>>();

  constructor(
    private readonly ttlMs: number,
    private readonly now: () => number = () => Date.now(),
  ) {}

  peek(key: string): T | undefined {
    const hit = this.values.get(key);
    if (!hit) return undefined;
    if (this.now() - hit.at >= this.ttlMs) {
      this.values.delete(key);
      return undefined;
    }
    return hit.value;
  }

  set(key: string, value: T) {
    this.values.set(key, { at: this.now(), value });
  }

  invalidate(key?: string) {
    if (key == null) this.values.clear();
    else this.values.delete(key);
  }

  async resolve(key: string, load: () => Promise<T>, fresh = false): Promise<T> {
    if (!fresh) {
      const hit = this.peek(key);
      if (hit !== undefined) return hit;
    }
    const existing = this.inflight.get(key);
    if (existing) return existing;
    const slot: { run?: Promise<T> } = {};
    const run = (async () => {
      try {
        const value = await load();
        this.set(key, value);
        return value;
      } finally {
        if (slot.run && this.inflight.get(key) === slot.run) this.inflight.delete(key);
      }
    })();
    slot.run = run;
    this.inflight.set(key, run);
    return run;
  }
}

export class KeyLock {
  private tails = new Map<string, Promise<void>>();

  run<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.tails.get(key) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    this.tails.set(key, tail);
    void tail.then(() => {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    });
    return run;
  }
}

type GateOptions = {
  minGapMs: number;
  maxConcurrent: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

export class RequestGate {
  private active = 0;
  private queue: (() => void)[] = [];
  private lastStart = Number.NEGATIVE_INFINITY;

  constructor(private readonly options: GateOptions) {}

  private now(): number {
    return this.options.now ? this.options.now() : Date.now();
  }

  private sleep(ms: number): Promise<void> {
    if (ms <= 0) return Promise.resolve();
    if (this.options.sleep) return this.options.sleep(ms);
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async run<T>(fn: () => Promise<T>): Promise<T> {
    await this.acquire();
    try {
      return await fn();
    } finally {
      this.release();
    }
  }

  private acquire(): Promise<void> {
    if (this.active >= Math.max(1, this.options.maxConcurrent)) {
      return new Promise((resolve) => {
        this.queue.push(() => {
          void this.claim().then(resolve);
        });
      });
    }
    return this.claim();
  }

  private async claim(): Promise<void> {
    this.active += 1;
    const gap = this.options.minGapMs - (this.now() - this.lastStart);
    if (gap > 0) await this.sleep(gap);
    this.lastStart = this.now();
  }

  private release() {
    this.active = Math.max(0, this.active - 1);
    const next = this.queue.shift();
    if (next) next();
  }
}
