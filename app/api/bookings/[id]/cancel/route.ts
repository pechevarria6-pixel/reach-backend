// ─── POST /api/bookings/[id]/cancel — actually undo it ──────────────────
// Reach could book a flight and could not unbook it. The provider interface
// was quote and book, for every lane, with nothing to undo anything — so the
// only way to tidy a duplicate order was to mark our own row 'cancelled',
// which changes exactly nothing at the airline. The row said cancelled and
// the seat was still bought and still paid for.
//
// That is the worst shape a booking bug can take: the app and the world
// disagreeing, with the app the more comforting of the two.
//
// Two steps, because a refund is rarely the whole fare:
//
//   POST  {}                  → what you would get back, and nothing changes
//   POST  { confirm: true }   → it is cancelled, and the row says so
//
// Nobody should cancel a flight without being told first what it costs them.
import { NextRequest, NextResponse } from 'next/server';
import { isOrderId } from '@/lib/booking/duffel-map';
import { requirePlanMember, isFail } from '@/lib/auth';
import { createServerClient } from '@/lib/supabase';
import { cancelDuffelOrder } from '@/lib/booking/providers/flights.duffel';
import { cancelLiteapiBooking } from '@/lib/booking/providers/hotels.liteapi';
import { tableProviderNamed } from '@/lib/booking/registry';
import { cancelStep, reserveUnknown, type TableRow } from '@/lib/booking/tables/flow';
import { supabaseTableStore } from '@/lib/reservations/reserve-store';
import { report } from '@/lib/report';
import { isOrganiser } from '@/lib/trip-vote';

