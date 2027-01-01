import { NextRequest, NextResponse } from 'next/server';
import { requirePlanMember, isFail } from '@/lib/auth';
import { planState } from '@/lib/itinerary-change-server';
import { changeRight, refusal as changeRefusal } from '@/lib/itinerary-change';
import { z } from 'zod';
import { refusal } from '@/lib/field-errors';
import { replaceItinerary, outcomeMessage } from '@/lib/itinerary-replace';
import { reconcileBookings } from '@/lib/itinerary-bookings';
import { rowFromItem } from '@/lib/contracts/itinerary-item';

const ItemSchema = z.object({
  // 'event' was missing, so a concert could only ever be filed as an
  // activity or a restaurant — and the thing that sells tickets is neither.
  type: z.enum(['flight','hotel','activity','restaurant','transport','event']),
  title: z.string().min(1),
  subtitle: z.string().nullish(),
  booking_mode: z.enum(['reach','ahead','walk_in']).nullish(),
  payment_note: z.string().max(120).nullish(),
  // Whose wish this slot answers, when it answers one.
  because: z.string().max(200).nullish(),
  scheduled_time: z.string().nullish(),
  confirmation_number: z.string().nullish(),
  is_confirmed: z.boolean().nullish(),
  cost_cents: z.number().nullish(),
  venue_website: z.string().url().max(500).nullish(),
  venue_name: z.string().max(200).nullish(),
  sort_order: z.number().nullish(),
});


/**
 * Who may write the whole itinerary, or add to it. The single-line route
 * (…/itinerary/[itemId]) has always held this: the organiser, or somebody on
 * their own, changes the plan; everyone else suggests, and after lock-in even
 * that closes. This route skipped it, so any member could PUT an empty list —
 * wiping the days and cancelling every unmade booking (API review,
 * 2027-01-01). One exception: the FIRST write of a plan with no lines yet and
 * nothing locked, which is the days being written after the vote, on
 * whichever member's phone claimed it (POST /vote {writeDays}).
 */
async function mayWrite(ctx: Exclude<Awaited<ReturnType<typeof requirePlanMember>>, { error: unknown }>, opts: { firstWrite: boolean }) {
  const got = await planState(ctx);
  if ('fail' in got) return { fail: got.fail };
  const st = got.state;
  const right = changeRight({ solo: st.solo, organiser: st.organiser, locked: st.locked, bookedIt: false });
  if (right === 'apply') return { ok: true as const };
  if (opts.firstWrite && !st.locked) {
    const { count, error } = await ctx.db.from('itinerary_items').select('id', { count: 'exact', head: true }).eq('plan_id', st.plan.id);
    if (!error && (count ?? 0) === 0) return { ok: true as const };
  }
  return { fail: NextResponse.json({ code: right, error: changeRefusal(right, st.organiserName) }, { status: 403 }) };
}

// POST /api/plans/[id]/itinerary — add item
export async function POST(req: NextRequest, { params }: { params: { planId: string } }) {
  const ctx = await requirePlanMember(params.planId);
  if (isFail(ctx)) return ctx.error;

  // safeParse, not parse: a throw here surfaces as an opaque 500 and the
  // client cannot tell bad input from a server fault.
  const parsed = ItemSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { ...refusal(parsed.error), details: parsed.error.flatten() },
      { status: 400 }
    );
  }
  const allowed = await mayWrite(ctx, { firstWrite: false });
  if ('fail' in allowed) return allowed.fail;

  // Through the contract, like PUT: honestMode takes "Reach will book this"
  // off a line Reach cannot book, and a confirmation is only ever recorded
  // as one, never trusted as a flag.
  const row = { ...rowFromItem(parsed.data as Record<string, unknown>, parsed.data.sort_order ?? 0), is_confirmed: !!parsed.data.confirmation_number };
  const { data: item, error } = await ctx.db.from('itinerary_items')
    .insert({ plan_id: params.planId, ...row })
    .select().single();
  if (error) {
    console.error('[itinerary] could not add the line', { planId: params.planId, code: error.code });
    return NextResponse.json({ error: "Couldn't add that line — try again." }, { status: 500 });
  }

  return NextResponse.json({ item }, { status: 201 });
}

