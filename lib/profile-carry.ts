// ─── What the profile quiz already answered, for the trip quiz ───────────
// Testers, 2026-12-02: somebody who had finished the quiz was asked it again
// when they planned a trip. The trip quiz carried answers only from the
// group's last plan, never from the person, so "How much plan do you like?"
// came back as "What kind of days are these?", and "No way, José" came back
// as itself, on every trip.
//
// Two questions are the same question. The rest (what the trip is about,
// where you sleep, the budget) are about the trip and are still asked.
import { isWeatherNoGo, CLIMATE_CHECKS_ENABLED } from './weather-no-go.ts';

const PLAN_TO_PACE: Record<string, string> = {
  wing: 'spontaneous', loose: 'relaxed', daily: 'balanced', full: 'packed', hourly: 'packed',
};
const DISLIKE_TO_NOWAY: Record<string, string> = {
  'big crowds': 'crowded', 'early mornings': 'earlyMornings', 'cold weather': 'coldWeather', camping: 'camping',
};

export interface Carried {
  pace?: string;
  noWayJose?: string[];
  /** They worked through the hard nos, so an empty list is an answer too. */
  noWayAnswered?: boolean;
  [k: string]: unknown;
}

type ProfileQuiz = {
  version?: number | null;
  answers?: {
    plan?: string | string[] | null; dislikes?: string[] | null;
    no_way_text?: string | null; skipped?: string[] | null;
  } | null;
} | null | undefined;

/** Null until the quiz has been worked through: half an answer is asked again. */
export function knownFromProfile(quiz: ProfileQuiz): Carried | null {
  if (quiz?.version !== 3) return null;
  const a = quiz.answers ?? {};
  const skipped = new Set(a.skipped ?? []);
  const known: Carried = {};

  // Picks that point at different paces are asked, not averaged into one
  // nobody chose.
  const picks = Array.isArray(a.plan) ? a.plan : a.plan ? [a.plan] : [];
  const paces = [...new Set(picks.map(p => PLAN_TO_PACE[p]).filter(Boolean))];
  if (!skipped.has('plan') && paces.length === 1) known.pace = paces[0];

  if (!skipped.has('no_way')) {
    known.noWayAnswered = true;
    const typed = (a.no_way_text ?? '').trim();
    const nos = [...(a.dislikes ?? []), ...(typed ? [typed] : [])]
      .map(d => DISLIKE_TO_NOWAY[d.toLowerCase().trim()] ?? `custom:${d}`)
      .filter(n => CLIMATE_CHECKS_ENABLED || !isWeatherNoGo(n));
    if (nos.length) known.noWayJose = [...new Set(nos)];
  }
  return Object.keys(known).length ? known : null;
}

/** The last plan's answers with this person's own on top; hard nos add up. */
export function carry(fromPlan: Carried | null, fromProfile: Carried | null): Carried | null {
  if (!fromPlan || !fromProfile) return fromPlan ?? fromProfile;
  const nos = [...new Set([...(fromPlan.noWayJose ?? []), ...(fromProfile.noWayJose ?? [])])];
  return { ...fromPlan, ...fromProfile, ...(nos.length ? { noWayJose: nos } : {}) };
}
