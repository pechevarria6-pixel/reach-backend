// Expedia Group affiliate links (REACH-KAYAK-AND-EXPEDIA-BUILD.md, Part A).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { expediaAffiliateLink, expediaAffiliateOn, refsFrom, AFFILIATE_DISCLOSURE } from '../../lib/affiliate/expedia.ts';
import { staySearchLinks, expediaHotelSearchUrl, hotelsComSearchUrl, forTrip, placeFor } from '../../lib/stay-links.ts';
import { vrboSearchUrl } from '../../lib/rentals.ts';

const ON = refsFrom({
  EXPEDIA_AFFILIATE_ENABLED: 'true',
  EXPEDIA_AFF_VRBO_CAMREF: '1110l3x7Jh', EXPEDIA_AFF_VRBO_CREATIVEREF: '1101l63118',
  EXPEDIA_AFF_EXPEDIA_CAMREF: '1011l6Au5F', EXPEDIA_AFF_EXPEDIA_CREATIVEREF: '1100l68075',
  EXPEDIA_AFF_HOTELS_CAMREF: '1100l6DS3p', EXPEDIA_AFF_HOTELS_CREATIVEREF: '1011l66481',
});
const VRBO = 'https://www.vrbo.com/search?destination=Nashville%2C+Tennessee&startDate=2027-05-14&endDate=2027-05-17&adults=6';

test('switched off, the plain search address goes out unchanged', () => {
  const off = refsFrom({ EXPEDIA_AFFILIATE_ENABLED: 'false',
    EXPEDIA_AFF_VRBO_CAMREF: '1110l3x7Jh', EXPEDIA_AFF_VRBO_CREATIVEREF: '1101l63118' });
  assert.equal(expediaAffiliateLink('vrbo', VRBO, off), VRBO);
  assert.equal(expediaAffiliateLink('vrbo', VRBO, refsFrom({})), VRBO);
});

test('missing IDs leave the address plain, even switched on', () => {
  const half = refsFrom({ EXPEDIA_AFFILIATE_ENABLED: 'true', EXPEDIA_AFF_VRBO_CAMREF: '1110l3x7Jh' });
  assert.equal(expediaAffiliateLink('vrbo', VRBO, half), VRBO);
  assert.equal(expediaAffiliateOn('vrbo', half), false);
});

test('switched on, each brand gets the link shape its builder issues', () => {
  const v = expediaAffiliateLink('vrbo', VRBO, ON);
  assert.equal(v, `https://vrbo.com/affiliate?landingPage=${encodeURIComponent(VRBO)}&camref=1110l3x7Jh&creativeref=1101l63118`);
  const e = expediaAffiliateLink('expedia', 'https://www.expedia.com/Hotel-Search?destination=Nashville', ON);
  assert.match(e, /^https:\/\/expedia\.com\/affiliate\?siteid=1&landingPage=https%3A%2F%2Fwww\.expedia\.com%2FHotel-Search/);
  assert.match(e, /&camref=1011l6Au5F&creativeref=1100l68075$/);
  const h = expediaAffiliateLink('hotels', 'https://www.hotels.com/Hotel-Search?destination=Nashville', ON);
  assert.match(h, /^https:\/\/www\.hotels\.com\/affiliate\?landingPage=.+&camref=1100l6DS3p&creativeref=1011l66481$/);
  assert.doesNotMatch(v + e + h, /adref=/, 'the per-link label is left out');
});

test('commas, spaces, + and & in the landing address survive the round trip', () => {
  const landing = 'https://www.vrbo.com/search?destination=Winston-Salem%2C+NC&x=a b&y=1+2&z=q&r';
  const wrapped = new URL(expediaAffiliateLink('vrbo', landing, ON));
  assert.equal(wrapped.searchParams.get('landingPage'), landing);
  assert.equal(decodeURIComponent(expediaAffiliateLink('vrbo', landing, ON).split('landingPage=')[1].split('&camref=')[0]), landing);
});

test('only the brand\'s own U.S. site is ever wrapped', () => {
  for (const other of ['https://www.airbnb.com/s/X/homes', 'https://www.google.com/travel/hotels/X', 'https://www.vrbo.co.uk/search', 'https://evil.example/https://www.vrbo.com/', 'http://www.vrbo.com/search', 'not a url']) {
    assert.equal(expediaAffiliateLink('vrbo', other, ON), other);
  }
  assert.equal(expediaAffiliateLink('expedia', VRBO, ON), VRBO, 'a Vrbo page is not wrapped as Expedia');
});

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const TRIP = { location: 'Nashville, United States', checkin: '2027-05-14', checkout: '2027-05-17', adults: 6 };

