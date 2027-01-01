import { memberVoteView } from '@/lib/vote-anon';
import { NextRequest, NextResponse } from 'next/server';
import { requirePlanMember, isFail } from '@/lib/auth';
import { planReadiness, waitingSentence } from '@/lib/plan-readiness';
import { track } from '@/lib/track';
import { readIdeas, tallyVotes, mayPick, isOrganiser, voteOutcome, voteTitles, type SavedIdeas } from '@/lib/trip-vote';
import { readVetoes, membersOf, organiserOf, firstName, notMigrated, MIGRATION } from '@/lib/trip-ideas-store';
import { isUndecided } from '@/lib/group-answers';
import { tellOrganiserIfEveryoneVoted } from '@/lib/vote-complete';
import { pushSender } from '@/lib/push';
import { settleVote } from '@/lib/vote-settle';
import { dressPlan } from '@/lib/vote-dress';
import { claimOnceOutcome } from '@/lib/everyone-in';
import { ideasWithClimateNow } from '@/lib/climate-store';
import { ideasWithForecast } from '@/lib/forecast-ideas';

// ─── /api/plans/[id]/vote — the group's vote on where to go ──────────────
// A group trip's three ideas are saved on the plan (plans.trip_options) and
// every member votes here. One vote per member per plan, changeable until
// the vote closes (lib/vote-settle.ts). Vetoes — "I won't do this one" — are recorded here
// too, and the group is only ever told how many, never whose.
//
// requirePlanMember, not requireUser. This used to accept any signed-in
// caller: it loaded the plan's members and never compared them to whoever was
// asking, so anybody holding a plan's id could vote in another group's poll —
// and the poll decides where the group goes and what it spends.

type PlanRow = {
  id?: string; group_id?: string; status?: string; vote_options?: string[];
  trip_options?: unknown; created_by?: string | null; destination_style?: string | null;
  type?: string | null; title?: string | null; solo_mode?: boolean;
  start_date?: string | null; end_date?: string | null;
};

