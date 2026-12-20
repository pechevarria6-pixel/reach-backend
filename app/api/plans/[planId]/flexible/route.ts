// ─── GET /api/plans/[planId]/flexible — cheaper flights on nearby days ──
// Tester item 12. What every flight on this trip would cost starting a day or
// two either side, against the same search on the trip's own dates. See
// lib/booking/flex-dates.ts. Members of the trip only, and counted: each
// call is several searches at the airline's end.
import { NextRequest, NextResponse } from 'next/server';
import { requirePlanMember, isFail } from '@/lib/auth';
import { flightOptions } from '@/lib/booking/providers/flights.duffel';
import { cheaperDays, flexDaysFor, onDates } from '@/lib/booking/flex-dates';
import { readParty, expectedFor } from '@/lib/booking/reprice';
import { resized } from '@/lib/booking/resize';
import { allowance } from '@/lib/rate-limit';
import { today } from '@/lib/calendar';
import type { BookingItemRequest } from '@/lib/booking/types';

const PER_HOUR = 12;

export async function GET(_req: NextRequest, { params }: { params: { planId: string } }) {
  const ctx = await requirePlanMember(params.planId);
  if (isFail(ctx)) return ctx.error;
  const plan = ctx.plan as { start_date?: string | null; end_date?: string | null; type?: string | null };
  if (!plan.start_date || !plan.end_date || plan.type === 'restaurant') {
    return NextResponse.json({ days: [], why: 'This trip has no dates to move yet.' });
  }

  const used = await allowance(ctx.db, ctx.user.id, 'flex_dates', PER_HOUR);
  if (!used.allowed) {
    return NextResponse.json({ error: `That's a lot of checking for one hour — try again in ${used.retryAfterMinutes} minutes.` }, { status: 429 });
  }
  const { error: uncounted } = await ctx.db.from('audit_logs').insert({ user_id: ctx.user.id, action: 'flex_dates', resource: 'plans', resource_id: params.planId, success: true });
  if (uncounted) console.error('[flexible] could not count the search', { planId: params.planId, code: uncounted.code });

  // Every flight still to buy: one per departure airport.
  const { data: rows, error } = await ctx.db.from('bookings')
    .select('id, plan_id, vertical, status, request_payload')
    .eq('plan_id', params.planId).eq('vertical', 'flight').in('status', ['quoted', 'awaiting_approval']);
  if (error) {
    console.error('[flexible] could not read the flights', { planId: params.planId, code: error.code });
    return NextResponse.json({ error: "Couldn't read this trip's flights just now." }, { status: 500 });
  }
  if (!rows?.length) return NextResponse.json({ days: [], why: 'There are no flights to price on this trip yet.' });
  const going = await readParty(ctx.db, ctx.plan, params.planId);
  if (!going) {
    console.error('[flexible] could not read who is going', { planId: params.planId });
    return NextResponse.json({ error: "Couldn't check who is going just now." }, { status: 500 });
  }
  const requests = rows
    .map(r => resized(r.request_payload as BookingItemRequest & Record<string, unknown>, expectedFor(going)(r)))
    .filter(r => r?.flight?.departDate) as BookingItemRequest[];
  const seats = requests.reduce((n, r) => n + (r.party ?? r.flight?.seats ?? 1), 0);

  const cheapest = async (r: BookingItemRequest, to?: { start: string; end: string }) => {
    const flight = to ? onDates(r.flight!, plan.start_date!, to) : { ...r.flight!, offerKey: undefined, fareTerms: undefined };
    const found = await flightOptions({ ...r, flight }, 1).catch(() => ({ options: [] as { priceCents?: number | null }[] }));
    return found.options[0]?.priceCents ?? null;
  };
  const days = flexDaysFor(plan.start_date, plan.end_date, shiftDay(today(), 1));
  const [here, ...priced] = await Promise.all([
    Promise.all(requests.map(r => cheapest(r))),
    ...days.map(d => Promise.all(requests.map(r => cheapest(r, d)))),
  ]);
  const found = cheaperDays({ here, seats, days: days.map((d, i) => ({ ...d, prices: priced[i] })) });
  return NextResponse.json({
    days: found,
    // Said either way, so an empty list reads as looked-and-none, not broken.
    why: here.some(c => c === null) ? "Couldn't price the flights on your own dates to compare." : found.length ? null : 'Your dates are already as cheap as the days either side.',
    checked: days.length,
  });
}

function shiftDay(day: string, by: number) {
  return new Date(Date.parse(`${day}T12:00:00Z`) + by * 86_400_000).toISOString().slice(0, 10);
}
