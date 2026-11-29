// Funeral Funds rate engine: monthly premiums from verified carrier rate
// tables. Presentation-free: the pricing comparison tool and a future
// quote wizard call quote() / quoteMany() and render the results.
//
//   const engine = createEngine(loadDatasets());
//   engine.quote({ productId: 'moo-living-promise-level', age: 70,
//                  gender: 'female', tobacco: false, coverage: 10000, state: 'TX' })
//
// A product with no loaded rate table, or an input outside its rules,
// returns { ok: false, reason } and never an estimated price.
import { existsSync, readFileSync } from 'node:fs';
import { dec, add, mul, div10, round, toFixed, toCents, cmp } from './decimal.js';
import { PRODUCTS, WORKING_COVERAGE, STATES } from './products.js';

export const PRIVATE_DIR = new URL('./private/', import.meta.url);

/** Load the private rate datasets that exist (missing products stay unloaded). */
export function loadDatasets(dir = PRIVATE_DIR) {
  const out = {};
  for (const id of Object.keys(PRODUCTS)) {
    const file = new URL(`${id}.json`, dir);
    if (existsSync(file)) out[id] = JSON.parse(readFileSync(file, 'utf8'));
  }
  return out;
}

const keyOf = (age, gender, tobacco, band = null) => `${age}|${gender}|${tobacco}${band == null ? '' : `|b${band}`}`;

/** V1.5: the maximum face amount at an issue age (agent-guide limits by age), or null. */
const ageMaxFace = (product, age) => (product.faceAmountByAge ?? []).find((r) => age >= r.minAge && age <= r.maxAge)?.max ?? null;
/** V1.5: the face-amount band a coverage falls in (banded products only). */
const bandFor = (product, coverage) => (product.bands ?? []).find((b) => coverage >= b.min && coverage <= b.max) ?? null;
const isUnconfirmed = (product, band, age, gender, tobacco) =>
  (product.unconfirmedRates ?? []).some((u) => u.band === band && u.age === age && u.gender === gender && u.tobacco === tobacco);

/** Check a dataset is complete and well formed for its product. Returns a list of problems. */
export function validateDataset(product, dataset) {
  const problems = [];
  if (!dataset || dataset.productId !== product.id) return [`dataset is not for ${product.id}`];
  const seen = new Map();
  for (const r of dataset.records ?? []) {
    if (product.bands && !product.bands.some((b) => b.band === r.band)) problems.push(`unknown band: ${r.band}`);
    const k = keyOf(r.issueAge, r.gender, r.tobacco, product.bands ? r.band : null);
    if (seen.has(k)) problems.push(`duplicate record ${k}`);
    seen.set(k, r);
    if (!Number.isInteger(r.issueAge) || r.issueAge < product.issueAges.min || r.issueAge > product.issueAges.max)
      problems.push(`age outside the product's issue ages: ${k}`);
    if (!['male', 'female'].includes(r.gender)) problems.push(`bad gender: ${k}`);
    const premierRec = product.premier && r.tobacco === 'premier';
    if (premierRec && !product.premier.bands.includes(r.band)) problems.push(`Premier rate outside the Premier bands: ${k}`);
    if (!premierRec && !product.tobaccoClasses.includes(r.tobacco)) problems.push(`tobacco class not used by this product: ${k}`);
    if (!/^\d+\.\d{2}$/.test(String(r.annualRatePer1000))) problems.push(`rate is not a 2-decimal string: ${k} = ${r.annualRatePer1000}`);
    else if (Number(r.annualRatePer1000) <= 0) problems.push(`rate is not positive: ${k}`);
  }
  for (let age = product.issueAges.min; age <= product.issueAges.max; age++)
    for (const gender of ['male', 'female'])
      for (const tobacco of product.tobaccoClasses) {
        if (!product.bands) {
          if (!seen.has(keyOf(age, gender, tobacco))) problems.push(`missing rate: age ${age}, ${gender}, ${tobacco}`);
          continue;
        }
        // Banded: every band the age can buy (its face limit) needs a rate, except the declared unconfirmed cells.
        const cap = ageMaxFace(product, age) ?? product.faceAmount.max;
        for (const b of product.bands)
          if (b.min <= cap && !isUnconfirmed(product, b.band, age, gender, tobacco) && !seen.has(keyOf(age, gender, tobacco, b.band)))
            problems.push(`missing rate: age ${age}, ${gender}, ${tobacco}, band ${b.band}`);
      }
  // V1.8: a product with a Premier class needs a Premier rate in each Premier band its ages can buy.
  if (product.premier)
    for (let age = product.issueAges.min; age <= product.issueAges.max; age++)
      for (const gender of ['male', 'female'])
        for (const b of product.bands.filter((x) => product.premier.bands.includes(x.band)))
          if (b.min <= (ageMaxFace(product, age) ?? product.faceAmount.max) && !seen.has(keyOf(age, gender, 'premier', b.band)))
            problems.push(`missing Premier rate: age ${age}, ${gender}, band ${b.band}`);
  if (product.printedPremiums) problems.push(...checkPrintedPremiums(product, dataset, seen));
  return problems;
}