// POST { option } — cast or change a vote
// POST { veto, on } — veto an idea, or take the veto back
export async function POST(req: NextRequest, { params }: { params: { planId: string } }) {
  const ctx = await requirePlanMember(params.planId);
  if (isFail(ctx)) return ctx.error;

  const body = await req.json().catch(() => ({})) as { option?: unknown; veto?: unknown; on?: unknown; writeDays?: unknown; ideaDays?: unknown };
  if (body.writeDays === true) return claimDays(ctx);
  if (typeof body.ideaDays === 'string' && body.ideaDays) return claimIdeaDays(ctx, body.ideaDays);
  const vetoing = typeof body.veto === 'string' && body.veto.length > 0;
  const option = vetoing ? String(body.veto) : (typeof body.option === 'string' ? body.option : '');
  if (!option) return NextResponse.json({ error: 'option is required' }, { status: 400 });

  const supabase = ctx.db;
  const user = ctx.user;

  // requirePlanMember has already established the plan exists and that this
  // caller belongs to its group.
  const plan = ctx.plan as PlanRow;
  // After the pick the plan goes back to planning, so a vote on a decided
  // trip is refused here — the vote is changeable until the pick, not after.
  if (plan.status !== 'voting') {
    return NextResponse.json({
      error: plan.status === 'cancelled' ? 'This trip was called off, so there is nothing to vote on.' : 'The vote on this trip has closed.',
    }, { status: 400 });
  }

  // One of the ideas the group was shown: the saved ideas' titles when
  // there are saved ideas, never vote_options over the top of them.
  if (!voteTitles(plan).includes(option)) return NextResponse.json({ error: "That isn't one of the choices any more. Have a look at the current ones." }, { status: 400 });

  // Nobody votes until everybody has had their say. A vote cast before the
  // quiet half of a group answers decides the trip on their behalf, and the
  // first thing they see is a decision they were never asked about.
  //
  // After the membership check above, deliberately: who you are comes before
  // what state the trip is in. The client disables the controls, but the
  // client is a courtesy — this is the rule.
  try {
    const readiness = await planReadiness(
      ctx.db, params.planId, String(ctx.plan.group_id),
      plan.solo_mode === true,
      { undecided: isUndecided(plan) },
    );
    if (!readiness.allReady) {
      return NextResponse.json({
        error: waitingSentence(readiness.waitingOn) ?? "Votes open when everyone's in",
        // First names, so the organizer knows who to nudge. Never answers.
        waitingOn: readiness.waitingOn,
      }, { status: 403 });
    }
  } catch (e) {
    // planReadiness throws only when it could not read the group. Opening the
    // vote on a failed check would be deciding the trip on a guess.
    console.error('[vote] readiness check failed', { planId: params.planId, error: e instanceof Error ? e.message : String(e) });
    return NextResponse.json(
      { error: 'We could not check who is ready just now — try again in a moment.' },
      { status: 503 },
    );
  }

  if (vetoing) return veto(ctx.db, params.planId, user.id, option, body.on !== false);

  // One vote per member per plan, and it can change until the pick. The
  // member's row is updated; a row is only inserted when there is none. Two
  // taps at once can both find none — the unique (plan_id, user_id) index
  // refuses the second insert, which then updates the row the first made.
  const now = new Date().toISOString();
  const change = () => supabase.from('votes').update({ option, voted_at: now })
    .eq('plan_id', params.planId).eq('user_id', user.id).select('id, option');
  let { data: changed, error: changeErr } = await change();
  if (!changeErr && !changed?.length) {
    const { error: cast } = await supabase.from('votes').insert({ plan_id: params.planId, user_id: user.id, option, voted_at: now });
    if (cast?.code === '23505') ({ data: changed, error: changeErr } = await change());
    else if (cast) changeErr = cast;
  }
  if (changeErr) {
    console.error('[vote] could not record the vote', { plan: params.planId, code: changeErr.code });
    return NextResponse.json({ error: "We couldn't record that vote just now" }, { status: 500 });
  }

  // Voting for an idea takes back your own veto of it: nobody is both for
  // and against the same place.
  const { error: unvetoed } = await supabase.from('trip_vetoes').delete()
    .eq('plan_id', params.planId).eq('user_id', user.id).eq('option', option);
  if (unvetoed && !notMigrated(unvetoed)) {
    console.error('[vote] could not take back the veto on the idea just voted for', { plan: params.planId, code: unvetoed.code });
  }

  // No veto on the vote itself: whether somebody vetoed anything is not a
  // property of their vote, and an analytics row is read by more people
  // than the group.
  void track(supabase, 'vote_cast', { userId: user.id, planId: params.planId });

  // The last vote in closes it.
  await tellOrganiserIfEveryoneVoted(supabase, { ...plan, id: params.planId }, user.id, pushSender(), dressPlan);

  return NextResponse.json({ vote: { option } }, { status: 201 });
}

// The vote closes on the server, and the winner's days are written by a
// phone, as they always have been. Several may be looking when it closes;
// the first to ask writes them. Asked only where the vote itself decided.
async function claimDays(ctx: { db: import('@supabase/supabase-js').SupabaseClient; user: { id: string }; plan: unknown }) {
  const plan = ctx.plan as PlanRow;
  const ideas = readIdeas(plan.trip_options);
  if (!ideas?.result || plan.destination_style === 'undecided' || plan.status !== 'planning') return NextResponse.json({ yours: false });
  const planId = String(plan.id);
  const { data: lines, error } = await ctx.db.from('itinerary_items').select('id').eq('plan_id', planId).limit(1);
  if (error || lines?.length) return NextResponse.json({ yours: false });
  const won = await claimOnceOutcome(ctx.db, planId, ctx.user.id, 'vote_days_written', `${planId}:${ideas.set}`);
  const idea = ideas.options.find(o => o.title === ideas.result?.title) ?? null;
  return NextResponse.json({ yours: won === 'first' && !!idea, idea });
}

