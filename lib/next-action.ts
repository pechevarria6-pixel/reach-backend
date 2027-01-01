// ─── The one next thing to do on a plan ─────────────────────────────────
// Field feedback, 25 September: people finish a checkout step and then sit
// there, because nothing says what happens next. Before this, three places
// each worked it out their own way — the Home "Waiting on you" list, the
// progress card on the plan screen, and the checkout screen's own step — and
// the sign-off tabs were a fourth. Four answers to one question is how this
// app's bugs usually look: two screens disagreeing about the same trip.
//
// So this is the answer, and every screen asks it. It is built ON TOP of
// what already decides these things, never beside it:
//
//   checkoutState / stepOf   (lib/checkout.ts)    what the money and rows allow
//   bookedClaim              (lib/checkout.ts)    whether "booked" may be said
//   bookingTracker           (lib/plan-steps.ts)  what the Book tab lists to book
//
// A second machine reading the same rows would drift from the first the day
// somebody fixed one of them.
//
// ── The rail ──
//
// The owner's decision of 25 September: one progress rail, Plan → Vote →
// Lock in → Pay → Booked, replaces the three sign-off tabs (Overview →
// Budget → Book) asked for on the 24th. The rail is `rail` on the answer,
// worked out here from the same place the state is, so the dots and the
// button under them cannot disagree. Vote is there only when there is a
// vote, never on a plan for one; Pay only when Reach buys something.
//
// "Lock in" is the plan agreed: plans.status past planning and voting, which
// is what opens the booking (the Book tab's "Book everything" has always
// waited on it). The sign-offs, POST /api/plans/[id]/review and the
// plans.review column are left in place and read by nothing.
//
// ── What "booked" means here ──
//
// Only what the rows say (the spec's non-negotiable). `booked` needs:
//   - bookedClaim === 'all_booked' over the rows that count. Left out of
//     that count: a redirect somebody has recorded a confirmation number
//     for (they bought it elsewhere; Reach did not, so it is neither booked
//     nor a gap), and a row every traveller sits out. A redirect with no
//     confirmation is not left out — it stops at `finish_elsewhere` first.
//     A held row ('quoted') is not booked either: it stops at
//     `needs_attention` first, because the person chose to wait on it.
//   - every line the Book tab lists done (bookingTracker), a line bought
//     elsewhere with a confirmation number counting as done — or, where
//     nothing needs booking at all, the plan locked in and whatever needs
//     reserving reserved.
//
// A redirect is a row whose mode is 'redirect', whatever its status: POST
// /api/bookings writes a Ticketmaster seat or a Resy table as
// 'awaiting_approval' like everything else, and checkout never approves it
// (Reach does not buy it), so it never reaches 'redirected'. Only the flight
// handed to the airline at approval is written 'redirected'. Reading the
// status alone missed the common hand-off entirely.
//
// A plan with no booking rows at all — a night of walk-ins — reaches
// `booked` once it is locked in, but `allBooked` is false and the copy never
// says "booked": nothing was. The celebration reads `allBooked`.
//
// ── Solo ──
//
// A plan for one never waits on anybody. `waiting_on_others` and
// `waiting_on_payments` are unreachable when memberCount is 1, and the copy
// for one person is singular. tests/unit/next-action.test.ts holds both.
import {
  checkoutState, bookedClaim, bookedWording, dedupe, inDoubtRow, itemTitle, supportMailto, shareDueCents,
  type BookedClaim, type CheckoutRow, type CheckoutStep, type FundingView,
} from './checkout.ts';
import { reachBuys } from './booking/charged.ts';
import { midClaim } from './booking/claim.ts';
import { bookingTracker, type TrackLine } from './plan-steps.ts';
import { dateSaid, clockSaid } from './line-when.ts';
import { reserveMarkOf, shortClock, type ReservePath } from './reservations/reserve-state.ts';
import { planStageLabel, planCalled, planCalledAtStart } from './plan-words.ts';
import { BOOKED_IT } from './integrity/redirect-words.ts';

export const NEXT_STATES = [
  'needs_trip_input',
  'waiting_on_others',
  'vote_open',
  'lock_in',
  'pay_share',
  'waiting_on_payments',
  'needs_travel_details',
  'ready_to_book',
  'finish_elsewhere',
  'booking_in_progress',
  'needs_attention',
  'booked',
] as const;
export type NextState = typeof NEXT_STATES[number];

/** Where a button goes. Screen names are the app's own (push in reach-app.jsx). */
export type Screen = 'planDetail' | 'planPrefs' | 'groupTrip' | 'checkout' | 'profile';
export type PlanTab = 'overview' | 'budget' | 'bookings' | 'vote' | 'members' | 'itinerary';

export type Cta = { label: string } & (
  /** Opens a screen in the app. */
  | { kind: 'navigate'; route: { screen: Screen; params: Record<string, string> } }
  /** POST /api/plans/[id]/notify with this kind — the reminder that exists. */
  | { kind: 'nudge'; nudge: 'vote' | 'funding' | 'prefs' }
  /** Somewhere outside the app: the seller's site, a phone number, the inbox. */
  | { kind: 'link'; href: string }
  /**
   * "I've got it": the person says they bought it elsewhere. A booking row
   * takes a confirmation number (bookings.confirmation_number); an itinerary
   * line is marked filled, as the Book tab already does.
   */
  | { kind: 'confirm'; bookingId?: string; itemId?: string }
  /**
   * POST /api/bookings/[bookingId]/reserve with { path, time? }: Reach
   * reserves the table (lib/reservations/reserve.ts). Only ever offered for
   * a path the server said is open (GET /api/plans/[id]/reservations), or to
   * take a time a platform offered.
   */
  | { kind: 'reserve'; bookingId: string; path: ReservePath; time?: string }
);

export interface NextAction {
  state: NextState;
  title: string;
  body: string | null;
  /** The one thing to press. Null only for booking_in_progress: nothing to do but wait. */
  cta: Cta | null;
  secondary?: Cta | null;
  /** The status chip, from the same answer: never from plans.status. */
  chip: string;
  /** First names, where the state is a wait on people. Never on a solo plan. */
  waitingOn?: string[];
  /** The checkout step this was read from, once there are rows to read. */
  checkoutStep: CheckoutStep | null;
  /** bookedClaim over the rows that count, or null when there are none. */
  claim: BookedClaim | null;
  /** Every row that counts is confirmed, and there is at least one. What the celebration reads. */
  allBooked: boolean;
  /** The progress rail, from this same answer: the only progress a screen draws. */
  rail: RailDot[];
}

