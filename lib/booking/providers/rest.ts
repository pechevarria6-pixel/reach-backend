// ─── Remaining four verticals in one module ──────────────────────────────
import { type BookingProvider, type BookingItemRequest, type BookingItemResult, isConfigured, commitFetch, overMax, OutcomeUnknown } from '../types.ts';
import { reservationUrl, type Platform } from '../reservations.ts';
import { headcount } from '../party.ts';

// Flights are Duffel's (lib/booking/providers/flights.duffel.ts). The Kiwi
// integration that lived here was switched off, and still what approval
// called: it sent no passengers, and invented a birthday and a
// "mr" for anybody it did not know. Deleted rather than kept dormant, so
// nothing can route to it again.

// ═══ ACTIVITIES — Viator Partner API (native) ════════════════════════════
// Apply at partnerresources.viator.com (Merchant tier books natively).
// Set VIATOR_API_KEY.
// Sandbox and production are different hosts, and a sandbox key on the
// production host is rejected as if it were invalid — which is what
// "unknown: key present; no free check to call" was hiding.
const VIATOR = process.env.VIATOR_BASE || 'https://api.sandbox.viator.com/partner';

const viatorHeaders = () => ({ 'Content-Type': 'application/json', 'exp-api-key': process.env.VIATOR_API_KEY!, 'Accept': 'application/json;version=2.0' });

/**
 * The age band a product prices its people in. Most tours take ADULT; a
 * private session prices per TRAVELER and refuses ADULT, which Viator
 * answers as every option being unavailable. Read from the product's own
 * pricing, ADULT when it cannot be read.
 */
export async function ageBandFor(productCode: string, fetchImpl: typeof fetch = fetch): Promise<string> {
  try {
    const res = await fetchImpl(`${VIATOR}/products/${encodeURIComponent(productCode)}`, { headers: viatorHeaders(), signal: AbortSignal.timeout(6000) });
    const json = res.ok ? await res.json().catch(() => null) : null;
    const bands = ((json?.pricingInfo?.ageBands ?? []) as { ageBand?: string }[]).map(b => String(b?.ageBand ?? ''));
    if (bands.includes('ADULT')) return 'ADULT';
    if (bands.includes('TRAVELER')) return 'TRAVELER';
    return bands[0] || 'ADULT';
  } catch {
    return 'ADULT';
  }
}