/**
 * Whose phone writes one idea's days. They used to be written only by the
 * phone of whoever found the ideas, in the background; if that phone closed,
 * the group voted on three ideas with nothing planned behind them (owner,
 * 2027-01-01). Now whoever opens the ballot and finds an idea without days
 * claims it and writes them. The claim is keyed to a 15-minute window, so an
 * idea whose writer went away is picked up again by the next person to look.
 */
async function claimIdeaDays(ctx: { db: import('@supabase/supabase-js').SupabaseClient; user: { id: string }; plan: unknown }, ideaId: string) {
  const plan = ctx.plan as PlanRow;
  const ideas = readIdeas(plan.trip_options);
  if (!ideas || plan.destination_style !== 'undecided' || plan.status !== 'voting') return NextResponse.json({ yours: false });
  const idea = ideas.options.find(o => o.id === ideaId) ?? null;
  const hasDays = Array.isArray((idea as { itinerary?: unknown[] } | null)?.itinerary) && ((idea as { itinerary: unknown[] }).itinerary.length > 0);
  if (!idea || hasDays) return NextResponse.json({ yours: false });
  const planId = String(plan.id);
  const window = Math.floor(Date.now() / (15 * 60 * 1000));
  const won = await claimOnceOutcome(ctx.db, planId, ctx.user.id, 'idea_days_written', `${planId}:${ideas.set}:${ideaId}:${window}`);
  return NextResponse.json({ yours: won === 'first', idea: won === 'first' ? idea : null });
}

async function veto(db: import('@supabase/supabase-js').SupabaseClient, planId: string, userId: string, option: string, on: boolean) {
  if (on) {
    // Against the place you voted for is a contradiction the screen would
    // then have to explain. Move the vote first.
    const { data: mine } = await db.from('votes').select('option').eq('plan_id', planId).eq('user_id', userId).maybeSingle();
    if (mine?.option === option) {
      return NextResponse.json({ error: "That's the one you voted for — move your vote first." }, { status: 409 });
    }
    const { error } = await db.from('trip_vetoes').insert({ plan_id: planId, user_id: userId, option });
    // Already vetoed (a double-tap): the veto stands, which is what was asked.
    if (error && error.code !== '23505') {
      if (notMigrated(error)) {
        console.error(`[vote] trip_vetoes is not there yet — run ${MIGRATION}`);
        return NextResponse.json({ error: "Vetoes aren't switched on yet — vote for the one you'd rather." }, { status: 503 });
      }
      console.error('[vote] could not record the veto', { planId, code: error.code });
      return NextResponse.json({ error: "We couldn't record that veto just now" }, { status: 500 });
    }
    return NextResponse.json({ veto: { option, on: true } }, { status: 201 });
  }
  const { error } = await db.from('trip_vetoes').delete().eq('plan_id', planId).eq('user_id', userId).eq('option', option);
  if (error) {
    if (notMigrated(error)) return NextResponse.json({ error: "Vetoes aren't switched on yet." }, { status: 503 });
    console.error('[vote] could not take back the veto', { planId, code: error.code });
    return NextResponse.json({ error: "We couldn't take that veto back just now" }, { status: 500 });
  }
  return NextResponse.json({ veto: { option, on: false } });
}

