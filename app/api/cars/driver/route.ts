// ─── POST /api/cars/driver — the country the driver lives in ─────────────
// Asked once, the first time a rental company needs it to price a car, and
// kept on the person's own row. Only ever their own.
// body { residenceCountryCode: "US" }  → 200 { ok: true }
import { NextRequest, NextResponse } from 'next/server';
import { requireUser, isFail } from '@/lib/auth';

const MIGRATION = 'sql/cars-2027-01-02.sql';

export async function POST(req: NextRequest) {
  const ctx = await requireUser();
  if (isFail(ctx)) return ctx.error;
  const body = await req.json().catch(() => ({})) as { residenceCountryCode?: unknown };
  const code = String(body?.residenceCountryCode ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return NextResponse.json({ error: 'Pick the country you live in.' }, { status: 400 });
  const { error } = await ctx.db.from('users').update({ residence_country_code: code }).eq('id', ctx.user.id);
  if (error) {
    if (error.code === '42703') {
      console.error(`[cars] users.residence_country_code is not there yet — run ${MIGRATION}`);
      return NextResponse.json({ error: "Car booking isn't switched on yet." }, { status: 503 });
    }
    console.error("[cars] could not save the driver's country", { code: error.code });
    return NextResponse.json({ error: "That couldn't be saved just now — try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