export const viatorActivities: BookingProvider = {
  vertical: 'activity',
  name: 'viator',

  async quote(req): Promise<BookingItemResult> {
    if (!isConfigured('VIATOR_API_KEY')) {
      return { vertical: 'activity', mode: 'native', status: 'failed', provider: 'viator', error: 'VIATOR_API_KEY not set' };
    }
    const a = req.activity!;
    const band = await ageBandFor(a.productCode);
    const res = await fetch(`${VIATOR}/availability/check`, {
      method: 'POST',
      headers: viatorHeaders(),
      body: JSON.stringify({
        productCode: a.productCode, travelDate: a.date,
        // Viator requires the currency on an availability check; without it
        // every check was refused, and the refusal was shown as the tour
        // being unavailable.
        currency: 'USD',
        // The party, not whoever is named: nobody is at quote time, and an
        // activity priced for one person is not the price for four.
        paxMix: [{ ageBand: band, numberOfTravelers: headcount(req) }],
      }),
    });
    const json = await res.json().catch(() => null);
    // A refusal is not an answer about the date. "Not available on that
    // date" is said only when Viator answered and offered nothing for it.
    // Our Viator access can search tours but not check or book them (403
    // "Endpoint access denied" until the account has full booking access).
    // That is a fact about our account, so the person is handed the tour's
    // own page to book themselves, and nothing is said about the date.
    // Any refusal of our access (401/403) hands over somewhere to book it:
    // the tour's own page where the search gave one, else Viator's own
    // search for the product — never "Viator didn't answer" with no link
    // (booking audit, 2027-01-01).
    if (res.status === 401 || res.status === 403) {
      console.error('[viator] availability check refused', { status: res.status, code: json?.code ?? null });
      const own = a.productUrl && /^https:\/\/([a-z0-9-]+\.)*viator\.com\//i.test(a.productUrl) ? a.productUrl : null;
      return {
        vertical: 'activity', mode: 'redirect', status: 'redirected', provider: 'viator',
        redirectUrl: own ?? `https://www.viator.com/searchResults/all?text=${encodeURIComponent(a.productCode)}`,
        detail: `${a.productCode} on ${a.date} — book it on Viator; Reach can't book tours itself yet.`,
      };
    }
    if (!res.ok || !Array.isArray(json?.bookableItems)) {
      console.error('[viator] availability check refused', { status: res.status, code: json?.code ?? null, message: String(json?.message ?? '').slice(0, 160) });
      return { vertical: 'activity', mode: 'native', status: 'failed', provider: 'viator', error: "Viator didn't answer for this tour just now, so we couldn't check that date." };
    }
    const opt = (json.bookableItems as { available?: boolean }[]).find(b => b?.available) as any;
    if (!opt) {
      console.error('[viator] nothing open', { product: a.productCode, date: a.date, band,
        reasons: (json.bookableItems as { unavailableReason?: string }[]).map(b => b?.unavailableReason ?? null).slice(0, 5) });
      return { vertical: 'activity', mode: 'native', status: 'failed', provider: 'viator', error: 'Not available on that date' };
    }
    const total = opt?.totalPrice?.price?.recommendedRetailPrice;
    return {
      vertical: 'activity', mode: 'native', status: 'quoted', provider: 'viator',
      providerRef: opt.optionCode || a.productCode,
      priceCents: total ? Math.round(total * 100) : undefined, currency: 'USD',
      detail: `${a.productCode} on ${a.date} · ${headcount(req)} ${headcount(req) === 1 ? 'traveller' : 'travellers'}`, raw: { ...opt, ageBand: band },
    };
  },

  async book(req): Promise<BookingItemResult> {
    const q = await this.quote(req);
    if (q.status !== 'quoted') return q;
    // Priced again just now; never paid above what the group paid in.
    if (overMax(q.priceCents, req.maxPriceCents)) {
      return {
        vertical: 'activity', mode: 'native', status: 'failed', provider: 'viator',
        error: `The price went up to $${((q.priceCents ?? 0) / 100).toFixed(2)} while this was being booked, which is more than the group paid in for it. Nothing was booked — check the new price and book it again.`,
      };
    }
    const a = req.activity!;
    const lead = req.travelers[0];
    // The call that books. Unanswered, or a 5xx, may still have booked it.
    const res = await commitFetch(`${VIATOR}/bookings/book`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'exp-api-key': process.env.VIATOR_API_KEY!, 'Accept': 'application/json;version=2.0' },
      body: JSON.stringify({
        productCode: a.productCode, optionCode: q.providerRef, travelDate: a.date,
        paxMix: [{ ageBand: String((q.raw as { ageBand?: string } | undefined)?.ageBand || 'ADULT'), numberOfTravelers: headcount(req) }],
        communication: { email: lead.email, phone: lead.phone || '' },
        bookerInfo: { firstName: lead.firstName, lastName: lead.lastName },
        // Our booking's id where there is one, so Viator's record points back at
        // the row that asked for it.
        partnerBookingRef: req.reference ? `reach_${req.reference}` : `reach_${req.planId}_${Date.now()}`,
      }),
    });
    const json = await res.json().catch(() => null);
    if (res.ok && json === null) throw new OutcomeUnknown('Viator accepted the booking and its answer could not be read.');
    const ref = json?.bookingRef || json?.bookingReference;
    // Accepted and no reference: the tour may be booked. Not a failure to
    // refund and retry — the same "outcome unknown" as an unreadable answer.
    if (res.ok && !ref) throw new OutcomeUnknown('Viator accepted the booking and sent no booking reference.');
    return {
      vertical: 'activity', mode: 'native',
      status: ref ? 'confirmed' : 'failed', provider: 'viator',
      providerRef: ref, priceCents: q.priceCents, currency: 'USD',
      detail: q.detail, raw: json, error: ref ? undefined : (json?.message || 'Booking failed'),
    };
  },
};

