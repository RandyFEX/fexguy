// @ts-check
// The three pricing categories on /free-quote/ (Pricing Explorer v1.0;
// V3.9, Randy, November 2026). Premiums come only from the rate engine
// (createEngine().quote); nothing is estimated or extrapolated.
//
//   Lowest Competitive Preferred Rate   the lowest verified premium among the
//                                       competitive products available for the
//                                       visitor's age, gender, tobacco answer
//                                       and coverage (COMPETITIVE_PRODUCTS)
//   Second Competitive Preferred Rate   the second-lowest of them (unavailable
//                                       when fewer than two are available)
//   Guaranteed Acceptance Rate          the verified Gerber guaranteed-acceptance
//                                       product available for the inputs
//
// The category ids stay as before ('lowest-preferred', 'average-standard',
// 'guaranteed-acceptance') so analytics, the Apply Now handoff and the intake
// keep working. These are price comparisons, not underwriting outcomes.

export const REFERENCE_STATE = 'TX';

/** Opaque attribution codes sent to the browser and the lead form instead of
 *  product ids or carrier names (the identity stays internal):
 *    FF-101  Aetna CVS / Accendo Final Expense, Standard class (retired from
 *            the funnel in V4.8; kept here only to explain older records)
 *    FF-103  Aetna CVS / Accendo Final Expense, Preferred class (V4.8)
 *    FF-102  Mutual of Omaha Living Promise, Level Benefit
 *    FF-201  Gerber Life Guaranteed Life (monthly ACH) */
export const ATTRIBUTION_CODES = {
  'aetna-accendo-preferred': 'FF-103',
  'moo-living-promise-level': 'FF-102',
  'gerber-guaranteed-life': 'FF-201',
  // V1.5 (Randy, November 2026): /get-rates/ only.
  'transamerica-fe-express-select': 'FF-104',
};
/** Carrier and plan names shown only to a verified visitor (never before verification). */
export const CARRIER_DISPLAY = {
  // timing: the coverage timing of the priced benefit tier (Level/Standard
  // pay the full benefit from the first day; Gerber Guaranteed Life is a
  // two-year graded benefit). logo: the carrier's own artwork (CVS/aetna as
  // supplied by Randy; null would show the carrier name in plain text).
  'FF-103': { carrier: 'Aetna', plan: 'Accendo Final Expense Preferred', timing: 'First Day Coverage', logo: '/images/carriers/cvs-aetna-logo.png' },
  'FF-102': { carrier: 'Mutual of Omaha', plan: 'Living Promise', timing: 'First Day Coverage', logo: '/images/carriers/mutual-of-omaha-logo.jpg' },
  // subtitle (v3.8): the card's consumer-facing line when it differs from the
  // official product name, which stays in plan for records and analytics.
  // V1.5: Transamerica FE Express Solution, Select class (first-day level benefit; guide 07/26).
  'FF-104': { carrier: 'Transamerica', plan: 'FE Express Solution', timing: 'First Day Coverage', logo: '/images/carriers/wall/transamerica.svg' },
  'FF-201': { carrier: 'Gerber Life', plan: 'Guaranteed Life', subtitle: 'No Health Questions', timing: '2-Year Waiting Period', logo: '/images/carriers/gerber-life-logo.png' },
};
/** @typedef {{ carrier: string, plan: string, subtitle?: string, timing: string, logo: string | null }} CarrierDisplay */
/** @param {string} c */
const display = (c) => /** @type {Record<string, CarrierDisplay>} */ (CARRIER_DISPLAY)[c] ?? null;
/** @param {string} id */
const code = (id) => /** @type {Record<string, string>} */ (ATTRIBUTION_CODES)[id] ?? 'FF-000';
export const COVERAGE = { min: 5000, max: 25000, presets: [5000, 10000, 15000, 20000, 25000], default: 5000 };
// V3.9 (Randy, November 2026): the funnel quotes ages 50 to 85 (the age buttons,
// the adjust menu, the pricing API and the quote submission all use this).
export const AGES = { min: 50, max: 85 };

/** An average needs at least this many verified products (kept for the 'average' rule). */
export const MIN_AVERAGE_PRODUCTS = 2;

/** V3.9: the verified competitive products ranked for the first two cards. */
export const COMPETITIVE_PRODUCTS = ['moo-living-promise-level', 'aetna-accendo-preferred'];

/** @typedef {'lowest' | 'average' | 'guaranteed' | 'ranked'} CategoryRule */
/** @typedef {{ id: string, label: string, averageLabel?: string, rule: CategoryRule, products: string[], rank?: number }} Category */
/** @type {Category[]} */
export const CATEGORIES = [
  { id: 'lowest-preferred', label: 'Lowest Competitive Preferred Rate', rule: 'ranked', rank: 0, products: COMPETITIVE_PRODUCTS },
  { id: 'average-standard', label: 'Second Competitive Preferred Rate', rule: 'ranked', rank: 1, products: COMPETITIVE_PRODUCTS },
  { id: 'guaranteed-acceptance', label: 'Guaranteed Acceptance Rate', rule: 'guaranteed', products: ['gerber-guaranteed-life'] },
];

