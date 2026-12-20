// ─── Three trip ideas, one set, voted on by everybody ──────────────────
// A group trip's three ideas used to live on one phone. Whoever pressed
// "Find our trips" saw them; their Vote and Veto buttons counted on that
// phone and nowhere else; and whoever tapped "Pick this" decided for the
// whole group — including people who had never seen the options.
//
// Now the ideas are saved on the plan (plans.trip_options), every member
// sees the same three, votes and vetoes are recorded on the server, and the
// vote decides (voteOutcome). This file is the part of that which is
// decisions rather than database calls, so each rule can be tested on its
// own:
//
//   - who the organiser is, and who may pick
//   - whether a "Find" shows the saved ideas, builds new ones, or is refused
//   - the count: votes, vetoes, the leader, a tie, everyone having voted
//   - what the screen is told — counts, never who vetoed or who voted what
//   - the duplicate guard: one undecided plan of each kind per group at a time
//   - who may call a plan off, and what everybody else is told
//
// Nothing here reads the database; lib/trip-ideas-store.ts does.

import { isLive } from './calendar.ts';

/** One of the three ideas, as the options stage returned it. */
export interface TripIdea {
  /** Assigned when saved, unique within the set. */
  id: string;
  /** What a vote names. The destination, told apart when two share one. */
  title: string;
  destination: string;
  city?: string | null;
  country_code?: string | null;
  tagline?: string;
  vibe?: string;
  costs?: unknown;
  total_per_person?: number;
  /** NASA POWER averages for the idea's dates, attached by the route (lib/trip-schema.ts TripAttachments). */
  climate?: import('./climate.ts').IdeaClimate | null;
  /** The days, once written. Absent until then. */
  itinerary?: unknown[] | null;
  used_suggestions?: string[];
  [k: string]: unknown;
}

/** What plans.trip_options holds. */
export interface SavedIdeas {
  /** Which set this is. A regenerate replaces the set, never edits it. */
  set: string;
  /** Bumped on every write, so two writes cannot both land on one read. */
  rev: number;
  mode: 'trip' | 'night';
  foundBy: string;
  foundAt: string;
  options: TripIdea[];
  /** A tie, put to a second vote between only the tied ideas. */
  runoff?: { titles: string[]; startedAt: string } | null;
  /** How the vote closed. Absent on a trip picked before votes decided. */
  result?: { title: string; how: 'votes' | 'price'; at: string } | null;
}

const TIER_WORD: Record<string, string> = { saver: 'saver', on_budget: 'on budget', stretch: 'stretch' };

/**
 * The saved form of a fresh set of ideas. Ids are the set's, not the
 * model's: the model's ids are whatever it felt like writing, and a vote or
 * a set of days has to land on exactly one option. Titles are what a vote
 * names, so two ideas at the same place — which is the point when the group
 * has already said where — are told apart by their price tier.
 */
export function ideasFrom(
  trips: Array<Record<string, unknown>>,
  meta: { set: string; foundBy: string; foundAt: string; mode: 'trip' | 'night' },
): SavedIdeas {
  const counts = new Map<string, number>();
  for (const t of trips) {
    const d = String(t.destination ?? '').trim();
    counts.set(d, (counts.get(d) ?? 0) + 1);
  }
  const used = new Set<string>();
  const options = trips.map((t, i) => {
    const destination = String(t.destination ?? '').trim() || `Idea ${i + 1}`;
    let title = destination;
    if ((counts.get(destination) ?? 0) > 1) {
      const tier = TIER_WORD[String(t.tier ?? '')];
      title = tier ? `${destination} · ${tier}` : `${destination} · ${i + 1}`;
    }
    // Still a repeat (two "saver"s at one place): number it.
    if (used.has(title)) title = `${title} · ${i + 1}`;
    used.add(title);
    return { ...t, id: `${meta.set}:${i + 1}`, title, destination } as TripIdea;
  });
  return { set: meta.set, rev: 1, mode: meta.mode, foundBy: meta.foundBy, foundAt: meta.foundAt, options };
}

