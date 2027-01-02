// ─── KAYAK Affiliate API: rental cars (server only) ──────────────────────
// REACH-KAYAK-AND-EXPEDIA-BUILD.md, Part B, from KAYAK's documentation as
// the owner read it on 2027-01-02 (developers.kayak.com; its reference pages
// could not be fetched from here, so nothing below goes beyond that brief):
//
//   GET  {base}/api/affiliate/autocomplete/v1/cars?apiKey&searchTerm
//        → up to 6 places, each with a cityId. Search never takes free text.
//   POST {base}/i/api/affiliate/search/car/v1/poll?apiKey&userTrackId
//        { searchStartParameters: { pickup: { location: { type: 'city', value },
//          date, hour, minute }, dropoff: { date, hour, minute } } }
//        → { searchId, cluster, status, ... }; post { searchId } again with
//        &cluster= until status is 'complete'.
//
// Every call carries the traveler's own User-Agent and IP
// (x-original-client-ip) and a userTrackId unique to their session — a
// shared one gets the key blocked. The key is never logged: no request
// address is ever logged whole, and any error text has apiKey stripped.
//
// Enum values can change, so nothing here switches on an exhaustive list:
// an unknown value is carried through as text, never a crash.
import type { CarOption } from '../cars/options.ts';

export type KayakCaller = { userTrackId: string; userAgent: string; ip: string | null };

export type KayakFailure = 'bad_request' | 'access' | 'rate_limited' | 'unreachable' | 'not_configured' | 'unknown';

export class KayakError extends Error {
  readonly status: number | null;
  readonly kind: KayakFailure;
  constructor(message: string, status: number | null, kind: KayakFailure) {
    super(message);
    this.status = status;
    this.kind = kind;
  }
}

type Fetch = typeof fetch;
type Opts = { fetch?: Fetch; base?: string; key?: string; sleep?: (ms: number) => Promise<void>; now?: () => number; budgetMs?: number };

const base = (o: Opts) => (o.base ?? process.env.KAYAK_API_BASE ?? '').replace(/\/+$/, '');
const key = (o: Opts) => o.key ?? process.env.KAYAK_API_KEY ?? '';

