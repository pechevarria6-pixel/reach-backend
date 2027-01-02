// ─── Time limits and retries (REACH-PRODUCT-FIXES-BUILD.md, reference code) ─
// Ported as written; tested in tests/unit/resilience-health.test.ts.

export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`Timed out after ${ms} ms`);
    this.name = 'TimeoutError';
  }
}

/** Runs `run` and rejects with TimeoutError when it takes longer than `ms`. The signal tells the work to stop. */
export async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, ms: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError(ms));
    }, ms);
  });
  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export type RetryOptions = {
  /** Total tries, default 3. */
  attempts?: number;
  /** First wait; doubles each time; default 500. */
  baseMs?: number;
  /** Return false to stop early, for example on a 400. */
  retryOn?: (err: unknown) => boolean;
  /** Replaceable in tests. */
  sleep?: (ms: number) => Promise<void>;
};

export async function withRetry<T>(run: (attempt: number) => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const attempts = opts.attempts ?? 3;
  const baseMs = opts.baseMs ?? 500;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  let lastErr: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await run(attempt);
    } catch (err) {
      lastErr = err;
      const giveUp = attempt === attempts || (opts.retryOn ? !opts.retryOn(err) : false);
      if (giveUp) break;
      const wait = baseMs * 2 ** (attempt - 1);
      await sleep(wait + Math.random() * wait * 0.25);
    }
  }
  throw lastErr;
}