/** plans.trip_options, read back — or null when it is not a set of ideas. */
export function readIdeas(raw: unknown): SavedIdeas | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.set !== 'string' || !Array.isArray(r.options) || !r.options.length) return null;
  const options = (r.options as unknown[]).filter(
    (o): o is TripIdea => !!o && typeof o === 'object'
      && typeof (o as TripIdea).id === 'string' && typeof (o as TripIdea).title === 'string',
  );
  if (!options.length) return null;
  const ro = r.runoff as { titles?: unknown; startedAt?: unknown } | null | undefined;
  const level = Array.isArray(ro?.titles) ? options.map(o => o.title).filter(t => (ro!.titles as unknown[]).includes(t)) : [];
  const runoff = level.length > 1 && typeof ro?.startedAt === 'string' ? { titles: level, startedAt: ro.startedAt } : null;
  return {
    set: r.set,
    rev: Number.isFinite(Number(r.rev)) ? Number(r.rev) : 1,
    mode: r.mode === 'night' ? 'night' : 'trip',
    foundBy: String(r.foundBy ?? ''),
    foundAt: String(r.foundAt ?? ''),
    options,
    ...(runoff ? { runoff } : {}),
    ...(r.result && typeof r.result === 'object' ? { result: r.result as SavedIdeas['result'] } : {}),
  };
}

/**
 * The set with one option's days written in. Null if that option is not in
 * it. An evening's days come with the name its own venues give it
 * (venueTitle, from the server — see the detail stage of
 * app/api/trips/generate); it is kept beside the days it was read from.
 */
export function withDays(
  saved: SavedIdeas, optionId: string, days: unknown[], extra: { venueTitle?: string | null } = {},
): SavedIdeas | null {
  if (!saved.options.some(o => o.id === optionId)) return null;
  const named = extra.venueTitle ? { venueTitle: extra.venueTitle } : {};
  return {
    ...saved,
    rev: saved.rev + 1,
    options: saved.options.map(o => (o.id === optionId ? { ...o, itinerary: days, ...named } : o)),
  };
}

/**
 * What an idea is called on a screen or in a notification. A vote is keyed
 * by its title, which is fixed when the ideas are found; an evening is only
 * named after its venues once its days are written. Once it has that name,
 * it is the one shown — the same name on the card, in the count and in
 * "Most votes" — unless two ideas would share it.
 */
export function shownTitle(options: Array<{ title: string; venueTitle?: unknown }>, title: string): string {
  const o = options.find(x => x.title === title);
  const v = typeof o?.venueTitle === 'string' ? o.venueTitle.trim() : '';
  if (!v) return title;
  return options.filter(x => typeof x.venueTitle === 'string' && x.venueTitle.trim() === v).length === 1 ? v : title;
}

/** The plan's title once this idea is picked: the evening's venues, or the place. */
export function pickedTitle(idea: { destination: string; venueTitle?: unknown }): string {
  return typeof idea.venueTitle === 'string' && idea.venueTitle.trim() ? idea.venueTitle.trim() : idea.destination;
}

/**
 * What a vote names. When the ideas are saved on the plan, their titles —
 * and nothing else, whatever vote_options holds. vote_options is a column
 * any member's PATCH once wrote, so a member could send ["Cancun"] and have
 * the count, the leader and "Everyone has voted" all run on a list nobody
 * was shown, or send [] and have every vote refused. It is only the source
 * on a plan with no saved ideas: an ordinary vote, or a database that has
 * not had sql/trip-options-2026-09-23.sql yet.
 */