// GET /api/plans/[id]/vote — where the vote stands, for the caller
//
// Also members only: a tally is how a group is leaning, and it was readable by
// anybody signed in who had the plan's id.
//
// Anonymous (REACH-DESIGN-REFRESH-2026-12-31): how many have voted, how many
// members, the caller's own vote and vetoes, and the status. No per-option
// counts, no leader or tie, no names — see lib/vote-anon.ts. After it closes,
// the winner only (`result`, `picked`).
export async function GET(_: NextRequest, { params }: { params: { planId: string } }) {
  const ctx = await requirePlanMember(params.planId);
  if (isFail(ctx)) return ctx.error;

  const supabase = ctx.db;
  let plan = ctx.plan as PlanRow;
  // Time may be up with nobody having voted since. Whoever looks closes it.
  if (plan.status === 'voting' && isUndecided(plan)) {
    const settled = await settleVote(supabase, params.planId, { actorId: ctx.user.id, send: pushSender(), dress: dressPlan });
    if (settled === 'decided' || settled === 'runoff') {
      const { data: fresh } = await supabase.from('plans').select('*').eq('id', params.planId).maybeSingle();
      if (fresh) plan = fresh as PlanRow;
    }
  }
  // `select('*')` has no trip_options key until the migration has run.
  const ideasAvailable = Object.prototype.hasOwnProperty.call(plan, 'trip_options');
  const ideas: SavedIdeas | null = readIdeas(plan.trip_options);

  const [members, { data: votes, error: vErr }, vetoRead] = await Promise.all([
    membersOf(supabase, String(plan.group_id)),
    supabase.from('votes').select('user_id, option, voted_at').eq('plan_id', params.planId),
    readVetoes(supabase, params.planId),
  ]);
  if (!members || vErr) {
    console.error('[vote] could not read where the vote stands', { planId: params.planId, code: vErr?.code });
    return NextResponse.json({ error: "We couldn't read the vote just now — try again in a moment." }, { status: 503 });
  }

  const titles = voteTitles(plan);
  const view = tallyVotes({
    titles, votes: (votes ?? []) as Array<{ user_id: string; option: string }>,
    vetoes: vetoRead.rows, memberIds: members.map(m => m.userId), me: ctx.user.id,
  });
  const outcome = ideas && plan.status === 'voting' ? voteOutcome({
    ideas, votes: votes ?? [], memberIds: members.map(m => m.userId), startDate: plan.start_date ?? null, now: new Date(),
  }) : null;
  const organiser = organiserOf(members, plan.created_by ?? null);

  // Each idea's weather for the dates the plan holds now, not the ones it was
  // made for: the dates can move while the vote is open, and the card and
  // the weather no-go both have to follow them (lib/climate-store.ts).
  const dates = { start: plan.start_date ?? null, end: plan.end_date ?? null };
  // …and the forecast for those dates, where they are close enough to have
  // one: read on every look, never saved, capped so a slow source costs a
  // card its line and never the vote (lib/forecast-ideas.ts).
  const options = ideas
    ? await ideasWithForecast(supabase, await ideasWithClimateNow(supabase, ideas.options, dates), { ...dates, night: ideas.mode === 'night' })
    : null;

  return NextResponse.json({
    ideas: ideas ? { set: ideas.set, mode: ideas.mode, foundAt: ideas.foundAt, options } : null,
    closesAt: outcome?.state === 'open' ? outcome.closesAt : null,
    // The ballot during a runoff: which ideas are still in it. A list to vote
    // on, never how many each had.
    runoff: ideas?.runoff?.titles ?? null,
    result: ideas?.result ? { title: ideas.result.title, at: ideas.result.at } : null,
    ideasAvailable,
    vetoesAvailable: vetoRead.available,
    status: plan.status ?? null,
    decided: plan.destination_style !== 'undecided',
    // Where it is going, once picked — so a screen still open on the vote
    // says "<place> it is" rather than "you can change your vote".
    picked: plan.destination_style !== 'undecided' ? (plan.title ?? null) : null,
    ...memberVoteView({ voted: view.voted, total: view.total, myVote: view.myVote, myVetoes: view.myVetoes, leader: view.leader, tied: view.tied }),
    organiser: organiser ? { name: firstName(organiser.name), isYou: organiser.userId === ctx.user.id } : null,
    mayPick: mayPick({ memberCount: members.length }),
    mayRegenerate: isOrganiser({ role: ctx.role, createdBy: plan.created_by ?? null, userId: ctx.user.id }),
  });
}
