// ─── Cheaper on another day ─────────────────────────────────────────────
// REACH-TESTER-FEEDBACK-2026-12-02, item 12. The same trip, the same length,
// starting a day or two earlier or later: what the flights would cost then.
// Flights only — the hotel is priced again for whatever dates the trip moves
// to, and this says so rather than guessing at it.
//
// Searched when somebody asks, never on its own: every day asked about is a
// search at the airline's end for every departure airport on the trip.
import { nearbyDates } from './failures.ts';

export const FLEX_SHIFTS = 4;
/** Less than this a person is not worth moving a trip for. */
export const WORTH_CENTS = 1000;

export interface FlexDay { start: string; end: string; totalCents: number; perPersonSavingCents: number }

/**
 * Which days to show: every flight on the trip priced for that day, and
 * cheaper per person than the same search on the trip's own dates, by at
 * least WORTH_CENTS. Cheapest first. A day where any one flight found
 * nothing is left out: a cheaper total that is missing a flight is not
 * cheaper.
 */
export function cheaperDays(p: {
  here: Array<number | null>;
  days: Array<{ start: string; end: string; prices: Array<number | null> }>;
  seats: number;
}): FlexDay[] {
  if (p.seats < 1 || p.here.some(c => c === null)) return [];
  const base = (p.here as number[]).reduce((a, b) => a + b, 0);
  return p.days
    .filter(d => d.prices.length === p.here.length && d.prices.every(c => typeof c === 'number'))
    .map(d => {
      const totalCents = (d.prices as number[]).reduce((a, b) => a + b, 0);
      return { start: d.start, end: d.end, totalCents, perPersonSavingCents: Math.floor((base - totalCents) / p.seats) };
    })
    .filter(d => d.perPersonSavingCents >= WORTH_CENTS)
    .sort((a, b) => b.perPersonSavingCents - a.perPersonSavingCents);
}

/** The days to ask about: nearest first, none before tomorrow. */
export function flexDaysFor(start: string | null | undefined, end: string | null | undefined, tomorrow: string) {
  return nearbyDates(start, end, tomorrow, FLEX_SHIFTS);
}

/** The same flight request on other dates, moved together so the trip keeps its length. */
export function onDates<F extends { departDate: string; returnDate?: string }>(f: F, from: string, to: { start: string; end: string }): F {
  const move = (d: string) => {
    const by = Math.round((Date.parse(`${to.start}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
    return new Date(Date.parse(`${d}T12:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
  };
  return { ...f, departDate: move(f.departDate), ...(f.returnDate ? { returnDate: move(f.returnDate) } : {}), offerKey: undefined, fareTerms: undefined };
}