/** Plan → Vote → Lock in → Pay → Booked (the owner's decision 1, 25 September). */
export type RailKey = 'plan' | 'vote' | 'lock' | 'pay' | 'booked';
export interface RailDot {
  key: RailKey;
  label: string;
  state: 'done' | 'current' | 'todo';
}

/** A booking row as the contract carries it (lib/contracts/booking.ts), plus what checkout reads. */
export type NextBooking = Omit<CheckoutRow, 'vertical'> & {
  vertical?: string | null;
  redirect_url?: string | null;
  provider_ref?: string | null;
  /** Written by "I've got it" (sql booking-confirmation, 2026-09-25). Absent before that runs. */
  confirmation_number?: string | null;
  /** The provider's answer; a table's reservation mark lives in it (lib/reservations/reserve-state.ts). */
  response_payload?: unknown;
  /** Why it failed, or "outcome unknown: …" on a row left mid-booking. */
  error?: string | null;
};

/** An itinerary line as the screen holds it (ItineraryItem in lib/contracts/itinerary-item.ts). */
export type NextLine = TrackLine & {
  title?: string | null;
  venue_name?: string | null;
  venue_phone?: string | null;
  /** The line's own night and clock (lib/contracts/itinerary-item.ts). */
  date?: string | null;
  clock?: string | null;
};

/**
 * Which night a table is for, as a sentence — the line's own, never the
 * trip's first. A dinner on day three was asked for on day one; saying the
 * night is how the person checks the booking they are about to make.
 * Nothing for anything that is not a table.
 */
function tableNight(line: NextLine | null | undefined, vertical?: string | null): string {
  const isTable = vertical === 'restaurant' || line?.type === 'restaurant';
  if (!isTable || !line) return '';
  const night = dateSaid(line.date);
  if (!night) return " Which night it's for isn't set yet, so check it when you book.";
  const at = clockSaid(line.clock);
  return at ? ` It's for ${night} at ${at}.` : ` It's for ${night}, and no time is set yet — choose one when you book.`;
}

export interface NextPlan {
  id: string;
  groupId?: string | null;
  /** planning | voting | approved | booked | cancelled | completed */
  status?: string | null;
  /** 'restaurant' is a night out. */
  type?: string | null;
  title?: string | null;
  /** 'undecided' while there is no destination yet. */
  destStyle?: string | null;
  /** Whether there are ideas to vote on or pick from. */
  hasOptions?: boolean;
  createdBy?: string | null;
  /**
   * The reader decides for this plan — whoever set it up, or an admin of the
   * group (isOrganiser in lib/trip-vote.ts, worked out by the screen, which
   * holds the reader's role). Without it only createdBy is read, and a plan
   * made before created_by was recorded would wait on nobody for ever.
   */
  organiserIsMe?: boolean;
  itinerary?: NextLine[] | null;
}

/** GET /api/plans/[id]/readiness → preferences (ReadinessReport in lib/plan-readiness.ts). */
export interface AnswersView {
  members: { userId: string; name: string; ready: boolean; answered: boolean }[];
  waitingOn: string[];
  solo: boolean;
  wentAhead?: boolean;
}

/** GET /api/plans/[id]/readiness → travelers (Readiness in lib/essentials.ts). */
export interface DetailsView {
  /** `flying: false` is somebody off every flight — driving, or kept off: nothing is asked of them for one. */
  travelers: { userId: string; name: string; ready: boolean; missing: string[]; flying?: boolean }[];
}

/** GET /api/plans/[id]/vote, as far as this needs it. */
export interface VoteView {
  decided?: boolean | null;
  myVote?: string | null;
  everyoneVoted?: boolean | null;
  mayPick?: boolean | null;
  /** How many have voted, of how many. Votes are anonymous: no names. */
  voted?: number | null;
  members?: number | null;
  organiser?: { name: string; isYou: boolean } | null;
  /** Once everyone has voted on a set place: the options level at the top. */
  tied?: string[] | null;
}

export interface NextActionInput {
  plan: NextPlan;
  bookings: NextBooking[] | null | undefined;
  funding: FundingView | null | undefined;
  /** Who has answered for this trip. Null when the read failed: nobody is then named. */
  readiness: AnswersView | null | undefined;
  /** Who can be put on a flight. Null when unknown: nobody is asked for anything. */
  essentials: DetailsView | null | undefined;
  memberCount: number;
  /** The reader's user id. */
  me: string | null | undefined;
  vote?: VoteView | null;
  /** item_optouts: booking ids somebody sits out (lib/participation.ts). */
  skips?: { ref: string; userId: string }[] | null;
  /**
   * The titles POST /plans/[id]/bookable said it skipped, where the caller
   * holds that answer (the checkout, this session). Null when nobody has
   * asked it: a line with no row may then just not have been priced yet.
   */
  bookableSkipped?: string[] | null;
  /**
   * GET /api/plans/[id]/reservations → reservations, where the caller holds
   * it: the way Reach will reserve each table. Without it a table is read as
   * the hand-off it was before Reach could book any.
   */
  reservations?: { bookingId: string | null; path: ReservePath; what?: string | null }[] | null;
  /** What the last press answered, where it refused: 402 short of money, 409 a price rise. */
  outcome?: { status: number; priceChangeCents?: number | null } | null;
  now?: Date;
}

// ─── Words ──────────────────────────────────────────────────────────────

const cents = (v: unknown) => Math.max(0, Math.round(Number(v) || 0));

/** $1,474 or $12.50 — the pennies only where there are some. */
export function usd(amount: number): string {
  const c = cents(amount);
  const whole = c % 100 === 0;
  return `$${(c / 100).toLocaleString('en-US', {
    minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: whole ? 0 : 2,
  })}`;
}

