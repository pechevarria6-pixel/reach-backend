// Run with: npm run test:unit
// REACH-TESTER-FEEDBACK-2026-12-02, items 5 and 8.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { voteOutcome, readIdeas, voteTitles, patchPicks, mayPick, type SavedIdeas } from '../../lib/trip-vote.ts';
import { settleVote } from '../../lib/vote-settle.ts';

const T0 = Date.parse('2026-12-10T12:00:00Z');
const at = (h: number) => new Date(T0 + h * 3_600_000);
const ideas = (over: Partial<SavedIdeas> = {}): SavedIdeas => ({
  set: 'S', rev: 1, mode: 'trip', foundBy: 'a', foundAt: at(0).toISOString(),
  options: [['Porto', 900], ['Lisbon', 700], ['Rome', 800]].map(([t, n], i) => ({ id: `S:${i + 1}`, title: String(t), destination: String(t), total_per_person: Number(n) })),
  ...over,
});
const v = (user_id: string, option: string, h = 1) => ({ user_id, option, voted_at: at(h).toISOString() });
const run = (votes: ReturnType<typeof v>[], h: number, o: { ideas?: SavedIdeas; start?: string; members?: string[] } = {}) =>
  voteOutcome({ ideas: o.ideas ?? ideas(), votes, memberIds: o.members ?? ['a', 'b', 'c'], startDate: o.start ?? '2027-03-01', now: at(h) });

test('most votes wins once everyone has voted, whoever the organiser is', () => {
  assert.equal(run([v('a', 'Rome'), v('b', 'Porto')], 2).state, 'open');
  assert.deepEqual(run([v('a', 'Rome'), v('b', 'Porto'), v('c', 'Porto')], 2), { state: 'decided', winner: 'Porto', how: 'votes' });
});

test('48 hours closes it without the last voter', () => {
  const votes = [v('a', 'Porto'), v('b', 'Porto')];
  assert.deepEqual(run(votes, 47), { state: 'open', closesAt: at(48).toISOString() });
  assert.equal(run(votes, 48).state, 'decided');
});

test('nobody voted in time: a late first voter does not decide alone', () => {
  assert.equal(run([], 60).state, 'open');
  assert.deepEqual(run([v('a', 'Rome', 60)], 61), { state: 'open', closesAt: at(108).toISOString() });
  assert.equal(run([v('a', 'Rome', 60)], 108).state, 'decided');
});

test('a tie goes to a runoff, then to the cheaper', () => {
  const two = { members: ['a', 'b'] };
  const tied = [v('a', 'Porto'), v('b', 'Rome')];
  assert.deepEqual(run(tied, 2, two), { state: 'runoff', titles: ['Porto', 'Rome'] });
  const ro = ideas({ runoff: { titles: ['Porto', 'Rome'], startedAt: at(2).toISOString() } });
  // The votes that tied are not votes in the runoff.
  assert.equal(run(tied, 3, { ...two, ideas: ro }).state, 'open');
  assert.deepEqual(run([v('a', 'Porto', 3), v('b', 'Porto', 3)], 4, { ...two, ideas: ro }), { state: 'decided', winner: 'Porto', how: 'votes' });
  assert.deepEqual(run([v('a', 'Porto', 3), v('b', 'Rome', 3)], 4, { ...two, ideas: ro }), { state: 'decided', winner: 'Rome', how: 'price' });
  assert.deepEqual(run([], 26, { ...two, ideas: ro }), { state: 'decided', winner: 'Rome', how: 'price' });
  assert.deepEqual(voteTitles({ trip_options: ro }), ['Porto', 'Rome']);
});

test('an idea with no price never wins on price', () => {
  const i = ideas({ runoff: { titles: ['Porto', 'Rome'], startedAt: at(2).toISOString() } });
  i.options[2].total_per_person = 0;
  assert.deepEqual(run([], 26, { ideas: i }), { state: 'decided', winner: 'Porto', how: 'price' });
});

test('tonight: two hours to vote, and a tie goes straight to price', () => {
  const start = '2026-12-10', members = ['a', 'b', 'c'];
  assert.equal(run([v('a', 'Porto')], 1.5, { start, members }).state, 'open');
  assert.deepEqual(run([v('a', 'Porto'), v('b', 'Lisbon')], 2, { start, members }), { state: 'decided', winner: 'Lisbon', how: 'price' });
});

