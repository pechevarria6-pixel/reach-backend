// ─── Duffel Cars: search, quote, book (server only) ──────────────────────
// REACH-KAYAK-AND-EXPEDIA-BUILD.md, Part C, checked against Duffel's API
// reference (duffel.com/docs/api/v2/cars-search, cars-quotes, cars-bookings,
// read 2027-01-02). Where the reference and the brief differ, the reference
// is followed:
//
//   POST /cars/search    { data: { pickup_date, pickup_time "HH:MM", dropoff_*,
//                          pickup_location / dropoff_location { radius,
//                          geographic_coordinates { latitude, longitude } },
//                          driver { age, residence_country_code } } }
//                        → data.rates[] { id, total_amount "101.34",
//                          total_currency, payment_type, supplier { name },
//                          car { name, category, max_passengers, baggage },
//                          pickup_location { name } }
//   POST /cars/quotes    { data: { rate_id } } → id, total_amount, conditions[]
//   POST /cars/bookings  { data: { quote_id, driver { given_name, family_name,
//                          date_of_birth, email, phone_number } } }
//                        → id, reference, status
//
// Same account and token as flights (DUFFEL_API_KEY), same Duffel-Version.
// Only 'postpaid' rates are bookable here: paid at the counter, no card, no
// money through Reach. 'guarantee' and 'prepaid' are shown without a button
// until the owner settles the payment route with Duffel and counsel.
import type { CarOption } from '../cars/options.ts';

const BASE = process.env.DUFFEL_BASE || 'https://api.duffel.com';

/** Duffel Test Drive, the practice supplier: test-mode searches go only here. */
export const TEST_DRIVE = { latitude: -24.38, longitude: -128.32 } as const;

export type DuffelCarsFailure = 'not_configured' | 'refused' | 'rate_limited' | 'fraud' | 'unreachable' | 'unknown';

export class DuffelCarsError extends Error {
  readonly status: number | null;
  readonly kind: DuffelCarsFailure;
  constructor(message: string, status: number | null, kind: DuffelCarsFailure) {
    super(message);
    this.status = status;
    this.kind = kind;
  }
}

type Opts = { fetch?: typeof fetch; token?: string };

