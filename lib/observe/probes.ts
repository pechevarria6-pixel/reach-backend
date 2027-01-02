// ─── Real probes, graded (REACH-PRODUCT-FIXES-BUILD.md, reference code) ──
// Ported as written; tested in tests/unit/resilience-health.test.ts.
//
// Why this exists: from 2026-12-19 to 2026-12-31 the AI key was refused on
// every trip request while the scheduled check passed 44 times. Its AI probe
// listed models (/v1/models), a call the app never makes. A probe here makes
// the smallest real call the app itself makes, so it fails when the app does.
import { withTimeout } from '../resilience.ts';

export type Probe = { name: string; critical: boolean; run: (signal: AbortSignal) => Promise<void> };
export type ProbeResult = { name: string; ok: boolean; ms: number; critical: boolean; detail?: string };
export type HealthStatus = 'ok' | 'degraded' | 'down';

/** Health output never carries an error message or an address: both can hold keys. */
export function safeDetail(err: unknown): string {
  const e = (err ?? {}) as { name?: unknown; status?: unknown; code?: unknown };
  const name = typeof e.name === 'string' ? e.name : 'Error';
  const status = typeof e.status === 'number' ? ` ${e.status}` : '';
  const code = typeof e.code === 'string' ? ` ${e.code}` : '';
  return `${name}${status}${code}`;
}

/** Runs every probe at once. One slow or broken provider cannot hide the others. */
export async function runProbes(
  probes: Probe[],
  timeoutMs = 8000,
): Promise<{ status: HealthStatus; results: ProbeResult[] }> {
  const results = await Promise.all(
    probes.map(async (p): Promise<ProbeResult> => {
      const started = Date.now();
      try {
        await withTimeout((signal) => p.run(signal), timeoutMs);
        return { name: p.name, ok: true, ms: Date.now() - started, critical: p.critical };
      } catch (err) {
        return { name: p.name, ok: false, ms: Date.now() - started, critical: p.critical, detail: safeDetail(err) };
      }
    }),
  );
  const failed = results.filter((r) => !r.ok);
  const status: HealthStatus = failed.some((r) => r.critical) ? 'down' : failed.length > 0 ? 'degraded' : 'ok';
  return { status, results };
}

export type AlertState = { status: HealthStatus; lastAlertAt: number | null };
export type AlertDecision = 'none' | 'alert' | 'recovered';

/** One alert when things get worse, a reminder while they stay bad, one notice when they recover. */
export function nextAlert(
  prev: AlertState,
  current: HealthStatus,
  now: number,
  remindEveryMs = 6 * 60 * 60 * 1000,
): AlertDecision {
  const rank = { ok: 0, degraded: 1, down: 2 } as const;
  if (current === 'ok') return prev.status === 'ok' ? 'none' : 'recovered';
  if (rank[current] > rank[prev.status]) return 'alert';
  if (prev.lastAlertAt === null || now - prev.lastAlertAt >= remindEveryMs) return 'alert';
  return 'none';
}

/** A failed HTTP answer as an error safeDetail can name, without its body or address. */
export class ProbeHttpError extends Error {
  readonly status: number;
  constructor(service: string, status: number) {
    super(`${service} answered ${status}`);
    this.name = `${service}Error`;
    this.status = status;
  }
}

/** fetch for a probe: throws ProbeHttpError on anything but 2xx. */
export async function probeFetch(service: string, url: string, init: RequestInit, signal: AbortSignal, f: typeof fetch = fetch): Promise<Response> {
  const res = await f(url, { ...init, signal, cache: 'no-store' });
  if (!res.ok) throw new ProbeHttpError(service, res.status);
  return res;
}
