// ─── Moments: a long weekend worth planning, for a group that has nothing on it ─
// The Home "Moment" card (REACH-DESIGN-REFRESH-2026-12-31): at most one, and
// only when every word on it is something Reach holds.
//
//   · The date is a US federal holiday, worked out from the rules in
//     5 U.S.C. 6103, observed as OPM observes them (a Saturday holiday on the
//     Friday before, a Sunday one on the Monday after). Only the ones that
//     make a long weekend count: observed on a Monday or a Friday, and
//     Thanksgiving, Thursday to Sunday.
//   · Only for somebody whose own location says they are in the US. No
//     country, no card — a US holiday told to somebody in Lisbon is a claim
//     about their calendar that is not true.
//   · Three to eight weeks away: far enough to plan, near enough to matter.
//   · For a group of two or more with no live plan on those days.
//   · The line under it says only what Reach recorded: the group's last trip
//     in Reach, else the reader's own answer to "When did you last see this
//     group?" with the month they gave it, else that nothing is planned.
//
// Pure: no clock, no fetch. The caller passes today and the facts.

export type YMD = string; // YYYY-MM-DD, the person's own day (lib/calendar.ts)

export interface Holiday {
  key: string;
  name: string;
  /** The day itself. */
  date: YMD;
  /** The day it is observed (OPM): a weekend holiday moves to Friday or Monday. */
  observed: YMD;
}

export interface LongWeekend extends Holiday {
  /** First and last day of the long weekend. */
  start: YMD;
  end: YMD;
  nights: number;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number): YMD => `${y}-${pad(m)}-${pad(d)}`;
