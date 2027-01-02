// ─── Rental cars from every source, in one list ──────────────────────────
// REACH-KAYAK-AND-EXPEDIA-BUILD.md, Parts B and C. Each source (KAYAK's
// affiliate search, Duffel Cars) is mapped into CarOption, merged, and
// ranked for the group — never by what Reach earns.

export type CarSource = 'kayak' | 'duffel';

export type CarOption = {
  source: CarSource;
  /** Who takes the booking: the travel site or the rental company's own. */
  seller: string;
  /** The rental company that hands over the keys. */
  agency: string;
  /** As the source says it (e.g. opaque, peer-to-peer, delivery); '' when unsaid. */
  agencyType: string;
  carClass: string;
  carName?: string;
  seats?: number;
  bags?: number;
  totalPriceCents: number;
  currency: string;
  freeCancellation: boolean;
  /** When the money is taken, as the source says it ('' when unsaid). */
  payAt: string;
  /** true: Reach books it itself (Duffel). false: a hand-off to bookingUrl. */
  bookable: boolean;
  bookingUrl?: string;
  rateId?: string;
  /** Where the keys are collected, for spotting the same car twice. */
  pickupPlace?: string;
};

/**
 * Enough seats first, then the lowest total, then free cancellation. A car
 * that does not say how many it seats sorts after the ones that do fit —
 * not left out, because "unsaid" is not "too small".
 */
export function rankCarOptions(options: CarOption[], groupSize: number): CarOption[] {
  const need = Number.isFinite(groupSize) && groupSize > 0 ? Math.round(groupSize) : 1;
  const fit = (o: CarOption) => (typeof o.seats === 'number' ? (o.seats >= need ? 0 : 2) : 1);
  return [...options].sort((a, b) =>
    fit(a) - fit(b)
    || a.totalPriceCents - b.totalPriceCents
    || Number(b.freeCancellation) - Number(a.freeCancellation));
}

const norm = (s: unknown) => String(s ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Every source's list as one. The same agency, car class and pickup place
 * offered by two sources is one car: the source with the cheapest offer for
 * it keeps all its rates, and the other sources' offers of it are dropped (on
 * a tie, the source whose cheapest offer Reach can book wins). Within one
 * source nothing is merged — one company's postpaid and prepaid rates for
 * the same car are different offers, and merging them would keep the
 * cheaper even when only the other can be booked. A source that failed
 * contributes nothing.
 */
export function mergeCarOptions(lists: CarOption[][]): CarOption[] {
  const all = lists.flat().filter(o => o && Number.isFinite(o.totalPriceCents) && o.totalPriceCents > 0);
  const keyOf = (o: CarOption) => `${norm(o.agency)}|${norm(o.carClass)}|${norm(o.pickupPlace)}`;
  // Each source's cheapest offer for each car.
  const best = new Map<string, Map<string, CarOption>>();
  for (const o of all) {
    const bySource = best.get(keyOf(o)) ?? new Map<string, CarOption>();
    const had = bySource.get(o.source);
    if (!had || o.totalPriceCents < had.totalPriceCents || (o.totalPriceCents === had.totalPriceCents && o.bookable && !had.bookable)) bySource.set(o.source, o);
    best.set(keyOf(o), bySource);
  }
  // The source that wins each car.
  const winner = new Map<string, string>();
  for (const [key, bySource] of best) {
    const top = [...bySource.values()].sort((a, b) => a.totalPriceCents - b.totalPriceCents || Number(b.bookable) - Number(a.bookable))[0];
    winner.set(key, top.source);
  }
  return all.filter(o => winner.get(keyOf(o)) === o.source);
}
