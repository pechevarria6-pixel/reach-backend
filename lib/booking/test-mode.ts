// ─── Whether a booking was made on a test key ───────────────────────────
// Duffel test orders and LiteAPI sandbox bookings come back `confirmed`,
// and the screen used to show them as "Booked ✓" like any other (booking
// audit, 2027-01-01). A test booking is not a flight or a room anybody can
// use, so it says so.
//
// Stamped on the row when it is confirmed (detail.test_mode), so a booking
// made today on a test key still says "test" after the live keys go in; and
// read from the key as well, for rows confirmed before the stamp existed.

export type KeyMode = 'test' | 'live' | 'unset' | 'unrecognised';

/** test or live, from a key's prefix alone. */
export function modeOf(key: string | undefined, test: string[], live: string[]): KeyMode {
  const k = (key ?? '').trim();
  if (!k) return 'unset';
  if (test.some(p => k.startsWith(p))) return 'test';
  if (live.some(p => k.startsWith(p))) return 'live';
  return 'unrecognised';
}

/** The key mode of the provider that made a booking, where it has one. */
export function providerKeyMode(provider: unknown, env: Record<string, string | undefined> = process.env): KeyMode | null {
  const p = String(provider ?? '').toLowerCase();
  if (p.includes('duffel')) return modeOf(env.DUFFEL_API_KEY, ['duffel_test_'], ['duffel_live_']);
  if (p.includes('liteapi') || p.includes('nuitee')) return modeOf(env.LITEAPI_KEY, ['sand_'], ['prod_', 'live_']);
  return null;
}

/** Whether a booking row is a test booking — stamped, or its provider's key says so. */
export function isTestBooking(row: { provider?: unknown; detail?: unknown }, env: Record<string, string | undefined> = process.env): boolean {
  const d = row.detail as { test_mode?: unknown } | null | undefined;
  if (d && typeof d === 'object' && d.test_mode === true) return true;
  return providerKeyMode(row.provider, env) === 'test';
}

/** The detail to store on a confirmed booking: the provider's own, plus the stamp when on a test key. */
export function stampedDetail(detail: unknown, provider: unknown, env: Record<string, string | undefined> = process.env): unknown {
  if (providerKeyMode(provider, env) !== 'test') return detail ?? null;
  const base = detail && typeof detail === 'object' ? detail as Record<string, unknown> : {};
  return { ...base, test_mode: true };
}