async function post(path: string, data: unknown, o: Opts): Promise<Record<string, unknown>> {
  const token = o.token ?? process.env.DUFFEL_API_KEY ?? '';
  if (!token) throw new DuffelCarsError('Cars are not configured for this deployment.', null, 'not_configured');
  let res: Response;
  try {
    res = await (o.fetch ?? fetch)(`${BASE}${path}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Duffel-Version': 'v2', 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ data }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch (e) {
    throw new DuffelCarsError(e instanceof Error && /abort|timeout/i.test(e.message) ? 'Duffel did not answer in time.' : 'Duffel could not be reached.', null, 'unreachable');
  }
  const body = await res.json().catch(() => ({})) as Record<string, unknown>;
  if (!res.ok) {
    const first = (Array.isArray(body.errors) ? body.errors[0] : null) as Record<string, unknown> | null;
    // A high fraud risk is final: the docs say not to retry it.
    if (res.status === 422 && (first?.type === 'fraud_error' || first?.code === 'high_fraud_risk')) {
      throw new DuffelCarsError("The rental company couldn't accept this booking. Try another car or book it on the company's own site.", 422, 'fraud');
    }
    if (res.status === 429) throw new DuffelCarsError('Duffel is busy — try again in a minute.', 429, 'rate_limited');
    const said = typeof first?.message === 'string' ? first.message.slice(0, 200) : null;
    throw new DuffelCarsError(said ?? `Duffel answered ${res.status}.`, res.status, res.status >= 400 && res.status < 500 ? 'refused' : 'unknown');
  }
  return (body.data ?? {}) as Record<string, unknown>;
}

const text = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const cents = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? Math.round(n * 100) : NaN; };

export type DuffelCarSearch = {
  latitude: number; longitude: number;
  pickupDate: string; dropoffDate: string;
  pickupTime?: string; dropoffTime?: string;
  driver: { age: number; residenceCountryCode: string };
};

/** Each rate as a CarOption; only postpaid ones are marked bookable. */
export function mapRates(data: Record<string, unknown> | null | undefined): CarOption[] {
  const out: CarOption[] = [];
  for (const r of Array.isArray(data?.rates) ? data!.rates as Record<string, unknown>[] : []) {
    const total = cents(r.total_amount);
    const id = text(r.id);
    if (!id || !Number.isFinite(total) || total <= 0) continue;
    const car = (r.car ?? {}) as Record<string, unknown>;
    const bags = (car.baggage ?? {}) as Record<string, unknown>;
    const bagCount = (Number(bags.small) || 0) + (Number(bags.large) || 0);
    const supplier = text((r.supplier as Record<string, unknown> | undefined)?.name) || 'Rental company';
    const pay = text(r.payment_type);
    out.push({
      source: 'duffel',
      seller: supplier,
      agency: supplier,
      agencyType: '',
      carClass: text(car.category) || 'Car',
      ...(text(car.name) ? { carName: text(car.name) } : {}),
      ...(Number.isFinite(Number(car.max_passengers)) && car.max_passengers != null ? { seats: Number(car.max_passengers) } : {}),
      ...(bagCount > 0 ? { bags: bagCount } : {}),
      totalPriceCents: total,
      currency: text(r.total_currency) || 'USD',
      // A search rate carries no cancellation terms; they come with the
      // quote. Not free until a quote says so.
      freeCancellation: false,
      payAt: pay,
      bookable: pay === 'postpaid',
      rateId: id,
      pickupPlace: text((r.pickup_location as Record<string, unknown> | undefined)?.name),
    });
  }
  return out;
}

export async function searchCars(s: DuffelCarSearch, o: Opts = {}): Promise<CarOption[]> {
  const at = { radius: 5, geographic_coordinates: { latitude: s.latitude, longitude: s.longitude } };
  const data = await post('/cars/search', {
    pickup_date: s.pickupDate, pickup_time: s.pickupTime ?? '10:00',
    dropoff_date: s.dropoffDate, dropoff_time: s.dropoffTime ?? '10:00',
    pickup_location: at, dropoff_location: at,
    driver: { age: s.driver.age, residence_country_code: s.driver.residenceCountryCode },
  }, o);
  return mapRates(data);
}

export type CarQuote = {
  quoteId: string; totalPriceCents: number; currency: string; paymentType: string;
  conditions: { title: string; text: string }[]; charges: { description: string; amountCents: number; currency: string }[];
  freeCancellation: boolean; supplier: string; carName: string;
};

/** The price the rental company will actually hold, and its terms. May differ from the search. */
export async function quoteCar(rateId: string, o: Opts = {}): Promise<CarQuote> {
  if (!/^[A-Za-z0-9_]{6,80}$/.test(rateId)) throw new DuffelCarsError("That isn't a car rate Duffel gave us.", 400, 'refused');
  const q = await post('/cars/quotes', { rate_id: rateId }, o);
  const conditions = (Array.isArray(q.conditions) ? q.conditions : []).map(c => ({ title: text((c as Record<string, unknown>).title), text: text((c as Record<string, unknown>).text) }));
  return {
    quoteId: text(q.id),
    totalPriceCents: cents(q.total_amount),
    currency: text(q.total_currency) || 'USD',
    paymentType: text(q.payment_type),
    conditions,
    charges: (Array.isArray(q.charges) ? q.charges : []).map(c => ({ description: text((c as Record<string, unknown>).description), amountCents: cents((c as Record<string, unknown>).amount), currency: text((c as Record<string, unknown>).currency) })),
    // Only from the rental company's own words on this quote.
    freeCancellation: conditions.some(c => /cancel/i.test(c.title) && /free cancellation/i.test(c.text)),
    supplier: text((q.supplier as Record<string, unknown> | undefined)?.name),
    carName: text((q.car as Record<string, unknown> | undefined)?.name),
  };
}

export type CarDriver = { givenName: string; familyName: string; dateOfBirth: string; email: string; phoneNumber: string };

export async function bookCar(quoteId: string, driver: CarDriver, o: Opts = {}): Promise<{ bookingId: string; reference: string; status: string; totalPriceCents: number; currency: string }> {
  const b = await post('/cars/bookings', {
    quote_id: quoteId,
    driver: { given_name: driver.givenName, family_name: driver.familyName, date_of_birth: driver.dateOfBirth, email: driver.email, phone_number: driver.phoneNumber },
  }, o);
  return { bookingId: text(b.id), reference: text(b.reference), status: text(b.status), totalPriceCents: cents(b.total_amount), currency: text(b.total_currency) || 'USD' };
}

/**
 * A phone number in the international form Duffel accepts (+15551234567),
 * or null when it cannot be worked out safely. Duffel refused a booking over
 * a number that was not (2027-01-02, Test Drive: "Field 'phone_number' is
 * invalid"). A bare 10-digit number is read as North American only when the
 * driver lives in the US or Canada; anything else must already carry its +.
 */
export function toE164(phone: unknown, residence: string | null = null): string | null {
  const raw = text(phone).trim();
  if (!raw) return null;
  const digits = raw.replace(/[^\d]/g, '');
  if (raw.startsWith('+')) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  if (raw.startsWith('00') && digits.length >= 10 && digits.length <= 17) return `+${digits.slice(2)}`;
  const na = residence === 'US' || residence === 'CA';
  if (na && digits.length === 10) return `+1${digits}`;
  if (na && digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return null;
}

/** Age on the pickup day, from a date of birth. Null when it cannot be read. */
export function ageOn(dateOfBirth: unknown, day: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text(dateOfBirth));
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m || !d) return null;
  let age = Number(d[1]) - Number(m[1]);
  if (d[2] + d[3] < m[2] + m[3]) age -= 1;
  return age >= 16 && age <= 110 ? age : null;
}
