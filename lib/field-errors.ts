// REACH-TESTER-FEEDBACK-2026-12-02, item 9: input errors must be explained.
//
// The routes knew which field was wrong and why — "An airport code is three
// letters, like SFO" was already written in the profile schema — and then
// answered "Check the values and try again" with the reason tucked into
// `details`, which no screen reads. refusal() answers with the reason itself,
// and `fields` so a form can say it beside the field it is about.
//
// Only fields a person fills in are named. A bad group_id is our mistake, not
// theirs, so it gets the general sentence and no field.

import type { ZodError } from 'zod';

/** What each field wants, said to the person filling it in. */
export const FIELD_WORDS: Record<string, string> = {
  // Plans and groups
  name: 'Give the group a name, up to 100 characters.',
  title: 'Give this a name, up to 200 characters.',
  inviteEmails: 'Check the email addresses. Each one looks like name@example.com, up to 50 at a time.',
  budget_cents: 'A budget is a number in dollars, like 500.',
  goal_blurb: 'Keep what this trip is about under 500 characters.',
  destination_city: 'Keep the city name under 120 characters.',
  venue_website: 'A website starts with https://, like https://example.com.',
  // Profile
  passport: 'A passport number is between 4 and 60 characters. Check it against your passport.',
  tsaPrecheck: 'A Known Traveler Number is between 4 and 60 characters. Check it against your approval letter.',
  globalEntry: 'A Global Entry number is between 4 and 60 characters. Check it against your card.',
  homeAirport: 'An airport code is three letters, like SFO or JFK.',
  homeCity: 'Keep your home city under 80 characters.',
  firstName: 'Keep your first name under 40 characters.',
  lastName: 'Keep your last name under 40 characters.',
  dateOfBirth: 'Check your date of birth. It has to be a real date in the past.',
  gender: 'Pick one of the options shown.',
  phone: "That isn't a full phone number. Include the country code, like +1 555 123 4567.",
  dietary: 'Keep your dietary needs under 200 characters.',
  venmoHandle: 'A Venmo username is 5 to 30 letters, numbers, - or _.',
  cashtag: 'A $Cashtag is up to 20 letters or numbers, with at least one letter.',
  zelleContact: 'Zelle needs the email or US phone number you use with it.',
  // Loyalty
  programName: 'A programme name is between 2 and 80 characters, like United MileagePlus.',
  tier: 'Keep the tier under 40 characters, like Gold.',
  number: 'A membership number is between 2 and 60 characters.',
};

/** For a request that went wrong in a way no field on the screen explains. */
export const NOT_A_FIELD = "That didn't come through properly. Go back, open it again and try once more.";

export interface Refusal { error: string; fields: Record<string, string> }

/** The body of a 400: one sentence for a toast, and one per field for the form. */
export function refusal(err: Pick<ZodError, 'issues'>): Refusal {
  const fields: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? '');
    if (Object.hasOwn(FIELD_WORDS, key)) fields[key] = FIELD_WORDS[key];
  }
  return { error: Object.values(fields)[0] ?? NOT_A_FIELD, fields };
}

/**
 * What is wrong with a pair of dates, or null. A date input's `min` only
 * greys out the picker: a typed date, or one from an old draft, walks past
 * it. Dates are YYYY-MM-DD in the person's own day, so they compare as text.
 */
export function dateRangeProblem(
  start: string, end: string, { today, overnight = true }: { today: string; overnight?: boolean },
): { field: 'start' | 'end'; text: string } | null {
  if (start && start < today) return { field: 'start', text: 'The first day has already passed. Pick today or later.' };
  if (!start && end && end < today) return { field: 'end', text: 'The last day has already passed. Pick today or later.' };
  if (!start || !end) return null;
  if (end < start) return { field: 'end', text: 'The last day is before the first day. Pick a later last day.' };
  if (overnight && end === start) return { field: 'end', text: 'A trip needs at least one night. Pick a later last day.' };
  return null;
}

/**
 * The server's half of the date check: a plan that ends before it starts.
 * The pickers stop it on the screen, but an old client, a draft or a
 * typed request walks past them, and on 2026-12-19 the live API saved a
 * trip from 12 March to 10 March. Only the order is checked here: "today"
 * is the person's own day, which the server does not know.
 */
export function endsBeforeStart(
  start: string | null | undefined, end: string | null | undefined,
): { error: string; fields: Record<string, string> } | null {
  if (!start || !end || end >= start) return null;
  const text = 'The last day is before the first day. Pick a later last day.';
  return { error: text, fields: { end_date: text } };
}
