// Run with: npm run test:unit
// REACH-TESTER-FEEDBACK-2026-12-02, item 4: people are findable by name, and
// finding somebody never puts them in a group.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { askAddress, askedUser, askToJoin, circleOf } from '../../lib/ask-to-join.ts';
import { normalizeEmail } from '../../lib/invites.ts';

type Row = Record<string, any>;
function fake(t: Record<string, Row[]>, fail: string[] = []) {
  return { from(table: string) {
    let op = 'select', payload: any; const tests: ((r: Row) => boolean)[] = [];
    const run = () => {
      if (fail.includes(table)) return { data: null, error: { code: 'X' } };
      const rows = (t[table] ??= []);
      if (op === 'insert') {
        const add = [payload].flat();
        if (table === 'group_invites' && rows.some(r => r.email === add[0].email && r.group_id === add[0].group_id)) return { data: null, error: { code: '23505' } };
        rows.push(...add);
        return { data: add, error: null };
      }
      return { data: rows.filter(r => tests.every(f => f(r))), error: null };
    };
    const q: any = {
      select: () => q, insert: (p: any) => { op = 'insert'; payload = p; return q; },
      eq: (k: string, v: any) => { tests.push(r => r[k] === v); return q; },
      is: (k: string, v: any) => { tests.push(r => (r[k] ?? null) === v); return q; },
      in: (k: string, v: any[]) => { tests.push(r => v.includes(r[k])); return q; },
      maybeSingle: async () => { const r = run(); return { data: (r.data as Row[] | null)?.[0] ?? null, error: r.error }; },
      then: (ok: any, no: any) => Promise.resolve(run()).then(ok, no),
    };
    return q;
  } } as never;
}

test('your circle is who you share a group with, and unread is not empty', async () => {
  const t = { group_members: [{ group_id: 'g', user_id: 'me' }, { group_id: 'g', user_id: 'sam' }, { group_id: 'x', user_id: 'jo' }] };
  assert.deepEqual([...(await circleOf(fake(t), 'me'))!], ['sam']);
  assert.equal(await circleOf(fake(t, ['group_members']), 'me'), null);
});

test('a stranger is asked once, by notification, and is not in the group', async () => {
  const t: Record<string, Row[]> = {
    users: [{ id: 'me', name: 'Pat Lee', findable_by_name: true }, { id: 'new', findable_by_name: true }, { id: 'hidden', findable_by_name: false }],
    groups: [{ id: 'g', name: 'Ski crew' }],
  };
  const p = { groupId: 'g', by: 'me', userIds: ['new', 'hidden'] };
  assert.deepEqual(await askToJoin(fake(t), p, null), ['new']);
  await askToJoin(fake(t), p, null);
  assert.equal(t.group_invites.length, 1);
  assert.equal(t.notifications.length, 1);
  assert.equal(t.notifications[0].title, 'Pat Lee invited you to Ski crew');
  assert.equal(t.group_members, undefined);
});

test('signing in never claims it, and only the person asked can take it', () => {
  assert.equal(askedUser(askAddress('u1')), 'u1');
  assert.equal(askedUser('sam@example.com'), null);
  assert.doesNotMatch(normalizeEmail(askAddress('u1')), /@/);
  assert.match(readFileSync('app/api/invites/[token]/route.ts', 'utf8'), /asked && asked !== ctx\.user\.id/);
});

test('search gives a name and a photo, skips anybody who said no, and is counted', () => {
  const src = readFileSync('app/api/users/search/route.ts', 'utf8');
  assert.doesNotMatch(src, /select\([^)]*email/);
  assert.match(src, /eq\('findable_by_name', true\)/);
  assert.match(src, /allowance\(/);
  for (const f of ['groups', 'groups/[id]/members']) assert.match(readFileSync(`app/api/${f}/route.ts`, 'utf8'), /askToJoin\(/);
});

test('the find-by-name switch is hidden until its column exists', () => {
  const profile = readFileSync('app/api/profile/route.ts', 'utf8');
  assert.match(profile, /findable: 'findable_by_name' in row \? \(row\.findable_by_name \?\? true\) : null/);
  const app = readFileSync('components/reach-app.jsx', 'utf8');
  assert.match(app, /toggles\.filter\(t=>c\[t\.k\]!==null\)\.map/);
});
