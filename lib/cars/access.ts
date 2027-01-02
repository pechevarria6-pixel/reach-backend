// ─── Who sees rental-car results ─────────────────────────────────────────
// KAYAK_CARS_MODE: off | sandbox | live.  DUFFEL_CARS_MODE: off | test | live.
// Test results (made-up prices, practice suppliers) are shown only to the
// accounts in REACH_TEST_EMAILS — the QA accounts — and always marked as
// test prices. Real travelers never see them; for them, off and test look
// the same: the Kayak search link the plan has always had.

export type CarsMode = 'off' | 'test' | 'live';

export function carsMode(raw: string | undefined): CarsMode {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'live') return 'live';
  if (v === 'sandbox' || v === 'test') return 'test';
  return 'off';
}

export function isTestAccount(email: string | null | undefined, list = process.env.REACH_TEST_EMAILS): boolean {
  const me = String(email ?? '').trim().toLowerCase();
  if (!me) return false;
  return String(list ?? '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean).includes(me);
}

/** Whether this person may be shown this source's results, and whether they are test ones. */
export function carsFor(mode: CarsMode, email: string | null | undefined, list?: string): { on: boolean; test: boolean } {
  if (mode === 'live') return { on: true, test: false };
  if (mode === 'test' && isTestAccount(email, list)) return { on: true, test: true };
  return { on: false, test: false };
}
