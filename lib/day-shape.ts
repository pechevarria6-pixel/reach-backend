// ─── A generated day that reads in order and says what it holds ──────────
// Owner, 2027-01-02: "make sure recommendations make sense and day titles
// match up with their content." Read against the QA plans that day:
//
//   Miami day 2 listed "Late night at Club Space" before lunch and dinner;
//   San Juan day 1 had "Drinks to close out the night" before lunch. The
//   model put nightlife in "daytime", which the screen shows before the
//   afternoon.
//
//   San Juan day 1 was titled "a walk through Old San Juan" after the
//   read-back had softened that name out of the line itself ("a local
//   spot"): the title was never read back.
//
//   Tips quoted the map's raw data: "Hours are per OpenStreetMap as Mo-Sa
//   08:00-18:00".
//
// These run after every other read-back rule, on what will be saved.
import type { GenDay, GenSlot } from './itinerary-readback.ts';

/** Kinds that belong to the night, never to "earlier that day". */
const NIGHT_KINDS = /^(bar|pub|nightclub|club|lounge|cocktail_bar|biergarten|karaoke|casino|stripclub)$/i;
const NIGHT_WORDS = /\b(late[- ]night|night ?out|nightcap|to close (out )?the night|club night|after dark|dancing until)\b/i;
const MEAL_KINDS = /^(restaurant|fast_food|food_court|steakhouse|diner|bistro)$/i;

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const isNight = (s: GenSlot) => NIGHT_KINDS.test(text(s?.kind)) || NIGHT_WORDS.test(text(s?.plan));
// A meal is a restaurant, or a line that is one ("Lunch at…", "Dinner at
// Nigiri") — not a line that mentions one ("Walk off lunch with a loop
// through Bayfront Park").
const isMeal = (s: GenSlot | null | undefined) => !!s && (MEAL_KINDS.test(text(s.kind)) || /^\s*(a |an |the )?(long |late |early |quick |light )?(lunch|dinner|brunch)\b/i.test(text(s.plan)) || /\b(lunch|dinner|brunch) at\b/i.test(text(s.plan)));

/**
 * "Daytime" is things to do during the day. Nightlife goes (it belongs to
 * the evening, which already has its stop), and so does a sit-down meal when
 * the day's own slots already hold one — a day is built around experiences,
 * not three meals. Returns what was taken out, for the log.
 */
export function daytimeForTheDay(day: GenDay): string[] {
  const list = Array.isArray(day.daytime) ? day.daytime : [];
  if (!list.length) return [];
  const mealAlready = [day.morning, day.afternoon, day.evening].some(isMeal);
  const dropped: string[] = [];
  day.daytime = list.filter(s => {
    if (!s) return false;
    if (isNight(s)) { dropped.push(`night: ${text(s.plan).slice(0, 50)}`); return false; }
    if (mealAlready && isMeal(s)) { dropped.push(`extra meal: ${text(s.plan).slice(0, 50)}`); return false; }
    return true;
  });
  return dropped;
}

/** Map data quoted as if it were a sentence: out of anything a traveller reads. */
const RAW_MAP = /(per OpenStreetMap|OpenStreetMap|\b(Mo|Tu|We|Th|Fr|Sa|Su)(-(Mo|Tu|We|Th|Fr|Sa|Su))?\s+\d{2}:\d{2}-\d{2}:\d{2}\b)/;

/** A tip with its raw-data sentences taken out; empty if nothing else was said. */
export function withoutRawMapData(tip: string): string {
  if (!RAW_MAP.test(tip)) return tip;
  return tip.split(/(?<=[.!?])\s+/).filter(sentence => !RAW_MAP.test(sentence)).join(' ').trim();
}

const PHRASE: Array<[RegExp, string]> = [
  [/museum/i, 'a museum'], [/gallery|arts_centre/i, 'galleries'], [/park|garden|nature|viewpoint/i, 'the outdoors'],
  [/beach/i, 'the beach'], [/market|marketplace|mall/i, 'the market'], [/theatre|theater|cinema/i, 'a show'],
  [/wine|winery|brewery|distillery/i, 'a tasting'], [/attraction|monument|landmark|castle|historic|church|place_of_worship/i, 'the sights'],
  [/stadium|sports|arena/i, 'a game'], [/music|concert|venue/i, 'live music'], [/spa/i, 'a spa'],
  [/bar|pub|nightclub|club|lounge/i, 'a night out'], [/cafe|coffee/i, 'coffee'],
];

/** A title made only from what the day actually holds. */
export function titleFromDay(day: GenDay, index: number, total: number): string {
  const slots = [day.morning, ...(day.daytime ?? []), day.afternoon, day.evening].filter(s => s && text(s.plan));
  const bits: string[] = [];
  for (const s of slots as GenSlot[]) {
    const kind = text(s.kind);
    let phrase = PHRASE.find(([re]) => re.test(kind))?.[1] ?? null;
    if (!phrase && isMeal(s)) phrase = s === day.evening ? 'dinner' : 'lunch';
    if (phrase && !bits.includes(phrase)) bits.push(phrase);
  }
  const list = bits.slice(0, 3);
  const joined = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0] ?? '';
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (index === 0) return joined ? `Arrival, then ${joined}` : 'Arrival and a first look around';
  if (index === total - 1 && slots.length <= 2) return joined ? `${cap(joined)} before heading home` : 'A light last morning';
  return joined ? cap(joined) : `Day ${index + 1}`;
}

/**
 * Whether a day's title still fits its lines: it names nothing the read-back
 * took out, and a title promising a night out, lunch or dinner has one.
 */
export function titleFits(day: GenDay, removedNames: string[]): boolean {
  const title = text(day.title);
  if (!title.trim()) return false;
  const lower = title.toLowerCase();
  if (removedNames.some(n => n && lower.includes(n.toLowerCase()))) return false;
  const slots = [day.morning, ...(day.daytime ?? []), day.afternoon, day.evening].filter(s => s && text(s.plan)) as GenSlot[];
  // Nightlife words, not a venue that happens to be called a bar ("Nigiri
  // Restaurant & Sushi Bar").
  if (/\bnight out\b|\bnightlife\b/i.test(title) && !slots.some(isNight) && !/\b(drinks|cocktails?|nightcap|a club|pub crawl|dancing)\b/i.test(slots.map(s => text(s.plan)).join(' '))) return false;
  if (/\blunch\b/i.test(title) && !slots.some(s => /\blunch\b/i.test(text(s.plan)))) return false;
  if (/\bdinner\b/i.test(title) && !slots.some(s => /\bdinner\b/i.test(text(s.plan)))) return false;
  return true;
}