// PUT /api/plans/[id]/itinerary — replace entire itinerary
export async function PUT(req: NextRequest, { params }: { params: { planId: string } }) {
  const ctx = await requirePlanMember(params.planId);
  if (isFail(ctx)) return ctx.error;

  const body = await req.json().catch(() => null) as { items?: unknown } | null;
  if (!body || !Array.isArray(body.items)) {
    return NextResponse.json({ error: 'The itinerary has to be a list of lines.' }, { status: 400 });
  }
  const items = body.items as Record<string, unknown>[];
  const supabase = ctx.db;

  const allowed = await mayWrite(ctx, { firstWrite: true });
  if ('fail' in allowed) return allowed.fail;

  // The order of these two writes is the whole safety property, so it lives
  // in lib/itinerary-replace.ts with a test that fails if anybody puts the
  // delete back in front of the insert.
  // One shape, defined in lib/contracts/itinerary-item.ts and imported by
  // every layer that touches it. This used to be a hand-written field list,
  // and so did the two in the client — which is how the ticket URL, the
  // venue's website and what is on there each reached the row and never the
  // screen. Adding a fact to the contract now carries it here for free.
  const rows = items.map((item: Record<string, unknown>, idx: number) => ({
    plan_id: params.planId,
    ...rowFromItem(item, idx),
  }));

  // What the lines were, so a booking on one can follow it to its new id.
  const { data: oldLines } = await supabase.from('itinerary_items')
    .select('id, type, title').eq('plan_id', params.planId);

  const outcome = await replaceItinerary(supabase, params.planId, rows, async (toWrite) => {
    let { error } = await supabase.from('itinerary_items').insert(toWrite);
    if (!error) return null;

    // booking_mode and payment_note arrive in a migration. Until it is run,
    // save the days without them rather than losing the whole itinerary —
    // the practical details are worth having, the days are worth more.
    // PostgREST reports a missing column as PGRST204 with "Could not find
    // the 'x' column of 'y' in the schema cache" — not "column does not
    // exist". Matching only the latter meant the fallback never fired and
    // every itinerary save failed outright until the migration was run.
    const missingColumn = error.code === 'PGRST204'
      || /column .* does not exist|could not find the .* column/i.test(error.message || '');
    if (!missingColumn) return error.message || 'insert failed';

    // The venue row a line cites is the newest column. Without it the line
    // cites no row — so nothing on it can be booked by Reach, which is the
    // honest state — and everything else is kept.
    if (/venue_ref/.test(error.message || '')) {
      console.error('[itinerary] saving without the cited venue — run sql/line-venue-ref-2026-11-04.sql');
      toWrite = toWrite.map(({ venue_ref, ...rest }: any) => rest);
      const { error: again } = await supabase.from('itinerary_items').insert(toWrite);
      if (!again) return null;
      if (!/column .* does not exist|could not find the .* column/i.test(again.message || '') && again.code !== 'PGRST204') {
        return again.message || 'insert failed';
      }
      error = again;
    }
    // The venue's photo is the next newest. When it is the one missing,
    // only the picture goes — the practicals stay.
    if (/venue_image/.test(error.message || '')) {
      console.error('[itinerary] saving without venue photos — run sql/place-photos-2026-09-24.sql');
      const { error: again } = await supabase.from('itinerary_items').insert(
        toWrite.map(({ venue_image_url, venue_image_credit, venue_image_of, venue_image_link, venue_ref, ...rest }: any) => rest),
      );
      if (!again) return null;
      if (!/column .* does not exist|could not find the .* column/i.test(again.message || '') && again.code !== 'PGRST204') {
        return again.message || 'insert failed';
      }
    }

    console.error('[itinerary] optional columns missing, saving without them —'
      + ' run sql/itinerary-practicals-2026-09-14.sql,'
      + ' sql/itinerary-because-2026-09-18.sql and sql/place-photos-2026-09-24.sql');
    const { error: retry } = await supabase.from('itinerary_items').insert(
      toWrite.map(({ booking_mode, payment_note, because, venue_image_url, venue_image_credit, venue_image_of, venue_image_link, venue_ref, ...rest }: any) => rest),
    );
    return retry ? (retry.message || 'insert failed') : null;
  });

  if (outcome.status !== 'replaced') {
    console.error('[itinerary] replace did not complete', { plan: params.planId, outcome });
    // Duplicated is not a failure to save — the days are there twice — so it
    // is reported as a conflict to tidy rather than as a save that did not
    // happen.
    return NextResponse.json(
      { error: outcomeMessage(outcome), ...(outcome.status === 'duplicated' ? { duplicated: true } : {}) },
      { status: outcome.status === 'duplicated' ? 409 : 500 },
    );
  }

  const { data: newItems } = await supabase.from('itinerary_items')
    .select('*').eq('plan_id', params.planId).order('sort_order');

  // Every line has a new id now. See lib/itinerary-bookings.ts for why the
  // bookings have to be told, and what happens to one whose line is gone.
  const { data: live } = await supabase.from('bookings')
    .select('id, itinerary_item_id, status').eq('plan_id', params.planId)
    .not('status', 'in', '("failed","cancelled")');
  const { relink, retire } = reconcileBookings(oldLines ?? [], newItems ?? [], live ?? []);
  for (const r of relink) {
    const { error } = await supabase.from('bookings').update({ itinerary_item_id: r.itemId }).eq('id', r.bookingId);
    if (error) console.error('[itinerary] could not move a booking onto its line', { plan: params.planId, booking: r.bookingId, code: error.code });
  }
  if (retire.length) {
    const { error } = await supabase.from('bookings')
      .update({ status: 'cancelled', itinerary_item_id: null }).in('id', retire);
    if (error) console.error('[itinerary] could not retire bookings for removed lines', { plan: params.planId, count: retire.length, code: error.code });
  }

  return NextResponse.json({ itinerary: newItems || [] });
}
