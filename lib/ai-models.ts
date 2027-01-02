// ─── The models trip planning calls, in one place ────────────────────────
// The generator (app/api/trips/generate) and the deep health check
// (app/api/health/deep) both read these, so the check always probes the
// models the app actually calls — a model retired or refused on its own is
// caught, not only a dead key. See the generator for why each was chosen.

/** Stage 1: names the three trips and estimates costs, while somebody waits. */
export const FAST_MODEL = 'claude-haiku-4-5';
/** Stage 2: writes the day-by-day plan somebody will follow. */
export const QUALITY_MODEL = 'claude-sonnet-5';

export const TRIP_MODELS = [FAST_MODEL, QUALITY_MODEL] as const;
