// A generated day reads in order and says what it holds (owner, 2027-01-02).
// The fixtures are the QA plans' own days that showed each problem.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { daytimeForTheDay, titleFits, titleFromDay, withoutRawMapData } from '../../lib/day-shape.ts';

const slot = (kind: string | null, plan: string, extra: Record<string, unknown> = {}) => ({ kind, plan, tip: '', cost: 0, booking: 'walk_in', payment: '', because: '', ...extra }) as never;

// Miami, day 2, as generated.
const miami2 = () => ({
  day: 2, title: 'Museums, a park walk, and a night out',
  morning: slot('museum', 'Start at Pérez Art Museum Miami for the morning'),
  daytime: [
    slot('park', 'Walk a stretch of The Underline to stretch your legs in the open air'),
    slot('bar', 'An early evening cocktail at Saloni By Meraki before dinner'),
    slot('nightclub', 'Late night at Club Space to round out the evening'),
  ],
  afternoon: slot('restaurant', 'Lunch at Motek - Mediterranean Cafe & Restaurant'),
  evening: slot('restaurant', 'Dinner at Manolo & Rene Grill, reserved ahead for a proper sit-down meal', { booking: 'ahead' }),
}) as never;

test('nightlife never sits in "daytime", ahead of lunch', () => {
  const day = miami2() as { daytime: { plan: string }[] };
  const dropped = daytimeForTheDay(day as never);
  assert.equal(dropped.length, 2);
  assert.deepEqual(day.daytime.map(s => s.plan), ['Walk a stretch of The Underline to stretch your legs in the open air']);
});

test('a second sit-down meal in "daytime" goes when the day already has one; a coffee stays', () => {
  const day = {
    title: 'x', morning: slot('cafe', 'Coffee first'),
    daytime: [slot('restaurant', 'Lunch at Giardino Gourmet Salads'), slot('cafe', 'A coffee between stops')],
    afternoon: slot('restaurant', 'Lunch at La Preñá'), evening: slot('restaurant', 'Dinner at El Guajolotero'),
  } as { daytime: { plan: string }[] };
  daytimeForTheDay(day as never);
  assert.deepEqual(day.daytime.map(s => s.plan), ['A coffee between stops']);
});

test('a title that promises what the day no longer holds is rewritten from the day itself', () => {
  const day = miami2() as { title: string };
  daytimeForTheDay(day as never);
  assert.equal(titleFits(day as never, []), false, 'the night out was taken out, so the title cannot promise one');
  assert.equal(titleFromDay(day as never, 1, 3), 'A museum, the outdoors and lunch');
});

test('a title naming a place the read-back took out of the lines is rewritten (San Juan, day 1)', () => {
  const day = {
    title: 'Arrival and a walk through Old San Juan',
    morning: slot(null, 'Arrive, drop the bags, and go walk the narrow streets of a local spot, no destination in mind'),
    daytime: [slot('gallery', 'Stop into Instituto de Subcultura to see what is on the walls')],
    afternoon: slot('restaurant', 'Lunch at La Preñá'), evening: slot('restaurant', 'Dinner at El Guajolotero'),
  };
  assert.equal(titleFits(day as never, ['Old San Juan']), false);
  assert.equal(titleFromDay(day as never, 0, 3), 'Arrival, then galleries, lunch and dinner');
});

test('a title that fits is left alone (Oaxaca, day 2)', () => {
  const day = {
    title: 'Gardens, galleries, and a long lunch',
    morning: slot('park', 'Start at Jardín Etnobotánico de Oaxaca for an easy walk'),
    daytime: [slot('museum', 'Visit Museo de arte contemporáneo de Oaxaca'), slot('gallery', 'Drop into Centro Fotográfico Álvarez Bravo')],
    afternoon: slot('restaurant', 'Lunch at Viriditas Cocina Vegana, then continue the walk'),
    evening: slot('restaurant', 'Dinner at Restaurante Los Ahumados', { booking: 'ahead' }),
  };
  assert.equal(titleFits(day as never, []), true);
});

test('a line that mentions a meal is not one; a venue called a bar is not a night out', () => {
  const day = {
    title: 'Museums, wine, and a night out',
    morning: slot('cafe', 'Coffee at Don Cocó Coffee Shop before the day gets going'),
    daytime: [slot('park', 'Walk off lunch with a loop through Bayfront Park along the water'), slot('nightclub', 'A night out at Mijani Club')],
    afternoon: slot('restaurant', 'Lunch at La Cajita China 2'), evening: slot('restaurant', 'Dinner at Nigiri Restaurant & Sushi Bar'),
  } as { daytime: { plan: string }[] };
  daytimeForTheDay(day as never);
  assert.deepEqual(day.daytime.map(s => s.plan), ['Walk off lunch with a loop through Bayfront Park along the water'], 'the park walk stays');
  assert.equal(titleFits(day as never, []), false, 'no night out left, whatever the sushi place is called');
});

test('raw map data never reaches a traveller; the rest of the tip stays', () => {
  assert.equal(withoutRawMapData('Hours are per OpenStreetMap as Mo-Sa 08:00-18:00, so this works well as an afternoon pause.'), '');
  assert.equal(withoutRawMapData('Bring water. Open Mo-Fr 09:00-17:00 per the map. The shade is on the north side.'), 'Bring water. The shade is on the north side.');
  assert.equal(withoutRawMapData('Go early, before the heat.'), 'Go early, before the heat.');
});

test('the read-back runs these last, and the prompt says how a day is built', () => {
  const rb = readFileSync(new URL('../../lib/itinerary-readback.ts', import.meta.url), 'utf8');
  assert.match(rb, /const dropped = daytimeForTheDay\(day\)/);
  assert.match(rb, /if \(!titleFits\(day, \[\.\.\.removedNames, \.\.\.named\]\)\)/);
  const route = readFileSync(new URL('../../app/api/trips/generate/route.ts', import.meta.url), 'utf8');
  assert.match(route, /Never a bar,\n  a club or anything at night/);
  assert.match(route, /names only\n  places that are among that day's own stops/);
  const menu = readFileSync(new URL('../../lib/discovery/real-places.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(menu, /If you mention the',\n    '  hours at all, say they are per OpenStreetMap/);
});
