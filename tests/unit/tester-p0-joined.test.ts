// Run with: npm run test:unit
// REACH-TESTER-FEEDBACK-2026-12-02, item 3: being added to a group is news.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tellJoined } from '../../lib/joined-note.ts';

function fakeDb(members: { user_id: string; users: { name: string | null } }[], fail = false) {
  const notes: { user_id: string; title: string; url: string }[] = [];
  const chain = (result: unknown) => {
    const q: Record<string, unknown> = { then: (ok: (v: unknown) => unknown) => Promise.resolve(result).then(ok) };
    for (const m of ['select', 'eq', 'in', 'maybeSingle']) q[m] = () => q;
    return q;
  };
  const db = {
    from(table: string) {
      if (table === 'groups') return chain(fail ? { data: null, error: { code: 'XX' } } : { data: { name: 'Beach crew' }, error: null });
      if (table === 'group_members') return chain({ data: members, error: null });
      if (table === 'notifications') return { insert: async (rows: typeof notes) => { notes.push(...rows); return { error: null }; } };
      return chain({ data: [], error: null });
    },
  };
  return { db: db as never, notes };
}
const M = (id: string, name: string | null) => ({ user_id: id, users: { name } });
const said = (notes: { user_id: string; title: string }[]) => Object.fromEntries(notes.map(n => [n.user_id, n.title]));

test('the person added is told who by; the others are told who; the adder is not', async () => {
  const { db, notes } = fakeDb([M('ann', 'Ann Lee'), M('bo', 'Bo'), M('sam', 'Sam Diaz')]);
  await tellJoined(db, { groupId: 'g1', joined: ['sam'], by: 'ann' }, null);
  assert.deepEqual(said(notes), { sam: 'Ann added you to Beach crew', bo: 'Sam joined Beach crew' });
  assert.equal(notes[0].url, '/home?group=g1');
});

test('an invite link tells everybody already there, and people without a name are not blank', async () => {
  const { db, notes } = fakeDb([M('ann', 'Ann'), M('x', null)]);
  await tellJoined(db, { groupId: 'g1', joined: ['x'], by: null }, null);
  assert.deepEqual(said(notes), { x: "You're in Beach crew", ann: 'Somebody new joined Beach crew' });
});

test('nobody new is no news, and a failed read never throws at the join', async () => {
  const none = fakeDb([M('ann', 'Ann')]);
  await tellJoined(none.db, { groupId: 'g1', joined: [], by: 'ann' }, null);
  assert.equal(none.notes.length, 0);
  const broken = fakeDb([], true);
  await tellJoined(broken.db, { groupId: 'g1', joined: ['x'], by: null }, null);
  assert.equal(broken.notes.length, 0);
});

test('every way into a group calls it', () => {
  for (const f of ['app/api/groups/[id]/members/route.ts', 'app/api/groups/route.ts', 'app/api/invites/[token]/route.ts', 'lib/invites.ts']) {
    assert.match(readFileSync(f, 'utf8'), /await tellJoined\(/, f);
  }
  assert.match(readFileSync('app/api/me/route.ts', 'utf8'), /claimInvitesFor\([^)]*pushSender\(\)\)/);
});
