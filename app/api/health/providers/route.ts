// ─── /api/health/providers — which lanes actually work right now ─────────
// Every provider degrades quietly by design: a missing key means that lane
// says nothing rather than breaking a screen. Which is right for a visitor
// and useless for whoever has to know why Discover is empty — a dormant lane
// and a broken one look identical from the outside.
//
// This asks each one the cheapest question it answers and reports what came
// back. Reads only: nothing here books, charges, writes or generates. Keys
// are never echoed, only their shape.
//
// Protected by CRON_SECRET, like the other health check and the jobs.
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const TIMEOUT_MS = 6000;

function authorised(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error('[health/providers] CRON_SECRET is not set — refusing to run');
    return false;
  }
  return req.headers.get('authorization') === `Bearer ${secret}`;
}

type Lane = {
  provider: string;
  /** What it feeds: discovery, booking, weather, ai, infrastructure. */
  lane: string;
  key: 'not required' | 'set' | 'MISSING';
  status: 'ok' | 'dormant' | 'refused' | 'unreachable' | 'unknown';
  ms: number | null;
  detail: string | null;
};

async function probe(
  provider: string, lane: string, keyName: string | null, url: string | null,
  init?: RequestInit,
  // What a given status means for THIS provider, where the general reading
  // would be wrong. Yelp answers 403 to a perfectly good key when the
  // account is not in the beta that endpoint needs, and "key rejected" sends
  // somebody off to rotate a credential that was never the problem.
  meaning?: Record<number, { status: Lane['status']; detail: string }>,
): Promise<Lane> {
  const key = keyName ? process.env[keyName] : undefined;
  const keyState: Lane['key'] = !keyName ? 'not required' : key ? 'set' : 'MISSING';

  // No key is not a fault. It is a lane switched off, and saying so is the
  // whole point of this endpoint.
  if (keyName && !key) {
    return { provider, lane, key: keyState, status: 'dormant', ms: null, detail: `${keyName} is not set` };
  }
  if (!url) {
    return { provider, lane, key: keyState, status: 'unknown', ms: null, detail: 'key present; no free check to call' };
  }

  const started = Date.now();
  try {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    const ms = Date.now() - started;
    if (res.ok) return { provider, lane, key: keyState, status: 'ok', ms, detail: null };
    // The status is the useful part. A provider's body can quote the key back,
    // so it is never included. 400 counts as a rejection when a key was sent:
    // Resend answers an invalid key that way, and reading it as "bad request"
    // hid a production mailer that had stopped working.
    const known = meaning?.[res.status];
    if (known) return { provider, lane, key: keyState, status: known.status, ms, detail: known.detail };
    const rejected = keyName && [400, 401, 403].includes(res.status);
    return {
      provider, lane, key: keyState, status: 'refused', ms,
      detail: `HTTP ${res.status}${rejected ? ' — key rejected' : ''}`,
    };
  } catch (e) {
    const ms = Date.now() - started;
    const msg = e instanceof Error ? e.message : String(e);
    return {
      provider, lane, key: keyState, status: 'unreachable', ms,
      detail: /abort|timeout/i.test(msg) ? `no answer in ${TIMEOUT_MS}ms` : msg.slice(0, 120),
    };
  }
}