export function voteTitles(plan: { trip_options?: unknown; vote_options?: unknown }): string[] {
  const ideas = readIdeas(plan.trip_options);
  if (ideas) return ideas.runoff?.titles ?? ideas.options.map(o => o.title);
  return Array.isArray(plan.vote_options) ? plan.vote_options.filter((t): t is string => typeof t === 'string') : [];
}

/**
 * Whether the fields each idea's days come from may be written by this
 * caller. Days are written once, onto an idea that has none, by whoever's
 * phone gets there first. After that they are everybody's copy: replacing
 * them changes what the whole group is voting on and costs a model call, so
 * only the organiser may. Anyone else is handed the days already there.
 */
export function daysDecision(p: { idea: { itinerary?: unknown[] | null } | null; organiser: boolean }): 'write' | 'keep' {
  const has = Array.isArray(p.idea?.itinerary) && (p.idea?.itinerary?.length ?? 0) > 0;
  return has && !p.organiser ? 'keep' : 'write';
}

/**
 * "Your trip ideas are ready". Everybody is told the same thing, because
 * everybody's vote counts the same. A count
 * of one is "One idea", never "1 ideas".
 */
export function ideasReadyCopy(p: {
  night: boolean; fresh: boolean; count: number;
}): { title: string; body: string } {
  const one = p.count === 1;
  const kind = p.night ? (one ? 'idea for the night is' : 'ideas for the night are') : (one ? 'trip idea is' : 'trip ideas are');
  const n = one ? 'One idea' : p.count === 2 ? 'Two ideas' : p.count === 3 ? 'Three ideas' : `${p.count} ideas`;
  const next = 'The one with the most votes wins.';
  return {
    title: p.fresh ? `New ${kind} ready — vote again` : `Your ${kind} ready — vote`,
    body: `${n}, built from everyone's answers. ${next}`,
  };
}

// ─── Who decides ────────────────────────────────────────────────────────

/**
 * The organiser: whoever set the trip up, or an admin of the group. The same
 * rule that already decides who may move a trip's dates or delete it
 * (app/api/plans/[planId]/route.ts) — one idea of "organiser", not two.
 */
export function isOrganiser(p: { role?: string | null; createdBy?: string | null; userId: string }): boolean {
  return p.role === 'admin' || (!!p.createdBy && p.createdBy === p.userId);
}

/**
 * Who may pick where a trip goes: somebody on their own, and nobody else. In
 * a group the vote decides. It was the organiser's until 2026-12-08, and
 * before that whoever tapped first.
 */
export function mayPick(p: { memberCount: number }): boolean {
  return p.memberCount <= 1;
}

/** Calling a plan off, or closing a vote on a place already set. */
export function mayRun(p: { role?: string | null; createdBy?: string | null; userId: string; memberCount: number }): boolean {
  return p.memberCount <= 1 || isOrganiser(p);
}

/**
 * Whether a PATCH chooses where an undecided trip goes, as opposed to
 * running it. Refused for everybody in a group, the organiser included.
 */
export function patchPicks(p: {
  undecided: boolean; fields: Record<string, unknown>; onlyIfUndecided: boolean; pickOption: unknown;
}): boolean {
  if (p.onlyIfUndecided || p.pickOption != null) return true;
  if (!p.undecided) return false;
  if ('destination_style' in p.fields && p.fields.destination_style !== 'undecided') return true;
  if ('vote_options' in p.fields) return true;
  const s = p.fields.status;
  return typeof s === 'string' && !['voting', 'cancelled'].includes(s);
}

/**
 * Whether a PATCH to a plan decides where an undecided group trip goes, or
 * rewrites what the group is choosing between — either way the organiser's
 * act, not any member's. Picking or closing is deciding. So is clearing
 * "undecided", moving the status, and writing vote_options or trip_options:
 * the list a vote is checked and counted against is part of the decision.
 *
 * Undoing a pick is deciding too. Without that, any member could send
 * { destination_style: "undecided", status: "voting" } to a trip already
 * picked and reopen the vote on the old ideas with the old votes, clear
 * "<place> it is" for everybody, and hand the organiser the pick again. So
 * putting "undecided" back on any decided trip, or reopening voting on one
 * that was picked from saved ideas (`picked`), is the organiser's.
 *
 * On a decided trip nothing else is a pick: an ordinary plan's own vote list
 * is still anybody's to write.
 */