test('in a group nobody may pick, the organiser included; one person may', () => {
  assert.equal(mayPick({ memberCount: 2 }), false);
  assert.equal(mayPick({ memberCount: 1 }), true);
  const p = (fields: object, undecided = true) => patchPicks({ undecided, fields: fields as never, onlyIfUndecided: false, pickOption: null });
  assert.equal(p({ status: 'planning' }), true);
  assert.equal(p({ destination_style: null }), true);
  assert.equal(p({ status: 'cancelled' }), false);
  assert.equal(p({ status: 'approved' }, false), false);
  const route = readFileSync('app/api/plans/[planId]/route.ts', 'utf8');
  assert.match(route, /picks && !mayPick\(\{ memberCount: members\.length \}\)/);
});

// A database small enough to see: one plan, its votes, its members.
function fake(plan: Record<string, unknown>, votes: ReturnType<typeof v>[]) {
  const notes: { user_id: string; title: string }[] = [];
  const db = { from(table: string) {
    let op = 'select', payload: any = null; const eqs: [string, unknown][] = []; let before: string | null = null;
    const result = () => {
      if (table === 'plans') {
        const ti = plan.trip_options as SavedIdeas;
        const val = (k: string) => k === 'trip_options->>rev' ? String(ti.rev) : k === 'trip_options->>set' ? ti.set : plan[k];
        if (!eqs.every(([k, x]) => val(k) === x)) return { data: null, error: null };
        if (op === 'update') Object.assign(plan, payload);
        return { data: { ...plan }, error: null };
      }
      if (table === 'group_members') return { data: ['a', 'b'].map(user_id => ({ user_id, role: 'member', users: { name: user_id } })), error: null };
      if (table === 'votes') {
        if (op === 'delete') votes.splice(0, votes.length, ...votes.filter(x => x.voted_at >= before!));
        return { data: votes, error: null };
      }
      if (table === 'notifications' && op === 'insert') notes.push(...[payload].flat());
      return { data: [], error: null };
    };
    const q: any = new Proxy({}, { get: (_t, k: string) => {
      if (k === 'then') return (ok: any, no: any) => Promise.resolve(result()).then(ok, no);
      if (k === 'maybeSingle' || k === 'single') return async () => result();
      return (...a: any[]) => {
        if (k === 'update' || k === 'insert' || k === 'delete') { op = k; payload = a[0]; }
        if (k === 'eq') eqs.push([a[0], a[1]]);
        if (k === 'lt') before = a[1];
        return q;
      };
    } });
    return q;
  } };
  return { db: db as never, notes };
}
const row = () => ({ id: 'p', group_id: 'g', status: 'voting', destination_style: 'undecided', start_date: '2027-03-01', trip_options: ideas() } as Record<string, unknown>);

test('the result is saved once, however many ask at the same time', async () => {
  const plan = row();
  const { db } = fake(plan, [v('a', 'Porto'), v('b', 'Porto')]);
  const all = await Promise.all([1, 2, 3].map(() => settleVote(db, 'p', { send: null, now: at(2) })));
  assert.equal(all.filter(x => x === 'decided').length, 1);
  assert.equal(plan.title, 'Porto');
  assert.equal(plan.status, 'planning');
  assert.equal(plan.budget_cents, 90000);
  assert.equal(readIdeas(plan.trip_options)?.result?.how, 'votes');
});

test('a tie opens the runoff and clears the votes that tied', async () => {
  const plan = row(); const votes = [v('a', 'Porto'), v('b', 'Rome')];
  const { db } = fake(plan, votes);
  assert.equal(await settleVote(db, 'p', { send: null, now: at(2) }), 'runoff');
  assert.equal(votes.length, 0);
  assert.equal(plan.destination_style, 'undecided');
  assert.equal(await settleVote(db, 'p', { send: null, now: at(3) }), 'open');
  assert.equal(await settleVote(db, 'p', { send: null, now: at(26) }), 'decided');
  assert.equal(plan.title, 'Rome');
});

test('item 8: chosen dates are a yes or other dates, not two empty boxes', () => {
  const app = readFileSync('components/reach-app.jsx', 'utf8');
  assert.match(app, /onClick=\{planDatesWork\}/);
  assert.match(app, /\(!plan\.startDate\|\|otherDates\)&&<>/);
});
