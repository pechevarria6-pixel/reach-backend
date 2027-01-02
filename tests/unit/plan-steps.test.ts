import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stepStates, cannotSign, bookingTracker } from '../../lib/plan-steps.ts';

const signed = { at: '2026-09-22T20:00:00Z', by: 'u1' };

test('a fresh plan opens on the overview and locks the rest', () => {
  assert.deepEqual(stepStates({}), { overview: 'open', budget: 'locked', bookings: 'locked' });
});

test('each sign-off unlocks the next, in order', () => {
  assert.deepEqual(stepStates({ overview: signed }), { overview: 'done', budget: 'open', bookings: 'locked' });
  assert.deepEqual(stepStates({ overview: signed, budget: signed, bookings: signed }),
    { overview: 'done', budget: 'done', bookings: 'done' });
});

test('a later step signed without an earlier one does not count', () => {
  assert.deepEqual(stepStates({ budget: signed }), { overview: 'open', budget: 'locked', bookings: 'locked' });
});

test('the server refuses out of order, and the last step while anything is open', () => {
  assert.match(cannotSign('budget', {}) ?? '', /overview first/);
  assert.equal(cannotSign('budget', { overview: signed }), null);
  assert.match(cannotSign('bookings', { overview: signed, budget: signed }, 2) ?? '', /2 things are still to book/);
  assert.equal(cannotSign('bookings', { overview: signed, budget: signed }, 0), null);
});

// The Downtown Raleigh Italian Evening, as it is: a pint you walk into and a
// dinner you can book ahead. Since 2027-01-02 a table is optional (owner: "not
// every dinner or lunch needs to be booked — it's optional, and approved by
// the user"): it is listed, with its way to reserve, and counts for nothing.
test('the Raleigh evening offers its dinner table, optional, and the pint is not on the list', () => {
  const lines = [
    { id: 'a', type: 'restaurant', booking_mode: 'walk_in' },
    { id: 'b', type: 'restaurant', booking_mode: 'ahead', filled: false },
  ];
  const t = bookingTracker(lines);
  assert.equal(t.items.length, 1);
  assert.equal(t.items[0].optional, true);
  assert.equal(t.total, 0, 'an optional table is not something the plan waits on');
  assert.equal(bookingTracker([lines[0], { ...lines[1], filled: true }]).items[0].done, true, 'reserving it still shows as reserved');
});

test('a ticket or anything else booked ahead is still required; only a table is optional', () => {
  const t = bookingTracker([
    { id: 'e', type: 'event', venue_website: 'https://example.com/t', booking_mode: null },
    { id: 'p', type: 'activity', booking_mode: 'ahead' },
    { id: 'r', type: 'restaurant', booking_mode: 'ahead' },
  ]);
  assert.equal(t.total, 2);
  assert.deepEqual(t.items.map(i => !!i.optional), [false, false, true]);
});

test("Reach's lines are done when their booking is confirmed, not before", () => {
  const lines = [{ id: 'h', type: 'hotel', booking_mode: 'reach' }, { id: 'f', type: 'flight', booking_mode: 'reach' }];
  const t = bookingTracker(lines, [
    { itinerary_item_id: 'h', status: 'confirmed' },
    { itinerary_item_id: 'f', status: 'awaiting_approval' },
  ]);
  assert.deepEqual(t.items.map(i => [i.who, i.done]), [['reach', true], ['reach', false]]);
});

test("a table booked on the seller's site is done once its booking row says so, not before", () => {
  const lines = [{ id: 'd', type: 'restaurant', booking_mode: 'ahead', filled: false }];
  const done = (rows: { itinerary_item_id: string; status: string }[]) => bookingTracker(lines, rows).items[0].done;
  assert.equal(done([{ itinerary_item_id: 'd', status: 'awaiting_approval' }]), false);
  // "I've got it" writes the row, not the line.
  assert.equal(done([{ itinerary_item_id: 'd', status: 'confirmed' }]), true);
  // Another line's confirmation is not this one's.
  assert.equal(done([{ itinerary_item_id: 'x', status: 'confirmed' }]), false);
});

test('a ticket from the seller counts until somebody says they have it', () => {
  const t = bookingTracker([{ id: 'e', type: 'event', venue_website: 'https://example.com/t', booking_mode: null }]);
  assert.equal(t.total, 1);
  assert.equal(t.items[0].who, 'you');
});

test('a tick says what made it, so "Not booked after all" can undo that and not something else', () => {
  const lines = [{ id: 'd', type: 'restaurant', booking_mode: 'ahead', filled: false }];
  // Confirmed through "I've got it": the booking row is what has to go back.
  const byRow = bookingTracker(lines, [{ id: 'bk1', itinerary_item_id: 'd', status: 'confirmed' }]).items[0];
  assert.deepEqual(byRow.via, ['booking']);
  assert.deepEqual(byRow.bookingIds, ['bk1']);
  // Ticked on the line: only the line.
  const byLine = bookingTracker([{ ...lines[0], filled: true }]).items[0];
  assert.deepEqual(byLine.via, ['line']);
  assert.deepEqual(byLine.bookingIds, []);
  // Both: both, or clearing one leaves it ticked by the other.
  const both = bookingTracker([{ ...lines[0], filled: true }], [{ id: 'bk1', itinerary_item_id: 'd', status: 'confirmed' }]).items[0];
  assert.deepEqual(both.via, ['line', 'booking']);
  // Once the row is put back to pending, nothing says it is done.
  assert.equal(bookingTracker(lines, [{ id: 'bk1', itinerary_item_id: 'd', status: 'pending' }]).items[0].done, false);
});
