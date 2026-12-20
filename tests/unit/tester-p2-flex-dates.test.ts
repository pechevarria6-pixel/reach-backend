// Run with: npm run test:unit
// REACH-TESTER-FEEDBACK-2026-12-02, item 12: cheaper flights on nearby days.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cheaperDays, flexDaysFor, onDates, WORTH_CENTS } from '../../lib/booking/flex-dates.ts';

const day = (start: string, prices: Array<number | null>) => ({ start, end: start, prices });

test('only days cheaper per person, by enough to matter, cheapest first', () => {
  const got = cheaperDays({ here: [60000, 40000], seats: 4, days: [
    day('2027-03-04', [50000, 40000]),   // $25 each less
    day('2027-03-06', [59000, 40000]),   // $2.50 each: not worth a move
    day('2027-03-07', [40000, 30000]),   // $75 each less
    day('2027-03-08', [70000, 40000]),   // dearer
  ] });
  assert.deepEqual(got.map(d => [d.start, d.perPersonSavingCents]), [['2027-03-07', 7500], ['2027-03-04', 2500]]);
  assert.ok(got.every(d => d.perPersonSavingCents >= WORTH_CENTS));
});

test('a day missing any flight is not cheaper, and no baseline means no comparison', () => {
  assert.deepEqual(cheaperDays({ here: [60000, 40000], seats: 2, days: [day('2027-03-04', [10000, null])] }), []);
  assert.deepEqual(cheaperDays({ here: [null], seats: 2, days: [day('2027-03-04', [10000])] }), []);
});

test('the trip keeps its length, and never starts before tomorrow', () => {
  assert.deepEqual(flexDaysFor('2026-12-21', '2026-12-24', '2026-12-20').map(d => d.start), ['2026-12-20', '2026-12-22', '2026-12-23', '2026-12-24']);
  const f = onDates({ departDate: '2027-03-05', returnDate: '2027-03-08', offerKey: 'k' } as never, '2027-03-05', { start: '2027-03-03', end: '2027-03-06' }) as { departDate: string; returnDate: string; offerKey?: string };
  assert.equal(f.departDate, '2027-03-03');
  assert.equal(f.returnDate, '2027-03-06');
  assert.equal(f.offerKey, undefined);
});

test('searched only when asked, and moving is the organiser\'s date change', () => {
  const app = readFileSync('components/reach-app.jsx', 'utf8');
  assert.match(app, /Check other days/);
  assert.match(app, /onMoveDates=\{\(s,e\)=>\{setChanging\(null\);moveDates\(s,e\);\}\}/);
  assert.match(readFileSync('app/api/plans/[planId]/flexible/route.ts', 'utf8'), /allowance\(ctx\.db, ctx\.user\.id, 'flex_dates'/);
});
