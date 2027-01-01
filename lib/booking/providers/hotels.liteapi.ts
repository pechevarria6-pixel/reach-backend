// ─── Hotels via LiteAPI (https://docs.liteapi.travel) ────────────────────
// NATIVE booking. Sandbox: get a free key at liteapi.travel, set
// LITEAPI_KEY in Vercel (sandbox keys start "sand_"). Flow:
//   1. /hotels/rates  → rates for a hotel/city (quote)
//   2. /rates/prebook → lock a rate, returns prebookId
//   3. /rates/book    → commit, returns confirmation
import { type BookingProvider, type BookingItemRequest, type BookingItemResult, isConfigured, commitFetch, overMax, OutcomeUnknown } from '../types.ts';
import { headcount, occupancies } from '../party.ts';

/**
 * Who is in which room: the party spread across the rooms, three people in
 * two rooms being two and one. A quote from before `party` existed, with
 * nobody named, is priced at two to a room as it always was.
 */
function occupancyOf(req: BookingItemRequest) {
  const rooms = Math.max(1, req.hotel?.rooms || 1);
  return occupancies(headcount(req, rooms * 2), rooms);
}

type Money = { amount?: number | string; currency?: string };
type LiteRate = Record<string, unknown> & {
  name?: string; offerId?: string; rateId?: string; boardName?: string; occupancyNumber?: number | string;
  retailRate?: { total?: Money[] };
};
type LiteRoomType = { offerId?: string; offerRetailRate?: Money; rates?: LiteRate[] };

/**
 * What the whole offer costs — every room in it.
 *
 * The quote read `rates[0].retailRate.total`, and in LiteAPI v3 `rates` holds
 * one rate per occupancy: rates[0] is the first room only. The offerId that
 * prebook is given books every room, so a group of three in two rooms paid
 * for one room and Reach bought two. The offer's own total is
 * `offerRetailRate`; without it, one rate per occupancy is added up. A room
 * with no price we can read makes the whole offer unpriced — a total missing
 * a room is the same bug again.
 */
export function offerTotal(roomType: LiteRoomType | null | undefined, rooms: number): { cents: number; currency: string } | null {
  if (!roomType) return null;
  const cents = (m: Money | undefined) => {
    const n = Number(m?.amount);
    return Number.isFinite(n) && n > 0 ? Math.round(n * 100) : null;
  };
  // Asked for in dollars; a rate that came back in anything else is no price.
  const foreign = (m: Money | undefined) => !!m?.currency && m.currency.toUpperCase() !== 'USD';
  if (foreign(roomType.offerRetailRate)) return null;
  const offer = cents(roomType.offerRetailRate);
  if (offer !== null) return { cents: offer, currency: roomType.offerRetailRate?.currency || 'USD' };

  const rates = roomType.rates ?? [];
  const perRoom = new Map<number, LiteRate>();
  for (const r of rates) {
    const n = Number(r.occupancyNumber);
    if (Number.isFinite(n) && n >= 1 && !perRoom.has(n)) perRoom.set(n, r);
  }
  const want = Math.max(1, Math.floor(rooms || 1));
  // Rates that do not say which room they are for can only be trusted for a
  // single room.
  const picked = perRoom.size ? [...perRoom.values()] : want === 1 ? rates.slice(0, 1) : [];
  if (picked.length < want) return null;
  let total = 0;
  for (const r of picked) {
    const c = cents(r.retailRate?.total?.[0]);
    if (c === null || foreign(r.retailRate?.total?.[0])) return null;
    total += c;
  }
  return total > 0 ? { cents: total, currency: picked[0].retailRate?.total?.[0]?.currency || 'USD' } : null;
}

/**
 * What the hotel charges on top of our price, paid at the property: the
 * taxes and fees LiteAPI marks included:false. The Vendue in Charleston
 * quoted $914.38 and $176.17 more was owed at the desk (tax, a destination
 * charge, a service charge) — and the person was never told.
 */
export function paidAtHotel(roomType: LiteRoomType | null | undefined, rooms: number): { cents: number; items: { what: string; cents: number }[] } {
  const rates = (roomType?.rates ?? []) as Array<{ occupancyNumber?: unknown; retailRate?: { taxesAndFees?: { amount?: unknown; included?: unknown; description?: unknown }[] | null } }>;
  const perRoom = new Map<number, typeof rates[number]>();
  for (const r of rates) {
    const n = Number(r.occupancyNumber);
    if (Number.isFinite(n) && n >= 1 && !perRoom.has(n)) perRoom.set(n, r);
  }
  const want = Math.max(1, Math.floor(rooms || 1));
  const picked = perRoom.size ? [...perRoom.values()].slice(0, want) : rates.slice(0, 1);
  const items: { what: string; cents: number }[] = [];
  for (const r of picked) {
    for (const f of r.retailRate?.taxesAndFees ?? []) {
      const c = Math.round(Number(f?.amount) * 100);
      if (f?.included === false && Number.isFinite(c) && c > 0) items.push({ what: String(f.description || 'Fee').trim(), cents: c });
    }
  }
  return { cents: items.reduce((s, i) => s + i.cents, 0), items };
}

