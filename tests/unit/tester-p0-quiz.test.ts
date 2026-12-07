// Run with: npm run test:unit
// REACH-TESTER-FEEDBACK-2026-12-02, item 2: a finished quiz is not asked again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { knownFromProfile, carry } from '../../lib/profile-carry.ts';

const done = (answers: object) => knownFromProfile({ version: 3, answers } as never);

test('a finished profile quiz answers the pace and the hard nos', () => {
  const k = done({ plan: ['daily'], dislikes: ['Camping', 'Clubs'], no_way_text: 'boats' });
  assert.equal(k?.pace, 'balanced');
  assert.deepEqual(k?.noWayJose, ['camping', 'custom:Clubs', 'custom:boats']);
});

test('no hard nos is an answer; a skipped screen is not', () => {
  assert.equal(done({ plan: 'wing', eat_everything: true })?.noWayAnswered, true);
  const skipped = done({ plan: 'wing', skipped: ['no_way'] });
  assert.equal(skipped?.noWayAnswered, undefined);
  assert.equal(skipped?.pace, 'spontaneous');
});

test('picks that disagree are asked, not averaged; an unfinished quiz carries nothing', () => {
  assert.equal(done({ plan: ['wing', 'hourly'] })?.pace, undefined);
  assert.equal(done({ plan: ['full', 'hourly'] })?.pace, 'packed');
  assert.equal(knownFromProfile({ version: 2, answers: { plan: 'wing' } }), null);
  assert.equal(knownFromProfile(null), null);
});

test('your own answers win over the last plan, and hard nos add up', () => {
  const k = carry({ pace: 'packed', tripType: ['beach'], noWayJose: ['hiking'] }, { pace: 'relaxed', noWayAnswered: true, noWayJose: ['camping'] });
  assert.equal(k?.pace, 'relaxed');
  assert.deepEqual(k?.tripType, ['beach']);
  assert.deepEqual(k?.noWayJose, ['hiking', 'camping']);
});

test('both trip quizzes are given it, with a way to be asked everything', () => {
  const app = readFileSync('components/reach-app.jsx', 'utf8');
  assert.match(app, /known=\{carry\(knownFromPlan\(latestPlan\),knownFromProfile\(/);
  assert.match(app, /known=\{initial\?null:knownFromProfile\(/);
  assert.match(app, /<GroupTripScreen \{\.\.\.cp\} \{\.\.\.props\} user=\{user\}\/>/);
  assert.match(app, /fixed&&qStep===0&&carried\.length>0/);
  assert.match(app, /const \[known\]=useState\(knownNow\);/);
});