/** What each lane can undo, and what to say when it cannot. */
const CANNOT: Record<string, string> = {
  restaurant: 'That table was booked on the restaurant’s own site, so it is cancelled there. Their number and link are on the plan.',
  // Plainly, because "yet" read as a promise that it soon would: Reach has no
  // way to cancel a room, and whether it can be cancelled at all is the
  // hotel's policy, not ours. The same sentence a swap of a booked room gets
  // (CANNOT_CANCEL in lib/itinerary-bookings.ts).
  hotel: "Reach can't cancel this room for you — the hotel's confirmation email says how, and whether its policy allows it.",
  activity: 'Reach cannot cancel this one yet — the booking page it came from can.',
  event: 'Tickets are refunded by whoever sold them, under their own policy.',
};

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const db = createServerClient();
  const body = await req.json().catch(() => ({}));
  const confirm = body?.confirm === true;

  const { data: booking, error } = await db
    .from('bookings')
    .select('id, plan_id, vertical, mode, provider, provider_ref, status, price_cents, redirect_url, detail, request_payload, response_payload, approved_at, updated_at')
    .eq('id', params.id)
    .maybeSingle();
  if (error) {
    console.error('[cancel] could not read the booking', { id: params.id, code: error.code });
    return NextResponse.json({ error: 'We could not check that booking just now.' }, { status: 500 });
  }
  if (!booking) return NextResponse.json({ error: 'Booking not found' }, { status: 404 });

  // Only somebody on the trip, same as everywhere else money is involved.
  const ctx = await requirePlanMember(booking.plan_id as string);
  if (isFail(ctx)) return ctx.error;

  if (booking.status === 'cancelled') {
    return NextResponse.json({ status: 'cancelled', alreadyCancelled: true });
  }

  // A table Reach booked on Yelp or OpenTable is cancelled on that platform,
  // through the same two steps, by the table steps themselves
  // (lib/booking/tables/flow.ts cancelStep): a table still held for a card is
  // asked about first, one the platform already let go has nothing to cancel,
  // and one whose booking never answered (reserveUnknown(booking)) may be
  // booked under their name — never "it was booked on the restaurant's own
  // site". This is the one way to cancel a table; there is no other route.
  if (booking.vertical === 'restaurant' && (booking.mode === 'native' || reserveUnknown(booking))) {
    const a = await cancelStep({
      row: booking as unknown as TableRow,
      table: null,
      bookedOn: tableProviderNamed(booking.provider),
      solo: false,
      userId: ctx.user.id,
      store: supabaseTableStore(db, null).flow,
      report: (message, extra) => report(new Error(message), { where: 'bookings/cancel', extra }),
    }, confirm);
    if (a.status >= 500) console.error('[cancel] the platform did not cancel the table', { id: params.id, provider: booking.provider, confirm, code: a.body.code });
    // The restaurant's link and number are on the plan already; Reach took no money for a table.
    const { handoff: _handoff, ...body } = a.body;
    return NextResponse.json(a.status === 200 ? { refundCents: 0, currency: 'USD', ...body } : body, { status: a.status });
  }

  // A flight or a room Reach bought is everybody's money, so cancelling it is
  // the organiser's (or a solo traveller's). Anyone on the trip may still ask
  // what it would give back.
  if (confirm && (booking.vertical === 'flight' || booking.vertical === 'hotel')) {
    const { count } = await db.from('group_members').select('user_id', { count: 'exact', head: true }).eq('group_id', (ctx.plan as { group_id?: string }).group_id ?? '');
    const solo = (count ?? 0) <= 1;
    if (!solo && !isOrganiser({ role: ctx.role, createdBy: (ctx.plan as { created_by?: string | null }).created_by ?? null, userId: ctx.user.id })) {
      return NextResponse.json({ error: 'Whoever set this trip up can cancel it. Ask them, or suggest it on the plan.' }, { status: 403 });
    }
  }

  // A room Reach booked is cancelled with LiteAPI, the same two steps
  // (2027-01-01: Reach used to be able to book a room and not unbook it).
  if (booking.vertical === 'hotel' && booking.provider === 'liteapi' && booking.mode === 'native' && booking.provider_ref) {
    const result = await cancelLiteapiBooking(String(booking.provider_ref), { confirm });
    if (result.status === 'failed') {
      console.error('[cancel] the hotel refused', { id: params.id, confirm, error: result.error });
      return NextResponse.json({ error: result.error ?? 'That room could not be cancelled.' }, { status: 502 });
    }
    if (result.status === 'quoted') {
      return NextResponse.json({
        status: 'quoted',
        // Only a figure the hotel's policy gave; absent means its policy decides.
        ...(typeof result.refundCents === 'number' ? { refundCents: result.refundCents } : { refundUnknown: true }),
        currency: result.currency ?? 'USD', paidCents: booking.price_cents ?? null,
      });
    }
    const { error: marked } = await db.from('bookings')
      .update({ status: 'cancelled', updated_at: new Date().toISOString() }).eq('id', params.id);
    if (marked) {
      console.error('[cancel] the hotel cancelled it and the row still says otherwise', { id: params.id, code: marked.code });
      return NextResponse.json({ status: 'cancelled', refundCents: result.refundCents ?? null, currency: result.currency ?? 'USD',
        warning: 'It is cancelled with the hotel, but we could not update your plan — it may still show as booked.' });
    }
    return NextResponse.json({ status: 'cancelled', refundCents: result.refundCents ?? null, currency: result.currency ?? 'USD' });
  }

  // Only Duffel can be undone from here today. Saying which lane cannot,
  // and where it can be, beats a generic refusal — the whole point of this
  // route is that somebody is trying to undo something and needs it done.
  if (booking.provider !== 'duffel' || !booking.provider_ref) {
    return NextResponse.json(
      { error: CANNOT[String(booking.vertical)] ?? 'Reach cannot cancel this one yet.' },
      { status: 400 },
    );
  }

  // Duffel's order id, not the airline's booking reference. provider_ref
  // holds the reference ("MHW2Y3") because that is what a traveller reads,
  // and sending it as order_id earned Duffel's "does not exist" — which was
  // then read as proof two orders were orphaned. It proved nothing.
  const payload = (booking.response_payload ?? {}) as { orderId?: string };
  const orderId = payload.orderId || (isOrderId(booking.provider_ref) ? String(booking.provider_ref) : null);
  if (!orderId) {
    return NextResponse.json({ error: "We don't hold the airline's order number for this one, so it can't be cancelled from here." }, { status: 400 });
  }
  const result = await cancelDuffelOrder(orderId, { confirm });

  if (result.status === 'failed') {
    // The provider has already logged why. This records which booking it
    // was about, because "could not be cancelled" in a log with no id is a
    // sentence nobody can act on.
    console.error('[cancel] the airline refused', {
      id: params.id, order: booking.provider_ref, confirm, error: result.error,
    });
    return NextResponse.json({ error: result.error ?? 'That booking could not be cancelled.' }, { status: 502 });
  }

  // Priced, not cancelled. Nothing has changed anywhere.
  if (result.status === 'quoted') {
    return NextResponse.json({
      status: 'quoted',
      refundCents: result.refundCents ?? 0,
      currency: result.currency ?? 'USD',
      paidCents: booking.price_cents ?? null,
    });
  }

  // Cancelled at the airline. Record it — and if this write fails, say so
  // loudly rather than reporting success: the seat is genuinely gone and a
  // row still reading 'confirmed' is the disagreement this route exists to
  // prevent, only in the other direction.
  const { error: marked } = await db
    .from('bookings')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('id', params.id);
  if (marked) {
    console.error('[cancel] the airline cancelled it and the row still says otherwise', {
      id: params.id, order: booking.provider_ref, code: marked.code,
    });
    return NextResponse.json({
      status: 'cancelled',
      refundCents: result.refundCents ?? 0,
      currency: result.currency ?? 'USD',
      warning: 'It is cancelled with the airline, but we could not update your plan — it may still show as booked.',
    });
  }

  return NextResponse.json({
    status: 'cancelled',
    refundCents: result.refundCents ?? 0,
    currency: result.currency ?? 'USD',
  });
}