export function patchDecides(p: {
  undecided: boolean; fields: Record<string, unknown>; onlyIfUndecided: boolean; pickOption: unknown;
  /** Decided, and decided by picking one of the saved ideas. */
  picked?: boolean;
  /**
   * The plan's status is 'voting' now. On a set place that is options put to
   * the group, and the vote has no pick of its own: moving the status off
   * 'voting' (locking it in) is what closes it, and rewriting vote_options
   * changes what everybody is voting on under their votes. Both were any
   * member's — one tap from somebody who had not voted closed the vote for
   * everybody still to.
   */
  voteOpen?: boolean;
}): boolean {
  if (p.onlyIfUndecided || p.pickOption != null) return true;
  if (!p.undecided) {
    if (p.fields.destination_style === 'undecided') return true;
    if (p.voteOpen === true) {
      if ('vote_options' in p.fields) return true;
      if (typeof p.fields.status === 'string' && p.fields.status !== 'voting') return true;
    }
    return p.picked === true && p.fields.status === 'voting';
  }
  return ['destination_style', 'status', 'vote_options', 'trip_options'].some(k => k in p.fields);
}

/**
 * Whether a PATCH calls a plan off. Cancelling is done for everybody, so in
 * a group it is the organiser's — the same person who may delete it.
 */
export function patchCallsOff(fields: Record<string, unknown>): boolean {
  return fields.status === 'cancelled';
}

/**
 * What everybody else is told when the organiser calls a plan off. Their
 * name and the plan's, and where that leaves them: free to start another.
 */
export function calledOffCopy(p: { organiserName: string | null; title: string | null; night: boolean }): { title: string; body: string } {
  const who = p.organiserName?.trim() || 'The organiser';
  // "Where next?" is what an undecided plan is called until somebody writes
  // something, not a name: "Sam called off Where next?" reads as a riddle.
  const named = p.title?.trim();
  const what = named && named !== 'Where next?' ? named : (p.night ? 'the night out' : 'the trip');
  return {
    title: `${who} called off ${what}`,
    body: `It won't go ahead, and nobody needs to answer or vote on it. Anyone in the group can start another ${p.night ? 'night out' : 'trip'}.`,
  };
}

export type FindDecision =
  | { action: 'show' }
  | { action: 'generate'; replacing: string | null }
  | { action: 'refuse'; status: 403; error: string };

/**
 * What a "Find our trips" does on a plan. One set of ideas per plan at a
 * time: a second Find shows the saved ideas rather than building three more
 * over the top of a vote in progress. Building a different three is its own
 * act, and only the organiser's, because it throws everybody's votes away.
 */
export function findDecision(p: { saved: SavedIdeas | null; regenerate: boolean; organiser: boolean }): FindDecision {
  if (!p.regenerate) return p.saved ? { action: 'show' } : { action: 'generate', replacing: null };
  if (!p.organiser) {
    return { action: 'refuse', status: 403, error: 'Only whoever set this trip up can swap the ideas for three different ones.' };
  }
  return { action: 'generate', replacing: p.saved?.set ?? null };
}

// ─── The count ──────────────────────────────────────────────────────────

export interface VoteRow { user_id: string; option: string }
export interface VetoRow { user_id: string; option: string }

/**
 * What every member's screen is told. Counts only: how many votes each idea
 * has, how many vetoes, and the caller's own vote and vetoes. Never who voted
 * for what and never who vetoed — the same rule as readiness, which says who
 * has answered and never what they said.
 */