export async function GET(req: NextRequest) {
  if (!authorised(req)) return NextResponse.json({ error: 'Not authorised' }, { status: 401 });

  // ── ?sample=yelp-events — a lane that has been failing all along ──────
  // yelp-places answers and yelp-events does not, on the same key, which
  // rules out the key and points at the endpoint. The route only reports
  // "error", so this asks Yelp directly and prints what it actually says.
  if (req.nextUrl.searchParams.get('sample') === 'yelp-events') {
    const key = process.env.YELP_API_KEY;
    if (!key) {
      console.error('[health/providers] yelp sample asked for, but YELP_API_KEY is not set');
      return NextResponse.json({ provider: 'yelp', key: 'missing' }, { status: 503 });
    }
    const headers = { Authorization: `Bearer ${key}`, accept: 'application/json' };
    const lat = 35.17, lng = -79.39;
    const day = Math.floor(Date.now() / 1000);
    const [events, places] = await Promise.all([
      fetch(`https://api.yelp.com/v3/events?latitude=${lat}&longitude=${lng}&radius=40000&limit=5&start_date=${day}`, { headers }),
      fetch(`https://api.yelp.com/v3/businesses/search?latitude=${lat}&longitude=${lng}&limit=1`, { headers }),
    ]);
    const body = await events.text().catch(() => '');
    if (!events.ok) {
      console.error('[health/providers] yelp events refused', { status: events.status });
    }
    return NextResponse.json({
      provider: 'yelp',
      // Side by side, because one working and one not is the whole clue.
      events: { status: events.status, body: body.slice(0, 400) },
      places: { status: places.status },
      keyLength: key.length,
    });
  }

  // ── ?sample=duffel-places — a city name is not an airport code ────────
  // A plan stores "Lisbon, Portugal". Duffel prices between IATA codes, and
  // there is no table in this repo that turns one into the other. This asks
  // Duffel's own place lookup, which is the only answer that stays right when
  // an airport opens or a code is reassigned.
  if (req.nextUrl.searchParams.get('sample') === 'duffel-places') {
    const key = process.env.DUFFEL_API_KEY;
    if (!key) {
      console.error('[health/providers] duffel places sample asked for, but DUFFEL_API_KEY is not set');
      return NextResponse.json({ provider: 'duffel', key: 'missing' }, { status: 503 });
    }
    const query = req.nextUrl.searchParams.get('q') || 'Lisbon';
    const res = await fetch(
      `https://api.duffel.com/places/suggestions?query=${encodeURIComponent(query)}`,
      { headers: { Authorization: `Bearer ${key}`, 'Duffel-Version': 'v2', Accept: 'application/json' } },
    );
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      console.error('[health/providers] duffel places lookup failed', { query, status: res.status });
      return NextResponse.json({ provider: 'duffel', query, status: res.status, errors: json?.errors ?? null }, { status: 502 });
    }
    const places = (json?.data ?? []) as Record<string, unknown>[];
    return NextResponse.json({
      provider: 'duffel', query, returned: places.length,
      places: places.slice(0, 6).map(p => ({
        type: p.type, iata_code: p.iata_code, name: p.name,
        city_name: p.city_name, iata_country_code: p.iata_country_code,
        // A city can carry several airports; which one is the sellable code
        // is the thing worth knowing.
        airports: ((p.airports as { iata_code?: string; name?: string }[] | undefined) ?? [])
          .slice(0, 4).map(a => `${a.iata_code}:${a.name}`),
      })),
    });
  }

  // ── ?sample=duffel — the shape of a real offer, before we write to it ──
  // The flight adapter is not written yet, deliberately. Three times now the
  // honest answer came from one real response rather than from the docs: an
  // offerId that turned out to live on the room type, not the rate; a
  // "travelers" array that was undefined; a search that matched on one shared
  // word. So this asks Duffel for one offer request and prints where the
  // price, the id and the passenger requirements actually sit.
  //
  // It creates nothing that can be paid for. An offer request is a search.
  if (req.nextUrl.searchParams.get('sample') === 'duffel') {
    const key = process.env.DUFFEL_API_KEY;
    if (!key) {
      console.error('[health/providers] duffel sample asked for, but DUFFEL_API_KEY is not set');
      return NextResponse.json({
        provider: 'duffel', key: 'missing',
        detail: 'DUFFEL_API_KEY is not set. Test tokens start duffel_test_, live ones duffel_live_.',
      }, { status: 503 });
    }
    // Which mode the key is, before anything is sent with it. A live token
    // here would mean a real order is one mistake away.
    const mode = key.startsWith('duffel_test_') ? 'test'
      : key.startsWith('duffel_live_') ? 'live' : 'unrecognised';
    if (mode !== 'test') {
      return NextResponse.json({
        provider: 'duffel', key: 'present', mode,
        detail: 'Refusing to probe on anything but a test token.',
      }, { status: 409 });
    }

    const origin = req.nextUrl.searchParams.get('from') || 'RDU';
    const destination = req.nextUrl.searchParams.get('to') || 'LIS';
    const departure_date = req.nextUrl.searchParams.get('on')
      || new Date(Date.now() + 45 * 86400000).toISOString().slice(0, 10);

    const res = await fetch('https://api.duffel.com/air/offer_requests?return_offers=true', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Duffel-Version': 'v2',
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        data: {
          slices: [{ origin, destination, departure_date }],
          passengers: [{ type: 'adult' }],
          cabin_class: 'economy',
        },
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      console.error('[health/providers] duffel offer request failed', { status: res.status });
      return NextResponse.json({
        provider: 'duffel', mode, status: res.status,
        errors: json?.errors ?? null,
      }, { status: 502 });
    }
    const offers = json?.data?.offers ?? [];
    const first = offers[0];
    return NextResponse.json({
      provider: 'duffel', mode, route: `${origin}→${destination}`, on: departure_date,
      offerRequestId: json?.data?.id ?? null,
      offers: offers.length,
      // Named explicitly rather than dumped: the point is to learn which
      // field the adapter must read, and a 200KB offer dump hides that.
      shape: first ? {
        id: first.id,
        total_amount: first.total_amount,
        total_currency: first.total_currency,
        expires_at: first.expires_at,
        owner: first.owner?.name ?? null,
        passenger_ids: (first.passengers ?? []).map((p: { id: string }) => p.id),
        // The whole passenger object, because what an order requires is the
        // question the adapter has to answer and the docs are not the thing
        // that runs. Duffel's own test data, not anybody's details.
        passenger_shape: first.passengers?.[0] ?? null,
        conditions: first.conditions ?? null,
        payment_requirements: first.payment_requirements ?? null,
        // What the airline insists on knowing about each passenger — the
        // whole reason travel essentials exists.
        passenger_identity_documents_required:
          first.passenger_identity_documents_required ?? null,
        segments: (first.slices?.[0]?.segments ?? []).map((sg: Record<string, unknown>) => ({
          marketing: `${(sg.marketing_carrier as { iata_code?: string })?.iata_code ?? ''}${sg.marketing_carrier_flight_number ?? ''}`,
          departing_at: sg.departing_at,
        })),
      } : null,
    });
  }

  // ── ?sample=viator-products — the real search, against a real city ────
  if (req.nextUrl.searchParams.get('sample') === 'viator-products') {
    const { findProduct, destinationIdFor } = await import('@/lib/booking/providers/viator-search');
    const city = req.nextUrl.searchParams.get('city') || 'Raleigh';
    const line = req.nextUrl.searchParams.get('q') || 'walking tour';
    const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    const destination = await destinationIdFor(city);
    const product = await findProduct(city, line, day(21), day(23));
    return NextResponse.json({ city, destination, line, product });
  }

  // ── ?sample=viator — which base the key belongs to, and what it holds ──
  // Our code calls api.viator.com; a sandbox key belongs to
  // api.sandbox.viator.com, and calling the wrong one looks exactly like a
  // bad key. Both are tried, and the taxonomy call tells us how a city is
  // identified before any product search is written.
  if (req.nextUrl.searchParams.get('sample') === 'viator') {
    const key = process.env.VIATOR_API_KEY;
    if (!key) {
      console.error('[health/providers] viator sample asked for, but VIATOR_API_KEY is not set');
      return NextResponse.json({ error: 'VIATOR_API_KEY is not set' }, { status: 503 });
    }
    const headers = {
      'exp-api-key': key,
      'Accept': 'application/json;version=2.0',
      'Accept-Language': 'en-US',
      'Content-Type': 'application/json',
    };
    const bases = [process.env.VIATOR_BASE || 'https://api.sandbox.viator.com/partner', 'https://api.viator.com/partner'];
    const out: Record<string, unknown> = {};
    for (const base of bases) {
      const r = await fetch(`${base}/destinations`, { headers, signal: AbortSignal.timeout(20000) }).catch(() => null);
      if (!r) { out[base] = 'unreachable'; continue; }
      if (!r.ok) { out[base] = `HTTP ${r.status}`; continue; }
      const j = await r.json().catch(() => null);
      const list: any[] = j?.destinations ?? [];
      const city = (req.nextUrl.searchParams.get('city') || 'Raleigh').toLowerCase();
      const hit = list.find(d => String(d?.name ?? '').toLowerCase() === city)
        ?? list.find(d => String(d?.name ?? '').toLowerCase().includes(city));
      out[base] = {
        ok: true,
        destinations: list.length,
        destinationKeys: Object.keys(list[0] ?? {}),
        match: hit ? { destinationId: hit.destinationId ?? hit.ref, name: hit.name, type: hit.type } : null,
      };
    }
    return NextResponse.json({ asked: 'destinations', bases: out });
  }

  // ── ?sample=liteapi-rates — what a rate actually looks like ──────────
  // The booking call was refused twice: first "OfferID required", then
  // "invalid offerId". Guessing which field carries the offer is how that
  // happens a third time, so this asks for one real rate and reports the
  // shape — key names and whether an offerId is present, never the whole
  // catalogue.
  if (req.nextUrl.searchParams.get('sample') === 'liteapi-rates') {
    const key = process.env.LITEAPI_KEY;
    if (!key) {
      console.error('[health/providers] rates sample asked for, but LITEAPI_KEY is not set');
      return NextResponse.json({ error: 'LITEAPI_KEY is not set' }, { status: 503 });
    }
    const base = process.env.LITEAPI_BASE || 'https://api.liteapi.travel/v3.0';
    const day = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
    const res = await fetch(`${base}/hotels/rates`, {
      method: 'POST',
      headers: { 'X-API-Key': key, 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        cityName: req.nextUrl.searchParams.get('city') || 'Raleigh',
        countryCode: 'US', checkin: day(21), checkout: day(23),
        currency: 'USD', guestNationality: 'US', occupancies: [{ adults: 2 }],
      }),
      signal: AbortSignal.timeout(25000),
    }).catch(() => null);
    if (!res || !res.ok) {
      console.error('[health/providers] LiteAPI rates sample failed', { status: res ? res.status : 'unreachable' });
      return NextResponse.json({ error: `LiteAPI answered ${res ? res.status : 'nothing'}` }, { status: 502 });
    }
    const json = await res.json().catch(() => null);
    const hotel = json?.data?.[0];
    const roomType = hotel?.roomTypes?.[0];
    const rate = roomType?.rates?.[0];
    return NextResponse.json({
      hotelKeys: Object.keys(hotel ?? {}),
      roomTypeKeys: Object.keys(roomType ?? {}),
      rateKeys: Object.keys(rate ?? {}),
      // The two candidates, and where each was found.
      offerIdOnRoomType: roomType?.offerId ? String(roomType.offerId).slice(0, 18) + '…' : null,
      offerIdOnRate: rate?.offerId ? String(rate.offerId).slice(0, 18) + '…' : null,
      rateIdOnRate: rate?.rateId ? String(rate.rateId).slice(0, 18) + '…' : null,
    });
  }

  // ── ?sample=liteapi — what inventory does a lane actually hold? ───────
  // Whether LiteAPI carries apartments and aparthotels decides whether big
  // groups can be offered a whole place through a lane we already pay for.
  // The keys live here and nowhere else, so the question is answered here:
  // one read, no booking, nothing stored, and only for a caller holding
  // CRON_SECRET.
  if (req.nextUrl.searchParams.get('sample') === 'liteapi') {
    const key = process.env.LITEAPI_KEY;
    if (!key) {
      console.error('[health/providers] LiteAPI sample asked for, but LITEAPI_KEY is not set');
      return NextResponse.json({ error: 'LITEAPI_KEY is not set' }, { status: 503 });
    }
    const city = (req.nextUrl.searchParams.get('city') || 'Raleigh').slice(0, 60);
    const base = process.env.LITEAPI_BASE || 'https://api.liteapi.travel/v3.0';
    const res = await fetch(
      `${base}/data/hotels?countryCode=US&cityName=${encodeURIComponent(city)}&limit=50`,
      { headers: { 'X-API-Key': key, accept: 'application/json' }, signal: AbortSignal.timeout(20000) },
    ).catch(() => null);
    if (!res || !res.ok) {
      console.error('[health/providers] LiteAPI sample failed', { city, status: res ? res.status : 'unreachable' });
      return NextResponse.json({ city, error: `LiteAPI answered ${res ? res.status : 'nothing'}` }, { status: 502 });
    }
    const json = await res.json().catch(() => null);
    const rows: any[] = json?.data ?? json?.hotels ?? [];
    const types: Record<string, number> = {};
    for (const h of rows) {
      const t = String(h?.hotelType ?? h?.property_type ?? h?.type ?? 'untyped');
      types[t] = (types[t] ?? 0) + 1;
    }
    // Sandbox or production, from the prefix alone — LiteAPI names its keys
    // sand_… and prod_…. Which one is configured decides whether a booking in
    // the end-to-end run costs money or is a test reservation.
    const mode = /^sand[_-]/i.test(key) ? 'sandbox' : /^prod[_-]/i.test(key) ? 'production' : `unrecognised (starts ${key.slice(0, 5)})`;
    return NextResponse.json({
      city,
      keyMode: mode,
      returned: rows.length,
      propertyTypes: types,
      // Names only, so the shape of the inventory is readable without
      // copying a provider's catalogue into our logs.
      sampleNames: rows.slice(0, 8).map(h => h?.name ?? h?.hotelName ?? '(unnamed)'),
      fields: Object.keys(rows[0] ?? {}).slice(0, 20),
    });
  }

  const UA = { 'User-Agent': 'Reach (pechevarria6@gmail.com)' };
  // Southern Pines, the pilot area — a real point, so a provider that answers
  // only for covered regions answers honestly.
  const LAT = 35.17, LNG = -79.39;

  const lanes = await Promise.all([
    // ── Discovery ──────────────────────────────────────────────────────
    probe('weather.gov', 'weather', null, `https://api.weather.gov/points/${LAT},${LNG}`, { headers: UA }),
    probe('NOAA CO-OPS tides', 'weather', null,
      'https://api.tidesandcurrents.noaa.gov/mdapi/prod/webapi/stations.json?type=tidepredictions'),
    // Open Brewery DB was probed here and used nowhere in the app; it refused
    // Vercel's addresses and failed every check (2026-11-08). Removed.
    // Overpass answers 406 to a request with no User-Agent, which looks like
    // a broken lane and is not one.
    probe('OpenStreetMap (Overpass)', 'discovery', null, 'https://overpass-api.de/api/status', { headers: UA }),
    probe('Ticketmaster', 'discovery', 'TICKETMASTER_API_KEY',
      `https://app.ticketmaster.com/discovery/v2/events.json?size=1&apikey=${process.env.TICKETMASTER_API_KEY ?? ''}`),
    // Yelp answers an expired trial with 400 TRIAL_EXPIRED: a lane switched
    // off, the same as no key (lib/discovery/yelp.ts switchedOff), not broken.
    probe('Yelp (places)', 'discovery', 'YELP_API_KEY',
      'https://api.yelp.com/v3/businesses/search?latitude=35.17&longitude=-79.39&limit=1',
      { headers: { Authorization: `Bearer ${process.env.YELP_API_KEY ?? ''}` } },
      { 400: { status: 'dormant', detail: 'Yelp refused the key (trial expired) — renew it to switch Yelp back on' } }),
    // Its own row: the same key opens one of these and not the other, and a
    // single "Yelp: ok" hid a lane that has never once returned anything.
    probe('Yelp (events)', 'discovery', 'YELP_API_KEY',
      `https://api.yelp.com/v3/events?latitude=35.17&longitude=-79.39&radius=40000&limit=1&start_date=${Math.floor(Date.now() / 1000)}`,
      { headers: { Authorization: `Bearer ${process.env.YELP_API_KEY ?? ''}` } },
      { 403: { status: 'dormant', detail: 'needs Yelp\'s developer beta — join it on the Manage App page' },
        400: { status: 'dormant', detail: 'Yelp refused the key (trial expired) — renew it to switch Yelp back on' } }),

    // ── Booking ────────────────────────────────────────────────────────
    probe('LiteAPI (hotels)', 'booking', 'LITEAPI_KEY',
      `${process.env.LITEAPI_BASE || 'https://api.liteapi.travel/v3.0'}/data/countries`,
      { headers: { 'X-API-Key': process.env.LITEAPI_KEY ?? '', accept: 'application/json' } }),
    probe('Viator (activities)', 'booking', 'VIATOR_API_KEY', null),
    // Duffel is the flight provider, and the only one: the Kiwi integration
    // was deleted. Listed with its mode, because a live token is the one
    // credential here that could issue a real ticket by accident.
    probe('Duffel (flights)', 'booking', 'DUFFEL_API_KEY', null),
    // KAYAK's car place search: cheap (100 an hour on a sandbox key) and
    // keyed. The address carries the key, so it is built here and never
    // logged; a refusal reads as what it almost always is.
    probe('KAYAK (cars)', 'booking', 'KAYAK_API_KEY',
      process.env.KAYAK_API_KEY && process.env.KAYAK_API_BASE
        ? `${process.env.KAYAK_API_BASE.replace(/\/+$/, '')}/api/affiliate/autocomplete/v1/cars?${new URLSearchParams({ apiKey: process.env.KAYAK_API_KEY, searchTerm: 'Nashville' })}`
        : null,
      { headers: { accept: 'application/json', 'user-agent': 'Reach health check' } },
      {
        401: { status: 'refused', detail: 'key missing or expired' },
        403: { status: 'refused', detail: 'key missing or expired' },
        429: { status: 'refused', detail: 'rate limited — too many requests this hour' },
      }),
    probe('AeroAPI (flight status)', 'booking', 'AEROAPI_KEY', null),

    // ── Everything the app cannot run without ──────────────────────────
    probe('Anthropic', 'ai', 'ANTHROPIC_API_KEY', 'https://api.anthropic.com/v1/models?limit=1', {
      headers: { 'x-api-key': process.env.ANTHROPIC_API_KEY ?? '', 'anthropic-version': '2023-06-01' },
    }),
    probe('Supabase', 'infrastructure', 'SUPABASE_SERVICE_ROLE_KEY',
      `${process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/rest/v1/`, {
        headers: {
          apikey: process.env.SUPABASE_SERVICE_ROLE_KEY ?? '',
          Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''}`,
        },
      }),
    // Resend answers a bad key with 400 "API key is invalid" rather than 401,
    // so a rejected key has to be read from the status, not assumed from it.
    probe('Resend (email)', 'infrastructure', 'RESEND_API_KEY', 'https://api.resend.com/domains', {
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY ?? ''}` },
    }),
  ]);

  // Stripe is checked by /api/health/stripe, which reads the balance. Only
  // the key's shape and mode are reported here, so this endpoint stays a
  // read of configuration rather than a second Stripe call.
  const sk = process.env.STRIPE_SECRET_KEY;
  const mode = sk ? (/^(sk|rk)_live_/.test(sk) ? 'LIVE' : /^(sk|rk)_test_/.test(sk) ? 'test' : 'not a secret key') : null;
  lanes.push({
    provider: 'Stripe', lane: 'payments', key: sk ? 'set' : 'MISSING',
    status: sk ? 'unknown' : 'dormant', ms: null,
    detail: sk ? `${mode} mode — see /api/health/stripe for a live check` : 'STRIPE_SECRET_KEY is not set',
  });

  const counts = lanes.reduce<Record<string, number>>((acc, l) => {
    acc[l.status] = (acc[l.status] ?? 0) + 1;
    return acc;
  }, {});

  // Ops-facing, so plain text is offered too: a table you can read in a
  // terminal beats JSON you have to pipe through something.
  if (req.nextUrl.searchParams.get('format') === 'text') {
    const rows = lanes.map(l =>
      `${l.provider.padEnd(26)} ${l.lane.padEnd(15)} ${l.key.padEnd(12)} ${l.status.padEnd(12)} ` +
      `${(l.ms === null ? '' : l.ms + 'ms').padEnd(8)} ${l.detail ?? ''}`.trimEnd());
    const head = `${'PROVIDER'.padEnd(26)} ${'LANE'.padEnd(15)} ${'KEY'.padEnd(12)} ${'STATUS'.padEnd(12)} ${'TIME'.padEnd(8)} DETAIL`;
    return new NextResponse([head, '-'.repeat(head.length), ...rows, '', JSON.stringify(counts)].join('\n'), {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  return NextResponse.json({ checkedAt: new Date().toISOString(), counts, lanes });
}