test('the three Expedia Group searches for a trip with dates', () => {
  assert.equal(expediaHotelSearchUrl(TRIP), 'https://www.expedia.com/Hotel-Search?destination=Nashville%2C+United+States&startDate=2027-05-14&endDate=2027-05-17&adults=6');
  assert.equal(hotelsComSearchUrl(TRIP), 'https://www.hotels.com/Hotel-Search?destination=Nashville%2C+United+States&startDate=2027-05-14&endDate=2027-05-17&adults=6');
  // Vrbo byte for byte what it was before this change.
  assert.equal(vrboSearchUrl(TRIP), 'https://www.vrbo.com/search?destination=Nashville%2C+United+States&startDate=2027-05-14&endDate=2027-05-17&d1=2027-05-14&d2=2027-05-17&adults=6');
  // The owner's own working Lisbon search, rebuilt.
  assert.equal(hotelsComSearchUrl({ location: 'Lisbon, Portugal', checkin: '2027-03-12', checkout: '2027-03-15', adults: 6 }),
    'https://www.hotels.com/Hotel-Search?destination=Lisbon%2C+Portugal&startDate=2027-03-12&endDate=2027-03-15&adults=6');
});

test('without dates, and with a check-in today or past, the searches carry no dates', () => {
  const none = staySearchLinks({ location: 'Nashville, United States', adults: 4 }, '2027-01-02');
  const past = staySearchLinks({ ...TRIP, checkin: '2027-01-02', checkout: '2027-01-05' }, '2027-01-02');
  for (const list of [none, past]) {
    for (const l of list.filter(l => l.brand)) {
      assert.doesNotMatch(decodeURIComponent(l.url), /startDate|endDate|d1=|d2=/, l.provider);
      assert.match(l.url, /adults=/, 'the party still goes');
    }
  }
  assert.equal(forTrip(TRIP, '2027-05-13'), TRIP, 'tomorrow\'s check-in is kept');
});

test('a plan\'s city and country code make "City, Country"', () => {
  assert.equal(placeFor('Oaxaca', 'MX'), 'Oaxaca, Mexico');
  assert.equal(placeFor('Austin', 'US'), 'Austin, United States');
  assert.equal(placeFor('Lisbon, Portugal', 'PT'), 'Lisbon, Portugal');
  assert.equal(placeFor('Raleigh', null), 'Raleigh');
  assert.equal(placeFor('', 'US'), '');
});

test('the stay hand-off offers five places to compare, each Expedia Group one naming where it goes, plain while the switch is off', () => {
  const links = staySearchLinks(TRIP, '2027-01-02');
  assert.deepEqual(links.map(l => l.label), ['Search hotels', 'Finish on Expedia', 'Finish on Hotels.com', 'Search Airbnb', 'Finish on Vrbo']);
  assert.ok(links.every(l => !l.affiliate));
  assert.ok(links.every(l => !/affiliate\?/.test(l.url)));
  assert.equal(staySearchLinks({ location: '' }, '2027-01-02').length, 0);
});

test('the links are built on the server; the browser never reads the switch', () => {
  const app = read('components/reach-app.jsx');
  assert.doesNotMatch(app, /staySearchLinks|EXPEDIA_AFF|EXPEDIA_AFFILIATE_ENABLED/);
  assert.match(app, /fetch\(`\/api\/plans\/\$\{planId\}\/stay-links`\)/);
  assert.doesNotMatch(read('lib/affiliate/expedia.ts'), /NEXT_PUBLIC/);
  assert.match(read('app/api/plans/[planId]/stay-links/route.ts'), /requirePlanMember\(params\.planId\)/);
});

test('the disclosure sits beside affiliate links, the tap is counted without a redirect, and the person is asked if they booked it', () => {
  const app = read('components/reach-app.jsx');
  const handoffs = app.slice(app.indexOf('function StayHandoffs('), app.indexOf('function bookElsewhere('));
  assert.equal(AFFILIATE_DISCLOSURE, 'Reach earns a commission if you book through this link.');
  assert.match(handoffs, /paid\.length>0&&.*\{AFFILIATE_DISCLOSURE\}/);
  assert.match(handoffs, /href=\{l\.url\} target="_blank" rel="noopener noreferrer" onClick=\{\(\)=>\{handoffOpened\(l,planId\)/);
  assert.match(handoffs, /Booked it on \{went\.provider\}\?/);
  assert.match(handoffs, /body:JSON\.stringify\(\{bookedOn:went\.provider,/);
  assert.match(app, /navigator\.sendBeacon\("\/api\/track"/);
  assert.doesNotMatch(app, /\/api\/out/);
});

test('a stay Reach could not book can be marked booked on the site it was handed to — never one Reach did book', () => {
  const r = read('app/api/bookings/[id]/confirmation/route.ts');
  assert.match(r, /Google: 'google', Expedia: 'expedia', 'Hotels\.com': 'hotels\.com', Airbnb: 'airbnb', Vrbo: 'vrbo'/);
  assert.match(r, /if \(booking\.status === 'confirmed' && booking\.provider_ref\)/);
  assert.match(r, /\.\.\.\(bookedOn \? \{ mode: 'redirect', provider: bookedOn \} : \{\}\)/);
  assert.match(r, /const settled = bookedOn \? null : settledByReach\(booking\)/);
});