export interface VoteView {
  counts: Record<string, number>;
  vetoes: Record<string, number>;
  myVote: string | null;
  myVetoes: string[];
  /** Members with a vote on one of these ideas. */
  voted: number;
  /** Members of the group. */
  total: number;
  everyoneVoted: boolean;
  /** Ids of members still to vote. The route turns these into first names. */
  notVoted: string[];
  /** The idea with the most votes, when exactly one has. */
  leader: string | null;
  /** Two or more level at the top. The organiser's call. */
  tied: string[];
}

export function tallyVotes(p: {
  titles: string[];
  votes: VoteRow[];
  vetoes: VetoRow[];
  memberIds: string[];
  me: string;
}): VoteView {
  const titles = new Set(p.titles);
  const members = new Set(p.memberIds);
  const counts: Record<string, number> = Object.fromEntries(p.titles.map(t => [t, 0]));
  const vetoCounts: Record<string, number> = Object.fromEntries(p.titles.map(t => [t, 0]));
  const votedBy = new Set<string>();
  let myVote: string | null = null;

  // A vote only counts on one of these ideas, from somebody still in the
  // group, once. A vote left over from the previous set, or from somebody
  // who has since left, is not a vote on anything anybody can see.
  for (const v of p.votes) {
    if (!titles.has(v.option) || !members.has(v.user_id) || votedBy.has(v.user_id)) continue;
    votedBy.add(v.user_id);
    counts[v.option] += 1;
    if (v.user_id === p.me) myVote = v.option;
  }
  const vetoSeen = new Set<string>();
  const myVetoes: string[] = [];
  for (const v of p.vetoes) {
    const key = `${v.user_id}\u0000${v.option}`;
    if (!titles.has(v.option) || !members.has(v.user_id) || vetoSeen.has(key)) continue;
    vetoSeen.add(key);
    vetoCounts[v.option] += 1;
    if (v.user_id === p.me) myVetoes.push(v.option);
  }

  const top = Math.max(0, ...Object.values(counts));
  const atTop = top > 0 ? p.titles.filter(t => counts[t] === top) : [];
  const total = members.size;
  return {
    counts,
    vetoes: vetoCounts,
    myVote,
    myVetoes,
    voted: votedBy.size,
    total,
    everyoneVoted: total > 1 && votedBy.size >= total,
    notVoted: p.memberIds.filter(id => !votedBy.has(id)),
    leader: atTop.length === 1 ? atTop[0] : null,
    tied: atTop.length > 1 ? atTop : [],
  };
}

/**
 * The count GET /api/plans/[id] answers with — the one a vote on a set
 * place is shown from. It used to add up the raw rows: a vote from somebody
 * who had since left was counted ("The group picked Porto — 3 of 3" with one
 * of the three gone and one member never asked), a vote on an option no
 * longer on the list was counted as a vote, and it became the caller's
 * `myVote`, which locks every card on that screen. The same rule as
 * tallyVotes, because it is tallyVotes.
 */
export function planTally(p: {
  plan: { trip_options?: unknown; vote_options?: unknown };
  votes: VoteRow[];
  memberIds: string[];
  me: string;
}): { votes: Record<string, number>; myVote: string | null; totalVotes: number } {
  const view = tallyVotes({ titles: voteTitles(p.plan), votes: p.votes, vetoes: [], memberIds: p.memberIds, me: p.me });
  return { votes: view.counts, myVote: view.myVote, totalVotes: view.voted };
}

/**
 * Who has a vote that counts — what the nudge faces and "Sam has already
 * voted" go by. Any row used to be enough, so somebody whose vote was on an
 * option no longer offered showed ✓ on the faces and could not be reminded,
 * while the vote screen listed them as still to vote.
 */