const BASE = process.env.LITEAPI_BASE || 'https://api.liteapi.travel/v3.0';
const KEY = () => process.env.LITEAPI_KEY || '';

async function liteFetch(path: string, init?: RequestInit) {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': KEY(),
      ...(init?.headers || {}),
    },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.description || json?.message || `LiteAPI ${res.status}`);
  return json;
}

/** liteFetch for the one call that books: an unanswered order is not a refused one. */
async function liteCommit(path: string, init: RequestInit) {
  const res = await commitFetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'X-API-Key': KEY(), ...(init.headers || {}) },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok) throw new Error(json?.error?.description || json?.message || `LiteAPI ${res.status}`);
  // Accepted, and nothing we can read: the room may well be booked.
  if (json === null) throw new OutcomeUnknown('LiteAPI accepted the booking and its answer could not be read.');
  return json;
}

/** A hotel's name and the things somebody choosing it looks at. Null if LiteAPI will not say. */
export interface HotelSummary { id: string; name: string; stars?: number; address?: string; photo?: string }
async function hotelDetails(hotelId: string): Promise<HotelSummary | null> {
  try {
    const info = (await liteFetch(`/data/hotel?hotelId=${encodeURIComponent(hotelId)}&timeout=4`))?.data;
    if (!info?.name) return null;
    return {
      id: hotelId,
      name: String(info.name),
      stars: Number.isFinite(Number(info.starRating)) && Number(info.starRating) > 0 ? Number(info.starRating) : undefined,
      address: [info.address, info.city].filter(Boolean).join(', ') || undefined,
      photo: info.main_photo || info.thumbnail || undefined,
    };
  } catch (e) {
    console.error('[liteapi] hotel details unavailable', { hotelId, error: e instanceof Error ? e.message : String(e) });
    return null;
  }
}

const titleCase = (t: unknown) => typeof t === 'string'
  ? t.toLowerCase().replace(/\b\w/g, c => c.toUpperCase()) : null;

/**
 * Other hotels for the same dates, cheapest first, each by name — for
 * somebody who wants a different place to stay than the one Reach picked.
 * Only hotels LiteAPI will actually sell a room in for these dates; a name
 * we cannot find is left out rather than shown as a code.
 */
/**
 * Where to look: the trip's own point when held, within a short drive of it,
 * else the city by name. A name alone is ambiguous — "Charleston", "US" gave
 * a hotel in Charleston, West Virginia for a South Carolina trip.
 */
export const HOTEL_RADIUS_METERS = 15000;
export function whereToSearch(h: { city?: string; countryCode?: string; lat?: number; lng?: number }): Record<string, unknown> {
  if (typeof h.lat === 'number' && typeof h.lng === 'number' && Number.isFinite(h.lat) && Number.isFinite(h.lng)) {
    return { latitude: h.lat, longitude: h.lng, radius: HOTEL_RADIUS_METERS };
  }
  return h.city && h.countryCode ? { cityName: h.city, countryCode: h.countryCode } : {};
}

