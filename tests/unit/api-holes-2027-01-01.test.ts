// Holes found by the API review on 2027-01-01, held shut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');

test('a member cannot wipe or rewrite the itinerary; only the first write is anyone\'s', () => {
  const r = read('app/api/plans/[planId]/itinerary/route.ts');
  const put = r.slice(r.indexOf('export async function PUT'));
  const post = r.slice(r.indexOf('export async function POST'), r.indexOf('export async function PUT'));
  assert.match(put, /await mayWrite\(ctx, \{ firstWrite: true \}\)/);
  assert.ok(put.indexOf('mayWrite(') < put.indexOf('replaceItinerary('), 'checked before anything is written');
  assert.match(post, /await mayWrite\(ctx, \{ firstWrite: false \}\)/);
  assert.match(post, /rowFromItem\(/, 'a single line goes through the contract (honestMode) too');
  assert.match(r, /changeRight\(\{ solo: st\.solo, organiser: st\.organiser, locked: st\.locked/);
  assert.match(r, /if \(opts\.firstWrite && !st\.locked\)/);
  assert.match(put, /Array\.isArray\(body\.items\)/, 'a bad body is a 400, not a 500');
});

test('an email that matches an account outside your circle is asked, not added', () => {
  const m = read('app/api/groups/[id]/members/route.ts');
  assert.match(m, /if \(targetUser\.id !== ctx\.user\.id\) \{/);
  assert.match(m, /if \(!circle\.has\(targetUser\.id\)\)/);
  const g = read('app/api/groups/route.ts');
  assert.match(g, /const directIds = knownIds\.filter\(id => mine\.has\(id\)\)/);
  assert.match(g, /askToJoin\(supabase, \{ groupId: group\.id, by: user\.id, userIds: askIds \}/);
});

test('a confirmed booking is undone only by whoever booked it or the organiser; stated amounts are capped', () => {
  const b = read('app/api/bookings/[id]/route.ts');
  assert.match(b, /booking\.fulfilled_by !== ctx\.user\.id/);
  assert.doesNotMatch(b, /detail: body\.detail/);
  const c = read('app/api/bookings/[id]/confirmation/route.ts');
  assert.match(c, /Math\.min\(stated, cap\)/);
});

test('a table watch stops when its owner is no longer in the group', () => {
  const w = read('lib/watch/table-server.ts');
  assert.match(w, /from\('group_members'\)\.select\('user_id'\)/);
  assert.match(w, /if \(!still\) return \{ gone: true \}/);
});

test('small holes: anonymous analytics, bad input, unencoded ids, unsigned webhooks', () => {
  assert.match(read('app/api/track/route.ts'), /groupId: userId && typeof body\.groupId === 'string'/);
  assert.doesNotMatch(read('app/api/user/data/route.ts'), /await req\.json\(\);/);
  assert.match(read('app/api/plans/[planId]/ledger/route.ts'), /amountCents > 10_000_000/);
  assert.match(read('app/api/plans/[planId]/funding/confirm/route.ts'), /\^pi_\[A-Za-z0-9\]\+\$/);
  assert.match(read('lib/booking/providers/rest.ts'), /encodeURIComponent\(String\(e\.eventId\)\)/);
  assert.match(read('app/api/webhooks/clerk/route.ts'), /ALLOW_UNSIGNED_WEBHOOKS !== '1'/);
});