export function votedMembers(p: {
  plan: { trip_options?: unknown; vote_options?: unknown };
  votes: Array<{ user_id: string; option: string }>;
  memberIds: string[];
}): Set<string> {
  const view = tallyVotes({ titles: voteTitles(p.plan), votes: p.votes, vetoes: [], memberIds: p.memberIds, me: '' });
  const notVoted = new Set(view.notVoted);
  return new Set(p.memberIds.filter(id => !notVoted.has(id)));
}

/**
 * What the organiser is told when the last vote is in. A vote on where ends
 * in their pick; a vote on a set place has no pick — locking the plan in is
 * what closes it — so it is not promised one. Vetoes on the leader are said
 * beside it, as a count, the way its card says them: "Most votes: Porto" on
 * a lock screen, with two of the group having said they won't go, was the
 * one fact the organiser needed and the one it left out.
 */
export function everyoneVotedCopy(p: {
  undecided: boolean; leader: string | null; tied: string[];
  vetoes: Record<string, number>; shown: (title: string) => string;
}): string {
  const next = p.undecided ? ' The pick is yours.' : '';
  if (p.leader) {
    const x = p.vetoes[p.leader] ?? 0;
    const against = x > 0 ? `, with ${x} ${x === 1 ? 'veto' : 'vetoes'} against it` : '';
    return `Most votes: ${p.shown(p.leader)}${against}.${next}`;
  }
  if (p.tied.length) {
    return `It's a tie between ${p.tied.map(p.shown).join(' and ')}${p.undecided ? ' — your call.' : '.'}`;
  }
  return p.undecided ? 'The pick is yours.' : 'Everyone has had their say.';
}

/** The group lane's name for planTally. */
export function detailTally(p: Omit<Parameters<typeof planTally>[0], 'votes'> & { votes: VoteRow[] | null | undefined }) {
  return planTally({ ...p, votes: p.votes ?? [] });
}

// ─── How a vote closes ──────────────────────────────────────────────────

const HOUR = 3_600_000;
export const VOTE_HOURS = 48;
export const RUNOFF_HOURS = 24;
/** The least time anybody gets to vote on something happening very soon. */
export const SHORT_HOURS = 2;

export type VoteOutcome =
  | { state: 'open'; closesAt: string | null }
  | { state: 'runoff'; titles: string[] }
  | { state: 'decided'; winner: string; how: 'votes' | 'price' };

/**
 * The owner's rule, 2026-12-08. A vote closes when everybody has voted, or
 * 48 hours after the ideas were found. Most votes wins. A tie goes to one
 * 24-hour runoff between the tied ideas; if that ties too, the cheaper wins.
 *
 * Three cases the rule leaves open:
 *   - Nobody has voted by the deadline: there is nothing to go by, so the
 *     48 hours start again from the first vote. Otherwise the first person
 *     to turn up late would decide it alone.
 *   - The plan starts before the time is up: the vote closes when its first
 *     day begins, but never sooner than two hours after it opened.
 *   - No time for a runoff before the plan starts: a tie goes by price.
 *
 * Vetoes are shown and do not decide, as before.
 */
