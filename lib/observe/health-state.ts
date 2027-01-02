// ─── The last health status, and when the owner was last told ────────────
// One row in health_state (sql/fix-1-health.sql). Fails soft: before the
// migration runs, read says so once and the caller sends nothing — better no
// email than one on every scheduled run.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AlertState, HealthStatus } from './probes.ts';

export const HEALTH_MIGRATION = 'sql/fix-1-health.sql';

const missing = (code: unknown) => code === '42P01' || code === 'PGRST205' || code === 'PGRST202';

export async function readHealthState(db: SupabaseClient): Promise<AlertState | null> {
  const { data, error } = await db.from('health_state').select('status, last_alert_at').eq('id', 1).maybeSingle();
  if (error) {
    if (missing(error.code)) console.error(`[health/deep] health_state is not there yet — run ${HEALTH_MIGRATION}; no alert emails until it is`);
    else console.error('[health/deep] could not read health_state', { code: error.code });
    return null;
  }
  const status = (['ok', 'degraded', 'down'] as const).find(s => s === data?.status) ?? 'ok';
  return { status, lastAlertAt: data?.last_alert_at ? Date.parse(data.last_alert_at) : null };
}

export async function writeHealthState(db: SupabaseClient, status: HealthStatus, alertedAt: Date | null, now: Date = new Date()): Promise<void> {
  const row: Record<string, unknown> = { id: 1, status, updated_at: now.toISOString() };
  if (alertedAt) row.last_alert_at = alertedAt.toISOString();
  const { error } = await db.from('health_state').upsert(row, { onConflict: 'id' });
  if (error) console.error('[health/deep] could not save health_state', { code: error.code });
}