/** Quote results V1.6 (Randy, November 2026; replaces V1.5's carrier list):
 *  the Facebook funnel (/get-rates/) prices Transamerica, Mutual of Omaha and
 *  Aetna (all first-day, level-benefit plans) for every quote and shows only
 *  the two lowest monthly premiums (same ranked rule and category ids as the
 *  first two cards; the highest-priced carrier is left out; no carrier is
 *  favored). No Gerber card; the third card is Randy's call card (no price). */
// Primary carrier selection (Randy, December 2026; replaces the comparison V1.1 lock to Mutual of Omaha and
// Transamerica): the two cards are the two lowest eligible premiums among the three preferred carriers
// (Transamerica, Mutual of Omaha, Aetna Preferred), recalculated for every quote; the third is listed in the
// comparison column (server/rates/comparison.js leaves out only the products shown in the cards).
export const FACEBOOK_COMPETITIVE_PRODUCTS = ['transamerica-fe-express-select', 'moo-living-promise-level', 'aetna-accendo-preferred'];
/** @type {Category[]} */
export const FACEBOOK_CATEGORIES = [
  { id: 'lowest-preferred', label: 'Lowest Competitive Preferred Rate', rule: 'ranked', rank: 0, products: FACEBOOK_COMPETITIVE_PRODUCTS },
  { id: 'average-standard', label: 'Second Competitive Preferred Rate', rule: 'ranked', rank: 1, products: FACEBOOK_COMPETITIVE_PRODUCTS },
];
/** The categories a funnel shows. Funnel synchronization V1.0 (Randy, November 2026): /free-quote/
 *  and /get-rates/ price the same pool and show the same two cards; the funnel id stays for
 *  attribution only. CATEGORIES (with Gerber) is kept for reference but no longer shown. @param {unknown} _funnel */
export const categoriesFor = (_funnel) => FACEBOOK_CATEGORIES;

const UNAVAILABLE = {
  age_out_of_range: 'Not available at this age.',
  coverage_out_of_range: 'Not available for this coverage amount.',
  unavailable_in_state: 'Not available in this state.',
  rate_unconfirmed: 'Not available for these choices.',
  // V4.29 Desired Premium (the product's existing face-amount limits).
  premium_too_low: "This premium is below this plan's minimum.",
  premium_above_maximum: "This premium is above this plan's maximum coverage.",
  invalid_premium: 'Enter a monthly premium.',
};

/** V4.29: a Desired Premium is a 2-decimal string of dollars, at least $1 and at most $9,999.99. */
export const PREMIUM = { min: 1, max: 9999.99 };
/** @param {unknown} v @returns {string | null} the premium as "50.00", or null */
export function parsePremium(v) {
  if (typeof v !== 'string' || !/^\d{1,4}(\.\d{1,2})?$/.test(v)) return null;
  const n = Number(v);
  if (!(n >= PREMIUM.min && n <= PREMIUM.max)) return null;
  return n.toFixed(2);
}

/** Mean of whole-cent premiums, rounded half up to the cent (exact integers). @param {number[]} cents */
export function meanCents(cents) {
  const sum = cents.reduce((a, c) => a + c, 0);
  return Math.floor((2 * sum + cents.length) / (2 * cents.length));
}

/**
 * Quotes every category for one applicant (Texas reference pricing).
 * @param {{ quote: (i: any) => any }} engine
 * @param {{ age: number, gender: 'male' | 'female', tobacco: boolean, coverage: number } | { age: number, gender: 'male' | 'female', tobacco: boolean, premium: string }} input
 * @param {unknown} [funnel] the lead's funnel ("get-rates" = Facebook categories)
 */