const TWO_DP = /^\d+\.\d{2}$/;

/** Products whose card prints premiums (Gerber): every printed premium must
 *  be present and the derived rate must reproduce it to the cent, or the
 *  whole table is refused. */
function checkPrintedPremiums(product, dataset, seen) {
  const problems = [];
  const printed = new Map();
  for (const p of dataset.printedPremiums ?? []) {
    const k = `${p.issueAge}|${p.gender}|${p.coverage}`;
    if (printed.has(k)) problems.push(`duplicate printed premium ${k}`);
    printed.set(k, p);
    if (!TWO_DP.test(String(p.monthlyPremium))) problems.push(`printed premium is not a 2-decimal string: ${k}`);
  }
  const expected = (product.issueAges.max - product.issueAges.min + 1) * 2 * product.printedPremiums.coverage.length;
  if (printed.size !== expected) problems.push(`expected ${expected} printed premiums, found ${printed.size}`);
  for (let age = product.issueAges.min; age <= product.issueAges.max; age++)
    for (const gender of ['male', 'female']) {
      const rec = seen.get(keyOf(age, gender, 'any'));
      for (const coverage of product.printedPremiums.coverage) {
        const p = printed.get(`${age}|${gender}|${coverage}`);
        if (!p) problems.push(`missing printed premium: age ${age}, ${gender}, $${coverage}`);
        else if (rec && TWO_DP.test(String(rec.annualRatePer1000))) {
          const calc = toFixed(monthlyPremium({ coverage, annualRatePer1000: rec.annualRatePer1000, policyFee: product.policyFee, modalFactor: product.modalFactor }), 2);
          if (calc !== p.monthlyPremium)
            problems.push(`derived rate does not reproduce the printed premium: age ${age}, ${gender}, $${coverage} (${calc} vs ${p.monthlyPremium})`);
        }
      }
    }
  return problems;
}

/** Monthly premium from its parts (strings or numbers), exact. */
export function monthlyPremium({ coverage, annualRatePer1000, policyFee, modalFactor }) {
  const annual = add(mul(div10(dec(coverage), 3), dec(annualRatePer1000)), dec(policyFee));
  return round(mul(annual, dec(modalFactor)), 2);
}

