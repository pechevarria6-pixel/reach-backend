// Run with: npm run test:unit
// REACH-TESTER-FEEDBACK-2026-12-02, item 7: add people by phone, by name, and
// from the people you have travelled with.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalPhone, phoneAddress, phoneOf, phoneShown, smsHref, inviteText } from '../../lib/phone-invite.ts';
import { normalizeEmail } from '../../lib/invites.ts';

test('a phone number is read the way people type one', () => {
  assert.equal(normalPhone('(555) 123-4567'), '+15551234567');
  assert.equal(normalPhone('+44 20 7946 0958'), '+442079460958');
  for (const bad of ['123', '555-CALL-NOW', 'sam@example.com', '0000000000', '', null]) assert.equal(normalPhone(bad), null, String(bad));
});

test('a texted invite is never claimed by signing in, and shows only four digits', () => {
  const a = phoneAddress('+15551234567');
  assert.equal(phoneOf(a), '+15551234567');
  assert.doesNotMatch(normalizeEmail(a), /@/);
  assert.equal(phoneShown('+15551234567'), 'Invited by text · •••4567');
});

test('the text opens in their own messages app, with the link in it', () => {
  const body = inviteText({ groupName: 'Ski crew', link: 'https://www.alcanzar.io/invite/abc' });
  assert.equal(body, 'Join Ski crew on Reach so we can plan together: https://www.alcanzar.io/invite/abc');
  assert.equal(smsHref('+15551234567', 'hi there'), 'sms:+15551234567?&body=hi%20there');
});

test('a number is never looked up against accounts', () => {
  const route = readFileSync('app/api/groups/[id]/members/route.ts', 'utf8');
  const fn = route.slice(route.indexOf('async function byPhone'), route.indexOf('export async function DELETE'));
  assert.doesNotMatch(fn, /from\('users'\)/);
});

test('both add screens offer the people you have travelled with', () => {
  const app = readFileSync('components/reach-app.jsx', 'utf8');
  assert.equal(app.match(/=useRecentPeople\(\)/g)?.length, 2);
  assert.match(readFileSync('app/api/users/search/route.ts', 'utf8'), /searchParams\.get\('recent'\) === '1'/);
});
