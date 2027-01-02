// Duffel Cars (REACH-KAYAK-AND-EXPEDIA-BUILD.md, Part C), against the shapes
// in Duffel's API reference (cars-search, cars-quotes, cars-bookings).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { searchCars, quoteCar, bookCar, mapRates, ageOn, toE164, TEST_DRIVE, DuffelCarsError } from '../../lib/providers/duffel-cars.ts';
import { readDriver } from '../../lib/cars/driver.ts';
import { mergeCarOptions, rankCarOptions } from '../../lib/cars/options.ts';
import { mapResults } from '../../lib/providers/kayak.ts';

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

const RATE = (id: string, amount: string, pay: string, seats = 4, extra: Record<string, unknown> = {}) => ({
  id, total_amount: amount, total_currency: 'USD', base_amount: amount, base_currency: 'USD', payment_type: pay,
  expires_at: '2027-03-01T15:30:00Z', mileage: { type: 'unlimited' },
  supplier: { name: 'Duffel Test Drive', logo_url: 'https://example.test/logo.png' },
  pickup_location: { name: 'Test Drive Airport', address: {}, geographic_coordinates: TEST_DRIVE },
  car: { name: 'Kia Picanto', code: 'MCMR', category: 'compact', type: 'four_door', transmission: 'manual', fuel: 'petrol', max_passengers: seats, baggage: { small: 1, large: 1 } },
  ...extra,
});
const SEARCH = { id: 'seh_1', live_mode: false, rates: [RATE('rae_000001', '101.34', 'postpaid'), RATE('rae_000002', '88.00', 'prepaid', 5), RATE('rae_000003', '120.00', 'guarantee', 7), { id: 'rae_bad', total_amount: 'n/a' }] };

function fake(replies: Array<{ status: number; body: unknown }>) {
  const calls: Array<{ url: string; body: unknown; headers: Record<string, string> }> = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)), headers: init.headers as Record<string, string> });
    const r = replies[Math.min(calls.length - 1, replies.length - 1)];
    return new Response(JSON.stringify(r.body), { status: r.status });
  }) as unknown as typeof fetch;
  return { f, calls };
}

test('rates map into the shared list; only postpaid ones are bookable by Reach', () => {
  const opts = mapRates(SEARCH);
  assert.equal(opts.length, 3, 'a rate without a readable price is left out');
  const post = opts.find(o => o.rateId === 'rae_000001')!;
  assert.deepEqual({ source: post.source, seller: post.seller, carClass: post.carClass, carName: post.carName, seats: post.seats, bags: post.bags, cents: post.totalPriceCents, bookable: post.bookable, payAt: post.payAt, free: post.freeCancellation },
    { source: 'duffel', seller: 'Duffel Test Drive', carClass: 'compact', carName: 'Kia Picanto', seats: 4, bags: 2, cents: 10134, bookable: true, payAt: 'postpaid', free: false });
  assert.equal(opts.find(o => o.rateId === 'rae_000002')!.bookable, false, 'prepaid is shown, not booked');
  assert.equal(opts.find(o => o.rateId === 'rae_000003')!.bookable, false, 'guarantee is shown, not booked');
  assert.deepEqual(mapRates({ rates: [] }), []);
});

test('the search sends what the reference names, wrapped in data, with Duffel-Version v2', async () => {
  const { f, calls } = fake([{ status: 200, body: { data: SEARCH } }]);
  const out = await searchCars({ ...TEST_DRIVE, pickupDate: '2027-03-10', dropoffDate: '2027-03-13', driver: { age: 35, residenceCountryCode: 'US' } }, { fetch: f, token: 'duffel_test_x' });
  assert.equal(out.length, 3);
  assert.match(calls[0].url, /\/cars\/search$/);
  assert.equal(calls[0].headers['Duffel-Version'], 'v2');
  assert.deepEqual(calls[0].body, { data: {
    pickup_date: '2027-03-10', pickup_time: '10:00', dropoff_date: '2027-03-13', dropoff_time: '10:00',
    pickup_location: { radius: 5, geographic_coordinates: { latitude: -24.38, longitude: -128.32 } },
    dropoff_location: { radius: 5, geographic_coordinates: { latitude: -24.38, longitude: -128.32 } },
    driver: { age: 35, residence_country_code: 'US' },
  } });
});

