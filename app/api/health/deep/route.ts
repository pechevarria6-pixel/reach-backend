// ─── GET /api/health/deep — does Reach actually work right now ───────────
// REACH-PRODUCT-FIXES-BUILD.md, Phase 1. Every probe makes the cheapest real,
// authenticated call the app itself makes — not a listing, not a key-shape
// check. The scheduled check passed 44 times while the AI key was refused on
// every trip (2026-12-19 to 12-31) because its AI probe listed models, which
// the app never does. This one sends a one-token message to each model the
// trip planner calls.
//
//   database  one small read                                   critical
//   ai        a one-token message, each production model       critical
//   stripe    the balance, whose livemode must match
//             STRIPE_EXPECTED_MODE (test until the owner says)  critical
//   duffel, liteapi, email, kayak — when configured             not critical
//
// → 200 { status: 'ok' | 'degraded', results }   → 503 { status: 'down', results }
// Never cached. Details are safeDetail only: an error's name and status,
// never its message or an address, either of which can hold a key.
//
// Alerts: the last status is kept in health_state (sql/fix-1-health.sql) and
// nextAlert decides: one email when it gets worse, a reminder every 6 hours
// while it stays bad, one on recovery. The route sends them itself, so an
// alert does not depend on GitHub noticing. ?dry=1 checks and sends nothing.
//
// Protected by CRON_SECRET, like /api/health/providers.
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { runProbes, nextAlert } from '@/lib/observe/probes';
import { deepProbes, noticeLines } from '@/lib/observe/deep-health';
import { readHealthState, writeHealthState } from '@/lib/observe/health-state';
import { sendOwnerNotice } from '@/lib/observe/health-alert';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

function authorised(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error('[health/deep] CRON_SECRET is not set — refusing to run');
    return false;
  }
  return req.headers.get('authorization') === `Bearer ${secret}`;
}

export async function GET(req: NextRequest) {
  if (!authorised(req)) return NextResponse.json({ error: 'Not authorised' }, { status: 401 });
  const dry = req.nextUrl.searchParams.get('dry') === '1';

  const { status, results } = await runProbes(deepProbes());
  const now = new Date();

  // Alerting. With the database itself down the state cannot be read, and
  // the scheduled run failing is then the alert.
  let alerted: 'alert' | 'recovered' | 'none' | 'off' = 'off';
  if (!dry) {
    const db = createServerClient();
    const prev = await readHealthState(db);
    if (prev) {
      const decision = nextAlert(prev, status, now.getTime());
      alerted = decision;
      if (decision !== 'none') {
        const subject = decision === 'recovered' ? 'Reach health: recovered' : `Reach health: ${status === 'down' ? 'DOWN' : 'degraded'} — ${results.filter(r => !r.ok).map(r => r.name).join(', ')}`;
        const sent = await sendOwnerNotice(subject, noticeLines(decision, status, results, now));
        if (!sent.sent) console.error('[health/deep] the notice was not sent', { decision, reason: sent.reason });
      }
      await writeHealthState(db, status, decision === 'alert' ? now : null, now);
    }
  }
  if (status !== 'ok') console.error('[health/deep]', status, results.filter(r => !r.ok).map(r => `${r.name}:${r.detail}`));

  return NextResponse.json({ status, results, alerted, dry, at: now.toISOString() }, {
    status: status === 'down' ? 503 : 200,
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}