export function createEngine(datasets = {}) {
  const tables = {};
  const loadProblems = {};
  for (const [id, product] of Object.entries(PRODUCTS)) {
    const ds = datasets[id];
    if (!ds) continue;
    const problems = validateDataset(product, ds);
    if (problems.length) {
      loadProblems[id] = problems;
      continue;
    }
    const table = new Map(ds.records.map((r) => [keyOf(r.issueAge, r.gender, r.tobacco, product.bands ? r.band : null), r]));
    tables[id] = { table, meta: { extractedAt: ds.extractedAt, sourceSha256: ds.sourceSha256 } };
  }

  const fail = (reason, message, extra = {}) => ({ ok: false, reason, message, ...extra });

  /** Face-amount limits that apply, and where they come from. */
  function limitsFor(product, state, age = null) {
    const rule = state ? product.stateRules[state] : null;
    const increment = product.faceAmount.increment ?? null;
    if (rule?.faceAmount) return { ...rule.faceAmount, increment, verified: true, basis: `carrier (${state})` };
    const byAge = Number.isInteger(age) ? ageMaxFace(product, age) : null;
    if (product.faceAmount.min != null)
      return { min: product.faceAmount.min, max: byAge ?? product.faceAmount.max, increment, verified: product.faceAmount.verified !== false, basis: byAge ? `carrier (ages ${age})` : 'carrier' };
    return { min: WORKING_COVERAGE.min, max: WORKING_COVERAGE.max, increment: null, verified: false, basis: 'working range (carrier limits not in the supplied source)' };
  }

  function quote(input) {
    const { productId, age, gender, coverage } = input ?? {};
    const product = PRODUCTS[productId];
    if (!product) return fail('unknown_product', `No product "${productId}".`);
    const base = { productId, carrier: product.carrier, product: product.product, rateClass: product.planClass };
    if (!tables[productId])
      return loadProblems[productId]
        ? fail('rates_invalid', 'The rate table failed validation.', base)
        : fail('rates_not_loaded', 'The rate table for this product has not been loaded.', base);

    const state = input.state == null || input.state === '' ? null : String(input.state).toUpperCase();
    if (state && !STATES.includes(state)) return fail('invalid_state', `Unknown state "${input.state}".`, base);
    const rule = state ? product.stateRules[state] : null;
    if (rule?.unavailable) return fail('unavailable_in_state', rule.note, base);

    if (!Number.isInteger(age)) return fail('invalid_age', 'Age must be a whole number (age last birthday).', base);
    const ages = rule?.issueAges ?? product.issueAges;
    if (age < ages.min || age > ages.max)
      return fail('age_out_of_range', `Issue ages are ${ages.min}-${ages.max}${rule?.issueAges ? ` in ${state}` : ''}.`, base);
    if (!['male', 'female'].includes(gender)) return fail('invalid_gender', 'Gender must be "male" or "female".', base);
    if (typeof input.tobacco !== 'boolean') return fail('invalid_tobacco', 'Tobacco must be true or false.', base);
    if (!Number.isInteger(coverage) || coverage <= 0) return fail('invalid_coverage', 'Coverage must be a whole-dollar amount.', base);
    const limits = limitsFor(product, state, age);
    // V4.29 (Randy): a Desired Premium may buy less than the product's minimum; it is still shown.
    if ((coverage < limits.min && input.belowMinimumOk !== true) || coverage > limits.max)
      return fail(
        'coverage_out_of_range',
        `Coverage must be $${limits.min.toLocaleString('en-US')} to $${limits.max.toLocaleString('en-US')}.`,
        { ...base, limits },
      );

    // Rate lookup: the product's own tobacco classes only (Gerber has one
    // rate whatever the tobacco answer); a state's unisex rule picks the
    // table's gender.
    const tobaccoClass = product.tobaccoClasses.includes('any') ? 'any' : input.tobacco ? 'tobacco' : 'non-tobacco';
    const tableGender = rule?.genderTable ?? gender;
    // V1.5 banded products: the rate comes from the coverage's band; never quoted
    // below the first band or from an unconfirmed printed rate.
    let band = null;
    if (product.bands) {
      band = bandFor(product, coverage)?.band ?? null;
      if (band == null) return fail('coverage_out_of_range', `Coverage must be $${limits.min.toLocaleString('en-US')} to $${limits.max.toLocaleString('en-US')}.`, { ...base, limits });
      if (isUnconfirmed(product, band, age, tableGender, tobaccoClass)) return fail('rate_unconfirmed', 'This printed rate is awaiting carrier confirmation.', base);
    }
    // V1.8 (Randy): the best published class the collected answers allow. Transamerica
    // Premier for no tobacco in the last 12 months (agent guide 07/26 decision chart:
    // tobacco use >1 year = Premier), in the Premier bands ($10,000 and up), outside
    // the states where Premier isn't offered; otherwise the Select class.
    const pr = product.premier;
    const usePremier = Boolean(pr && !input.tobacco && pr.bands.includes(band) && coverage >= pr.minFace && !(state && pr.excludedStates.includes(state)));
    const rateClass = usePremier ? 'premier' : tobaccoClass;
    const rec = tables[productId].table.get(keyOf(age, tableGender, rateClass, band));
    if (!rec) return fail('rate_missing', 'No rate for this combination.', base);

    const premium = monthlyPremium({
      coverage,
      annualRatePer1000: rec.annualRatePer1000,
      policyFee: product.policyFee,
      modalFactor: product.modalFactor,
    });
    return {
      ok: true,
      ...base,
      ...(pr ? { rateClass: usePremier ? pr.label : input.tobacco ? 'Select Tobacco' : 'Select Nontobacco' } : {}),
      monthlyPremium: toFixed(premium, 2),
      monthlyPremiumCents: toCents(premium),
      inputs: { age, gender, tobacco: input.tobacco, coverage, state },
      rate: { annualRatePer1000: rec.annualRatePer1000, gender: tableGender, tobacco: tobaccoClass, band, rateClass: usePremier ? 'premier' : tobaccoClass, sourcePage: rec.sourcePage },
      formula: { policyFee: product.policyFee, modalFactor: product.modalFactor, modalMode: product.modalMode, rounding: product.rounding },
      limits,
      stateRule: rule?.note ?? null,
      availability: { verified: Boolean(product.availability?.verified), note: product.availability?.note ?? null },
      source: { ...product.source, extractedAt: tables[productId].meta.extractedAt, sourceSha256: tables[productId].meta.sourceSha256 },
    };
  }

  /**
   * V4.29 Desired Premium: the most whole-dollar coverage whose monthly
   * premium (the same formula and rounding as quote()) is at most the given
   * monthly premium, then that coverage's ordinary quote. Nothing is
   * estimated. Randy (V4.29): an amount under the product's minimum is
   * shown as it is; one over its maximum is refused (premium_above_maximum).
   * input: { productId, age, gender, tobacco, state, premium: '50.00' }
   */
  function coverageForPremium(input) {
    const product = PRODUCTS[input?.productId];
    if (!product) return fail('unknown_product', `No product "${input?.productId}".`);
    const state = input.state == null || input.state === '' ? null : String(input.state).toUpperCase();
    const limits = limitsFor(product, state && STATES.includes(state) ? state : null, Number.isInteger(input.age) ? input.age : null);
    if (product.bands) return bandedCoverageForPremium(product, input, limits);
    // Validates everything but the amount (rates loaded, state, age, gender, tobacco).
    const probe = quote({ ...input, coverage: limits.min });
    if (!probe.ok) return probe;
    let target;
    try { target = dec(input.premium); } catch { target = null; }
    if (!target || cmp(target, dec('0')) <= 0) return fail('invalid_premium', 'Enter a monthly premium.', { productId: probe.productId });
    const parts = { annualRatePer1000: probe.rate.annualRatePer1000, policyFee: product.policyFee, modalFactor: product.modalFactor };
    const fits = (c) => c > 0 && cmp(monthlyPremium({ ...parts, coverage: c }), target) <= 0;
    // Start from the floating-point estimate, then settle it with exact arithmetic.
    const est = ((Number(input.premium) / Number(product.modalFactor) - Number(product.policyFee)) * 1000) / Number(probe.rate.annualRatePer1000);
    let c = Math.max(0, Math.floor(Number.isFinite(est) ? est : 0));
    while (c > 0 && !fits(c)) c--;
    while (fits(c + 1)) c++;
    const base = { productId: probe.productId, carrier: probe.carrier, product: probe.product, rateClass: probe.rateClass, limits };
    if (c < 1) return fail('premium_too_low', 'This premium is below this plan\'s minimum.', base);
    if (c > limits.max) return fail('premium_above_maximum', 'This premium is above this plan\'s maximum coverage.', base);
    return quote({ ...input, coverage: c, belowMinimumOk: true });
  }

  /**
   * V1.5: Desired Premium for a banded product. Each band has its own rate, so
   * the largest whole-dollar coverage within each band (and the age's face
   * limits) whose exact premium fits is found, highest band first. Nothing
   * below the first band is quoted (no rate exists there).
   */
  function bandedCoverageForPremium(product, input, limits) {
    const probe = quote({ ...input, coverage: limits.min });
    if (!probe.ok && probe.reason !== 'rate_unconfirmed') return probe;
    let target;
    try { target = dec(input.premium); } catch { target = null; }
    if (!target || cmp(target, dec('0')) <= 0) return fail('invalid_premium', 'Enter a monthly premium.', { productId: product.id });
    const base = { productId: product.id, carrier: product.carrier, product: product.product, rateClass: product.planClass, limits };
    let overMax = false;
    for (const b of [...product.bands].reverse()) {
      const lo = Math.max(b.min, limits.min);
      const hi = Math.min(b.max, limits.max);
      if (lo > hi) continue;
      const q = quote({ ...input, coverage: lo });
      if (!q.ok) continue;
      const parts = { annualRatePer1000: q.rate.annualRatePer1000, policyFee: product.policyFee, modalFactor: product.modalFactor };
      const fits = (c) => cmp(monthlyPremium({ ...parts, coverage: c }), target) <= 0;
      if (!fits(lo)) continue;
      // The premium rises with coverage inside a band: binary search the largest fit.
      let a = lo, z = hi + 1;
      while (z - a > 1) { const m = Math.floor((a + z) / 2); if (fits(m)) a = m; else z = m; }
      if (a === hi && b.max >= limits.max && hi === limits.max) {
        // Fits even at the maximum: check whether one more dollar would exceed the plan.
        overMax = fits(hi) && cmp(monthlyPremium({ ...parts, coverage: hi + 1 }), target) <= 0;
        if (overMax) return fail('premium_above_maximum', 'This premium is above this plan\'s maximum coverage.', base);
      }
      return quote({ ...input, coverage: a });
    }
    return fail('premium_too_low', 'This premium is below this plan\'s minimum.', base);
  }

  /** Quote several products for one applicant; unavailable ones keep their reason. No ranking or tier is assigned here. */
  const quoteMany = (input, productIds = Object.keys(PRODUCTS)) => productIds.map((productId) => quote({ ...input, productId }));

  const status = () =>
    Object.fromEntries(Object.keys(PRODUCTS).map((id) => [id, tables[id] ? 'loaded' : loadProblems[id] ? 'invalid' : 'not loaded']));

  return { quote, quoteMany, coverageForPremium, status, loadProblems };
}
