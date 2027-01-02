// ─── GET /api/cars/search — rental cars from every source switched on ────
// REACH-KAYAK-AND-EXPEDIA-BUILD.md, Parts B and C.
//
// ?where=<airport code or town>&start=YYYY-MM-DD&end=YYYY-MM-DD&party=N
//  [&planId=]     the trip, whose own coordinates are the pickup place for
//                 sources that take coordinates (never a default city)
//
// ?check=1 → 200 { enabled, test } only; nothing is searched or counted
// → 200 { enabled: false }   no source is on for this person: the screen keeps
//                            the Kayak search link the plan already has
// → 200 { enabled: true, test, options: CarOption[], partial, sources }
//
// Sources in test mode answer only for the accounts in REACH_TEST_EMAILS,
// and their results are marked as test prices (lib/cars/access.ts). One
// source failing never empties the list: its entry in `sources` says so.
import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isFail } from '@/lib/auth';
import { allowance } from '@/lib/rate-limit';
import { carsFor, carsMode } from '@/lib/cars/access';
import { mergeCarOptions, rankCarOptions, type CarOption } from '@/lib/cars/options';
import { KayakError, lookupCarCity, searchCars as kayakSearch, type KayakCaller } from '@/lib/providers/kayak';
import { DuffelCarsError, TEST_DRIVE, ageOn, searchCars as duffelSearch } from '@/lib/providers/duffel-cars';
import { readDriver } from '@/lib/cars/driver';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const SEARCHES_PER_HOUR = 30;
const TRACK_COOKIE = 'reach_car_session';
const ISO = /^\d{4}-\d{2}-\d{2}$/;

type SourceState = 'ok' | 'empty' | 'failed' | 'rate_limited' | 'off' | 'needs_details';

