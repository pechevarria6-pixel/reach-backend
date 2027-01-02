// ─── Expedia Group affiliate links (Vrbo, Expedia, Hotels.com) ───────────
// Replaces lib/booking/affiliate.ts, which appended one guessed query
// parameter. What Expedia's Creator Hub link builder actually issues
// (checked by the owner, 2027-01-02) is a wrapper around the search page:
//
//   https://vrbo.com/affiliate?landingPage=<encoded page>&camref=…&creativeref=…
//   https://expedia.com/affiliate?siteid=1&landingPage=…&camref=…&creativeref=…
//   https://www.hotels.com/affiliate?landingPage=…&camref=…&creativeref=…
//
// OFF until the owner has Expedia's written consent to build these per trip
// (programme terms §16.2 bar altering its links without it). Off means the
// plain search address, byte for byte.
//
// The href is the affiliate link itself — never a Reach redirect or a
// shortener (the terms again) — and a disclosure is shown beside it.
//
// Read on the server only; the app is sent finished links
// (GET /api/plans/[planId]/stay-links). None of the IDs is secret — each is
// visible in every link it makes — but the switch belongs to the server.

export type ExpediaBrand = 'vrbo' | 'expedia' | 'hotels';

type Refs = { enabled: string | undefined; ids: Record<ExpediaBrand, { camref?: string; creativeref?: string }> };

function fromEnv(): Refs {
  return {
    enabled: process.env.EXPEDIA_AFFILIATE_ENABLED,
    ids: {
      vrbo: { camref: process.env.EXPEDIA_AFF_VRBO_CAMREF, creativeref: process.env.EXPEDIA_AFF_VRBO_CREATIVEREF },
      expedia: { camref: process.env.EXPEDIA_AFF_EXPEDIA_CAMREF, creativeref: process.env.EXPEDIA_AFF_EXPEDIA_CREATIVEREF },
      hotels: { camref: process.env.EXPEDIA_AFF_HOTELS_CAMREF, creativeref: process.env.EXPEDIA_AFF_HOTELS_CREATIVEREF },
    },
  };
}

/** The only pages that may be wrapped: the U.S. sites, which the IDs are for. */
const LANDING: Record<ExpediaBrand, string> = {
  vrbo: 'https://www.vrbo.com/',
  expedia: 'https://www.expedia.com/',
  hotels: 'https://www.hotels.com/',
};

const WRAPPER: Record<ExpediaBrand, string> = {
  vrbo: 'https://vrbo.com/affiliate?',
  expedia: 'https://expedia.com/affiliate?siteid=1&',
  hotels: 'https://www.hotels.com/affiliate?',
};

const REF = /^[A-Za-z0-9]{4,40}$/;

/** Said beside any link that earns Reach a commission. */
export const AFFILIATE_DISCLOSURE = 'Reach earns a commission if you book through this link.';

/** True when links for this brand go out wrapped. */
export function expediaAffiliateOn(brand: ExpediaBrand, refs: Refs = fromEnv()): boolean {
  if (String(refs.enabled ?? '').trim() !== 'true') return false;
  const id = refs.ids[brand];
  return !!id && REF.test(String(id.camref ?? '').trim()) && REF.test(String(id.creativeref ?? '').trim());
}

/**
 * The affiliate link for one search page, or the page unchanged: when the
 * switch is off, when the brand's IDs are missing, or when the page is not
 * on that brand's U.S. site.
 */
export function expediaAffiliateLink(brand: ExpediaBrand, landingUrl: string, refs: Refs = fromEnv()): string {
  if (typeof landingUrl !== 'string' || !landingUrl.startsWith(LANDING[brand])) return landingUrl;
  if (!expediaAffiliateOn(brand, refs)) return landingUrl;
  const id = refs.ids[brand];
  return `${WRAPPER[brand]}landingPage=${encodeURIComponent(landingUrl)}&camref=${encodeURIComponent(String(id.camref).trim())}&creativeref=${encodeURIComponent(String(id.creativeref).trim())}`;
}

/** For tests: the same reading, from a plain object. */
export function refsFrom(env: Record<string, string | undefined>): Refs {
  return {
    enabled: env.EXPEDIA_AFFILIATE_ENABLED,
    ids: {
      vrbo: { camref: env.EXPEDIA_AFF_VRBO_CAMREF, creativeref: env.EXPEDIA_AFF_VRBO_CREATIVEREF },
      expedia: { camref: env.EXPEDIA_AFF_EXPEDIA_CAMREF, creativeref: env.EXPEDIA_AFF_EXPEDIA_CREATIVEREF },
      hotels: { camref: env.EXPEDIA_AFF_HOTELS_CAMREF, creativeref: env.EXPEDIA_AFF_HOTELS_CREATIVEREF },
    },
  };
}
