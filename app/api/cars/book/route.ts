// ─── POST /api/cars/book — quote, then book, a car Reach books itself ────
// REACH-KAYAK-AND-EXPEDIA-BUILD.md, Part C (Duffel Cars).
//
// body { planId, rateId, acceptedCents?, confirm? }
//   confirm absent: quote only → 200 { status: 'quoted', quote }
//   confirm true:   quote again, then book → 200 { status: 'confirmed', booking }
// → 409 { code: 'price_changed', quote }  the quote is above what they saw by
//   more than $25 or 5% (the same rule as every other booking, priceRose);
//   they are asked again and answer with acceptedCents = the new total.
// → 409 { code: 'not_bookable' }  paid at booking ('prepaid' / 'guarantee'):
//   shown, never booked here, until the owner settles how that is charged.
// → 422 { code: 'needs_details', needs }  the driver's own details are missing.
// → 503 before sql/cars-2027-01-02.sql has run — and Duffel is never asked.
//
// Only 'postpaid' rates: paid at the counter, no card, nothing through
// Reach. The row is written first (unique per quote), so a double tap
// cannot book twice; the price is kept in the row's details, never as
// price_cents, because the group owes Reach nothing for it.
import { NextRequest, NextResponse } from 'next/server';
import { requirePlanMember, isFail } from '@/lib/auth';
import { carsFor, carsMode } from '@/lib/cars/access';
import { readDriver } from '@/lib/cars/driver';
import { priceRose } from '@/lib/booking/approval';
import { stampedPayload } from '@/lib/booking/test-mode';
import { DuffelCarsError, bookCar, quoteCar, type CarQuote } from '@/lib/providers/duffel-cars';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MIGRATION = 'sql/cars-2027-01-02.sql';
const usd = (c: number) => `$${(c / 100).toFixed(2)}`;

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as { planId?: unknown; rateId?: unknown; acceptedCents?: unknown; confirm?: unknown; itemId?: unknown };
  const planId = String(body?.planId ?? ''), rateId = String(body?.rateId ?? '');
  // The plan's rental-car line this is for, so the trip shows it against that line.
  const itemId = /^[0-9a-f-]{36}$/i.test(String(body?.itemId ?? '')) ? String(body.itemId) : null;
  if (!planId || !rateId) return NextResponse.json({ error: 'Pick a car first.' }, { status: 400 });

  const ctx = await requirePlanMember(planId);
  if (isFail(ctx)) return ctx.error;
  const duffel = carsFor(carsMode(process.env.DUFFEL_CARS_MODE), ctx.user.email);
  if (!duffel.on) return NextResponse.json({ error: "Reach can't book cars yet — use the search link to book one." }, { status: 404 });
  if (duffel.test && !(process.env.DUFFEL_API_KEY ?? '').startsWith('duffel_test_')) {
    console.error('[cars] DUFFEL_CARS_MODE is test but the Duffel token is not a test token — refusing to book');
    return NextResponse.json({ error: "Car booking isn't available just now." }, { status: 503 });
  }

  const who = await readDriver(ctx.db, ctx.user.id);
  if (who.ok === false) {
    if (who.notMigrated) return NextResponse.json({ error: "Car booking isn't switched on yet." }, { status: 503 });
    return NextResponse.json({ code: 'needs_details', needs: who.missing, error: `Before a rental company can book this, add your ${who.missing.join(', ')}.` }, { status: 422 });
  }

  let quote: CarQuote;
  try { quote = await quoteCar(rateId); }
  catch (e) {
    const d = e instanceof DuffelCarsError ? e : null;
    console.error('[cars] quote failed', { kind: d?.kind ?? 'unknown', status: d?.status ?? null });
    return NextResponse.json({ error: d?.kind === 'refused' ? 'That car is no longer available — search again.' : "The rental company didn't answer — try again in a moment." }, { status: 502 });
  }
  if (quote.paymentType !== 'postpaid') {
    return NextResponse.json({ code: 'not_bookable', quote, error: "This one is paid when it's booked, which Reach can't do yet. Pick one you pay at the counter, or book it on the company's site." }, { status: 409 });
  }
  const accepted = Number(body?.acceptedCents);
  if (Number.isFinite(accepted) && accepted > 0 && priceRose(accepted, quote.totalPriceCents)) {
    return NextResponse.json({ code: 'price_changed', quote, error: `The price went up from ${usd(accepted)} to ${usd(quote.totalPriceCents)}. Still book it?` }, { status: 409 });
  }
  if (body?.confirm !== true) return NextResponse.json({ status: 'quoted', quote });

  // The row first: unique per quote (bookings_car_quote_once), so the second
  // tap of a double tap stops here and never reaches Duffel.
  const plan = ctx.plan as { group_id?: string | null };
  const detail = `${[quote.carName, quote.supplier].filter(Boolean).join(' · ')} — ${usd(quote.totalPriceCents)} ${quote.currency}, paid at the counter`;
  const { data: row, error: made } = await ctx.db.from('bookings').insert({
    plan_id: planId, group_id: plan.group_id ?? null, booked_by: ctx.user.id,
    vertical: 'car', provider: 'duffel', mode: 'native', status: 'pending',
    price_cents: null, currency: quote.currency, detail, ...(itemId ? { itinerary_item_id: itemId } : {}),
    request_payload: { quote_id: quote.quoteId, rate_id: rateId, total_cents: quote.totalPriceCents, payment_type: quote.paymentType },
  }).select('id').single();
  if (made || !row) {
    if (made?.code === '23514' || made?.code === '42P01') {
      console.error(`[cars] bookings cannot hold a car yet — run ${MIGRATION}`, { code: made.code });
      return NextResponse.json({ error: "Car booking isn't switched on yet." }, { status: 503 });
    }
    if (made?.code === '23505') return NextResponse.json({ error: 'This car is already being booked.' }, { status: 409 });
    console.error('[cars] could not record the booking before asking Duffel', { code: made?.code ?? 'none' });
    return NextResponse.json({ error: "That couldn't be started just now — nothing was booked." }, { status: 500 });
  }

  try {
    const b = await bookCar(quote.quoteId, who.driver);
    const ok = b.status === 'confirmed';
    const { error: saved } = await ctx.db.from('bookings').update({
      status: ok ? 'confirmed' : 'failed', provider_ref: b.bookingId || null,
      response_payload: stampedPayload({ reference: b.reference, status: b.status, total_cents: b.totalPriceCents }, 'duffel'),
      ...(ok ? {} : { error: `Duffel answered ${b.status || 'without a status'}` }),
      updated_at: new Date().toISOString(),
    }).eq('id', row.id);
    if (saved) console.error('[cars] booked with Duffel, and the row could not be updated', { id: row.id, code: saved.code, ref: b.bookingId });
    if (!ok) return NextResponse.json({ error: "The rental company didn't confirm it. Nothing is booked — try another car." }, { status: 502 });
    return NextResponse.json({ status: 'confirmed', booking: { id: row.id, reference: b.reference, detail } });
  } catch (e) {
    const d = e instanceof DuffelCarsError ? e : null;
    // No answer is not a refusal: the car may well be booked.
    const unknown = d?.kind === 'unreachable';
    const { error: marked } = await ctx.db.from('bookings').update({
      status: unknown ? 'pending' : 'failed', error: (d?.message ?? 'unexpected').slice(0, 200), updated_at: new Date().toISOString(),
    }).eq('id', row.id);
    if (marked) console.error('[cars] could not mark the booking after it failed', { id: row.id, code: marked.code });
    console.error('[cars] booking failed', { id: row.id, kind: d?.kind ?? 'unknown', status: d?.status ?? null });
    return NextResponse.json({
      error: unknown ? "We didn't hear back, so it may be booked. Check your email from the rental company before booking another."
        : d?.kind === 'fraud' ? d.message : "The rental company couldn't book it. Nothing is booked — try another car.",
    }, { status: 502 });
  }
}