const toUtc = (s: YMD) => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = (t: number): YMD => { const d = new Date(t); return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
export const addDays = (s: YMD, n: number): YMD => fromUtc(toUtc(s) + n * 86400000);
export const daysBetween = (a: YMD, b: YMD) => Math.round((toUtc(b) - toUtc(a)) / 86400000);
/** 0 Sunday … 6 Saturday. */
const weekday = (s: YMD) => new Date(toUtc(s)).getUTCDay();

/** The nth given weekday of a month (n = -1 is the last). */
function nthWeekday(y: number, month: number, day: number, n: number): YMD {
  if (n > 0) {
    const first = weekday(ymd(y, month, 1));
    return ymd(y, month, 1 + ((day - first + 7) % 7) + (n - 1) * 7);
  }
  const lastDate = new Date(Date.UTC(y, month, 0)).getUTCDate();
  const last = weekday(ymd(y, month, lastDate));
  return ymd(y, month, lastDate - ((last - day + 7) % 7));
}

function observedOn(date: YMD): YMD {
  const w = weekday(date);
  return w === 6 ? addDays(date, -1) : w === 0 ? addDays(date, 1) : date;
}

/** The eleven federal holidays of a year (5 U.S.C. 6103(a)), with observed days. */
export function usHolidays(y: number): Holiday[] {
  const fixed = (key: string, name: string, m: number, d: number): Holiday => {
    const date = ymd(y, m, d);
    return { key, name, date, observed: observedOn(date) };
  };
  const floating = (key: string, name: string, m: number, day: number, n: number): Holiday => {
    const date = nthWeekday(y, m, day, n);
    return { key, name, date, observed: date };
  };
  return [
    fixed('new_year', "New Year's Day", 1, 1),
    floating('mlk', 'Martin Luther King Jr. Day', 1, 1, 3),
    floating('presidents', "Presidents' Day", 2, 1, 3),
    floating('memorial', 'Memorial Day', 5, 1, -1),
    fixed('juneteenth', 'Juneteenth', 6, 19),
    fixed('independence', 'Independence Day', 7, 4),
    floating('labor', 'Labor Day', 9, 1, 1),
    floating('columbus', 'Columbus Day', 10, 1, 2),
    fixed('veterans', 'Veterans Day', 11, 11),
    floating('thanksgiving', 'Thanksgiving', 11, 4, 4),
    fixed('christmas', 'Christmas Day', 12, 25),
  ];
}

/** The holidays that make a long weekend, with the days it runs. */
export function longWeekends(y: number): LongWeekend[] {
  const out: LongWeekend[] = [];
  for (const h of usHolidays(y)) {
    const w = weekday(h.observed);
    let start: YMD | null = null, end: YMD | null = null;
    if (h.key === 'thanksgiving') { start = h.observed; end = addDays(h.observed, 3); }
    else if (w === 1) { start = addDays(h.observed, -2); end = h.observed; }
    else if (w === 5) { start = h.observed; end = addDays(h.observed, 2); }
    if (start && end) out.push({ ...h, start, end, nights: daysBetween(start, end) });
  }
  return out;
}

export const MOMENT_MIN_DAYS = 21;
export const MOMENT_MAX_DAYS = 56;

export interface MomentPlan { status?: string | null; startDate?: YMD | null; endDate?: YMD | null; title?: string | null; type?: string | null }
export interface MomentGroup { id: string; name: string; memberCount: number; plans: MomentPlan[] }

export interface Moment {
  holiday: LongWeekend;
  daysAway: number;
  weeksAway: number;
  group: { id: string; name: string };
  /** The group's last trip in Reach, when there is one. */
  lastTrip: { title: string; endDate: YMD } | null;
}

const live = (p: MomentPlan) => p.status !== 'cancelled' && p.status !== 'completed';

/** Whether a plan sits on any day of [start, end]. A plan with no dates is on none. */
function overlaps(p: MomentPlan, start: YMD, end: YMD): boolean {
  if (!p.startDate) return false;
  const pe = p.endDate || p.startDate;
  return p.startDate <= end && pe >= start;
}

function lastTripOf(g: MomentGroup, today: YMD): { title: string; endDate: YMD } | null {
  const past = g.plans
    .filter(p => p.status !== 'cancelled' && p.title && p.title !== 'Where next?')
    .map(p => ({ title: String(p.title), endDate: (p.endDate || p.startDate) as YMD | null }))
    .filter((p): p is { title: string; endDate: YMD } => !!p.endDate && p.endDate < today)
    .sort((a, b) => (a.endDate < b.endDate ? 1 : -1));
  return past[0] ?? null;
}

/**
 * The one moment to show, or null. The earliest long weekend in the window;
 * for it, the group that has gone longest without a trip in Reach (a group
 * with none first), among those of two or more with nothing on those days.
 */
export function nextMoment(p: { today: YMD; country: string | null | undefined; groups: MomentGroup[] }): Moment | null {
  if (String(p.country ?? '').toUpperCase() !== 'US') return null;
  const y = Number(p.today.slice(0, 4));
  const weekends = [...longWeekends(y), ...longWeekends(y + 1)]
    .map(h => ({ h, days: daysBetween(p.today, h.start) }))
    .filter(x => x.days >= MOMENT_MIN_DAYS && x.days <= MOMENT_MAX_DAYS)
    .sort((a, b) => a.days - b.days);
  for (const { h, days } of weekends) {
    const free = p.groups
      .filter(g => g.memberCount >= 2)
      .filter(g => !g.plans.some(pl => live(pl) && overlaps(pl, h.start, h.end)))
      .map(g => ({ g, last: lastTripOf(g, p.today) }))
      .sort((a, b) => (a.last?.endDate ?? '') < (b.last?.endDate ?? '') ? -1 : (a.last?.endDate ?? '') > (b.last?.endDate ?? '') ? 1 : 0);
    if (free.length) {
      const { g, last } = free[0];
      return { holiday: h, daysAway: days, weeksAway: Math.round(days / 7), group: { id: g.id, name: g.name }, lastTrip: last };
    }
  }
  return null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthYear = (s: YMD, today: YMD) => {
  const m = MONTHS[Number(s.slice(5, 7)) - 1];
  return s.slice(0, 4) === today.slice(0, 4) ? m : `${m} ${s.slice(0, 4)}`;
};

const SINCE: Record<string, string> = {
  '1_3_months': '1–3 months', '3_6_months': '3–6 months', '6_12_months': '6–12 months', over_a_year: 'over a year',
};

/**
 * The card's two lines. `answer` is the reader's own reconnection answer for
 * this group and `answeredOn` the day they gave it (GET …/reconnection);
 * used only when Reach holds no earlier trip of theirs.
 */
export function momentWords(m: Moment, today: YMD, own?: { answer: string | null; answeredOn: YMD | null } | null): { title: string; line: string } {
  const title = `${m.holiday.name} is ${m.weeksAway} weeks away`;
  if (m.lastTrip) return { title, line: `Your last trip together was ${m.lastTrip.title}, in ${monthYear(m.lastTrip.endDate, today)}.` };
  const a = own?.answer ?? null;
  const when = own?.answeredOn ? monthYear(own.answeredOn, today) : null;
  if (when && a && SINCE[a]) return { title, line: `In ${when} you said it had been ${SINCE[a]} since ${m.group.name} met up.` };
  if (when && a === 'never') return { title, line: `In ${when} you said ${m.group.name} hadn't met up yet.` };
  return { title, line: `${m.group.name} has nothing planned for it yet.` };
}