/** `funnel` is the quote page id, or (tests) an explicit category list such as CATEGORIES. */
export function priceCategories(engine, input, funnel = 'free-quote') {
  if ('premium' in input) return premiumCategories(engine, /** @type {any} */ (input), funnel);
  const applicant = { ...input, state: REFERENCE_STATE };
  return (Array.isArray(funnel) ? funnel : categoriesFor(funnel)).map((cat) => {
    const averaged = cat.rule === 'average' && cat.products.length >= MIN_AVERAGE_PRODUCTS;
    const label = averaged ? cat.averageLabel ?? cat.label : cat.label;
    const base = { id: cat.id, label, attribution: [], carriers: [] };
    if (cat.products.length === 0) return { ...base, status: 'pending', message: 'Rates for this category are being added.' };

    const quotes = cat.products.map((productId) => engine.quote({ ...applicant, productId }));
    const ok = quotes.filter((q) => q.ok);

    if (averaged) {
      if (ok.length !== cat.products.length) {
        const failed = quotes.find((q) => !q.ok);
        const reason = failed?.reason;
        if (reason === 'rates_not_loaded' || reason === 'rates_invalid') return { ...base, status: 'unavailable', message: 'Prices are not available right now.' };
        return { ...base, status: 'unavailable', message: UNAVAILABLE[/** @type {keyof typeof UNAVAILABLE} */ (reason)] ?? 'Not available for these choices.' };
      }
      const cents = meanCents(ok.map((q) => q.monthlyPremiumCents));
      const codes = ok.map((q) => code(q.productId));
      return { ...base, status: 'ok', monthlyPremiumCents: cents, monthlyPremium: (cents / 100).toFixed(2), attribution: codes, carriers: codes.map(display) };
    }

    // V3.9: the competitive products sorted by premium (cheapest first; ties
    // keep the COMPETITIVE_PRODUCTS order); this card takes its rank.
    if (cat.rule === 'ranked') {
      const sorted = [...ok].sort((a, b) => a.monthlyPremiumCents - b.monthlyPremiumCents);
      const pick = sorted[cat.rank ?? 0];
      if (!pick) {
        const failed = quotes.find((q) => !q.ok);
        const reason = failed?.reason;
        if (reason === 'rates_not_loaded' || reason === 'rates_invalid') return { ...base, status: 'unavailable', message: 'Prices are not available right now.' };
        return { ...base, status: 'unavailable', message: UNAVAILABLE[/** @type {keyof typeof UNAVAILABLE} */ (reason)] ?? 'Not available for these choices.' };
      }
      return { ...base, status: 'ok', monthlyPremiumCents: pick.monthlyPremiumCents, monthlyPremium: pick.monthlyPremium, attribution: [code(pick.productId)], carriers: [display(code(pick.productId))] };
    }

    if (!ok.length) {
      const reason = quotes[0]?.reason;
      if (reason === 'rates_not_loaded' || reason === 'rates_invalid') return { ...base, status: 'unavailable', message: 'Prices are not available right now.' };
      return { ...base, status: 'unavailable', message: UNAVAILABLE[/** @type {keyof typeof UNAVAILABLE} */ (reason)] ?? 'Not available for these choices.' };
    }
    const best = ok.reduce((a, b) => (b.monthlyPremiumCents < a.monthlyPremiumCents ? b : a));
    return { ...base, status: 'ok', monthlyPremiumCents: best.monthlyPremiumCents, monthlyPremium: best.monthlyPremium, attribution: [code(best.productId)], carriers: [display(code(best.productId))] };
  });
}

/**
 * V4.29 Desired Premium: for a monthly premium, each category shows the
 * coverage that premium buys (engine.coverageForPremium: the existing
 * formula, reversed exactly to the whole dollar). The competitive cards are
 * ranked by that coverage (most coverage first), the counterpart of ranking
 * by premium for a fixed coverage. Each result carries `coverage` and the
 * exact premium for that coverage.
 * @param {{ coverageForPremium: (i: any) => any }} engine
 * @param {{ age: number, gender: 'male' | 'female', tobacco: boolean, premium: string }} input
 * @param {unknown} [funnel]
 */
export function premiumCategories(engine, input, funnel = 'free-quote') {
  const applicant = { age: input.age, gender: input.gender, tobacco: input.tobacco, premium: input.premium, state: REFERENCE_STATE };
  /** @param {any[]} quotes */
  const unavailable = (quotes) => {
    const reason = quotes.find((q) => !q.ok)?.reason;
    if (reason === 'rates_not_loaded' || reason === 'rates_invalid') return { status: 'unavailable', message: 'Prices are not available right now.' };
    return { status: 'unavailable', message: UNAVAILABLE[/** @type {keyof typeof UNAVAILABLE} */ (reason)] ?? 'Not available for these choices.' };
  };
  /** @param {any} q */
  const result = (q) => ({ status: 'ok', coverage: q.inputs.coverage, monthlyPremiumCents: q.monthlyPremiumCents, monthlyPremium: q.monthlyPremium, attribution: [code(q.productId)], carriers: [display(code(q.productId))] });
  return (Array.isArray(funnel) ? funnel : categoriesFor(funnel)).map((cat) => {
    const base = { id: cat.id, label: cat.label, attribution: [], carriers: [], premium: input.premium };
    if (cat.products.length === 0) return { ...base, status: 'pending', message: 'Rates for this category are being added.' };
    const quotes = cat.products.map((productId) => engine.coverageForPremium({ ...applicant, productId }));
    const ok = quotes.filter((q) => q.ok).sort((a, b) => b.inputs.coverage - a.inputs.coverage);
    const rank = cat.rule === 'ranked' ? cat.rank ?? 0 : 0;
    const pick = ok[rank];
    if (pick) return { ...base, ...result(pick) };
    // Over its maximum (Randy): the card names that carrier, with the message only.
    const over = quotes.filter((q) => !q.ok && q.reason === 'premium_above_maximum')[rank - ok.length];
    if (over) return { ...base, status: 'unavailable', message: UNAVAILABLE.premium_above_maximum, carriers: [display(code(over.productId))] };
    return { ...base, ...unavailable(quotes) };
  });
}
