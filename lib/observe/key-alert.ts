// ─── Our own key refused: tell somebody, from the request that found it ──
// On 2026-12-19 the AI key was revoked and every trip idea and itinerary
// failed with "the problem is on our side". The scheduled providers check
// (/api/health/alert from GitHub) went on reporting success for twelve days,
// so the first anybody heard of it was a test run by hand. This does not
// wait for a schedule: the request that meets the refusal sends the alert.
//
// Once per provider per ALERT_EVERY_HOURS, counted in audit_logs. Two people
// meeting it at the same moment can send two emails; that is the right side
// to err on for an outage.
import type { SupabaseClient } from '@supabase/supabase-js';
import { sendHealthAlert } from './health-alert.ts';

export const ALERT_EVERY_HOURS = 6;
const ACTION = 'key_refused_alert';

export async function alertKeyRefused(
  db: SupabaseClient, p: { userId: string; provider: string; detail: string }, now: Date = new Date(),
  send: typeof sendHealthAlert = sendHealthAlert,
): Promise<'sent' | 'recent' | 'failed'> {
  const since = new Date(now.getTime() - ALERT_EVERY_HOURS * 3600_000).toISOString();
  const { data, error } = await db.from('audit_logs').select('id')
    .eq('action', ACTION).eq('resource', p.provider).gte('created_at', since).limit(1);
  // Unable to count: send anyway. An extra email beats a silent outage.
  if (error) console.error('[key-alert] could not check for a recent alert — sending', { code: error.code });
  else if (data?.length) return 'recent';
  const { error: logErr } = await db.from('audit_logs').insert({ user_id: p.userId, action: ACTION, resource: p.provider, success: true });
  if (logErr) console.error('[key-alert] could not record the alert', { code: logErr.code });
  const sent = await send([{ provider: p.provider, status: 'key refused', detail: p.detail }], now);
  if (!sent.sent) console.error('[key-alert] the alert was not sent', { provider: p.provider, reason: sent.reason });
  return sent.sent ? 'sent' : 'failed';
}
