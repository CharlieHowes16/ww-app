import { describe, expect, it } from "vitest";
import { friendlyGoogleError, googleHttpStatus } from "@/lib/errors";
import {
  isRetryableRateLimit,
  KeyLock,
  rateLimitWaitMs,
  RequestGate,
  retryDelayMs,
  TtlCache,
  withGoogleRetry,
} from "@/lib/google-quota";

const policy = { baseMs: 400, capMs: 8_000, maxAttempts: 4 };

function googleError(message: string, status: number, reason?: string, retryAfter?: string) {
  return Object.assign(new Error(message), {
    code: status,
    response: {
      status,
      headers: retryAfter ? { "retry-after": retryAfter } : {},
      data: {
        error: {
          code: status,
          message,
          errors: reason ? [{ reason, domain: "usageLimits", message }] : [{ message }],
        },
      },
    },
  });
}

describe("Google rate-limit retry", () => {
  it("treats 429 and the per-minute 403 reasons as retryable", () => {
    expect(isRetryableRateLimit(googleError("Too many requests", 429))).toBe(true);
    expect(isRetryableRateLimit(googleError("Rate Limit Exceeded", 403, "rateLimitExceeded"))).toBe(true);
    expect(isRetryableRateLimit(googleError("User rate limit exceeded.", 403, "userRateLimitExceeded"))).toBe(true);
    expect(isRetryableRateLimit(googleError("Quota exceeded for quota metric 'Queries' and limit 'Queries per minute per user'", 403, "quotaExceeded"))).toBe(true);
    expect(isRetryableRateLimit(new Error("User rate limit exceeded."))).toBe(true);
  });

  it("does not retry permission errors or a daily cap", () => {
    expect(isRetryableRateLimit(googleError("The caller does not have permission", 403, "insufficientPermissions"))).toBe(false);
    expect(isRetryableRateLimit(googleError("Daily Limit Exceeded", 403, "dailyLimitExceeded"))).toBe(false);
    expect(isRetryableRateLimit(googleError("File not found", 404))).toBe(false);
    expect(isRetryableRateLimit(new Error("invalid_grant"))).toBe(false);
  });

  it("backs off exponentially and keeps the wait inside half of the cap", () => {
    expect(retryDelayMs(0, () => 0, policy)).toBe(200);
    expect(retryDelayMs(0, () => 1, policy)).toBe(400);
    expect(retryDelayMs(1, () => 0, policy)).toBe(400);
    expect(retryDelayMs(1, () => 1, policy)).toBe(800);
    expect(retryDelayMs(3, () => 0, policy)).toBe(1_600);
    expect(retryDelayMs(8, () => 1, policy)).toBe(8_000);
    const mid = retryDelayMs(2, () => 0.25, policy);
    expect(mid).toBeGreaterThanOrEqual(800);
    expect(mid).toBeLessThanOrEqual(1_600);
  });

  it("waits for the longer of backoff and Retry-After", () => {
    const err = googleError("Rate Limit Exceeded", 429, "rateLimitExceeded", "3");
    expect(rateLimitWaitMs(err, 0, () => 0, () => 0, policy)).toBe(3_000);
    const huge = googleError("Rate Limit Exceeded", 429, "rateLimitExceeded", "120");
    expect(rateLimitWaitMs(huge, 0, () => 1, () => 0, policy)).toBe(8_000);
  });

  it("retries a rate limit and then returns the value", async () => {
    const waits: number[] = [];
    let calls = 0;
    const result = await withGoogleRetry(
      async () => {
        calls += 1;
        if (calls < 3) throw googleError("User rate limit exceeded.", 403, "userRateLimitExceeded");
        return "ok";
      },
      {
        maxAttempts: 4,
        policy,
        random: () => 0,
        now: () => 0,
        sleep: async (ms) => {
          waits.push(ms);
        },
      },
    );
    expect(result).toBe("ok");
    expect(calls).toBe(3);
    expect(waits).toEqual([200, 400]);
  });

  it("stops on a normal error and gives up after the last rate-limit attempt", async () => {
    let denied = 0;
    await expect(
      withGoogleRetry(
        async () => {
          denied += 1;
          throw googleError("The caller does not have permission", 403, "forbidden");
        },
        { maxAttempts: 4, policy, sleep: async () => undefined },
      ),
    ).rejects.toThrow(/permission/);
    expect(denied).toBe(1);

    let limited = 0;
    const sleeps: number[] = [];
    await expect(
      withGoogleRetry(
        async () => {
          limited += 1;
          throw googleError("Quota exceeded", 429, "quotaExceeded");
        },
        {
          maxAttempts: 3,
          policy,
          random: () => 1,
          sleep: async (ms) => {
            sleeps.push(ms);
          },
        },
      ),
    ).rejects.toThrow(/Quota exceeded/);
    expect(limited).toBe(3);
    expect(sleeps).toEqual([400, 800]);
  });

  it("keeps a 403 rate limit distinct from a permissions error", () => {
    const limited = friendlyGoogleError(googleError("403 User rate limit exceeded.", 403, "userRateLimitExceeded"), "upload");
    expect(limited).toMatch(/rate limiting requests/);
    expect(limited).toMatch(/photos are still selected/);
    expect(limited).not.toMatch(/Share the sheet/);
    expect(googleHttpStatus(limited, 400)).toBe(429);

    const books = friendlyGoogleError(googleError("Quota exceeded", 429, "quotaExceeded"), "books");
    expect(books).toMatch(/press Refresh/i);
    const notes = friendlyGoogleError(new Error("User rate limit exceeded."), "notes");
    expect(notes).toMatch(/try again/i);
    expect(notes).not.toMatch(/photos/);

    const denied = friendlyGoogleError(googleError("The caller does not have permission", 403));
    expect(denied).toMatch(/refused access/i);
    expect(googleHttpStatus(denied, 502)).toBe(502);
  });

  it("does not describe a payload limit or a timeout as rate limiting", () => {
    const payload = friendlyGoogleError(googleError("Request Entity Too Large FUNCTION_PAYLOAD_TOO_LARGE", 413), "upload");
    expect(payload).toMatch(/too large/);
    expect(payload).not.toMatch(/rate limiting/);
    const timeout = friendlyGoogleError(googleError("Task timed out after 60 seconds", 504), "upload");
    expect(timeout).toMatch(/timed out/);
    expect(timeout).not.toMatch(/rate limiting/);
  });
});