export async function GET(req: NextRequest) {
  const ctx = await requireUser();
  if (isFail(ctx)) return ctx.error;

  const kayak = carsFor(carsMode(process.env.KAYAK_CARS_MODE), ctx.user.email);
  const duffel = carsFor(carsMode(process.env.DUFFEL_CARS_MODE), ctx.user.email);
  if (!kayak.on && !duffel.on) return NextResponse.json({ enabled: false });
  const anyTest = (kayak.on && kayak.test) || (duffel.on && duffel.test);

  const q = req.nextUrl.searchParams;
  // ?check=1: may this person see car results at all? Asked by the screen
  // before it offers anything; not a search, so not counted.
  if (q.get('check') === '1') return NextResponse.json({ enabled: true, test: anyTest });
  const where = String(q.get('where') ?? '').trim().slice(0, 80);
  const start = String(q.get('start') ?? ''), end = String(q.get('end') ?? '');
  const party = Math.max(1, Math.min(16, Math.round(Number(q.get('party'))) || 1));
  if (!where || !ISO.test(start) || !ISO.test(end) || end < start) {
    return NextResponse.json({ error: 'A car search needs a place and two dates.' }, { status: 400 });
  }

  // Counted before it is asked: KAYAK allows the key 250 searches an hour,
  // and one person's loop must not spend everyone's.
  const used = await allowance(ctx.db, ctx.user.id, 'car_search', SEARCHES_PER_HOUR);
  if (!used.allowed) {
    return NextResponse.json({ error: `That's a lot of car searches — try again in ${used.retryAfterMinutes} minutes.` }, { status: 429 });
  }
  const { error: uncounted } = await ctx.db.from('audit_logs').insert({ user_id: ctx.user.id, action: 'car_search', resource: 'cars', success: true });
  if (uncounted) console.error('[cars] could not count the search', { code: uncounted.code });

  // One id per signed-in session, in its own cookie — never the account id,
  // and never shared: KAYAK blocks a key whose searches all share one.
  const had = req.cookies.get(TRACK_COOKIE)?.value;
  const userTrackId = had && /^[0-9a-f-]{36}$/i.test(had) ? had : crypto.randomUUID();
  const caller: KayakCaller = {
    userTrackId,
    userAgent: req.headers.get('user-agent') ?? '',
    ip: (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || null,
  };

  const sources: Record<string, SourceState> = { kayak: 'off', duffel: 'off' };
  let partial = false;
  let needs: string[] = [];
  const fromKayak = async (): Promise<CarOption[]> => {
    if (!kayak.on) return [];
    try {
      const cities = await lookupCarCity(where, caller);
      if (!cities.length) { sources.kayak = 'empty'; return []; }
      const r = await kayakSearch({ cityId: cities[0].cityId, pickupDate: start, dropoffDate: end }, caller);
      partial ||= r.partial;
      sources.kayak = r.options.length ? 'ok' : 'empty';
      return r.options;
    } catch (e) {
      const k = e instanceof KayakError ? e : null;
      sources.kayak = k?.kind === 'rate_limited' ? 'rate_limited' : 'failed';
      console.error('[cars] KAYAK search failed', { kind: k?.kind ?? 'unknown', status: k?.status ?? null, message: k?.message ?? 'unexpected' });
      return [];
    }
  };

  // Duffel Cars. In test mode only at Duffel Test Drive, the practice
  // supplier, and only with a test token: a live token there would make a
  // real booking possible from a test screen. Never a default city — with
  // no coordinates for the pickup place, Duffel is not asked.
  const fromDuffel = async (): Promise<CarOption[]> => {
    if (!duffel.on) return [];
    const token = process.env.DUFFEL_API_KEY ?? '';
    if (duffel.test && !token.startsWith('duffel_test_')) {
      console.error('[cars] DUFFEL_CARS_MODE is test but the Duffel token is not a test token — not searching');
      sources.duffel = 'failed'; return [];
    }
    const at = duffel.test ? TEST_DRIVE : await tripPlace(ctx, q.get('planId'));
    if (!at) { sources.duffel = 'empty'; return []; }
    const who = await readDriver(ctx.db, ctx.user.id);
    const age = who.ok ? ageOn(who.driver.dateOfBirth, start) : null;
    if (who.ok === false || age === null) {
      needs = who.ok === false ? who.missing : ['date of birth'];
      sources.duffel = 'needs_details'; return [];
    }
    try {
      const found = await duffelSearch({ ...at, pickupDate: start, dropoffDate: end, driver: { age, residenceCountryCode: who.residenceCountryCode } });
      sources.duffel = found.length ? 'ok' : 'empty';
      return found;
    } catch (e) {
      const d = e instanceof DuffelCarsError ? e : null;
      sources.duffel = d?.kind === 'rate_limited' ? 'rate_limited' : 'failed';
      console.error('[cars] Duffel search failed', { kind: d?.kind ?? 'unknown', status: d?.status ?? null });
      return [];
    }
  };

  const lists = await Promise.all([fromKayak(), fromDuffel()]);
  const options = rankCarOptions(mergeCarOptions(lists), party).slice(0, 12);
  const res = NextResponse.json({ enabled: true, test: anyTest, options, partial, sources, ...(needs.length ? { needs } : {}) });
  if (userTrackId !== had) {
    // A session cookie: no max age, so it ends with the browser session.
    res.cookies.set(TRACK_COOKIE, userTrackId, { httpOnly: true, secure: true, sameSite: 'lax', path: '/api/cars' });
  }
  return res;
}

/** The plan's own coordinates, for a member of it; null when it has none. */
async function tripPlace(ctx: { db: import('@supabase/supabase-js').SupabaseClient; user: { id: string } }, planId: string | null) {
  if (!planId || !/^[0-9a-f-]{36}$/i.test(planId)) return null;
  const { data: plan, error } = await ctx.db.from('plans').select('group_id, destination_lat, destination_lng').eq('id', planId).maybeSingle();
  if (error || !plan) return null;
  const { data: member } = await ctx.db.from('group_members').select('user_id').eq('group_id', plan.group_id).eq('user_id', ctx.user.id).maybeSingle();
  if (!member) return null;
  const lat = Number(plan.destination_lat), lng = Number(plan.destination_lng);
  // 0 is finite, and 0,0 is the sea off Africa: a missing coordinate is not one.
  if (plan.destination_lat == null || plan.destination_lng == null || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return null;
  return { latitude: lat, longitude: lng };
}
