// @ts-check
// Three-column pricing comparison V1.0 (Randy, December 2026; preview).
// The third results column lists every additional final expense product we
// can price reliably, sorted from the lowest premium up, for the visitor's
// age, gender, tobacco answer and coverage (or Desired Premium). Nothing is
// estimated: a product with no exact rate for the inputs is left out.
//
// Sources:
//   - the rate engine's own verified products (engine.js / products.js):
//     Aetna Accendo Preferred, Mutual of Omaha Living Promise Level,
//     Transamerica FE Express Solution and Gerber Guaranteed Life, minus the
//     two products shown in the first two cards;
//   - pricing records from the private insurance knowledge base whose
//     calculation reproduces the carriers' printed examples (or Randy's
//     verified benchmark), flattened by scripts/rates-comparison-publish.mjs
//     and stored only in Redis (`rates:cmp:v1:preview`); the tables are
//     producer-only and never in this public repository;
//   - Colonial Penn's coverage per $9.95 unit (src/data/colonial-penn-units.json,
//     already public on the Colonial Penn pages), stored in the same payload.

import { cmp, dec, toCents, toFixed } from './decimal.js';
import { monthlyPremium } from './engine.js';

export const CMP_FORMAT = 'fexguy-rates-cmp-1';
export const CMP_CACHE_MS = 5 * 60 * 1000;
/** Preview only: no production payload exists until Randy approves one. @param {Record<string, string | undefined>} env */
export const comparisonKey = (env) => `rates:cmp:v1:${env.VERCEL_ENV === 'production' ? 'production' : 'preview'}`;

/** Engine products listed in the comparison when they are not already shown in a card. */
export const ENGINE_ROWS = [
  { productId: 'aetna-accendo-preferred', carrier: 'Aetna', classification: 'Accendo Preferred' },
  { productId: 'moo-living-promise-level', carrier: 'Mutual of Omaha', classification: 'Living Promise Level' },
  { productId: 'transamerica-fe-express-select', carrier: 'Transamerica', classification: 'FE Express Solution' },
  { productId: 'gerber-guaranteed-life', carrier: 'Gerber Life', classification: 'Guaranteed Issue' },
];

/** @type {{ key: string, at: number, value: any } | null} */
let cache = null;
export function clearComparisonCache() { cache = null; }

/** @param {{ get(key: string): Promise<string | null> }} store @param {Record<string, string | undefined>} env */
export async function loadComparison(store, env, now = Date.now()) {
  const key = comparisonKey(env);
  if (cache && cache.key === key && now - cache.at < CMP_CACHE_MS) return cache.value;
  let value = null;
  try {
    const raw = await store.get(key);
    const p = raw ? JSON.parse(raw) : null;
    if (p && p.format === CMP_FORMAT && Array.isArray(p.products)) value = p;
  } catch { value = null; }
  cache = { key, at: now, value };
  return value;
}

/** Face limits for an age (the record's age bands first). @param {any} p @param {number} age */
function limitsFor(p, age) {
  const band = (p.faceByAge ?? []).find((b) => age >= b.minAge && age <= b.maxAge);
  return { min: band?.min ?? p.face.min, max: band?.max ?? p.face.max };
}

/** One knowledge-base product: (rate x face / 1000 + fee) x monthly factor, rounded half up. */
function kbPremium(p, age, gender, tobacco, coverage) {
  if (age < p.ages.min || age > p.ages.max) return null;
  const lim = limitsFor(p, age);
  if (coverage < lim.min || coverage > lim.max) return null;
  const rate = p.rates[`${age}|${gender}|${tobacco ? 'tobacco' : 'non_tobacco'}`];
  if (rate == null || rate === '') return null;
  return monthlyPremium({ coverage, annualRatePer1000: rate, policyFee: p.fee, modalFactor: p.factor });
}

