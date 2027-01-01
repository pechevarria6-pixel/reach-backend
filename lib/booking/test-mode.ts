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
export function isTestBooking(row: { provider?: unknown; detail?: unknown; response_payload?: unknown }, env: Record<string, string | undefined> = process.env): boolean {
  const r = row.response_payload as { reach_test_mode?: unknown } | null | undefined;
  if (r && typeof r === 'object' && r.reach_test_mode === true) return true;
  // Rows stamped on 2027-01-01 carried it in detail; still honoured.
  const d = row.detail as { test_mode?: unknown } | null | undefined;
  if (d && typeof d === 'object' && d.test_mode === true) return true;
  return providerKeyMode(row.provider, env) === 'test';
}

/**
 * The provider's raw answer to store on a confirmed booking, stamped when it
 * was made on a test key. The stamp lives in response_payload, never in
 * `detail`: detail is often the line the screen shows (a hotel's name and
 * room), and stamping it there replaced that text with {"test_mode":true}
 * on the live pay-and-book test.
 */
export function stampedPayload(raw: unknown, provider: unknown, env: Record<string, string | undefined> = process.env): unknown {
  if (providerKeyMode(provider, env) !== 'test') return raw ?? null;
  const base = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : { raw: raw ?? null };
  return { ...base, reach_test_mode: true };
}
