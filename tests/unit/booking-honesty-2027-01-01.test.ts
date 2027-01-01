// Booking holes found on 2027-01-01, held shut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { honestMode, itemFromRow } from '../../lib/contracts/itinerary-item.ts';
import { isTestBooking, stampedPayload } from '../../lib/booking/test-mode.ts';
import { bookingTracker } from '../../lib/plan-steps.ts';
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('only flights and stays may say Reach books them — on the way in and out', () => {
  assert.equal(honestMode('flight', 'reach'), 'reach');
  assert.equal(honestMode('hotel', 'reach'), 'reach');
  assert.equal(honestMode('activity', 'reach'), 'ahead', 'Viator is search-only');
  assert.equal(honestMode('restaurant', 'reach'), 'ahead');
  assert.equal(itemFromRow({ type: 'event', title: 'Show', booking_mode: 'reach' } as never).booking_mode, 'ahead', 'an old stored promise is read back honestly');
});

test('"Booked by Reach" only when Reach made the booking itself', () => {
  const line = { id: 'l1', type: 'flight', booking_mode: 'reach' };
  const mine = bookingTracker([line] as never, [{ id: 'b', itinerary_item_id: 'l1', status: 'confirmed', mode: 'redirect', fulfilled_by: 'u1' }]);
  assert.equal(mine.items[0].byReach, false);
  const reach = bookingTracker([line] as never, [{ id: 'b', itinerary_item_id: 'l1', status: 'confirmed', mode: 'native', fulfilled_by: null }]);
  assert.equal(reach.items[0].byReach, true);
  assert.match(read('components/reach-app.jsx'), /t\.byReach\?"Booked by Reach":"You booked it"/);
});

test('a booking made on a test key says so, and keeps saying so after live keys arrive', () => {
  const testEnv = { DUFFEL_API_KEY: 'duffel_test_x', LITEAPI_KEY: 'sand_x' };
  const liveEnv = { DUFFEL_API_KEY: 'duffel_live_x', LITEAPI_KEY: 'prod_x' };
  assert.equal(isTestBooking({ provider: 'duffel', detail: null }, testEnv), true);
  assert.equal(isTestBooking({ provider: 'liteapi', detail: null }, testEnv), true);
  assert.equal(isTestBooking({ provider: 'duffel', detail: null }, liveEnv), false);
  const stamped = stampedPayload({ orderId: 'x' }, 'duffel', testEnv) as Record<string, unknown>;
  assert.deepEqual(stamped, { orderId: 'x', reach_test_mode: true });
  assert.equal(isTestBooking({ provider: 'duffel', detail: 'Cambria · 2 nights', response_payload: stamped }, liveEnv), true, 'stamped: still a test after the switch');
  assert.match(read('app/api/bookings/[id]/approve/route.ts'), /response_payload: stampedPayload\(/);
  assert.match(read('app/api/bookings/[id]/approve/route.ts'), /detail: result\.detail \|\| booking\.detail \|\| null,/, 'detail is never stamped');
  assert.match(read('app/api/bookings/route.ts'), /test_mode: isTestBooking\(b\)/);
  assert.match(read('components/reach-app.jsx'), /it\.raw\?\.test_mode\?chip\(it\.st==="confirmed"\?"Test booking — not real":"Test price — not real","red"\)/);
});

test('Discover never promises Reach confirms, and never ends without a link', () => {
  const app = read('components/reach-app.jsx');
  assert.doesNotMatch(app, /Reach takes it from here and confirms/);
  assert.doesNotMatch(app, /Send this to Reach/);
  assert.match(app, /findLinks\(\{title:exp\?\.title,type:isRestaurant\?"restaurant":"activity"/);
  assert.doesNotMatch(app.slice(app.indexOf('const submitBooking=async'), app.indexOf('const submitBooking=async') + 1500), /booking_mode:"reach"/);
});

test('the night-out prompt never asks for a table Reach books', () => {
  assert.doesNotMatch(read('app/api/trips/generate/route.ts'), /"booking": "reach" if it takes reservations/);
});

test('a stay waits only when nobody can be named; a flight still needs everyone', async () => {
  const { travellersMissing } = await import('../../lib/booking/approval.ts');
  const full = { name: 'Pat', firstName: 'Pat', lastName: 'Lee', email: 'p@x.com' };
  const half = { name: 'Sam', firstName: 'Sam', lastName: '', email: 's@x.com' };
  assert.deepEqual(travellersMissing('hotel', [full, half] as never), []);
  assert.deepEqual(travellersMissing('hotel', [half] as never), ['Sam']);
  assert.ok(travellersMissing('flight', [full, half] as never).includes('Sam'));
  assert.match(read('lib/booking/providers/hotels.liteapi.ts'), /const lead = named\[0\]/);
});
