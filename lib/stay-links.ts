// ─── Every place a stay can be searched, in one list ─────────────────────
// When Reach cannot book a room itself, the person is handed somewhere that
// can — and more than one somewhere, so they can compare (owner, 2027-01-02:
// "search as many options as possible"). Each link is a search for this trip:
// the town, the nights, the party. Nothing here is a price or a promise.
//
// Expedia's and Hotels.com's Hotel-Search take the same parameters (both run
// on Expedia Group's platform); Expedia's was opened by the owner on
// 2027-01-02 and landed on a prefilled search. Vrbo and Airbnb come from
// lib/rentals.ts. The three Expedia Group links are wrapped as affiliate
// links only when that is switched on (lib/affiliate/expedia.ts).
import { airbnbSearchUrl, vrboSearchUrl, nights, party, place, type RentalSearch } from './rentals.ts';
import { expediaAffiliateLink, expediaAffiliateOn, type ExpediaBrand } from './affiliate/expedia.ts';

export type StayLink = { label: string; provider: string; url: string; affiliate: boolean; brand?: ExpediaBrand };

/**
 * The search the links carry. Dates are dropped when check-in is today or
 * already past: a partner's search for last week lands on an error, and a
 * same-day search is better made by the person with the dates in front of
 * them. `today` is the trip's own local day (lib/calendar.ts), never UTC's.
 */
export function forTrip(s: RentalSearch, today: string): RentalSearch {
  if (typeof s.checkin === 'string' && s.checkin <= today) return { ...s, checkin: null, checkout: null };
  return s;
}

function hotelSearch(host: 'https://www.expedia.com' | 'https://www.hotels.com', s: RentalSearch): string | null {
  const where = place(s.location);
  if (!where) return null;
  const url = new URL(`${host}/Hotel-Search`);
  url.searchParams.set('destination', where);
  const when = nights(s.checkin, s.checkout);
  if (when) { url.searchParams.set('startDate', when[0]); url.searchParams.set('endDate', when[1]); }
  const people = party(s.adults);
  if (people) url.searchParams.set('adults', String(people));
  return url.toString();
}

export function expediaHotelSearchUrl(s: RentalSearch): string | null { return hotelSearch('https://www.expedia.com', s); }
export function hotelsComSearchUrl(s: RentalSearch): string | null { return hotelSearch('https://www.hotels.com', s); }

export function googleHotelsUrl(s: RentalSearch): string | null {
  const where = place(s.location);
  if (!where) return null;
  const when = nights(s.checkin, s.checkout);
  return `https://www.google.com/travel/hotels/${encodeURIComponent(where)}${when ? `?q=${encodeURIComponent(`hotels in ${where} ${when[0]} to ${when[1]}`)}` : ''}`;
}

/**
 * Hotels first, then whole homes. Google and Airbnb keep the labels they
 * had; the three Expedia Group sites name the site the person is leaving
 * for ("Finish on Vrbo"), and the screen then asks whether they booked it.
 */
export function staySearchLinks(trip: RentalSearch, today: string): StayLink[] {
  const s = forTrip(trip, today);
  const out: StayLink[] = [];
  const add = (label: string, provider: string, url: string | null, brand?: ExpediaBrand) => {
    if (url) out.push({ label, provider, url, affiliate: !!brand && expediaAffiliateOn(brand), ...(brand ? { brand } : {}) });
  };
  add('Search hotels', 'Google', googleHotelsUrl(s));
  const expedia = expediaHotelSearchUrl(s);
  add('Finish on Expedia', 'Expedia', expedia && expediaAffiliateLink('expedia', expedia), 'expedia');
  const hotels = hotelsComSearchUrl(s);
  add('Finish on Hotels.com', 'Hotels.com', hotels && expediaAffiliateLink('hotels', hotels), 'hotels');
  add('Search Airbnb', 'Airbnb', airbnbSearchUrl(s));
  add('Finish on Vrbo', 'Vrbo', vrboSearchUrl(s), 'vrbo');
  return out;
}


/** "City, Country" from a plan's city and its country code. */
export function placeFor(city: unknown, country: unknown): string {
  const c = String(city ?? '').trim();
  if (!c) return '';
  if (c.includes(',')) return c;
  const code = String(country ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return c;
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'region' }).of(code);
    return name && name !== code ? `${c}, ${name}` : c;
  } catch { return c; }
}
