// Run with: npm run test:unit
// REACH-TESTER-FEEDBACK-2026-12-02, item 1: one trip, one price, every screen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { planShares, shareByItem } from '../../lib/money.ts';
import { moneyChip } from '../../lib/checkout.ts';

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

test('each member\'s items add up to exactly what they are charged, however the cents fall', () => {
  const members = ['a', 'b', 'c'];
  const skipSets = [[], [{ ref: '1', userId: 'b' }], [{ ref: '0', userId: 'a' }, { ref: '0', userId: 'c' }]];
  for (const prices of [[100001, 16463], [100001, 16463, 20002], [1, 1], [10, 5], [96924]]) {
    for (const skips of skipSets) {
      const items = prices.map((p, i) => ({ ref: String(i), priceCents: p }));
      const charged = planShares(items.map(i => ({ id: i.ref, price_cents: i.priceCents })), 0, members, skips);
      for (const m of members) assert.equal(sum(shareByItem(items, members, skips, m)), charged[m], JSON.stringify({ prices, skips, m }));
      assert.equal(sum(charged), prices.reduce((a, b) => a + b, 0), 'nobody loses or invents a cent');
    }
  }
});

// The November fix passed on a fixture that held a hotel the API never sent.
// So this reads the route: what the Budget tab uses must include what nobody
// can opt out of.
test('the API sends the hotel, and the Budget tab reads that list', () => {
  const route = readFileSync('app/api/plans/[planId]/participation/route.ts', 'utf8');
  assert.match(route, /costs: \[\s*\.\.\.items,\s*\.\.\.chargedNow\s*\.filter\(b => !canOptOut\(b\.vertical\)/);
  const app = readFileSync('components/reach-app.jsx', 'utf8');
  assert.match(app, /const priced=share\?\.costs\|\|share\?\.items;/);
  assert.match(app, /lineCosts\(items,planBookings,priced,/);
  assert.doesNotMatch(app, /Math\.ceil\(targetCents\/participants\)/);
});

test('the chip is the price once there is one, and a budget called a budget before', () => {
  assert.equal(moneyChip({ targetCents: 96924, myShareCents: 96924 } as never, 900, true), '$969.24 priced');
  assert.equal(moneyChip({ targetCents: 96924, myShareCents: 32308 } as never, 900, false), '$323.08 your share');
  assert.equal(moneyChip({ targetCents: 0, myShareCents: 90000 } as never, 900, false), '$900/person budget');
  assert.equal(moneyChip(null, undefined, false), null);
  assert.equal(moneyChip(null, 0, true), null);
});

test('a quote that is not in dollars is never added up as dollars', () => {
  assert.match(readFileSync('lib/booking/providers/flights.duffel.ts', 'utf8'), /total_currency\.toUpperCase\(\) !== 'USD'/);
  assert.match(readFileSync('lib/booking/providers/hotels.liteapi.ts', 'utf8'), /if \(foreign\(roomType\.offerRetailRate\)\) return null;/);
});