test('a quote carries the final price and terms; free cancellation only from the company\'s own words', async () => {
  const { f, calls } = fake([{ status: 200, body: { data: {
    id: 'qut_1', total_amount: '134.50', total_currency: 'USD', payment_type: 'postpaid', rate_id: 'rae_000001',
    supplier: { name: 'Duffel Test Drive' }, car: { name: 'Kia Picanto' },
    conditions: [{ title: 'Cancellation Policy', text: 'Free cancellation up to 24 hours before pickup.' }],
    charges: [{ amount: '5.00', currency: 'USD', description: 'Insurance fee' }],
  } } }]);
  const q = await quoteCar('rae_000001', { fetch: f, token: 'duffel_test_x' });
  assert.deepEqual(calls[0].body, { data: { rate_id: 'rae_000001' } });
  assert.equal(q.totalPriceCents, 13450, 'the quote\'s price, which can differ from the search');
  assert.equal(q.freeCancellation, true);
  assert.deepEqual(q.charges, [{ description: 'Insurance fee', amountCents: 500, currency: 'USD' }]);
  await assert.rejects(quoteCar('not a rate!', { fetch: f, token: 'duffel_test_x' }), DuffelCarsError);
});

test('booking sends the quote and the driver; a fraud refusal is final and said plainly', async () => {
  const { f, calls } = fake([{ status: 201, body: { data: { id: 'boo_1', reference: 'DTD-ABC123', status: 'confirmed', total_amount: '134.50', total_currency: 'USD' } } }]);
  const b = await bookCar('qut_1', { givenName: 'Ada', familyName: 'Lovelace', dateOfBirth: '1990-01-01', email: 'ada@example.com', phoneNumber: '+15555550100' }, { fetch: f, token: 'duffel_test_x' });
  assert.deepEqual(b, { bookingId: 'boo_1', reference: 'DTD-ABC123', status: 'confirmed', totalPriceCents: 13450, currency: 'USD' });
  assert.deepEqual(calls[0].body, { data: { quote_id: 'qut_1', driver: { given_name: 'Ada', family_name: 'Lovelace', date_of_birth: '1990-01-01', email: 'ada@example.com', phone_number: '+15555550100' } } });
  const fraud = fake([{ status: 422, body: { errors: [{ type: 'fraud_error', code: 'high_fraud_risk', message: 'x' }] } }]);
  await assert.rejects(bookCar('qut_1', { givenName: 'A', familyName: 'B', dateOfBirth: '1990-01-01', email: 'a@b.c', phoneNumber: '1' }, { fetch: fraud.f, token: 'duffel_test_x' }),
    (e: unknown) => e instanceof DuffelCarsError && e.kind === 'fraud');
});

test('a price that rose at quote is asked about again, with the same rule as every other booking', () => {
  const r = read('app/api/cars/book/route.ts');
  assert.match(r, /priceRose\(accepted, quote\.totalPriceCents\)/);
  assert.match(r, /code: 'price_changed'/);
  assert.match(r, /if \(quote\.paymentType !== 'postpaid'\)/);
  assert.match(r, /if \(body\?\.confirm !== true\) return NextResponse\.json\(\{ status: 'quoted', quote \}\)/, 'quote first; book only on the second press');
  const app = read('components/reach-app.jsx');
  assert.match(app, /st\.rose\?"Still book it":"Book it"/);
});

test('the booking row is written before Duffel is asked, holds no charged price, and refuses before the migration', () => {
  const r = read('app/api/cars/book/route.ts');
  const insert = r.indexOf(".from('bookings').insert(");
  const book = r.indexOf('await bookCar(');
  assert.ok(insert > 0 && book > insert, 'row first, then Duffel');
  assert.match(r, /price_cents: null/);
  assert.match(r, /made\?\.code === '23514'/);
  assert.match(r, /made\?\.code === '23505'/);
  const sql = read('sql/cars-2027-01-02.sql');
  assert.match(sql, /'restaurant', 'car'/);
  assert.match(sql, /create unique index if not exists bookings_car_quote_once/);
  assert.match(sql, /add column if not exists residence_country_code/);
});

test('missing driver details are named, and only ever the asker\'s own', async () => {
  const db = (row: Record<string, unknown> | null, firstError: { code: string } | null = null) => {
    let n = 0;
    return { from: () => ({ select: () => ({ eq: (_k: string, id: string) => ({ maybeSingle: async () => {
      n++; assert.equal(id, 'me');
      return n === 1 && firstError ? { data: null, error: firstError } : { data: row, error: null };
    } }) }) }) } as never;
  };
  const full = { first_name: 'Ada', last_name: 'Lovelace', date_of_birth: '1990-01-01', email: 'ada@example.com', phone: '(919) 555-0134', residence_country_code: 'US' };
  const ok = await readDriver(db(full), 'me');
  assert.equal(ok.ok, true);
  assert.equal(ok.ok && ok.driver.phoneNumber, '+19195550134', 'sent in international form');
  const gaps = await readDriver(db({ ...full, phone: '', residence_country_code: null, date_of_birth: null }), 'me');
  assert.deepEqual(gaps.ok === false && gaps.missing, ['date of birth', 'phone', 'country you live in']);
  const { residence_country_code: _gone, ...unmigrated } = full;
  const before = await readDriver(db(unmigrated, { code: '42703' }), 'me');
  assert.equal(before.ok === false && before.notMigrated, true, 'before the migration: not switched on, not "your details are missing"');
});

