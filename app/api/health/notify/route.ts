// ─── POST /api/health/notify — a scheduled job that failed, told ─────────
// The nightly live end-to-end run (.github/workflows/e2e-nightly.yml) posts
// here when it fails, so its failure reaches the owner by the same email the
// health check uses (sendOwnerNotice), not only as a GitHub notice.
//
// body { source: 'e2e-nightly', run?: <the run's GitHub address>, failed?: n }
// → 200 { sent, recent }   at most one email per source every 6 hours
//
// Protected by CRON_SECRET. Only known sources, and the run address only if
// it is this repository's Actions page.
import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase';
import { sendOwnerNotice } from '@/lib/observe/health-alert';

export const dynamic = 'force-dynamic';

const SOURCES: Record<string, string> = { 'e2e-nightly': 'The nightly live test run' };
const EVERY_HOURS = 6;
const RUN = /^https:\/\/github\.com\/pechevarria6-pixel\/reach-backend\/actions\/runs\/\d+$/;

export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    console.error('[health/notify] CRON_SECRET is not set — refusing to run');
    return NextResponse.json({ error: 'Not authorised' }, { status: 401 });
  }
  if (req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Not authorised' }, { status: 401 });

  const body = await req.json().catch(() => ({})) as { source?: unknown; run?: unknown; failed?: unknown };
  const source = String(body?.source ?? '');
  if (!SOURCES[source]) return NextResponse.json({ error: 'Unknown source' }, { status: 400 });
  const run = typeof body?.run === 'string' && RUN.test(body.run) ? body.run : null;
  const failed = Number.isInteger(body?.failed) ? Number(body.failed) : null;

  // Once per source per window, counted in audit_logs like the refused-key
  // alert. Unable to count: send anyway — an extra email beats silence.
  const db = createServerClient();
  const action = `notify_${source}`;
  const since = new Date(Date.now() - EVERY_HOURS * 3600_000).toISOString();
  const { data, error } = await db.from('audit_logs').select('id').eq('action', action).gte('created_at', since).limit(1);
  if (error) console.error('[health/notify] could not check for a recent notice — sending', { code: error.code });
  else if (data?.length) return NextResponse.json({ sent: false, recent: true });
  const { error: logErr } = await db.from('audit_logs').insert({ action, resource: 'health', success: true });
  if (logErr) console.error('[health/notify] could not record the notice', { code: logErr.code });

  const sent = await sendOwnerNotice(`Reach: ${SOURCES[source].toLowerCase()} failed`, [
    `${SOURCES[source]} failed at ${new Date().toISOString()}${failed !== null ? ` — ${failed} test${failed === 1 ? '' : 's'} failed` : ''}.`,
    run ? `The run: ${run}` : 'See the Actions tab on GitHub for the run.',
    'The tests drive production with the QA accounts; a failure there is usually something a real person would hit too.',
  ]);
  if (!sent.sent) console.error('[health/notify] the notice was not sent', { source, reason: sent.reason });
  return NextResponse.json({ sent: sent.sent, recent: false });
}
