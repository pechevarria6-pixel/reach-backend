// Book, cancel, change — all by Reach (owner, 2027-01-01).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { refundFromPolicy } from '../../lib/booking/providers/hotels.liteapi.ts';
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('a room\'s refund is read from its policy, never guessed', () => {
  const now = new Date('2027-02-01T12:00:00Z');
  // Free until 5 Feb, then $50: cancelled on 1 Feb, all $200 back.
  const early = refundFromPolicy({ price: 200, currency: 'USD', cancellationPolicies: { refundableTag: 'RFN', cancelPolicyInfos: [{ cancelTime: '2027-02-05T00:00:00Z', amount: 50 }] } }, now);
  assert.deepEqual(early, { refundCents: 20000, currency: 'USD', refundable: true });
  // Past the deadline: the fee comes off.
  const late = refundFromPolicy({ price: 200, cancellationPolicies: { refundableTag: 'RFN', cancelPolicyInfos: [{ cancelTime: '2027-01-30T00:00:00Z', amount: 50 }] } }, now);
  assert.equal(late.refundCents, 15000);
  // Non-refundable: nothing back.
  assert.equal(refundFromPolicy({ price: 200, cancellationPolicies: { refundableTag: 'NRFN' } }, now).refundCents, 0);
  // No price to read: no figure is stated.
  assert.equal(refundFromPolicy({ cancellationPolicies: { refundableTag: 'RFN' } }, now).refundCents, null);
});

test('the cancel route undoes a room with LiteAPI, in two steps, and says "policy decides" when no figure came back', () => {
  const r = read('app/api/bookings/[id]/cancel/route.ts');
  assert.match(r, /booking\.vertical === 'hotel' && booking\.provider === 'liteapi' && booking\.mode === 'native'/);
  assert.match(r, /cancelLiteapiBooking\(String\(booking\.provider_ref\), \{ confirm \}\)/);
  assert.match(r, /\{ refundUnknown: true \}/);

});

test('cancelling a flight or a room is the organiser\'s (or a solo traveller\'s); asking what it gives back is anyone\'s', () => {
  const r = read('app/api/bookings/[id]/cancel/route.ts');
  assert.match(r, /if \(confirm && \(booking\.vertical === 'flight' \|\| booking\.vertical === 'hotel'\)\)/);
  assert.match(r, /Whoever set this trip up can cancel it/);
});

test('every booked flight and stay offers Change and Cancel, with the refund shown before anything happens', () => {
  const app = read('components/reach-app.jsx');
  assert.equal((app.match(/<BookingUndo line=\{it\}/g) ?? []).length, 2, 'both bookings lists');
  assert.match(app, /const offered=line\?\.st==="confirmed"&&line\?\.mode==="native"&&\(kind==="flight"\|\|kind==="hotel"\)/);
  const undo = app.slice(app.indexOf('function BookingUndo('), app.indexOf('function bookElsewhere('));
  assert.match(undo, /body:JSON\.stringify\(confirm\?\{confirm:true\}:\{\}\)/, 'asks first, cancels only on the second press');
  assert.match(undo, /What comes back is up to the hotel's cancellation policy\./);
  assert.match(undo, /Cancelled — pick another option below/);
});

test('ideas never stay unplanned: whoever opens the ballot writes the days still missing', () => {
  const app = read('components/reach-app.jsx');
  const ballot = app.slice(app.indexOf('function TripIdeas('), app.indexOf('\nfunction ', app.indexOf('function TripIdeas(') + 10));
  assert.match(ballot, /body:JSON\.stringify\(\{ideaDays:o\.id\}\)/);
  assert.match(ballot, /detailTripId:o\.id,planId,/);
  assert.match(ballot, /Date\.now\(\)-found<3\*60\*1000/, 'the finder\'s phone gets the first three minutes');
  const route = read('app/api/plans/[planId]/vote/route.ts');
  assert.match(route, /claimOnceOutcome\(ctx\.db, planId, ctx\.user\.id, 'idea_days_written', `\$\{planId\}:\$\{ideas\.set\}:\$\{ideaId\}:\$\{window\}`\)/);
  assert.match(route, /if \(!idea \|\| hasDays\) return NextResponse\.json\(\{ yours: false \}\)/);
});