export function voteOutcome(p: {
  ideas: SavedIdeas;
  votes: Array<VoteRow & { voted_at?: string | null }>;
  memberIds: string[];
  startDate: string | null;
  now: Date;
}): VoteOutcome {
  const { ideas } = p;
  const now = p.now.getTime();
  const ms = (s: string | null | undefined) => { const t = Date.parse(String(s ?? '')); return Number.isFinite(t) ? t : null; };
  if (p.memberIds.length <= 1) return { state: 'open', closesAt: null };

  const runoffAt = ms(ideas.runoff?.startedAt);
  const inRunoff = !!ideas.runoff && runoffAt !== null;
  const titles = inRunoff ? ideas.runoff!.titles : ideas.options.map(o => o.title);
  const members = new Set(p.memberIds);
  const votes = p.votes.filter(v => titles.includes(v.option) && members.has(v.user_id)
    && (!inRunoff || (ms(v.voted_at) ?? 0) >= runoffAt!));
  const view = tallyVotes({ titles, votes, vetoes: [], memberIds: p.memberIds, me: '' });

  const starts = ms(p.startDate);
  const until = (from: number, hours: number) => {
    const full = from + hours * HOUR;
    return starts !== null && starts < full ? Math.max(from + SHORT_HOURS * HOUR, starts) : full;
  };
  let closes: number | null = inRunoff ? until(runoffAt!, RUNOFF_HOURS) : null;
  if (!inRunoff) {
    const found = ms(ideas.foundAt);
    const first = votes.map(v => ms(v.voted_at)).filter((t): t is number => t !== null).sort((a, b) => a - b)[0] ?? null;
    if (found !== null) {
      closes = until(found, VOTE_HOURS);
      if (first !== null && first > closes) closes = until(first, VOTE_HOURS);
      if (first === null && now >= closes) return { state: 'open', closesAt: null };
    }
  }
  if (!view.everyoneVoted && (closes === null || now < closes)) {
    return { state: 'open', closesAt: closes === null ? null : new Date(closes).toISOString() };
  }
  if (view.leader) return { state: 'decided', winner: view.leader, how: 'votes' };

  // Nobody voted in the runoff: everything in it is still level.
  const level = view.tied.length ? view.tied : titles;
  const roomForRunoff = starts === null || now + RUNOFF_HOURS * HOUR <= starts;
  if (!inRunoff && roomForRunoff) return { state: 'runoff', titles: level };
  const price = (t: string) => {
    const n = Number(ideas.options.find(o => o.title === t)?.total_per_person);
    // No price is not a price of nothing.
    return Number.isFinite(n) && n > 0 ? n : Infinity;
  };
  const winner = level.reduce((a, b) => (price(b) < price(a) ? b : a));
  return { state: 'decided', winner, how: 'price' };
}

// ─── One undecided group trip at a time ─────────────────────────────────

export const WAITING_STATUSES = ['planning', 'voting'] as const;

/** A plan as the duplicate guard reads it. */
export interface WaitingCandidate {
  id: string;
  type?: string | null;
  destination_style?: string | null;
  status?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  created_at?: string | null;
}

function waitingOfType(plans: WaitingCandidate[], type: string): WaitingCandidate[] {
  return plans
    .filter(p => p.destination_style === 'undecided'
      && String(p.type ?? 'trip') === type
      && (WAITING_STATUSES as readonly string[]).includes(String(p.status ?? 'planning')))
    .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')));
}

/**
 * The group trip already waiting on this group, if there is one. Starting a
 * second one would ask everybody the same questions twice and split their
 * answers across two trips, and neither would ever be found. The caller
 * gets the one that exists instead.
 *
 * Per kind of plan: a trip being decided does not stop the same group
 * planning a Friday night out, nor the other way round. And only while it is
 * still on by its own dates (isLive): a night out left in "voting" past its
 * date, or a trip one member never answered for, used to block every later
 * plan in the group — from a screen Home no longer showed, so nobody could
 * even see what was in the way.
 */
export function waitingTripIn(plans: WaitingCandidate[], p: { type: string; today: string }): string | null {
  return waitingOfType(plans, p.type)
    .find(w => isLive({ status: w.status, startDate: w.start_date, endDate: w.end_date }, p.today))?.id ?? null;
}

/**
 * The same kind of plan, still marked waiting, whose dates have been and
 * gone. Nobody can go on it any more, but the database's one-waiting index
 * (sql/trip-options-2026-09-23.sql) cannot see dates, so it would still
 * refuse the next one. These are closed before a new one is made.
 */
export function staleWaitingIn(plans: WaitingCandidate[], p: { type: string; today: string }): string[] {
  return waitingOfType(plans, p.type)
    .filter(w => !isLive({ status: w.status, startDate: w.start_date, endDate: w.end_date }, p.today))
    .map(w => w.id);
}
