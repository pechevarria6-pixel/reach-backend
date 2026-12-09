// Run with: npm run test:unit
// REACH-TESTER-FEEDBACK-2026-12-02, item 9: input errors must be explained.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { z } from 'zod';
import { refusal, dateRangeProblem, FIELD_WORDS, NOT_A_FIELD } from '../../lib/field-errors.ts';

const fail = (schema: z.ZodTypeAny, v: unknown) => {
  const r = schema.safeParse(v);
  assert.equal(r.success, false);
  return refusal(r.error!);
};

test('a refused field is named, with what it wants', () => {
  const r = fail(z.object({ phone: z.string().min(8), lastName: z.string().max(3) }), { phone: '12', lastName: 'Longer' });
  assert.deepEqual(r.fields, { phone: FIELD_WORDS.phone, lastName: FIELD_WORDS.lastName });
  assert.equal(r.error, FIELD_WORDS.phone);
});

test('one bad address in a list is a problem with the list', () => {
  const r = fail(z.object({ inviteEmails: z.array(z.string().email()) }), { inviteEmails: ['a@b.co', 'nope'] });
  assert.equal(r.fields.inviteEmails, FIELD_WORDS.inviteEmails);
});

test('our own mistake names no field, and never prints ours', () => {
  for (const v of [null, { group_id: 'x' }]) {
    const r = fail(z.object({ group_id: z.string().uuid() }), v);
    assert.deepEqual(r, { error: NOT_A_FIELD, fields: {} });
  }
});

test('dates say which one is wrong', () => {
  const at = (s: string, e: string, overnight = true) => dateRangeProblem(s, e, { today: '2026-12-08', overnight })?.field ?? null;
  assert.equal(at('2026-12-07', '2026-12-10'), 'start');
  assert.equal(at('2026-12-10', '2026-12-09'), 'end');
  assert.equal(at('2026-12-10', '2026-12-10'), 'end');
  assert.equal(at('2026-12-10', '2026-12-10', false), null);
  assert.equal(at('', '2026-12-01'), 'end');
  assert.equal(at('2026-12-08', '2026-12-09'), null);
  assert.equal(at('', ''), null);
});

test('every form route answers with the reason, not "Invalid request"', () => {
  for (const f of ['plans', 'plans/[planId]', 'plans/[planId]/itinerary', 'groups', 'groups/[id]', 'payments', 'profile', 'profile/loyalty']) {
    const src = readFileSync(`app/api/${f}/route.ts`, 'utf8');
    assert.match(src, /refusal\(parsed\.error\)/, f);
    assert.doesNotMatch(src, /'Invalid request'|'Check the values and try again'/, f);
  }
});

test('the forms show it beside the field', () => {
  const app = readFileSync('components/reach-app.jsx', 'utf8');
  for (const id of ['bad-phone', 'bad-dob', 'bad-legal', 'bad-home', 'bad-programme', 'bad-venmo', 'bad-cashtag', 'bad-zelle', 'bad-mydates', 'bad-tripdates', 'bad-plandates']) {
    assert.ok(app.includes(`<FieldNote id="${id}"`), id);
    assert.ok(app.includes(`fieldProps("${id}"`), id);
  }
});