describe("Google read cache and Drive pacing", () => {
  it("serves a fresh value, dedupes in-flight loads, and reloads after the TTL", async () => {
    let now = 0;
    let calls = 0;
    const cache = new TtlCache<number>(100, () => now);
    await expect(cache.resolve("books", async () => {
      calls += 1;
      return 1;
    })).resolves.toBe(1);
    await expect(cache.resolve("books", async () => {
      calls += 1;
      return 2;
    })).resolves.toBe(1);
    expect(calls).toBe(1);

    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const pendingA = cache.resolve("other", async () => {
      calls += 1;
      await gate;
      return 7;
    }, true);
    const pendingB = cache.resolve("other", async () => {
      calls += 1;
      return 8;
    }, true);
    release?.();
    await expect(Promise.all([pendingA, pendingB])).resolves.toEqual([7, 7]);
    expect(calls).toBe(2);

    now = 100;
    await expect(cache.resolve("books", async () => {
      calls += 1;
      return 3;
    })).resolves.toBe(3);
    expect(calls).toBe(3);

    await expect(cache.resolve("books", async () => {
      calls += 1;
      return 4;
    }, true)).resolves.toBe(4);
    expect(calls).toBe(4);
  });

  it("does not cache a failed load", async () => {
    const cache = new TtlCache<number>(1_000, () => 0);
    let calls = 0;
    await expect(cache.resolve("k", async () => {
      calls += 1;
      throw new Error("no");
    })).rejects.toThrow("no");
    await expect(cache.resolve("k", async () => {
      calls += 1;
      return 3;
    })).resolves.toBe(3);
    expect(calls).toBe(2);
  });

  it("shares one rejection across callers that joined the same load", async () => {
    const cache = new TtlCache<number>(1_000, () => 0);
    let calls = 0;
    let release: (() => void) | undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const load = async () => {
      calls += 1;
      await gate;
      throw new Error("limited");
    };
    const first = cache.resolve("k", load);
    const second = cache.resolve("k", load);
    release?.();
    await expect(first).rejects.toThrow("limited");
    await expect(second).rejects.toThrow("limited");
    expect(calls).toBe(1);
  });

  it("runs one Drive call at a time when asked, and spaces the next start", async () => {
    const gate = new RequestGate({ minGapMs: 40, maxConcurrent: 1 });
    const started = Date.now();
    await gate.run(async () => "a");
    await gate.run(async () => "b");
    expect(Date.now() - started).toBeGreaterThanOrEqual(30);
  });

  it("caps how many Drive calls run together and keeps going after a failure", async () => {
    const gate = new RequestGate({ minGapMs: 0, maxConcurrent: 2 });
    let active = 0;
    let maxActive = 0;
    await Promise.all(
      Array.from({ length: 6 }, () =>
        gate.run(async () => {
          active += 1;
          maxActive = Math.max(maxActive, active);
          await new Promise((resolve) => setTimeout(resolve, 20));
          active -= 1;
        }),
      ),
    );
    expect(maxActive).toBeLessThanOrEqual(2);
    expect(maxActive).toBeGreaterThan(1);

    await expect(gate.run(async () => {
      throw new Error("boom");
    })).rejects.toThrow("boom");
    await expect(gate.run(async () => "ok")).resolves.toBe("ok");
  });

  it("serializes work on the same key and lets other keys run", async () => {
    const lock = new KeyLock();
    const order: string[] = [];
    let release: (() => void) | undefined;
    const block = new Promise<void>((resolve) => {
      release = resolve;
    });
    const first = lock.run("parent", async () => {
      order.push("a-start");
      await block;
      order.push("a-end");
    });
    const second = lock.run("parent", async () => {
      order.push("b");
    });
    const other = lock.run("other", async () => {
      order.push("c");
    });
    await other;
    expect(order).toEqual(["a-start", "c"]);
    release?.();
    await first;
    await second;
    expect(order).toEqual(["a-start", "c", "a-end", "b"]);
  });
});