export async function hotelOptions(req: BookingItemRequest, limit = 6) {
  if (!isConfigured('LITEAPI_KEY')) return { error: 'Hotels are switched off.', options: [] };
  const h = req.hotel;
  if (!h?.city || !h.countryCode) return { error: 'This trip has no destination saved.', options: [] };
  let data;
  try {
    data = await liteFetch('/hotels/rates', { method: 'POST', body: JSON.stringify({
      checkin: h.checkin, checkout: h.checkout, currency: 'USD', guestNationality: 'US',
      occupancies: occupancyOf(req),
      ...whereToSearch(h),
    }) });
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not search hotels.', options: [] };
  }
  const rooms = occupancyOf(req).length;
  const priced = ((data?.data ?? []) as { hotelId?: string; roomTypes?: LiteRoomType[] }[])
    .map(x => {
      const rt = x.roomTypes?.[0]; const r = rt?.rates?.[0];
      // Every room, as the quote prices it — an option cheaper by a room is
      // not cheaper.
      const total = offerTotal(rt, rooms);
      return x.hotelId && total ? {
        hotelId: x.hotelId, priceCents: total.cents,
        room: titleCase(r?.name), board: r?.boardName || null,
      } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => a.priceCents - b.priceCents)
    .slice(0, limit * 2);
  const named = await Promise.all(priced.map(async p => {
    const d = await hotelDetails(p.hotelId);
    return d ? { ...p, ...d, key: p.hotelId } : null;
  }));
  const options = named.filter((x): x is NonNullable<typeof x> => !!x).slice(0, limit);
  return { error: options.length ? null : 'No other hotels have rooms for those dates.', options };
}

export const liteApiHotels: BookingProvider = {
  vertical: 'hotel',
  name: 'liteapi',

  async quote(req: BookingItemRequest): Promise<BookingItemResult> {
    if (!isConfigured('LITEAPI_KEY')) {
      return { vertical: 'hotel', mode: 'native', status: 'failed', provider: 'liteapi', error: 'LITEAPI_KEY not set' };
    }
    const h = req.hotel!;
    const body: Record<string, unknown> = {
      checkin: h.checkin,
      checkout: h.checkout,
      currency: 'USD',
      guestNationality: 'US',
      // Occupancy, not identity: the party this is for, spread across the
      // rooms. It was `travelers.length`, which is nobody at quote time, so
      // every room was priced at two whatever the group was.
      occupancies: occupancyOf(req),
    };
    // LiteAPI: "you must search by either country code, latitude and
    // longitude, placeId, lastUpdatedAt, IATA code, or hotelIds". A city name
    // on its own is refused, which is what the first end-to-end run hit.
    if (h.hotelId) body.hotelIds = [h.hotelId];
    else Object.assign(body, whereToSearch(h));

    const data = await liteFetch('/hotels/rates', { method: 'POST', body: JSON.stringify(body) });
    // The hotel that was priced, and no other. A pinned hotel with no rates is
    // unavailable; it is never quietly swapped for whichever hotel came first.
    const hotels = (data?.data ?? []) as { hotelId?: string; roomTypes?: LiteRoomType[] }[];
    const match = h.hotelId ? hotels.find(x => x.hotelId === h.hotelId) : hotels[0];
    if (h.hotelId && !match) {
      return { vertical: 'hotel', mode: 'native', status: 'failed', provider: 'liteapi', error: 'That hotel has no rooms left for these dates.' };
    }
    // The offer and the rate live at different levels, and prebook wants the
    // offer. Asked LiteAPI directly rather than guessing a third time: the
    // roomType carries offerId, and the rate underneath carries rateId,
    // pricing and the cancellation policy. Sending the rate's id was refused
    // as "invalid offerId" — it is a real identifier for a different thing.
    const roomType = match?.roomTypes?.[0];
    const first = roomType?.rates?.[0];
    if (!first) {
      return { vertical: 'hotel', mode: 'native', status: 'failed', provider: 'liteapi', error: 'No rates available' };
    }
    const total = offerTotal(roomType, (body.occupancies as unknown[]).length);
    if (!total) {
      // A price that leaves out a room is not a price for this stay.
      return { vertical: 'hotel', mode: 'native', status: 'failed', provider: 'liteapi', error: 'The hotel did not give a price for every room.' };
    }

    // Which hotel this is, by name. The quote used to describe itself as
    // "lp81ecd · 2026-11-02 → 2026-11-09" — LiteAPI's id — so the trip's
    // place to stay was a code nobody could recognise or look up. The rates
    // answer carries only the id; /data/hotel carries the rest. A failed
    // lookup costs the name, never the quote.
    const hotelId: string | undefined = match?.hotelId;
    const hotel = hotelId ? await hotelDetails(hotelId) : null;
    const room = titleCase(first?.name);
    const atHotel = paidAtHotel(roomType, (body.occupancies as unknown[]).length);
    const atHotelWords = atHotel.cents > 0 ? `plus $${(atHotel.cents / 100).toFixed(2)} in taxes and fees paid at the hotel` : null;
    return {
      vertical: 'hotel',
      mode: 'native',
      status: 'quoted',
      provider: 'liteapi',
      // What prebook is given. The rate's own id is kept in `raw` for the
      // record, but it is not what books a room.
      providerRef: roomType?.offerId || first.offerId || first.rateId,
      priceCents: total.cents,
      currency: total.currency,
      detail: hotel
        ? [hotel.name, hotel.stars ? `${hotel.stars}★` : null, room, `${h.checkin} → ${h.checkout}`, atHotelWords].filter(Boolean).join(' · ')
        : [`A hotel in ${h.city}`, `${h.checkin} → ${h.checkout}`, atHotelWords].filter(Boolean).join(' · '),
      // hotelId travels with the quote so approval books this hotel, not
      // whichever one a fresh city-wide search happens to return first.
      raw: { ...first, ...(hotelId ? { hotelId } : {}), ...(hotel ? { hotel } : {}), payAtHotelCents: atHotel.cents, payAtHotel: atHotel.items },
    };
  },

  async book(req: BookingItemRequest): Promise<BookingItemResult> {
    if (!isConfigured('LITEAPI_KEY')) {
      return { vertical: 'hotel', mode: 'native', status: 'failed', provider: 'liteapi', error: 'LITEAPI_KEY not set' };
    }
    const h = req.hotel!;
    // Need an offer — quote first if the caller didn't supply one.
    let offerId = h.rateId;
    if (!offerId) {
      const q = await this.quote(req);
      if (q.status !== 'quoted' || !q.providerRef) return q;
      offerId = q.providerRef;
    }

    // Somebody has to be staying in the room. With no travellers named this
    // used to read .firstName off undefined and throw; the honest answer is
    // that a hotel cannot be booked for nobody.
    // The room goes under the first traveller with a full name — not
    // necessarily whoever is listed first (approval only asks that somebody
    // can be named; 2027-01-01 live test).
    const named = (req.travelers ?? []).filter(t => t?.firstName?.trim() && t?.lastName?.trim());
    const lead = named[0];
    if (!lead) {
      return {
        vertical: 'hotel', mode: 'native', status: 'failed', provider: 'liteapi',
        error: 'We need the name of whoever the room is under before this can be booked.',
      };
    }

    // Step 1: prebook locks price and availability. The field is offerId in
    // v3 — sending rateId returned "Field validation for 'OfferID' failed on
    // the 'required' tag", which is what stopped the first end-to-end run at
    // the last step. Both names are sent so either version is satisfied.
    const pre = await liteFetch('/rates/prebook', {
      method: 'POST',
      body: JSON.stringify({ usePaymentSdk: false, offerId, rateId: offerId }),
    });
    const prebookId = pre?.data?.prebookId;
    if (!prebookId) {
      return { vertical: 'hotel', mode: 'native', status: 'failed', provider: 'liteapi', error: 'Prebook failed', raw: pre };
    }
    // Prebook is where LiteAPI settles the price it will charge. Above what
    // the group paid in, nothing is booked: the difference would be Reach's.
    const held = Number(pre?.data?.price);
    const heldCents = Number.isFinite(held) && held > 0 ? Math.round(held * 100) : null;
    if (overMax(heldCents, req.maxPriceCents)) {
      return {
        vertical: 'hotel', mode: 'native', status: 'failed', provider: 'liteapi',
        error: `The hotel's price went up to $${((heldCents ?? 0) / 100).toFixed(2)} while this was being booked, which is more than the group paid in for it. Nothing was booked — check the new price and book it again.`,
      };
    }

    // Step 2: commit — the call that buys the room. A timeout or a 5xx from
    // here may still have made the booking, and is thrown as such.
    const booked = await liteCommit('/rates/book', {
      method: 'POST',
      body: JSON.stringify({
        prebookId,
        holder: { firstName: lead.firstName, lastName: lead.lastName, email: lead.email },
        payment: { method: 'ACC_CREDIT_CARD' }, // sandbox: account credit; production: wallet/deposit
        // Our booking's own id, so an order LiteAPI holds can always be
        // traced to the row that asked for it — including one whose answer
        // never reached us.
        ...(req.reference ? { clientReference: req.reference } : {}),
        // One named guest per room. occupancyNumber is the room, not the
        // person: numbering every traveller named a fourth room in a
        // booking of two.
        guests: occupancyOf(req).map((_, room) => {
          const t = named[room] ?? lead;
          return { occupancyNumber: room + 1, firstName: t.firstName, lastName: t.lastName, email: t.email };
        }),
      }),
    });
    const conf = booked?.data;
    // A 2xx with no booking id is not a refusal — the room may exist. Marked
    // failed, it left what the plan keeps, the refund route paid it back, and
    // "Price it again" could buy a second room. It is "outcome unknown", as a
    // flight in the same state already is: held mid-booking and shown as in doubt.
    if (!conf?.bookingId) {
      throw new OutcomeUnknown('The hotel accepted the booking and sent no booking reference.');
    }
    return {
      vertical: 'hotel',
      mode: 'native',
      status: 'confirmed',
      provider: 'liteapi',
      providerRef: conf.bookingId || conf.confirmationNumber,
      priceCents: conf.price ? Math.round(Number(conf.price) * 100) : undefined,
      currency: conf.currency || 'USD',
      detail: conf.hotel?.name ? `${conf.hotel.name} confirmed` : 'Hotel booking confirmed',
      raw: conf,
    };
  },
};

// ─── Cancelling a room ───────────────────────────────────────────────────
// Reach could book a room and not unbook it (booking audit, 2027-01-01).
// Two steps, like a flight (cancelDuffelOrder): first what the hotel's own
// policy gives back — read from the booking, never assumed — then, only when
// asked for by name, the cancellation itself.
//
// GET  /bookings/{id}  → the booking, with its price and cancellation policy
// PUT  /bookings/{id}  → cancels it; the answer says the status and, where
//                        the hotel gives one, the refund
//
// A refund is only ever stated from a figure LiteAPI returned. Where it gave
// none, refundCents is left out and the screen says the hotel's policy
// decides — a guessed refund is a promise about somebody else's money.

type Policy = { cancelTime?: string; amount?: number | string; currency?: string; type?: string };

/** The refund the policy allows now, in cents, or null when it cannot be read. */
export function refundFromPolicy(b: Record<string, any>, now = new Date()): { refundCents: number | null; currency: string; refundable: boolean | null } {
  const currency = String(b?.currency ?? b?.price?.currency ?? 'USD');
  const totalRaw = b?.price ?? b?.totalAmount ?? b?.total ?? b?.amount;
  const total = Number(typeof totalRaw === 'object' && totalRaw ? totalRaw.amount ?? totalRaw.total : totalRaw);
  const cp = b?.cancellationPolicies ?? b?.cancellationPolicy ?? {};
  const tag = String(cp?.refundableTag ?? b?.refundableTag ?? '').toUpperCase();
  if (tag === 'NRFN') return { refundCents: 0, currency, refundable: false };
  if (!Number.isFinite(total) || total <= 0) return { refundCents: null, currency, refundable: tag === 'RFN' ? true : null };
  const infos: Policy[] = Array.isArray(cp?.cancelPolicyInfos) ? cp.cancelPolicyInfos : [];
  // A fee applies once its time has passed; the largest such fee stands.
  const fee = infos
    .filter(p => p?.cancelTime && new Date(p.cancelTime).getTime() <= now.getTime())
    .reduce((m, p) => Math.max(m, Number(p.amount) || 0), 0);
  return { refundCents: Math.max(0, Math.round((total - fee) * 100)), currency, refundable: tag === 'RFN' ? true : tag ? false : null };
}

export async function cancelLiteapiBooking(bookingId: string, opts: { confirm?: boolean } = {}): Promise<import('../types.ts').CancelResult> {
  if (!KEY()) return { status: 'failed', error: 'Hotels are not configured for this deployment.' };
  if (!/^[A-Za-z0-9_-]{4,64}$/.test(bookingId)) return { status: 'failed', error: "That isn't a booking number the hotel system knows." };
  try {
    if (!opts.confirm) {
      const got = await liteFetch(`/bookings/${encodeURIComponent(bookingId)}`);
      const b = got?.data ?? got ?? {};
      const status = String(b?.status ?? '').toUpperCase();
      if (status.startsWith('CANCEL')) return { status: 'cancelled', refundCents: 0, currency: String(b?.currency ?? 'USD'), raw: got };
      const r = refundFromPolicy(b);
      return { status: 'quoted', ...(r.refundCents !== null ? { refundCents: r.refundCents } : {}), currency: r.currency, raw: { refundable: r.refundable } };
    }
    const done = await liteFetch(`/bookings/${encodeURIComponent(bookingId)}`, { method: 'PUT', body: JSON.stringify({}) });
    const d = done?.data ?? done ?? {};
    const status = String(d?.status ?? '').toUpperCase();
    if (!status.startsWith('CANCEL')) {
      console.error('[liteapi] cancel answered without cancelling', { bookingId, status: status || null });
      return { status: 'failed', error: 'The hotel did not confirm the cancellation. It is still booked.', raw: done };
    }
    const refund = Number(d?.refund_amount ?? d?.refundAmount ?? d?.refund?.amount);
    return {
      status: 'cancelled',
      ...(Number.isFinite(refund) ? { refundCents: Math.round(refund * 100) } : {}),
      currency: String(d?.currency ?? 'USD'),
      raw: done,
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[liteapi] cancellation failed', { bookingId, error: msg.slice(0, 200) });
    return { status: 'failed', error: 'The hotel could not cancel this just now. It is still booked — try again in a moment.' };
  }
}