/** Most whole-dollar coverage (within the age's limits) whose premium is at most `target`. */
function kbCoverageForPremium(p, age, gender, tobacco, target) {
  const lim = limitsFor(p, age);
  const fits = (c) => { const m = kbPremium(p, age, gender, tobacco, c); return m && cmp(m, target) <= 0; };
  if (!fits(lim.min)) return null;
  if (fits(lim.max)) return { coverage: lim.max, overMax: true };
  let a = lim.min, z = lim.max;
  while (z - a > 1) { const m = Math.floor((a + z) / 2); if (fits(m)) a = m; else z = m; }
  return { coverage: a, overMax: false };
}

/** Colonial Penn: whole $9.95 units; coverage per unit by age and sex (ages 50-80, 25 units maximum). */
function colonialPenn(cp, age, gender, coverage, target) {
  const row = (cp?.[gender] ?? []).find((r) => r.age === age);
  if (!row) return null;
  const max = cp.maxUnits;
  let units;
  if (target) units = Math.min(max, Math.floor(Math.round(Number(target) * 100) / Math.round(Number(cp.unitPrice) * 100)));
  else units = Math.min(max, Math.ceil(coverage / row.perUnit));
  if (units < 1) return null;
  const cents = units * Math.round(Number(cp.unitPrice) * 100);
  return { units, coverage: units * row.perUnit, cents };
}

/**
 * The comparison rows for one applicant, lowest premium first (or, with a
 * Desired Premium, most coverage first). `shown` = engine product ids already
 * in the first two cards (never repeated here).
 * @param {{ quote: (i: any) => any, coverageForPremium: (i: any) => any }} engine
 * @param {any} data the Redis payload (null = only the engine products)
 * @param {{ age: number, gender: 'male' | 'female', tobacco: boolean, coverage?: number, premium?: string }} input
 * @param {string[]} shown
 * @param {string} state
 */
export function priceComparison(engine, data, input, shown, state) {
  const { age, gender, tobacco } = input;
  const byPremium = typeof input.premium === 'string';
  /** @type {{ carrier: string, classification: string, monthlyPremium: string, cents: number, coverage: number, units?: number }[]} */
  const rows = [];
  for (const r of ENGINE_ROWS) {
    if (shown.includes(r.productId)) continue;
    const q = byPremium
      ? engine.coverageForPremium({ productId: r.productId, age, gender, tobacco, state, premium: input.premium })
      : engine.quote({ productId: r.productId, age, gender, tobacco, state, coverage: input.coverage });
    if (!q?.ok) continue;
    const cls = r.productId === 'transamerica-fe-express-select' && q.rateClass ? `${r.classification}, ${q.rateClass === 'Premier' ? 'Premier' : 'Select'}` : r.classification;
    rows.push({ carrier: r.carrier, classification: cls, monthlyPremium: q.monthlyPremium, cents: q.monthlyPremiumCents, coverage: q.inputs.coverage });
  }
  for (const p of data?.products ?? []) {
    if (p.states && !p.states.includes(state)) continue;
    let coverage = input.coverage ?? 0;
    if (byPremium) {
      const found = kbCoverageForPremium(p, age, gender, tobacco, dec(/** @type {string} */ (input.premium)));
      if (!found || found.overMax) continue;
      coverage = found.coverage;
    }
    const m = kbPremium(p, age, gender, tobacco, coverage);
    if (!m) continue;
    rows.push({ carrier: p.carrier, classification: p.classification, monthlyPremium: toFixed(m, 2), cents: toCents(m), coverage });
  }
  const cp = colonialPenn(data?.colonialPenn, age, gender, input.coverage ?? 0, byPremium ? input.premium : null);
  if (cp) rows.push({ carrier: 'Colonial Penn', classification: `Guaranteed Acceptance, ${cp.units} unit${cp.units === 1 ? '' : 's'}`, monthlyPremium: (cp.cents / 100).toFixed(2), cents: cp.cents, coverage: cp.coverage, units: cp.units });
  rows.sort(byPremium ? (a, b) => b.coverage - a.coverage || a.cents - b.cents : (a, b) => a.cents - b.cents || a.carrier.localeCompare(b.carrier));
  // Coverage is shown only when it differs from the selected amount (unit plans, Desired Premium).
  return rows.map(({ cents, ...r }) => ({ ...r, coverageDiffers: byPremium || r.coverage !== input.coverage }));
}