/** "Sam", "Sam and Alex", "Sam, Alex and Priya". */
function list(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Providers by the name they trade under; anything else by its site. */
const PROVIDER_NAMES: Record<string, string> = {
  resy: 'Resy', opentable: 'OpenTable', tock: 'Tock', yelp: 'Yelp', sevenrooms: 'SevenRooms', thefork: 'TheFork',
  ticketmaster: 'Ticketmaster', stubhub: 'StubHub',
  seatgeek: 'SeatGeek', duffel: 'the airline', liteapi: 'the hotel', viator: 'Viator',
  eventbrite: 'Eventbrite', dice: 'DICE',
};

/** Where a redirect finishes, named from what the row holds — never guessed. */
export function providerName(row: { provider?: string | null; redirect_url?: string | null }): string | null {
  const p = String(row.provider ?? '').trim().toLowerCase();
  if (p && PROVIDER_NAMES[p]) return PROVIDER_NAMES[p];
  try {
    if (row.redirect_url) return new URL(row.redirect_url).hostname.replace(/^www\./, '');
  } catch { /* not a URL: said without a name */ }
  return null;
}

const trips = (plan: NextPlan) => (plan.type === 'restaurant' ? 'nights out' : 'trips');
// "Where next?" is the placeholder an undecided trip is saved under, not a
// name: "Nothing is picked for Where next? yet" was the sentence it made.
const called = (plan: NextPlan) => planCalled(plan);
/** The same, opening a sentence: "this trip is being voted on" began lowercase. */
const Called = (plan: NextPlan) => planCalledAtStart(plan);

// ─── The answer ─────────────────────────────────────────────────────────

export function getNextAction(input: NextActionInput): NextAction | null {
  const { plan } = input;
  // A trip called off has nothing next. Every other plan always has something.
  if (plan.status === 'cancelled') return null;

  // isSoloCount in lib/joining.ts, said here so this file stays light enough
  // for the client bundle (joining.ts reaches Stripe). The test holds them
  // together.
  const solo = !(input.memberCount > 1);
  const me = input.me ?? null;
  const funding = input.funding ?? null;
  const lines = plan.itinerary ?? [];
  const organiser = solo || plan.organiserIsMe === true || (!!me && plan.createdBy === me) || input.vote?.organiser?.isYou === true;
  const organiserName = input.vote?.organiser && !input.vote.organiser.isYou ? input.vote.organiser.name : null;

  const nav = (screen: Screen, tab?: PlanTab) => ({
    kind: 'navigate' as const,
    route: {
      screen,
      params: {
        ...(screen === 'profile' ? {} : { planId: plan.id }),
        ...(screen !== 'profile' && plan.groupId ? { groupId: plan.groupId } : {}),
        ...(tab ? { initialTab: tab } : {}),
      },
    },
  });

  // "Find them →" starts finding. It used to open the wait screen, where a
  // second "Find our trips" button had to be pressed: two taps for one act.
  // `find` tells that screen to begin as it opens (GroupTripScreen).
  const findNow = (): Cta => {
    const to = nav('groupTrip');
    return { label: 'Find them →', ...to, route: { ...to.route, params: { ...to.route.params, find: '1' } } };
  };

  /** A hand-off to the seller's own site, still open (see the top of this file). */
  const handedOff = (r: NextBooking) => (r.mode === 'redirect' || r.status === 'redirected')
    && !['confirmed', 'failed', 'cancelled'].includes(String(r.status ?? ''));
  const gotElsewhere = (r: NextBooking) => handedOff(r) && !!r.confirmation_number?.trim();

  const rows = (input.bookings ?? []).map(r => ({ ...r, vertical: r.vertical ?? '' }) as CheckoutRow & NextBooking);
  const live = dedupe(rows) as (CheckoutRow & NextBooking)[];
  const cs = rows.length ? checkoutState(rows, { funding, now: input.now }) : null;

  const base = { checkoutStep: cs?.step ?? null, claim: null as BookedClaim | null, allBooked: false };

  // ── The rail: which dots there are, and which one this answer is on ──
  // A vote only where there is one, and never for one person. Pay only where
  // Reach buys something: a line it books that is not a table or a seat
  // (those are bought from the seller), a row it pays a provider for, or
  // money already asked for or in.
  const hasVote = !solo && plan.hasOptions === true;
  const buys = lines.some(l => l.booking_mode === 'reach' && l.type !== 'restaurant' && l.type !== 'event')
    || live.some(r => reachBuys(r) && r.status !== 'failed' && r.status !== 'cancelled')
    || cents(funding?.targetCents) > 0 || cents(funding?.collectedCents) > 0;
  // Something that has to be booked by somebody, so that "Booked" is a true
  // word for the last dot. Otherwise it is "All set".
  const anythingToBook = live.length > 0 || bookingTracker(lines, []).total > 0;
  const keys: RailKey[] = ['plan', ...(hasVote ? ['vote' as const] : []), 'lock', ...(buys ? ['pay' as const] : []), 'booked'];
  const LABEL: Record<RailKey, string> = { plan: 'Plan', vote: 'Vote', lock: 'Lock in', pay: 'Pay', booked: anythingToBook ? 'Booked' : 'All set' };
  /** Where the answer being built sits on the rail. Moved on as the checks below pass. */
  let stage: RailKey = 'plan';
  const railAt = (state: NextState): RailDot[] => {
    const at = state === 'booked' ? keys.length
      : Math.max(0, keys.indexOf(stage === 'pay' && !buys ? 'booked' : stage === 'vote' && !hasVote ? 'plan' : stage));
    return keys.map((key, i) => ({ key, label: LABEL[key], state: i < at ? 'done' : i === at ? 'current' : 'todo' }));
  };
  // The chip while the plan is still being decided is the plan's, not the
  // reader's: one word from its status and who has answered, the same for
  // the organiser and for everyone else (lib/plan-words.ts planStageLabel).
  // Set below, once whether anything is moving is known.
  let stageChip: string | null = null;
  const STAGE_CHIPS = new Set(['Planning', 'Voting', 'Waiting']);
  const say = (a: Omit<NextAction, 'checkoutStep' | 'claim' | 'allBooked' | 'rail'> & Partial<NextAction>): NextAction => {
    const out = { ...base, rail: railAt(a.state), ...a };
    if (stageChip && STAGE_CHIPS.has(out.chip)) out.chip = stageChip;
    // Nobody to remind on a plan for one, whatever the rows say.
    if (solo && out.cta?.kind === 'nudge') out.cta = null;
    if (solo && out.secondary?.kind === 'nudge') out.secondary = null;
    return out;
  };

  const waitOn = (names: string[], title: string, body: string | null, cta: Cta): NextAction | null => {
    // Never on a plan for one, whatever the rows or the reads say.
    if (solo) return null;
    const who = names.filter(n => n && n !== 'you');
    if (!who.length) return null;
    return say({ state: 'waiting_on_others', title, body, cta, chip: 'Waiting', waitingOn: who });
  };
  const remind = (names: string[], nudge: 'vote' | 'funding' | 'prefs'): Cta => ({
    label: names.length === 1 ? `Remind ${names[0]}` : 'Remind them', kind: 'nudge', nudge,
  });

  // ── Before anything is moving: answers, the vote, the plan itself ──
  // "Moving" is money in or a row past held. A plan that has started paying
  // is never sent back to a vote or a sign-off because a rule changed under
  // it — the same grace plan-readiness gives trips already in flight.
  const moving = live.some(r => r.status !== 'quoted') || cents(funding?.collectedCents) > 0;
  // Agreed: past planning and voting. 'booked' is the old word for the same
  // thing further on, and a plan already moving is past it whatever it says.
  const lockedIn = moving || ['approved', 'booked', 'completed'].includes(String(plan.status ?? ''));
  if (!lockedIn) {
    stageChip = planStageLabel({
      status: plan.status, hasOptions: plan.hasOptions === true,
      readiness: input.readiness ?? null, solo,
    });
  }

  if (!moving) {
    const answers = input.readiness && !input.readiness.solo && !solo ? input.readiness : null;
    const mine = answers?.members.find(m => m.userId === me);
    if (mine && !mine.ready) {
      return say({
        state: 'needs_trip_input', title: 'Add your two cents',
        // A night out is one evening: "the nights out are built" read as a
        // run of them (QA walk, 2026-11-05).
        body: plan.type === 'restaurant'
          ? `Say what you want from ${called(plan)}. The evening's plan is built from what each of you says.`
          : `Say what you want from ${called(plan)}. The ${trips(plan)} are built from what each of you says.`,
        cta: { label: 'Answer →', ...nav('planPrefs') }, chip: 'Planning',
      });
    }

    const undecided = plan.destStyle === 'undecided';
    // The vote route's `decided` is `destination_style !== 'undecided'`, so on
    // options put to the group for a plan whose place is already set it is
    // true from the start and says nothing about the vote. It only closes a
    // vote on WHERE (an undecided plan whose pick has landed); a vote on a
    // set place is open while the status is 'voting'.
    const voting = !solo && plan.status === 'voting' && plan.hasOptions === true
      && !(undecided && input.vote?.decided === true);

    if (undecided && !voting && answers && answers.waitingOn.length) {
      const w = waitOn(answers.waitingOn, `Waiting on ${list(answers.waitingOn)}`,
        `They haven't said what they want from ${called(plan)} yet. Nothing is found until they do.`,
        remind(answers.waitingOn, 'prefs'));
      if (w) return w;
    }

    if (voting) {
      stage = 'vote';
      // Votes open when everyone's in (POST /vote answers 403 until then):
      // somebody who joined after the ideas came out, or never answered, is
      // still to say what they want. "Vote →" here sent everybody to a vote
      // the server refused, and "Remind Jo" to vote pushed Jo straight into
      // that refusal. What the group waits on is Jo's answers.
      if (answers && !answers.wentAhead && answers.waitingOn.length) {
        const w = waitOn(answers.waitingOn, `Waiting on ${list(answers.waitingOn)}`,
          `Votes on ${called(plan)} open once they've said what they want from it.`,
          remind(answers.waitingOn, 'prefs'));
        if (w) return w;
      }
      const v = input.vote;
      if (!v) {
        // The vote could not be read, so whether this person has voted is
        // not known. Said as the vote being open, which is true.
        return say({ state: 'vote_open', title: `${Called(plan)} is being voted on`, body: null,
          cta: { label: 'Open the vote →', ...nav('planDetail', 'vote') }, chip: 'Voting' });
      }
      if (!v.myVote) {
        return say({ state: 'vote_open', title: 'Pick the one you want', body: `The vote on ${called(plan)} is open.`,
          cta: { label: 'Vote →', ...nav('planDetail', 'vote') }, chip: 'Voting' });
      }
      // Anonymous: how many are in, never who. Only when the count says
      // somebody is still to vote — an unread count is not a wait.
      if (!v.everyoneVoted && !solo && typeof v.voted === 'number' && typeof v.members === 'number' && v.voted < v.members) {
        const of = `${v.voted} of ${v.members} have voted. `;
        return say({ state: 'waiting_on_others', title: "You've voted",
          body: `${of}Votes are anonymous. The group only sees the winning trip.`,
          cta: { label: 'See your vote →', ...nav('planDetail', 'vote') }, chip: 'Voting' });
      }
      // A tie on a set place is the organiser's to settle, on the vote tab
      // ("Go with X" keeps X and locks the plan in with it). Offering "Lock
      // it in" here as well was a second way to close the vote — and that
      // one approved the plan with the tie standing and every option still
      // on it.
      const tied = (v.tied ?? []).filter(t => typeof t === 'string' && t.trim());
      if (!undecided && v.everyoneVoted && tied.length > 1) {
        if (organiser) {
          return say({ state: 'vote_open', title: "It's a tie",
            body: `${list(tied)} have the same votes. Picking one locks the plan in with it.`,
            cta: { label: 'Settle it →', ...nav('planDetail', 'vote') }, chip: 'Voting' });
        }
        const who = organiserName ?? 'the organiser';
        const w = waitOn([who], `Waiting on ${who} to settle the tie`,
          `Everyone has voted, and ${list(tied)} are level.`, { label: 'Open the vote →', ...nav('planDetail', 'vote') });
        if (w) return w;
      }
      // A vote on WHERE ends in a pick. A vote on a set place has no pick of
      // its own: locking the plan in is what closes it, so once everyone has
      // voted it goes on to lock in below, still on the Vote dot.
      if (undecided) {
        if (v.mayPick) {
          return say({ state: 'vote_open', title: 'Everyone has voted', body: 'The pick is yours.',
            cta: { label: 'Pick →', ...nav('planDetail', 'vote') }, chip: 'Voting' });
        }
        // The vote decides, on the server. Opening it shows the result.
        return say({ state: 'vote_open', title: 'Everyone has voted', body: 'The one with the most votes wins.',
          cta: { label: 'See the result →', ...nav('planDetail', 'vote') }, chip: 'Voting' });
      }
    }

    if (undecided) {
      if (plan.hasOptions) stage = 'vote';
      return plan.hasOptions
        ? say({ state: 'needs_trip_input', title: 'Pick the one you want', body: `The ideas for ${called(plan)} are ready.`,
          cta: { label: 'See them →', ...nav('groupTrip') }, chip: 'Planning' })
        // "Everyone has answered" only where every member's answer is in the
        // read. plan-readiness counts a member nobody has asked as ready, so
        // an empty waitingOn is not the same thing, and a failed read says
        // nothing about anybody.
        : !solo && answers && answers.members.length > 0 && answers.members.every(m => m.answered)
          ? say({ state: 'needs_trip_input', title: 'Everyone has answered',
            body: `Find the ${trips(plan)} — built from what each of you said.`,
            cta: findNow(), chip: 'Planning' })
          : say({ state: 'needs_trip_input', title: `Find the ${trips(plan)}`,
            body: `Where ${called(plan)} goes isn't picked yet.`,
            cta: findNow(), chip: 'Planning' });
    }

    if (!lines.length) {
      // One evening is planned as one: "Plan the days · … has no day-by-day
      // plan yet" was said over a dinner and drinks.
      if (plan.type === 'restaurant') {
        return say({ state: 'needs_trip_input', title: 'Plan the evening', body: `${Called(plan)} has no plan for the evening yet.`,
          cta: { label: 'Plan it →', ...nav('planDetail', 'itinerary') }, chip: 'Planning' });
      }
      return say({ state: 'needs_trip_input', title: 'Plan the days', body: `${Called(plan)} has no day-by-day plan yet.`,
        cta: { label: 'Plan them →', ...nav('planDetail', 'itinerary') }, chip: 'Planning' });
    }

    // Lock in: the plan agreed. Until it is, nothing is priced or booked —
    // the Book tab's "Book everything" waits on the same status.
    stage = 'lock';
    // A vote on a plan whose place was already set (options put to the group
    // from the create flow) has no pick of its own: locking the plan in is
    // what closes it, so until then the rail is still on the vote.
    if (!lockedIn && hasVote && plan.status === 'voting') stage = 'vote';
    if (!lockedIn) return lockIn();
  }

  function lockIn(): NextAction {
    const body = hasVote && !organiser ? null : 'Nothing is priced or booked until it is.';
    if (organiser) {
      return say({ state: 'lock_in', title: 'Lock it in', body, cta: { label: 'Lock it in →', ...nav('planDetail', 'overview') }, chip: 'Planning' });
    }
    const who = organiserName ?? 'the organiser';
    return waitOn([who], `Waiting on ${who} to lock it in`, 'Nothing is priced or booked until then.',
      { label: 'See the plan →', ...nav('planDetail', 'overview') })
      // Unreachable (solo is always the organiser); the type wants an answer.
      ?? say({ state: 'lock_in', title: 'Lock it in', body, cta: { label: 'Lock it in →', ...nav('planDetail', 'overview') }, chip: 'Planning' });
  }

  // Locked in, and lines Reach books with no row yet: checkout is what makes
  // the rows (it asks /bookable on the way in — the B1 bridge) and prices them.
  stage = 'pay';
  const rowed = new Set(live.map(r => r.itinerary_item_id).filter(Boolean));
  const unrowed = lines.filter(l => l.booking_mode === 'reach' && !!l.id && !rowed.has(l.id));
  // Whether /bookable has been asked about these lines. It makes a row for
  // every line it can price on the same visit, so once there are rows, or
  // the checkout holds its answer, a line still without one was skipped —
  // and "Checkout prices it" would send them to a checkout that already
  // couldn't, round and round.
  const reported = new Set((input.bookableSkipped ?? []).map(t => String(t ?? '').trim().toLowerCase()).filter(Boolean));
  const asked = rows.length > 0 || input.bookableSkipped != null;
  const unpricedName = (): string | null => {
    const first = unrowed[0] as NextLine | undefined;
    return first?.venue_name?.trim() || first?.title?.trim() || null;
  };
  const noPrice = (): NextAction => {
    const name = unpricedName();
    const known = unrowed.every(l => reported.has(String(l.title ?? '').trim().toLowerCase()));
    // Said directly: `attention` is declared further down.
    return say({ state: 'needs_attention', chip: 'Needs you', cta: toCheckout('See why →'), title:
      unrowed.length === 1 ? `${name ?? 'One thing'} has no price yet` : `${unrowed.length} things have no price yet`,
      body: known
        ? `Reach couldn't price ${unrowed.length === 1 ? 'it' : 'them'}, so ${unrowed.length === 1 ? "it isn't" : "they aren't"} booked. Checkout says why.`
        : `${unrowed.length === 1 ? "It isn't" : "They aren't"} priced, so ${unrowed.length === 1 ? "it isn't" : "they aren't"} booked. Checkout says why.` });
  };
  if (!moving && unrowed.length && !asked) {
    return say({
      state: 'pay_share', title: 'See what it costs',
      body: `${unrowed.length === 1 ? '1 thing' : `${unrowed.length} things`} for Reach to book. Checkout prices ${unrowed.length === 1 ? 'it' : 'them'}, and nothing is charged until you pay.`,
      cta: toCheckout('See the prices →'), chip: 'Locked in',
    });
  }
  // Asked, and nothing came back with a price: nothing to pay for, and
  // saying "See what it costs" again is the loop.
  if (!moving && unrowed.length && !rows.length) return noPrice();

  // ── The checkout: what the money and the rows allow ──
  // Only somebody flying owes an airline anything. A driver off the flight
  // was told "Flights can't be booked without your date of birth", and the
  // group "Waiting on Sam" for a seat approval never names him on.
  const flyers = (input.essentials?.travelers ?? []).filter(t => t.flying !== false);
  const myDetails = flyers.find(t => t.userId === me) ?? null;
  const flightWaiting = !!cs?.waiting.some(r => r.vertical === 'flight');
  const needsMyDetails = (): NextAction | null => {
    if (!flightWaiting || !myDetails || myDetails.ready) return null;
    const missing = myDetails.missing.length ? list(myDetails.missing) : 'your travel details';
    return say({ state: 'needs_travel_details', title: 'Add your travel details',
      body: `Flights can't be booked without your ${missing}.`,
      cta: { label: 'Add them →', ...nav('profile') }, chip: 'Details needed' });
  };
  const attention = (title: string, body: string | null, cta: Cta): NextAction =>
    say({ state: 'needs_attention', title, body, cta, chip: 'Needs you' });
  const write = (what: string): Cta => ({
    label: 'Write to us', kind: 'link',
    href: supportMailto({ planId: plan.id, planName: plan.title, what, bookings: live.map(r => r.id ?? null) }),
  });
  // A declaration, so the lock-in step above can use it too.
  function toCheckout(label: string): Cta { return { label, ...nav('checkout') }; }

  if (input.outcome?.status === 409) {
    const up = cents(input.outcome.priceChangeCents);
    return attention(up ? `Price went up ${usd(up)}` : 'The price changed', 'Nothing was booked at the new price.',
      toCheckout('Still book it?'));
  }
  if (input.outcome?.status === 402 && !solo) {
    return say({ state: 'waiting_on_payments', title: 'A few people still need to chip in',
      body: 'Nothing is booked until the trip is paid for.', cta: remind([], 'funding'), chip: 'Paying' });
  }

  if (cs) {
    if (cs.step === 'in_progress') { stage = 'booked'; return inProgress(cs.rows.find(r => r.status === 'booking') ?? null); }
    if (cs.step === 'in_doubt') {
      return attention("This may have gone through",
        "It was sent to be booked and no answer came back, so it isn't tried again from here. Write to us before booking it anywhere else.",
        write('A booking that may have gone through'));
    }
    if (cs.clashes.length) {
      return attention('Booked twice', "The same journey is booked more than once. Reach won't cancel either on its own — write to us and say which one goes.",
        write('The same journey booked twice'));
    }
    const heldOnly = cs.step === 'blocked' && cs.broken.length === 0
      && live.filter(r => reachBuys(r) && r.status !== 'failed').every(r => r.status === 'quoted');
    if (cs.step === 'blocked' && !heldOnly) {
      return cs.broken.length
        ? attention(cs.broken.length === 1 ? "One booking couldn't be made" : `${cs.broken.length} bookings couldn't be made`,
          'Each one says why. Fix it, or book the rest without it.', toCheckout('See what went wrong →'))
        // Blocked with nothing broken is one of two things, and they are not
        // said the same way: a row with no price (the rows cannot be paid
        // for), or rows that can be paid for and money that does not cover
        // them with nobody left owing (the funding figures and the rows
        // disagree). Only the first is "no price".
        : !cs.canPay && !cs.nothingToCharge
          ? attention('Something here has no price yet', "It can't be paid for until it has one.", toCheckout('Open checkout →'))
          : attention("What's paid doesn't cover this yet", 'Checkout has what is paid and what is left.', toCheckout('Open checkout →'));
    }
    if (cs.step === 'paid_nothing_booked') {
      return attention('Paid, and nothing is booked', 'Nothing is waiting to be booked either. Checkout says what happened.',
        toCheckout('Open checkout →'));
    }
    if (cs.step === 'pay' || cs.step === 'top_up') {
      const details = needsMyDetails();
      if (details) return details;
      // The same figure the Book tab and checkout show (shareDueCents).
      const owe = cents(shareDueCents(funding));
      // A bank payment on its way covers what they owe: never "Chip in"
      // again — the funding route refuses a second payment (409) — and never
      // "paid" either, because it has not cleared (pilot gate P2).
      const clearing = cents(funding?.myClearingCents);
      if (clearing > 0 && clearing >= owe) {
        return say({
          state: 'waiting_on_payments',
          title: 'Your bank payment is on its way',
          body: "Bank payments take a few business days to clear. There's nothing more to do, and please don't pay again.",
          cta: toCheckout('See where it stands →'), chip: 'Paying',
        });
      }
      const paid = cents(funding?.myPaidCents);
      return say({
        state: 'pay_share',
        title: owe ? (solo ? `Pay ${usd(owe)}` : `Chip in ${usd(owe)}`) : (solo ? 'Pay for it' : 'Chip in your share'),
        body: cs.step === 'top_up'
          ? `You've paid ${usd(paid)}. This is what was added or went up since.`
          : `${solo ? 'What Reach books for this trip. It books once it is paid for.' : 'Your share of what Reach books. It books once the trip is paid for.'}${
            unrowed.length ? ` ${unrowed.length === 1 ? `${unpricedName() ?? 'One thing'} isn't` : `${unrowed.length} things aren't`} priced and ${unrowed.length === 1 ? "isn't" : "aren't"} in this — checkout says why.` : ''}`,
        cta: toCheckout('Pay →'), chip: 'Paying',
      });
    }
    if (cs.step === 'waiting') {
      // stepOf never says waiting for a plan of one; asked again here.
      if (!solo) {
        return say({ state: 'waiting_on_payments',
          title: `${usd(cents(funding?.collectedCents))} of ${usd(cents(funding?.targetCents))} in`,
          body: "Your share is paid. It books once the rest is in.", cta: remind([], 'funding'), chip: 'Paying' });
      }
    }
    if (cs.step === 'book') {
      stage = 'booked';
      const details = needsMyDetails();
      if (details) return details;
      const others = flightWaiting ? flyers.filter(t => !t.ready && t.userId !== me) : [];
      if (others.length) {
        const names = others.map(t => t.name.trim().split(/\s+/)[0] || 'someone');
        const w = waitOn(names, `Waiting on ${list(names)}`,
          `${names.length === 1 ? 'They need' : 'They each need'} to add their travel details before flights can be booked.`,
          // Who's coming is on the overview; there is no members tab to land on.
          { label: "See who's going →", ...nav('planDetail', 'overview') });
        if (w) return w;
      }
      const what = cs.waiting.map(r => itemTitle(r));
      return say({ state: 'ready_to_book', title: "It's paid for — book it",
        body: what.length ? `${list(what.slice(0, 3))}${what.length > 3 ? ` and ${what.length - 3} more` : ''}.` : null,
        cta: toCheckout('Book it →'), chip: 'Ready to book' });
    }
  }

  function inProgress(row: (CheckoutRow & NextBooking) | null): NextAction {
    const name = row ? itemTitle(row) : null;
    return say({ state: 'booking_in_progress', title: 'Being booked now',
      body: `${name ? `${name} is` : "It's"} with the provider. Open the trip again in a minute to see how it went.`,
      cta: null, chip: 'Booking' });
  }

  // ── After the round: what is left, and whether it is booked ──
  stage = 'booked';
  const mySkips = new Set((input.skips ?? []).filter(s => s.userId === me).map(s => s.ref));
  const skipCount = new Map<string, number>();
  for (const s of input.skips ?? []) skipCount.set(s.ref, (skipCount.get(s.ref) ?? 0) + 1);

  // ── Tables: where each reservation stands, from the row's own mark ──
  // (lib/reservations/reserve-state.ts). Before the hand-offs below: a table
  // Reach is on the phone about is 'pending' with mode 'redirect', and read
  // as a hand-off it said "Finish on OpenTable" while Reach was calling.
  const table = tableAnswer();
  if (table) return table;

  function tableAnswer(): NextAction | null {
    const tables = live.filter(r => r.vertical === 'restaurant' && !(r.id && mySkips.has(r.id)));
    if (!tables.length) return null;
    const lineOf = (r: NextBooking) => lines.find(l => !!l.id && l.id === r.itinerary_item_id) ?? null;
    const nameOf = (r: CheckoutRow & NextBooking) => lineOf(r)?.venue_name?.trim() || itemTitle(r);
    const phoneOf = (r: NextBooking): string | null => {
      const p = (r.response_payload as { phone?: unknown } | null | undefined)?.phone;
      const n = typeof p === 'string' && p.trim() ? p : lineOf(r)?.venue_phone ?? null;
      return n ? `tel:${n.replace(/[^\d+]/g, '')}` : null;
    };
    const handoffLink = (r: NextBooking): Cta | null => {
      if (r.redirect_url) {
        const where = providerName(r);
        return { label: where ? `Book on ${where} →` : 'Book on their site →', kind: 'link', href: r.redirect_url };
      }
      const tel = phoneOf(r);
      return tel ? { label: 'Call them', kind: 'link', href: tel } : null;
    };
    const gotIt = (r: NextBooking): Cta | null => (r.id ? { label: BOOKED_IT, kind: 'confirm', bookingId: r.id } : null);
    const planned = (r: NextBooking) => (input.reservations ?? []).find(x => !!x.bookingId && x.bookingId === r.id) ?? null;
    const errorOf = (r: NextBooking) => String((r as { error?: unknown }).error ?? '').trim();
    const marked = tables.map(r => ({ r, m: reserveMarkOf(r) }));

    // Sent, and no answer: it may be booked. Never offered again from here.
    // A claim older than any request can run is the same: the function that
    // held it was killed before it could write an answer, and "Booking it
    // now" would be said for ever, with nothing to press.
    const doubt = marked.find(({ r, m }) => (r.status === 'booking' || midClaim(r))
      && (m?.state === 'in_doubt' || /^outcome unknown/i.test(errorOf(r)) || inDoubtRow(r, input.now ?? new Date())));
    if (doubt) {
      return attention(`We can't tell yet whether ${nameOf(doubt.r)} is booked`,
        "It was sent to be booked and no answer came back, so it isn't tried again from here. Don't book it anywhere else — write to us.",
        write('A table that may have been booked'));
    }
    const booking = marked.find(({ r }) => r.status === 'booking' || midClaim(r));
    if (booking) {
      return say({ state: 'booking_in_progress', title: `Booking ${nameOf(booking.r)} now`,
        body: `${providerName(booking.r) ?? 'The platform'} is answering. Open the trip again in a minute to see how it went.`, cta: null, chip: 'Booking' });
    }
    const calling = marked.find(({ r, m }) => r.status === 'pending' && m?.state === 'calling');
    if (calling) {
      const m = calling.m!;
      const at = m.time ? `${shortClock(m.time)}${m.partySize ? ` for ${m.partySize}` : ''}` : 'a table';
      return say({ state: 'booking_in_progress', title: `Reach is calling ${nameOf(calling.r)}`,
        body: `Asking for ${at}. Nothing is booked until they say yes — ${solo ? "you'll" : "the group will"} see their answer here.`,
        cta: null, chip: 'Calling' });
    }
    const requested = marked.find(({ r, m }) => r.status === 'pending' && m?.state === 'requested');
    if (requested) {
      return say({ state: 'booking_in_progress', title: `${providerName(requested.r) ?? 'The platform'} is checking with ${nameOf(requested.r)}`,
        body: `It isn't confirmed yet. ${solo ? "You'll" : "The group will"} see the answer here.`, cta: null, chip: 'Booking' });
    }
    // Reach asked the platform and it holds the table until a card is added
    // on its own page: not booked, and only that page finishes it.
    const owed = marked.find(({ r, m }) => r.status === 'pending' && m?.state === 'card_owed');
    if (owed) {
      const where = providerName(owed.r) ?? 'the platform';
      const tel = phoneOf(owed.r);
      return say({ state: 'needs_attention', chip: 'Needs you', title: `${nameOf(owed.r)} isn't booked yet — ${where} needs a card`,
        body: `${where} is holding the table until a card is added on its page. It isn't booked until then.`,
        cta: owed.r.redirect_url ? { label: `Add the card on ${where} →`, kind: 'link', href: owed.r.redirect_url } : (tel ? { label: 'Call them', kind: 'link', href: tel } : toCheckout('Open checkout →')),
        secondary: owed.r.redirect_url && tel ? { label: 'Call them', kind: 'link', href: tel } : null });
    }
    const offered = marked.find(({ r, m }) => r.status === 'awaiting_approval' && m?.state === 'offered' && (m.offeredTimes?.length ?? 0) > 0);
    if (offered && offered.r.id) {
      const m = offered.m!;
      const o = m.offeredTimes![0];
      const asked = m.time ? `No ${shortClock(m.time)}. ` : '';
      const tel = phoneOf(offered.r);
      const take: Cta = m.path === 'instant'
        ? { label: `Take ${shortClock(o)}?`, kind: 'reserve', bookingId: offered.r.id, path: 'instant', time: o }
        // A call never takes another time on its own; the person does.
        : tel
          ? { label: `Take ${shortClock(o)}?`, kind: 'link', href: tel }
          : handoffLink(offered.r) ?? toCheckout('Open checkout →');
      return say({ state: 'needs_attention', chip: 'Needs you', title: `${asked}${nameOf(offered.r)} offered ${shortClock(o)}`,
        body: m.path === 'instant'
          ? `Nothing is booked yet. Take ${shortClock(o)} and Reach books it.`
          : `Reach only asked, so nothing is booked. To take ${shortClock(o)}, call them.`,
        cta: take, secondary: m.path === 'instant' ? handoffLink(offered.r) ?? gotIt(offered.r) : gotIt(offered.r) });
    }
    const notBooked = marked.find(({ r, m }) => (r.status === 'failed' && m?.path !== 'handoff') || (r.status === 'awaiting_approval' && m?.state === 'not_booked'));
    if (notBooked && notBooked.r.id) {
      const r = notBooked.r;
      const p = planned(r);
      // The next option, already on screen: Reach calling where it can and
      // has not yet, else the page or their number, else checkout.
      const next: Cta = p?.path === 'call' && notBooked.m?.path !== 'call'
        ? { label: 'Ask Reach to call →', kind: 'reserve', bookingId: r.id!, path: 'call' }
        : handoffLink(r) ?? toCheckout('See what is next →');
      return say({ state: 'needs_attention', chip: 'Needs you', title: `${nameOf(r)} isn't booked`,
        body: notBooked.m?.reason || errorOf(r) || 'Nothing was booked.',
        cta: next, secondary: gotIt(r) });
    }
    // Open, and the server says Reach can reserve it: that, not a hand-off.
    const ready = tables.find(r => r.status === 'awaiting_approval' && !reserveMarkOf(r) && !!r.id && !!planned(r) && planned(r)!.path !== 'handoff');
    if (ready) {
      const p = planned(ready)!;
      return say({ state: 'ready_to_book', chip: 'Ready to book', title: p.path === 'call' ? `Ask Reach to call ${nameOf(ready)}` : `Book ${nameOf(ready)}`,
        body: p.what?.trim() || null,
        cta: { label: p.path === 'call' ? 'Ask Reach to call →' : 'Book it →', kind: 'reserve', bookingId: ready.id!, path: p.path },
        secondary: handoffLink(ready) });
    }
    return null;
  }

  const unfinished = live.filter(r => handedOff(r) && !gotElsewhere(r) && !(r.id && mySkips.has(r.id)));
  if (unfinished.length) {
    const r = unfinished[0];
    const where = providerName(r);
    const name = itemTitle(r);
    const night = tableNight(lines.find(l => !!l.id && l.id === r.itinerary_item_id), r.vertical);
    return say({
      state: 'finish_elsewhere', title: where ? `Finish on ${where}` : `Finish ${name}`,
      body: `${name} is booked on ${where ? `${where}'s` : 'the seller\'s'} own site, not through Reach.${night} Say once you've got it.`,
      cta: r.redirect_url ? { label: where ? `Finish on ${where} →` : 'Finish it →', kind: 'link', href: r.redirect_url } : toCheckout('Open checkout →'),
      secondary: r.id ? { label: BOOKED_IT, kind: 'confirm', bookingId: r.id } : null,
      chip: 'Almost there',
    });
  }

  // The whole row, so the day bookingTracker learns to read a confirmation
  // number this reads it too. Until then a line bought elsewhere, with the
  // number to show for it, is read as done: it is booked, just not by Reach,
  // and with the sign-offs gone there is no tab left to refuse it.
  const tracker = bookingTracker(lines, live.map(r => ({
    ...r, itinerary_item_id: r.itinerary_item_id ?? null,
    status: gotElsewhere(r) ? 'confirmed' : String(r.status ?? ''),
  })));
  const yours = tracker.items.filter(i => i.who === 'you' && !i.done);
  if (yours.length) {
    const line = yours[0].line;
    const name = line.venue_name?.trim() || line.title?.trim() || 'This one';
    const cta: Cta = line.venue_website
      // Their homepage, not a booking page: it says nothing of how they take tables.
      ? { label: 'Their website →', kind: 'link', href: line.venue_website }
      : line.venue_phone
        ? { label: `Call ${name}`, kind: 'link', href: `tel:${line.venue_phone.replace(/[^\d+]/g, '')}` }
        : { label: 'Open the list →', ...nav('planDetail', 'bookings') };
    return say({
      state: 'finish_elsewhere', title: `Book ${name}`,
      // Where to try, never how the place takes bookings: a homepage is not
      // a booking page and a number is not a booking policy. "It's booked on
      // their own site" sat beside the Book tab's "books by phone" for the
      // same café on the QA Charleston trip (2026-11-05), and neither was held.
      body: `Reach can't book this one. ${line.venue_website ? 'Try their own site' : line.venue_phone ? 'Ring them to ask' : 'It needs booking ahead'} — say once it's done.${tableNight(line)}`,
      cta, secondary: line.id ? { label: BOOKED_IT, kind: 'confirm', itemId: line.id } : null,
      chip: 'Almost there',
    });
  }

  // Moving, and a line Reach books still has no row: /bookable was asked
  // and skipped it (a flight when members' airports differ, say). Sending
  // anybody back to "Lock it in" loops — the budget is signed and the same
  // skip happens again — and "Nothing is booked until then" is untrue once
  // something is. Checkout lists what /bookable skipped and why.
  if (unrowed.length) return noPrice();

  const held = live.filter(r => r.status === 'quoted' && reachBuys(r));
  if (held.length) {
    const name = itemTitle(held[0]);
    return attention(held.length === 1 ? `${name} is on hold` : `${held.length} things are on hold`,
      solo ? "Held back from the booking, so it isn't booked and isn't in what you pay." : "Held back from the booking, so it isn't booked and isn't in anyone's share.",
      toCheckout('See what is held →'));
  }

  // The rows that count toward "booked" (see the top of this file).
  const counted = live.filter(r =>
    !gotElsewhere(r)
    && !(r.id && input.memberCount > 0 && (skipCount.get(r.id) ?? 0) >= input.memberCount));
  const claim = counted.length ? bookedClaim(counted) : null;
  // What the Book tab still lists as to book.
  const leftOnTab = tracker.items.filter(i => !i.done);
  base.claim = claim;
  base.allBooked = claim === 'all_booked' && leftOnTab.length === 0;

  if (claim && claim !== 'all_booked') {
    if (claim === 'booked_with_gaps' || claim === 'nothing_booked') {
      const w = bookedWording(claim);
      return attention(w.title, w.sub, toCheckout("See what's next →"));
    }
    // Still open and not failed: with a provider that has not answered, or
    // a request nobody has confirmed.
    const answering = counted.find(r => r.status === 'pending' && reachBuys(r));
    if (answering) return inProgress(answering);
    const open = counted.find(r => r.status !== 'confirmed');
    return attention(`${open ? itemTitle(open) : 'Something'} isn't booked yet`, 'Checkout says where it stands.',
      toCheckout('Open checkout →'));
  }

  // The rows say nothing is left, and the Book tab still lists a line as to
  // book (a row everybody sits out, say). Not booked, so not said to be.
  if (leftOnTab.length) {
    const t = leftOnTab[0].line as NextLine;
    const row = live.find(r => r.itinerary_item_id && r.itinerary_item_id === t.id) ?? null;
    const name = t.venue_name?.trim() || t.title?.trim() || (row ? itemTitle(row) : 'One thing');
    return attention(`${name} is still to book`,
      "It stays on the Book tab's list until it is booked or taken off the plan.",
      { label: 'Open the Book tab →', ...nav('planDetail', 'bookings') });
  }

  return say({
    state: 'booked',
    title: base.allBooked ? bookedWording('all_booked').title : "You're all set",
    body: base.allBooked ? 'Every booking is confirmed.'
      : anythingToBook ? 'Everything on it is sorted.' : 'Nothing on this one needs booking.',
    cta: { label: 'See your trip →', ...nav('planDetail', 'bookings') },
    chip: base.allBooked ? '✓ Booked' : '✅ Ready to go',
  });
}
