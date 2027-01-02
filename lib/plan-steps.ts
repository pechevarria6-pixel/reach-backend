// ─── Three checks, in order, before a trip is ready to go ────────────────
// The owner's ask: a trip is finished by walking three pages in order and
// signing each one off — the overview is right, the budget is right, and
// every booking and reservation is done — and only then is it ready to go.
// Before this a plan had no idea whether anybody had looked at it, and
// "done" was whatever you inferred from a progress bar.
//
// One set of rules, used by the screen to lock the tabs and by the server
// to refuse a sign-off out of order, so the two cannot disagree.

export const STEPS = ['overview', 'budget', 'bookings'] as const;
export type Step = typeof STEPS[number];

/** When each step was signed off, and by whom. Absent means not yet. */
export type Review = Partial<Record<Step, { at: string; by: string } | null>>;

export type StepState = 'done' | 'open' | 'locked';

/** Done, open to sign, or waiting on the one before it. */
export function stepStates(review: Review | null | undefined): Record<Step, StepState> {
  const out = {} as Record<Step, StepState>;
  let previousDone = true;
  for (const s of STEPS) {
    const done = !!review?.[s];
    out[s] = done && previousDone ? 'done' : previousDone ? 'open' : 'locked';
    previousDone = previousDone && done;
  }
  return out;
}

/** Why a step cannot be signed yet, or null when it can. */
export function cannotSign(step: Step, review: Review | null | undefined, outstanding = 0): string | null {
  const i = STEPS.indexOf(step);
  if (i < 0) return 'not a step';
  const before = STEPS.slice(0, i).find(s => !review?.[s]);
  if (before) return `Check the ${before === 'overview' ? 'overview' : before} first.`;
  if (step === 'bookings' && outstanding > 0) {
    return `${outstanding} ${outstanding === 1 ? 'thing is' : 'things are'} still to book.`;
  }
  return null;
}

/** Only the lines a booking has to happen for. */
export interface TrackLine {
  id?: string | null;
  type?: string | null;
  booking_mode?: string | null;
  venue_website?: string | null;
  filled?: boolean;
}
export interface TrackBooking { id?: string | null; itinerary_item_id?: string | null; status: string; mode?: string | null; fulfilled_by?: string | null }

/**
 * `via` is what says it is done, so taking it back can undo the same thing:
 * 'line' is `filled` on the itinerary row, 'booking' is a confirmed booking
 * row (with its id). A "you" line can be both; undoing it has to clear both,
 * or the tick comes straight back from the one left behind.
 */
export interface Tracked<T> {
  line: T; who: 'reach' | 'you'; done: boolean;
  /** Reach itself booked it with the provider — not somebody marking a
   *  redirect "I booked it". Only this may read "Booked by Reach". */
  byReach?: boolean;
  /** Worth booking, never required: a table at a restaurant. Shown with its
   *  way to reserve, and not counted in done/total, so a plan is booked
   *  without every dinner reserved (owner, 2027-01-02: "not every dinner or
   *  lunch needs to be booked — it's optional, and approved by the user"). */
  optional?: boolean;
  via: Array<'line' | 'booking'>;
  bookingIds: string[];
}

/**
 * Everything that has to be booked for this trip, and whether it has been.
 *
 * Reach's lines are done when their booking is confirmed — the itinerary
 * line itself is never written back, so the booking is the only place that
 * knows. Everything else somebody arranges (a table to book ahead, a ticket
 * from the seller) is done when they have said so — on the line ("I've
 * sorted it", `filled`), or on its booking row, which is where "I've got it"
 * on a table or ticket bought on the seller's site writes (POST
 * /api/bookings/[id]/confirmation). Reading only `filled` left a dinner
 * somebody had confirmed, number and all, as "Book it" on the rail for
 * ever. Walk-ins and lines with no booking mode need nothing and are not
 * counted: a checklist that can never reach the end is not a checklist.
 */
export function bookingTracker<T extends TrackLine>(lines: T[], bookings: TrackBooking[] = []): {
  items: Tracked<T>[]; done: number; total: number;
} {
  const confirmedRows = (bookings ?? []).filter(b => b.status === 'confirmed' && b.itinerary_item_id);
  const rowsFor = (line: T) => (line.id ? confirmedRows.filter(b => b.itinerary_item_id === line.id) : []);
  const items: Tracked<T>[] = [];
  for (const line of lines ?? []) {
    const rows = rowsFor(line);
    const bookingIds = rows.map(b => b.id).filter((id): id is string => !!id);
    if (line.booking_mode === 'reach') {
      const done = rows.length > 0;
      // "Booked by Reach" only for a booking Reach made natively; a redirect
      // somebody confirmed themselves was them (booking audit, 2027-01-01).
      const byReach = rows.some(b => b.mode === 'native' && !b.fulfilled_by);
      items.push({ line, who: 'reach', done, byReach, via: done ? ['booking'] : [], bookingIds });
    } else if (line.booking_mode === 'ahead' || (line.type === 'event' && line.venue_website)) {
      const via: Array<'line' | 'booking'> = [];
      if (line.filled) via.push('line');
      if (rows.length) via.push('booking');
      const optional = line.type === 'restaurant' && line.booking_mode === 'ahead';
      items.push({ line, who: 'you', done: via.length > 0, via, bookingIds, ...(optional ? { optional: true } : {}) });
    }
  }
  const required = items.filter(i => !i.optional);
  return { items, done: required.filter(i => i.done).length, total: required.length };
}
