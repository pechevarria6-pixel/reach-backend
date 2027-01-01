// The Home Moment card: every word verified (lib/moments.ts).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { usHolidays, longWeekends, nextMoment, momentWords, type MomentGroup } from '../../lib/moments.ts';

test('the 2027 federal holidays and their observed days, as OPM lists them', () => {
  const h = Object.fromEntries(usHolidays(2027).map(x => [x.key, [x.date, x.observed]]));
  assert.deepEqual(h.new_year, ['2027-01-01', '2027-01-01']);
  assert.deepEqual(h.mlk, ['2027-01-18', '2027-01-18']);
  assert.deepEqual(h.presidents, ['2027-02-15', '2027-02-15']);
  assert.deepEqual(h.memorial, ['2027-05-31', '2027-05-31']);
  assert.deepEqual(h.juneteenth, ['2027-06-19', '2027-06-18'], 'a Saturday holiday is observed the Friday before');
  assert.deepEqual(h.independence, ['2027-07-04', '2027-07-05'], 'a Sunday holiday is observed the Monday after');
  assert.deepEqual(h.labor, ['2027-09-06', '2027-09-06']);
  assert.deepEqual(h.columbus, ['2027-10-11', '2027-10-11']);
  assert.deepEqual(h.veterans, ['2027-11-11', '2027-11-11']);
  assert.deepEqual(h.thanksgiving, ['2027-11-25', '2027-11-25']);
  assert.deepEqual(h.christmas, ['2027-12-25', '2027-12-24']);
  // New Year's Day 2028 is a Saturday: observed Friday 31 December 2027.
  assert.equal(usHolidays(2028).find(x => x.key === 'new_year')!.observed, '2027-12-31');
});

test('only the holidays that make a long weekend count, with the days they run', () => {
  const lw = Object.fromEntries(longWeekends(2027).map(x => [x.key, [x.start, x.end, x.nights]]));
  assert.deepEqual(lw.memorial, ['2027-05-29', '2027-05-31', 2], 'Saturday to Monday');
  assert.deepEqual(lw.juneteenth, ['2027-06-18', '2027-06-20', 2], 'observed Friday: Friday to Sunday');
  assert.deepEqual(lw.thanksgiving, ['2027-11-25', '2027-11-28', 3], 'Thursday to Sunday');
  assert.equal(lw.veterans, undefined, 'a Thursday Veterans Day is not a long weekend');
});

const group = (over: Partial<MomentGroup> = {}): MomentGroup => ({ id: 'g1', name: 'The lake crew', memberCount: 5, plans: [], ...over });

test('a moment 3–8 weeks out, in the US only', () => {
  // 10 April 2027 → Memorial Day weekend starts 29 May: 49 days, 7 weeks.
  const m = nextMoment({ today: '2027-04-10', country: 'US', groups: [group()] });
  assert.equal(m?.holiday.key, 'memorial');
  assert.equal(m?.weeksAway, 7);
  assert.equal(nextMoment({ today: '2027-04-10', country: 'PT', groups: [group()] }), null, 'a US holiday is not their calendar');
  assert.equal(nextMoment({ today: '2027-04-10', country: null, groups: [group()] }), null, 'no country, no card');
  // Memorial Day too close (9 days): the next one in the window is Juneteenth,
  // a Saturday in 2027, observed Friday 18 June — 29 days, 4 weeks.
  const next = nextMoment({ today: '2027-05-20', country: 'US', groups: [group()] });
  assert.equal(next?.holiday.key, 'juneteenth');
  assert.equal(next?.weeksAway, 4);
  // Nothing from three to eight weeks out: no card.
  assert.equal(nextMoment({ today: '2027-03-01', country: 'US', groups: [group()] }), null);
});

test('never for a group that already has something on those days, or a group of one', () => {
  const busy = group({ plans: [{ status: 'planning', startDate: '2027-05-29', endDate: '2027-05-31', title: 'Lake weekend' }] });
  assert.equal(nextMoment({ today: '2027-04-10', country: 'US', groups: [busy] }), null);
  assert.equal(nextMoment({ today: '2027-04-10', country: 'US', groups: [group({ memberCount: 1 })] }), null);
  // A called-off plan on those days does not count as planned.
  const off = group({ plans: [{ status: 'cancelled', startDate: '2027-05-29', endDate: '2027-05-31', title: 'x' }] });
  assert.ok(nextMoment({ today: '2027-04-10', country: 'US', groups: [off] }));
});

test('the line says only what Reach holds: last trip, else your own dated answer, else nothing planned', () => {
  const withTrip = group({ plans: [{ status: 'booked', startDate: '2027-02-12', endDate: '2027-02-14', title: 'Asheville' }] });
  const m1 = nextMoment({ today: '2027-04-10', country: 'US', groups: [withTrip] })!;
  assert.deepEqual(momentWords(m1, '2027-04-10'), { title: 'Memorial Day is 7 weeks away', line: 'Your last trip together was Asheville, in February.' });
  const m2 = nextMoment({ today: '2027-04-10', country: 'US', groups: [group()] })!;
  assert.equal(momentWords(m2, '2027-04-10', { answer: '3_6_months', answeredOn: '2026-10-03' }).line,
    'In October 2026 you said it had been 3–6 months since The lake crew met up.');
  assert.equal(momentWords(m2, '2027-04-10', { answer: 'never', answeredOn: '2027-03-01' }).line, "In March you said The lake crew hadn't met up yet.");
  assert.equal(momentWords(m2, '2027-04-10', { answer: 'skipped', answeredOn: '2027-03-01' }).line, 'The lake crew has nothing planned for it yet.');
  assert.equal(momentWords(m2, '2027-04-10', { answer: 'this_month', answeredOn: '2027-03-01' }).line, 'The lake crew has nothing planned for it yet.');
  assert.equal(momentWords(m2, '2027-04-10', null).line, 'The lake crew has nothing planned for it yet.');
});

test('of several free groups, the one longest without a trip in Reach', () => {
  const recent = group({ id: 'a', name: 'A', plans: [{ status: 'booked', startDate: '2027-03-01', endDate: '2027-03-02', title: 'Recent' }] });
  const never = group({ id: 'b', name: 'B' });
  assert.equal(nextMoment({ today: '2027-04-10', country: 'US', groups: [recent, never] })?.group.id, 'b');
});

test('Home shows at most one, with "See ideas", and the reconnection route dates its answer', () => {
  const app = readFileSync(new URL('../../components/reach-app.jsx', import.meta.url), 'utf8');
  const home = app.slice(app.indexOf('function HomeScreen('), app.indexOf('\nfunction ', app.indexOf('function HomeScreen(') + 10));
  assert.match(home, /nextMoment\(/);
  assert.equal((home.match(/>See ideas</g) ?? []).length, 1, "one card, one See ideas");
  const route = readFileSync(new URL('../../app/api/groups/[id]/reconnection/route.ts', import.meta.url), 'utf8');
  assert.match(route, /answeredOn/);
});