test('the driver\'s age is on the pickup day', () => {
  assert.equal(ageOn('1990-03-11', '2027-03-10'), 36);
  assert.equal(ageOn('1990-03-10', '2027-03-10'), 37);
  assert.equal(ageOn(null, '2027-03-10'), null);
  assert.equal(ageOn('2020-01-01', '2027-03-10'), null, 'nobody under 16 drives');
});

test('KAYAK and Duffel merge into one ranked list; one failing leaves the other', () => {
  const kayak = mapResults({ status: 'complete', agencies: { DTD: { displayName: 'Duffel Test Drive' } }, providers: { KY: { displayName: 'KAYAK' } },
    results: [{ pickupLocation: 'Test Drive Airport', car: { type: 'compact', passengers: 4 }, bookingOptions: [{ providerCode: 'KY', agencyCode: 'DTD', bookingUrl: 'https://sandbox.example/1', price: { price: 110 } }] }] });
  const duffel = mapRates(SEARCH);
  const merged = rankCarOptions(mergeCarOptions([kayak, duffel]), 4);
  assert.equal(merged.filter(o => o.source === 'kayak').length, 0, 'the same car is cheaper through Duffel, so KAYAK\'s offer of it goes');
  assert.equal(merged.filter(o => o.source === 'duffel').length, 3, 'one company\'s different rates for one car are all kept');
  assert.ok(merged.some(o => o.bookable), 'the rate Reach can book survives beside a cheaper one it cannot');
  assert.equal(mergeCarOptions([[], duffel]).length, 3);
  const route = read('app/api/cars/search/route.ts');
  assert.match(route, /await Promise\.all\(\[fromKayak\(\), fromDuffel\(\)\]\)/);
  assert.match(route, /duffel\.test \? TEST_DRIVE : await tripPlace\(ctx, q\.get\('planId'\)\)/, 'test mode searches only at Test Drive; live only at the trip\'s own place');
  assert.match(route, /duffel\.test && !token\.startsWith\('duffel_test_'\)/);
});

test('a phone number goes to Duffel in international form, or is asked for again', () => {
  assert.equal(toE164('(919) 555-0134', 'US'), '+19195550134');
  assert.equal(toE164('1-919-555-0134', 'US'), '+19195550134');
  assert.equal(toE164('+44 20 8016 0509', 'US'), '+442080160509');
  assert.equal(toE164('0044 20 8016 0509', null), '+442080160509');
  assert.equal(toE164('919 555 0134', 'GB'), null, 'ten digits are North American only for someone who lives there');
  assert.equal(toE164('12345', 'US'), null);
  assert.equal(toE164('', 'US'), null);
});

// Against Duffel itself: only when asked for (DUFFEL_CARS_LIVE_TEST=1), with
// a test token, at Test Drive. Not in every build — it calls Duffel and makes
// a practice booking. Its first run (2027-01-02, in a Vercel build) got a
// search and a quote back from Test Drive and was refused at the booking over
// a fictional phone number.
const TOKEN = process.env.DUFFEL_API_KEY ?? '';
const LIVE = process.env.DUFFEL_CARS_LIVE_TEST === '1' && TOKEN.startsWith('duffel_test_');
test('search, quote and book against Duffel Test Drive', { skip: !LIVE && 'set DUFFEL_CARS_LIVE_TEST=1 with a Duffel test token to run' }, async () => {
  const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const rates = await searchCars({ ...TEST_DRIVE, pickupDate: day(60), dropoffDate: day(63), driver: { age: 35, residenceCountryCode: 'US' } });
  assert.ok(rates.length > 0, 'Test Drive answers with rates');
  const post = rates.find(r => r.bookable);
  assert.ok(post?.rateId, 'a postpaid rate to book');
  const q = await quoteCar(post!.rateId!);
  assert.ok(q.quoteId && q.totalPriceCents > 0);
  const b = await bookCar(q.quoteId, { givenName: 'Test', familyName: 'Driver', dateOfBirth: '1990-01-01', email: 'test-driver@example.com', phoneNumber: '+442080160509' });
  assert.equal(b.status, 'confirmed');
});