/** Any text that might quote the request address, with the key taken out. */
export function scrubKey(text: string, k = process.env.KAYAK_API_KEY ?? ''): string {
  let out = String(text ?? '').replace(/([?&]apiKey=)[^&\s"']*/gi, '$1[removed]');
  if (k && k.length >= 6) out = out.split(k).join('[removed]');
  return out.slice(0, 300);
}

function headers(c: KayakCaller, json = false): Record<string, string> {
  return {
    accept: 'application/json',
    ...(json ? { 'content-type': 'application/json' } : {}),
    'user-agent': c.userAgent || 'Mozilla/5.0',
    ...(c.ip ? { 'x-original-client-ip': c.ip } : {}),
  };
}

function failure(status: number): KayakError {
  if (status === 401 || status === 403) return new KayakError('KAYAK refused the key — missing or expired.', status, 'access');
  if (status === 429) return new KayakError('KAYAK is rate limiting this key.', status, 'rate_limited');
  if (status === 400) return new KayakError('KAYAK did not accept the search.', status, 'bad_request');
  return new KayakError(`KAYAK answered ${status}.`, status, 'unknown');
}

async function call(o: Opts, path: string, params: Record<string, string>, init: RequestInit): Promise<unknown> {
  const b = base(o), k = key(o);
  if (!b || !k) throw new KayakError('KAYAK is not configured.', null, 'not_configured');
  const q = new URLSearchParams({ apiKey: k, ...params });
  let res: Response;
  try {
    res = await (o.fetch ?? fetch)(`${b}${path}?${q}`, { ...init, signal: AbortSignal.timeout(10_000) });
  } catch (e) {
    throw new KayakError(scrubKey(e instanceof Error ? e.message : String(e), k), null, 'unreachable');
  }
  if (!res.ok) throw failure(res.status);
  return res.json().catch(() => { throw new KayakError('KAYAK answered with something unreadable.', res.status, 'unknown'); });
}

/** The first array the answer holds — the docs say "up to 6 places", not under which key. */
function listIn(j: unknown, keys: string[]): Record<string, unknown>[] {
  if (Array.isArray(j)) return j as Record<string, unknown>[];
  const o = (j ?? {}) as Record<string, unknown>;
  for (const k of keys) if (Array.isArray(o[k])) return o[k] as Record<string, unknown>[];
  return [];
}

export type CarCity = { cityId: string; name: string };

/** Places KAYAK knows for a town name or an airport code. */
export async function lookupCarCity(term: string, caller: KayakCaller, o: Opts = {}): Promise<CarCity[]> {
  const t = String(term ?? '').trim().slice(0, 80);
  if (!t) return [];
  const j = await call(o, '/api/affiliate/autocomplete/v1/cars', { searchTerm: t }, { headers: headers(caller) });
  return listIn(j, ['results', 'places', 'data', 'locations'])
    .map(p => ({ cityId: String(p.cityId ?? ''), name: String(p.displayName ?? p.name ?? p.cityName ?? '') }))
    .filter(p => p.cityId)
    .slice(0, 6);
}

export type CarSearchInput = { cityId: string; pickupDate: string; dropoffDate: string; hour?: number; minute?: number };
export type CarSearchResult = { options: CarOption[]; partial: boolean };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Starts a search and polls about once a second until KAYAK says complete
 * or 15 seconds pass; then returns what it has, with partial set when the
 * search had not finished.
 */
export async function searchCars(input: CarSearchInput, caller: KayakCaller, o: Opts = {}): Promise<CarSearchResult> {
  if (!input.cityId || !ISO.test(input.pickupDate) || !ISO.test(input.dropoffDate) || input.dropoffDate < input.pickupDate) {
    throw new KayakError('The car search needs a place and two dates in order.', null, 'bad_request');
  }
  if (!caller.userTrackId) throw new KayakError('A car search needs the traveler\'s own session id.', null, 'bad_request');
  const sleep = o.sleep ?? (ms => new Promise(r => setTimeout(r, ms)));
  const now = o.now ?? Date.now;
  const until = now() + (o.budgetMs ?? 15_000);
  const hour = input.hour ?? 10, minute = input.minute ?? 0;
  const path = '/i/api/affiliate/search/car/v1/poll';
  const init = (body: unknown): RequestInit => ({ method: 'POST', headers: headers(caller, true), body: JSON.stringify(body) });

  let j = await call(o, path, { userTrackId: caller.userTrackId }, init({
    searchStartParameters: {
      pickup: { location: { type: 'city', value: input.cityId }, date: input.pickupDate, hour, minute },
      dropoff: { date: input.dropoffDate, hour, minute },
    },
  })) as Record<string, unknown>;
  const searchId = String(j?.searchId ?? '');
  while (String(j?.status ?? '').toLowerCase() !== 'complete' && searchId && now() < until) {
    await sleep(1000);
    const cluster = j?.cluster != null ? { cluster: String(j.cluster) } : {};
    j = await call(o, path, { userTrackId: caller.userTrackId, ...cluster }, init({ searchId })) as Record<string, unknown>;
  }
  return { options: mapResults(j), partial: String(j?.status ?? '').toLowerCase() !== 'complete' };
}

const text = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const nameIn = (map: unknown, code: unknown): string => {
  const e = (map as Record<string, Record<string, unknown>> | undefined)?.[text(code)];
  return text(e?.displayName ?? e?.name ?? '') || text(code);
};

/** KAYAK's answer as CarOptions. Anything without a price or a link is left out. */
export function mapResults(j: Record<string, unknown> | null | undefined): CarOption[] {
  const out: CarOption[] = [];
  const currency = text(j?.currency) || 'USD';
  for (const r of listIn(j, ['results', 'cars'])) {
    const car = (r.car ?? {}) as Record<string, unknown>;
    for (const b of Array.isArray(r.bookingOptions) ? r.bookingOptions as Record<string, unknown>[] : []) {
      const price = (b.price ?? {}) as Record<string, unknown>;
      const amount = Number(price.price);
      const url = text(b.bookingUrl);
      if (!Number.isFinite(amount) || amount <= 0 || !/^https:\/\//.test(url)) continue;
      const policy = (b.policy ?? {}) as Record<string, unknown>;
      const agencyCode = b.agencyCode;
      const agencies = j?.agencies as Record<string, Record<string, unknown>> | undefined;
      out.push({
        source: 'kayak',
        seller: nameIn(j?.providers, b.providerCode),
        agency: nameIn(agencies, agencyCode),
        agencyType: text(agencies?.[text(agencyCode)]?.type ?? ''),
        carClass: text(car.type) || 'Car',
        ...(text(car.brand ?? car.name) ? { carName: text(car.brand ?? car.name) } : {}),
        ...(Number.isFinite(Number(car.passengers)) && car.passengers != null ? { seats: Number(car.passengers) } : {}),
        ...(Number.isFinite(Number(car.bags)) && car.bags != null ? { bags: Number(car.bags) } : {}),
        totalPriceCents: Math.round(amount * 100),
        currency: text(price.currency) || currency,
        freeCancellation: /free/i.test(text(policy.cancellation)),
        payAt: text(b.paymentType),
        bookable: false,
        bookingUrl: url,
        pickupPlace: text(r.pickupLocation ?? r.location ?? ''),
      });
    }
  }
  return out;
}
