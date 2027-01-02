// ─── The driver, from what Reach already holds ───────────────────────────
// A rental company needs the driver's legal name, date of birth, email and
// phone to book, and their age and country of residence to price. All but
// the country are on the user row already (the same legal name a flight
// uses). The country is asked once (sql/cars-2027-01-02.sql adds it).
// Only ever read for the person asking: nobody sees another member's.
import type { SupabaseClient } from '@supabase/supabase-js';
import { toE164, type CarDriver } from '../providers/duffel-cars.ts';

export type DriverMissing = 'name' | 'date of birth' | 'phone' | 'country you live in';

export type DriverRead =
  | { ok: true; driver: CarDriver; residenceCountryCode: string }
  | { ok: false; missing: DriverMissing[]; notMigrated?: boolean };

export async function readDriver(db: SupabaseClient, userId: string): Promise<DriverRead> {
  let notMigrated = false;
  let { data, error } = await db.from('users')
    .select('first_name, last_name, date_of_birth, email, phone, residence_country_code').eq('id', userId).maybeSingle();
  if (error?.code === '42703') {
    notMigrated = true;
    ({ data, error } = await db.from('users').select('first_name, last_name, date_of_birth, email, phone').eq('id', userId).maybeSingle() as never);
  }
  if (error || !data) {
    console.error('[cars] could not read the driver', { code: error?.code ?? 'none' });
    return { ok: false, missing: ['name', 'date of birth', 'phone', 'country you live in'], notMigrated };
  }
  const u = data as Record<string, unknown>;
  const s = (k: string) => (typeof u[k] === 'string' ? (u[k] as string).trim() : '');
  const missing: DriverMissing[] = [];
  if (!s('first_name') || !s('last_name')) missing.push('name');
  if (!/^\d{4}-\d{2}-\d{2}/.test(s('date_of_birth'))) missing.push('date of birth');
  const country = s('residence_country_code').toUpperCase();
  // In the international form a rental company takes; a number that cannot
  // be read as one is asked for again rather than sent to be refused.
  const phone = toE164(s('phone'), /^[A-Z]{2}$/.test(country) ? country : null);
  if (!phone) missing.push('phone');
  if (!/^[A-Z]{2}$/.test(country)) missing.push('country you live in');
  if (missing.length) return { ok: false, missing, ...(notMigrated ? { notMigrated } : {}) };
  return {
    ok: true,
    residenceCountryCode: country,
    driver: { givenName: s('first_name'), familyName: s('last_name'), dateOfBirth: s('date_of_birth').slice(0, 10), email: s('email'), phoneNumber: phone as string },
  };
}
