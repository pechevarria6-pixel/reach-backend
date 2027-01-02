// ─── GET /api/plans/[planId]/stay-links — where else this stay can be booked ─
// When Reach cannot book the room, the person is handed every site that can,
// as searches for this trip (lib/stay-links.ts). Built here rather than in
// the browser so the Expedia Group affiliate switch and IDs stay on the
// server (REACH-KAYAK-AND-EXPEDIA-BUILD.md, Part A).
//
// → 200 { links: StayLink[] }   empty when the plan has no place yet
import { NextResponse } from 'next/server';
import { requirePlanMember, isFail } from '@/lib/auth';
import { staySearchLinks, placeFor } from '@/lib/stay-links';
import { dayWhere, today } from '@/lib/calendar';

export async function GET(_req: Request, { params }: { params: { planId: string } }) {
  const ctx = await requirePlanMember(params.planId);
  if (isFail(ctx)) return ctx.error;
  const plan = ctx.plan as {
    group_id?: string | null; destination_city?: string | null; destination_country?: string | null;
    destination_lng?: number | null; start_date?: string | null; end_date?: string | null;
  };
  // "City, Country", as a partner's own search box takes it. The country is
  // stored as a code (US, MX) and no state is kept, so the code is spelled
  // out: "Oaxaca, Mexico".
  const where = placeFor(plan.destination_city, plan.destination_country);
  if (!where) return NextResponse.json({ links: [] });

  let party: number | null = null;
  if (plan.group_id) {
    const { count, error } = await ctx.db.from('group_members').select('user_id', { count: 'exact', head: true }).eq('group_id', plan.group_id);
    if (error) console.error('[stay-links] could not count the group', { planId: params.planId, code: error.code });
    else party = count ?? null;
  }
  const localToday = typeof plan.destination_lng === 'number' ? dayWhere(plan.destination_lng) : today();
  const links = staySearchLinks({ location: where, checkin: plan.start_date ?? null, checkout: plan.end_date ?? null, adults: party }, localToday);
  return NextResponse.json({ links });
}

