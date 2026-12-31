// ─── The vote decides where a group goes ────────────────────────────────
// REACH-TESTER-FEEDBACK-2026-12-02, item 5: nobody picks the trip for the
// group. The organiser used to, and could go against the votes.
//
// The rule is voteOutcome (lib/trip-vote.ts). This applies it, from four
// places: a vote being cast, somebody leaving, anybody opening the vote, and
// the hourly pings run. The schedule is not relied on — GitHub runs it a few
// times a day — so a vote past its time also closes for whoever looks next.
//
// Any number of those can arrive together. The write names the set and the
// revision it read, so exactly one lands, and only that one tells people.
import type { SupabaseClient } from '@supabase/supabase-js';
import { readIdeas, voteOutcome, shownTitle, pickedTitle, type SavedIdeas } from './trip-vote.ts';
import { membersOf } from './trip-ideas-store.ts';
import { notifyUsers, type Sender } from './notify-user.ts';

/** The photograph and the map pin for the place, once there is one. Best effort. */
export type Dress = (plan: Record<string, unknown>) => Promise<void>;

export type Settled = 'decided' | 'runoff' | 'open' | 'failed';

export async function settleVote(
  db: SupabaseClient, planId: string,
  opts: { actorId?: string | null; send: Sender | null; dress?: Dress; now?: Date },
): Promise<Settled> {
  const { data: plan, error } = await db.from('plans')
    .select('id, group_id, status, destination_style, start_date, trip_options').eq('id', planId).maybeSingle();
  if (error) {
    console.error('[vote-settle] could not read the plan', { planId, code: error.code });
    return 'failed';
  }
  const ideas = readIdeas(plan?.trip_options);
  if (!plan || !ideas || plan.status !== 'voting' || plan.destination_style !== 'undecided') return 'open';

  const [members, votes] = await Promise.all([
    membersOf(db, String(plan.group_id)),
    db.from('votes').select('user_id, option, voted_at').eq('plan_id', planId),
  ]);
  if (!members || votes.error) {
    console.error('[vote-settle] could not read the votes', { planId, code: votes.error?.code });
    return 'failed';
  }
  const now = opts.now ?? new Date();
  const outcome = voteOutcome({
    ideas, now, startDate: plan.start_date ?? null,
    memberIds: members.map(m => m.userId),
    votes: (votes.data ?? []).map(v => ({ user_id: String(v.user_id), option: String(v.option), voted_at: v.voted_at ?? null })),
  });
  if (outcome.state === 'open') return 'open';

  const at = now.toISOString();
  const idea = outcome.state === 'decided' ? ideas.options.find(o => o.title === outcome.winner) : null;
  const next: SavedIdeas = outcome.state === 'runoff'
    ? { ...ideas, rev: ideas.rev + 1, runoff: { titles: outcome.titles, startedAt: at } }
    : { ...ideas, rev: ideas.rev + 1, result: { title: outcome.winner, how: outcome.how, at } };
  const updates: Record<string, unknown> = { trip_options: next, updated_at: at };
  if (idea) {
    Object.assign(updates, {
      title: pickedTitle(idea),
      destination_city: idea.city || null,
      destination_country: idea.country_code ? String(idea.country_code).toUpperCase() : null,
      budget_cents: Math.round((Number(idea.total_per_person) || 0) * 100),
      why_chosen: (idea.used_suggestions ?? []).length ? idea.used_suggestions : null,
      destination_style: null,
      status: 'planning',
    });
  }
  const { data: wrote, error: writeErr } = await db.from('plans').update(updates)
    .eq('id', planId).eq('destination_style', 'undecided').eq('status', 'voting')
    .eq('trip_options->>set', ideas.set).eq('trip_options->>rev', String(ideas.rev))
    .select().maybeSingle();
  if (writeErr) {
    console.error('[vote-settle] could not save the result', { planId, code: writeErr.code });
    return 'failed';
  }
  // Somebody else's request got there first, or an idea's days landed in
  // between. Whoever looks next reads it as it stands.
  if (!wrote) return 'open';

  const url = `/home?vote=${encodeURIComponent(planId)}&group=${encodeURIComponent(String(plan.group_id))}`;
  const told = members.map(m => m.userId).filter(id => id !== opts.actorId);
  if (outcome.state === 'runoff') {
    // Everybody votes again. Only votes from before the runoff go, so one
    // cast this second is kept; voteOutcome ignores the old ones regardless.
    const { error: cleared } = await db.from('votes').delete().eq('plan_id', planId).lt('voted_at', at);
    if (cleared) console.error('[vote-settle] could not clear the tied votes', { planId, code: cleared.code });
    const names = outcome.titles.map(t => shownTitle(ideas.options, t)).join(' and ');
    await notifyUsers(db, members.map(m => m.userId), {
      kind: 'vote_open', title: "It's a tie — vote again",
      body: `One more vote, between ${names}, open for 24 hours. If it's still level, the cheaper one wins.`,
      url, planId,
    }, opts.send);
    return 'runoff';
  }
  await notifyUsers(db, told, {
    kind: 'trip_picked', title: `${wrote.title} it is`,
    // The same words however it was settled: how close it was is not shown.
    body: 'The group has chosen. Open the trip to see the plan.',
    url, planId,
  }, opts.send);
  if (opts.dress) await opts.dress(wrote).catch(e => console.error('[vote-settle] no photo or pin yet', { planId, error: e instanceof Error ? e.message : e }));
  return 'decided';
}

/** Every open vote whose time may be up. Counts only: the caller's log is public. */
export async function settleDueVotes(db: SupabaseClient, opts: { send: Sender | null; dress?: Dress }): Promise<{ open: number; decided: number; runoff: number; failed: number }> {
  const out = { open: 0, decided: 0, runoff: 0, failed: 0 };
  const { data, error } = await db.from('plans').select('id')
    .eq('status', 'voting').eq('destination_style', 'undecided').not('trip_options', 'is', null).limit(200);
  if (error) {
    console.error('[vote-settle] could not list the open votes', { code: error.code });
    return { ...out, failed: 1 };
  }
  for (const p of data ?? []) out[await settleVote(db, String(p.id), opts)] += 1;
  return out;
}