// ═══ EVENTS — Ticketmaster Discovery (redirect) ══════════════════════════
// Discovery API is open (developer.ticketmaster.com). PURCHASE is
// invite-only, so fulfillment is a prefilled redirect + affiliate tag.
// Set TICKETMASTER_API_KEY (free).
export const ticketmasterEvents: BookingProvider = {
  vertical: 'event',
  name: 'ticketmaster',

  async quote(req): Promise<BookingItemResult> {
    if (!isConfigured('TICKETMASTER_API_KEY')) {
      return { vertical: 'event', mode: 'redirect', status: 'failed', provider: 'ticketmaster', error: 'TICKETMASTER_API_KEY not set' };
    }
    const e = req.event!;
    const res = await fetch(`https://app.ticketmaster.com/discovery/v2/events/${encodeURIComponent(String(e.eventId))}.json?apikey=${process.env.TICKETMASTER_API_KEY}`);
    const json = await res.json();
    if (!json?.url) return { vertical: 'event', mode: 'redirect', status: 'failed', provider: 'ticketmaster', error: 'Event not found' };
    const min = json?.priceRanges?.[0]?.min;
    return {
      vertical: 'event', mode: 'redirect', status: 'quoted', provider: 'ticketmaster',
      redirectUrl: json.url,
      priceCents: min ? Math.round(min * 100 * e.quantity) : undefined, currency: 'USD',
      detail: `${json.name} · ${json?.dates?.start?.localDate || ''} · ${e.quantity} tickets`,
      raw: { id: json.id, venue: json?._embedded?.venues?.[0]?.name },
    };
  },

  async book(req): Promise<BookingItemResult> {
    const q = await this.quote(req);
    if (q.status !== 'quoted') return q;
    return { ...q, status: 'redirected', detail: `${q.detail} — complete purchase on Ticketmaster` };
  },
};

// ═══ RESTAURANTS — Concierge queue ═══════════════════════════════════════
// No open reservation API exists (OpenTable/Resy are closed partnerships).
// Fulfillment: the request is stored as a concierge ticket (status
// 'pending'); ops confirms it and PATCHes status → 'confirmed' with the
// reservation name/number. When a real API lands, swap book() internals —
// the interface and the frontend don't change.
/**
 * The name of the place, and the city only when we know it. A trip with no
 * destination stored left "Desert Bistro, " with a comma and nothing after
 * it on somebody's checkout screen.
 */
function tableLabel(r: { name: string; city?: string }): string {
  const name = (r.name || '').trim() || 'Reservation';
  const city = (r.city || '').trim();
  return city ? `${name}, ${city}` : name;
}

export const tableReservations: BookingProvider = {
  vertical: 'restaurant',
  name: 'redirect',

  // Reach does not take the table. The member does, on their own account and
  // their own card, because that is where their card's dining benefits live:
  // Amex opens doors on Resy, Chase on OpenTable. A reservation made by us on
  // our card throws all of that away, and a queue of requests waiting on a
  // person here is slower than the two taps it takes them.
  //
  // This replaces the concierge queue. Nothing waits on Reach staff.
  //
  // `detail` is the line a person reads, so it is the name of the place and
  // nothing else. It used to be the whole request concatenated, which on a
  // real trip produced a dinner captioned with a tip about a sunrise hike.
  async quote(req): Promise<BookingItemResult> {
    const r = req.restaurant!;
    const platform = (r.platform ?? 'none') as Platform;
    const url = reservationUrl(platform, {
      name: r.name, city: r.city, date: r.date, time: r.time,
      partySize: headcount({ party: req.party ?? r.partySize, travelers: req.travelers }), knownUrl: r.externalUrl,
    });

    return {
      vertical: 'restaurant',
      // A table is held, not sold: nothing is charged today, so this must not
      // land in the group's funding target. Tock deposits are the exception
      // and are settled in the ledger, not collected up front.
      mode: 'redirect',
      status: 'quoted',
      provider: url ? platform : 'none',
      detail: tableLabel(r),
      redirectUrl: url ?? undefined,
      priceCents: 0,
      raw: { platform, date: r.date, time: r.time, partySize: headcount({ party: req.party ?? r.partySize, travelers: req.travelers }), phone: r.phone ?? null },
    };
  },

  // Nothing is "booked" by us. The row is created so the trip knows the table
  // is wanted, and it sits waiting for the member to say they got it.
  async book(req): Promise<BookingItemResult> {
    const quoted = await this.quote(req);
    return {
      ...quoted,
      // Handed over, not confirmed. Only the person who booked it can say
      // whether there was a table, and there is a button for exactly that.
      status: quoted.redirectUrl ? 'redirected' : 'pending',
      // No reference: nobody issued one. `RES-<timestamp>` used to go here,
      // a number no restaurant ever gave, shown as if it were a confirmation.
    };
  },
};

/** Kept so old rows written by the retired queue still resolve. */
export const conciergeRestaurants = tableReservations;
