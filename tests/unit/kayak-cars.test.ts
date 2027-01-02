// KAYAK car search (REACH-KAYAK-AND-EXPEDIA-BUILD.md, Part B).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lookupCarCity, searchCars, mapResults, scrubKey, KayakError, type KayakCaller } from '../../lib/providers/kayak.ts';
import { rankCarOptions, mergeCarOptions, type CarOption } from '../../lib/cars/options.ts';
import { carsFor, carsMode } from '../../lib/cars/access.ts';

const KEY = 'sandbox-key-abcdef123456';
const caller: KayakCaller = { userTrackId: '3f0e5a7c-1111-4a2b-8c3d-aaaaaaaaaaaa', userAgent: 'Mozilla/5.0 test', ip: '203.0.113.9' };
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

// Built from the documented reply shape: results[].bookingOptions[] with
// providerCode, agencyCode, bookingUrl, price, car, policy, paymentType;
// agencies and providers maps at the top.
const REPLY = {
  searchId: 's1', cluster: 'c7', status: 'complete', currency: 'USD',
  agencies: { HZ: { displayName: 'Hertz', type: 'standard' }, TU: { displayName: 'Turo', type: 'peer-to-peer' } },
  providers: { KY: { displayName: 'KAYAK' }, PL: { displayName: 'Priceline' } },
  results: [
    { pickupLocation: 'BNA', car: { type: 'SUV', brand: 'Toyota RAV4', passengers: 5, bags: 3 },
      bookingOptions: [
        { providerCode: 'PL', agencyCode: 'HZ', bookingUrl: 'https://sandbox.example/book/1', price: { price: 212.4, displayPrice: '$212' }, policy: { cancellation: 'FREE_CANCELLATION' }, paymentType: 'PAY_LATER', badges: ['NEW_ENUM_VALUE'] },
        { providerCode: 'KY', agencyCode: 'HZ', bookingUrl: 'https://sandbox.example/book/2', price: { price: 199 }, policy: { cancellation: 'SOMETHING_NEW' }, paymentType: 'WHATEVER_2028' },
      ] },
    { pickupLocation: 'BNA', car: { type: 'Minivan', passengers: 7 },
      bookingOptions: [{ providerCode: 'KY', agencyCode: 'TU', bookingUrl: 'https://sandbox.example/book/3', price: { price: 260 } }] },
    { car: { type: 'Economy' }, bookingOptions: [{ providerCode: 'KY', agencyCode: 'ZZ', bookingUrl: 'not-a-link', price: { price: 50 } }] },
  ],
};

function fake(replies: Array<{ status: number; body?: unknown }>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = replies[Math.min(calls.length - 1, replies.length - 1)];
    return new Response(JSON.stringify(r.body ?? {}), { status: r.status });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const o = (f: typeof fetch) => ({ fetch: f, base: 'https://sandbox-en-us.kayakaffiliates.com', key: KEY, sleep: async () => {} });

test('a documented reply becomes ranked options; unknown enum values change nothing', () => {
  const opts = mapResults(REPLY);
  assert.equal(opts.length, 3, 'the option without a real link is left out');
  const rav = opts.find(x => x.bookingUrl?.endsWith('/1'))!;
  assert.deepEqual({ seller: rav.seller, agency: rav.agency, carClass: rav.carClass, seats: rav.seats, cents: rav.totalPriceCents, free: rav.freeCancellation, bookable: rav.bookable },
    { seller: 'Priceline', agency: 'Hertz', carClass: 'SUV', seats: 5, cents: 21240, free: true, bookable: false });
  assert.equal(opts.find(x => x.bookingUrl?.endsWith('/2'))!.payAt, 'WHATEVER_2028');
  assert.equal(opts.find(x => x.agency === 'Turo')!.agencyType, 'peer-to-peer');
});

test('an empty answer is an empty list', () => {
  assert.deepEqual(mapResults({ status: 'complete', results: [] }), []);
  assert.deepEqual(mapResults(null), []);
});

test('the search forwards the traveler\'s own browser, IP and session id, and polls until complete', async () => {
  const { f, calls } = fake([{ status: 200, body: { searchId: 's1', cluster: 'c7', status: 'first' } }, { status: 200, body: REPLY }]);
  const r = await searchCars({ cityId: '25588', pickupDate: '2027-05-14', dropoffDate: '2027-05-17' }, caller, o(f));
  assert.equal(r.partial, false);
  assert.equal(r.options.length, 3);
  assert.equal(calls.length, 2);
  const first = JSON.parse(String(calls[0].init.body));
  assert.deepEqual(first.searchStartParameters.pickup.location, { type: 'city', value: '25588' });
  assert.equal(JSON.parse(String(calls[1].init.body)).searchId, 's1');
  assert.match(calls[1].url, /[?&]cluster=c7(&|$)/);
  for (const c of calls) {
    assert.match(c.url, new RegExp(`userTrackId=${caller.userTrackId}`));
    const h = c.init.headers as Record<string, string>;
    assert.equal(h['user-agent'], 'Mozilla/5.0 test');
    assert.equal(h['x-original-client-ip'], '203.0.113.9');
  }
});

test('a search that never completes stops at its time budget and says partial', async () => {
  let t = 0;
  const { f, calls } = fake([{ status: 200, body: { searchId: 's1', cluster: 'c1', status: 'first', results: REPLY.results.slice(0, 1) } }]);
  const r = await searchCars({ cityId: '1', pickupDate: '2027-05-14', dropoffDate: '2027-05-17' }, caller,
    { ...o(f), now: () => (t += 1000), budgetMs: 15_000 });
  assert.equal(r.partial, true);
  assert.ok(calls.length >= 10 && calls.length <= 16, `polled ${calls.length} times`);
  assert.ok(r.options.length > 0, 'returns what it has');
});

test('401, 403 and 429 become errors that say what they mean, and never quote the key', async () => {
  for (const [status, kind] of [[401, 'access'], [403, 'access'], [429, 'rate_limited'], [400, 'bad_request']] as const) {
    const { f } = fake([{ status }]);
    await assert.rejects(lookupCarCity('Nashville', caller, o(f)), (e: unknown) => e instanceof KayakError && e.kind === kind && !e.message.includes(KEY));
  }
  assert.equal(scrubKey(`GET https://x/api?apiKey=${KEY}&searchTerm=a failed`, KEY), 'GET https://x/api?apiKey=[removed]&searchTerm=a failed');
  assert.doesNotMatch(scrubKey(`boom ${KEY}`, KEY), new RegExp(KEY));
});

test('autocomplete gives city ids, never free text to the search', async () => {
  const { f, calls } = fake([{ status: 200, body: [{ cityId: '25588', displayName: 'Nashville, TN' }, { name: 'no id' }] }]);
  assert.deepEqual(await lookupCarCity('BNA', caller, o(f)), [{ cityId: '25588', name: 'Nashville, TN' }]);
  assert.match(calls[0].url, /\/api\/affiliate\/autocomplete\/v1\/cars\?apiKey=.+&searchTerm=BNA$/);
});

const car = (p: Partial<CarOption>): CarOption => ({ source: 'kayak', seller: 'S', agency: 'A', agencyType: '', carClass: 'C', totalPriceCents: 10000, currency: 'USD', freeCancellation: false, payAt: '', bookable: false, ...p });

test('ranking: enough seats first, then the lowest total, then free cancellation — never commission', () => {
  const ranked = rankCarOptions([
    car({ agency: 'cheap-small', seats: 4, totalPriceCents: 5000 }),
    car({ agency: 'fits-dear', seats: 7, totalPriceCents: 30000 }),
    car({ agency: 'fits-cheap', seats: 7, totalPriceCents: 20000 }),
    car({ agency: 'fits-cheap-free', seats: 8, totalPriceCents: 20000, freeCancellation: true }),
    car({ agency: 'unsaid', totalPriceCents: 1000 }),
  ], 6);
  assert.deepEqual(ranked.map(r => r.agency), ['fits-cheap-free', 'fits-cheap', 'fits-dear', 'unsaid', 'cheap-small']);

});

test('the same car from two sources is one car, at the lower total; a failed source adds nothing', () => {
  const merged = mergeCarOptions([
    [car({ agency: 'Hertz', carClass: 'SUV', pickupPlace: 'BNA', totalPriceCents: 21000 })],
    [car({ source: 'duffel', agency: 'hertz ', carClass: 'suv', pickupPlace: 'bna', totalPriceCents: 19000, bookable: true })],
    [],
  ]);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].totalPriceCents, 19000);
});

test('test results reach only test accounts; off is off for everyone', () => {
  const list = 'qa@example.com, qa2@example.com';
  assert.deepEqual(carsFor(carsMode('sandbox'), 'QA@example.com', list), { on: true, test: true });
  assert.deepEqual(carsFor(carsMode('sandbox'), 'someone@example.com', list), { on: false, test: false });
  assert.deepEqual(carsFor(carsMode(undefined), 'qa@example.com', list), { on: false, test: false });
  assert.deepEqual(carsFor(carsMode('live'), 'someone@example.com', list), { on: true, test: false });
});

test('the route is signed-in, rate limited, keeps a per-session track id out of the account id, and never logs a request address', () => {
  const r = read('app/api/cars/search/route.ts');
  assert.match(r, /await requireUser\(\)/);
  assert.match(r, /allowance\(ctx\.db, ctx\.user\.id, 'car_search'/);
  assert.match(r, /crypto\.randomUUID\(\)/);
  assert.match(r, /httpOnly: true/);
  assert.doesNotMatch(r, /userTrackId[^\n]*ctx\.user\.id/);
  assert.match(r, /split\(','\)\[0\]\.trim\(\)/);
  const k = read('lib/providers/kayak.ts');
  assert.doesNotMatch(k, /console\.(log|error)/, 'the client never logs; the route logs only kind and status');
  assert.doesNotMatch(read('components/reach-app.jsx'), /KAYAK_API_KEY/);
});

test('an ordinary account keeps the Kayak link; car comparison sits beside it only when the server says so', () => {
  const app = read('components/reach-app.jsx');
  assert.match(app, /See cars at \{d\.car\.from\.iata\} →<\/a>\n\s*<CarCompare /);
  assert.match(app, /fetch\("\/api\/cars\/search\?check=1"\)/);
  assert.match(app, /if\(!on\)return null;/);
  assert.match(app, /Test prices — not real/);
  assert.match(read('app/api/health/providers/route.ts'), /401: \{ status: 'refused', detail: 'key missing or expired' \}/);
});
