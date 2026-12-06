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
// V1.1 (Randy, December 2026): `name` is the compact label shown in the column; `wait` marks a
// two-year waiting period (shown as "2-Yr Wait").
export const ENGINE_ROWS = [
  { productId: 'aetna-accendo-preferred', name: 'Aetna', label: 'Preferred', carrier: 'Aetna', classification: 'Accendo Preferred', wait: false },
  { productId: 'moo-living-promise-level', name: 'Mutual of Omaha', carrier: 'Mutual of Omaha', classification: 'Living Promise Level', wait: false },
  { productId: 'transamerica-fe-express-select', name: 'Transamerica', carrier: 'Transamerica', classification: 'FE Express Solution', wait: false },
  { productId: 'gerber-guaranteed-life', name: 'Gerber Life', carrier: 'Gerber Life', classification: 'Guaranteed Issue', wait: true },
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
  return { min: band?.min ?? p.face.min ?? null, max: band?.max ?? p.face.max };
}

/** Rate key; products priced only at printed face amounts (`faces`, Corebridge GIWL) key by face too. */
const rateKey = (p, age, gender, tobacco, coverage) => `${age}|${gender}|${tobacco ? 'tobacco' : 'non_tobacco'}${p.faces ? `|${coverage}` : ''}`;

/** One knowledge-base product: (rate x face / 1000 + fee) x monthly factor, rounded half up. */
function kbPremium(p, age, gender, tobacco, coverage) {
  if (age < p.ages.min || age > p.ages.max) return null;
  const lim = limitsFor(p, age);
  if ((lim.min != null && coverage < lim.min) || coverage > lim.max) return null;
  // Only the printed face amounts are priced (never interpolated).
  if (p.faces && !p.faces.includes(coverage)) return null;
  const rate = p.rates[rateKey(p, age, gender, tobacco, coverage)];
  if (rate == null || rate === '') return null;
  // Lincoln Heritage: "minimum premium is $15 per month, before riders" (rate x thousands, before the fee).
  if (p.minBase && (Number(rate) * coverage) / 1000 < Number(p.minBase)) return null;
  return monthlyPremium({ coverage, annualRatePer1000: rate, policyFee: p.fee, modalFactor: p.factor });
}

/** Most whole-dollar coverage (within the age's limits) whose premium is at most `target`. */
function kbCoverageForPremium(p, age, gender, tobacco, target) {
  if (p.faces) {
    // Printed face amounts only: the largest one whose premium is at most the target.
    const fit = [...p.faces].sort((a, b) => b - a).find((c) => { const m = kbPremium(p, age, gender, tobacco, c); return m && cmp(m, target) <= 0; });
    return fit == null ? null : { coverage: fit, overMax: fit === Math.max(...p.faces) };
  }
  const lim = limitsFor(p, age);
  if (lim.min == null) {
    // No printed minimum face (Lincoln Heritage): the smallest amount that meets its minimum premium.
    const rate = Number(p.rates[`${age}|${gender}|${tobacco ? 'tobacco' : 'non_tobacco'}`]);
    if (!rate) return null;
    lim.min = Math.ceil((Number(p.minBase ?? 0) * 1000) / rate) || 1;
  }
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
  /** @type {{ name: string, wait: boolean, carrier: string, classification: string, monthlyPremium: string, cents: number, coverage: number, units?: number }[]} */
  const rows = [];
  for (const r of ENGINE_ROWS) {
    if (shown.includes(r.productId)) continue;
    const q = byPremium
      ? engine.coverageForPremium({ productId: r.productId, age, gender, tobacco, state, premium: input.premium })
      : engine.quote({ productId: r.productId, age, gender, tobacco, state, coverage: input.coverage });
    if (!q?.ok) continue;
    const cls = r.productId === 'transamerica-fe-express-select' && q.rateClass ? `${r.classification}, ${q.rateClass === 'Premier' ? 'Premier' : 'Select'}` : r.classification;
    rows.push({ name: r.name, ...(r.label ? { label: r.label } : {}), wait: r.wait, carrier: r.carrier, classification: cls, monthlyPremium: q.monthlyPremium, cents: q.monthlyPremiumCents, coverage: q.inputs.coverage });
  }
  for (const p of data?.products ?? []) {
    if (p.states && !p.states.includes(state)) continue;
    // State-specific issue ages and minimum face amounts (e.g. American Amicable ROP: MO 50-75, NJ 50-76, WA $5,000).
    const so = (p.stateOverrides ?? []).find((o) => o.states.includes(state));
    if (so?.maxAge != null && age > so.maxAge) continue;
    let coverage = input.coverage ?? 0;
    if (byPremium) {
      const found = kbCoverageForPremium(p, age, gender, tobacco, dec(/** @type {string} */ (input.premium)));
      if (!found || found.overMax) continue;
      coverage = found.coverage;
    }
    if (so?.minFace != null && coverage < so.minFace) continue;
    const m = kbPremium(p, age, gender, tobacco, coverage);
    if (!m) continue;
    // Waiting-period label by issue age where the period differs by age (American Amicable ROP).
    const waitLabel = (p.waitByAge ?? []).find((w) => age >= w.minAge && age <= w.maxAge)?.label;
    rows.push({ name: p.name ?? p.carrier, ...(p.label ? { label: p.label } : {}), wait: Boolean(p.wait), ...(waitLabel ? { waitLabel } : {}), carrier: p.carrier, classification: p.classification, monthlyPremium: toFixed(m, 2), cents: toCents(m), coverage });
  }
  const cp = colonialPenn(data?.colonialPenn, age, gender, input.coverage ?? 0, byPremium ? input.premium : null);
  if (cp) rows.push({ name: 'Colonial Penn', wait: true, carrier: 'Colonial Penn', classification: `Guaranteed Acceptance, ${cp.units} unit${cp.units === 1 ? '' : 's'}`, monthlyPremium: (cp.cents / 100).toFixed(2), cents: cp.cents, coverage: cp.coverage, units: cp.units });
  // V1.1 (Randy): lowest premium first. Desired Premium (Randy, December 2026): most coverage first.
  rows.sort((a, b) => (byPremium ? b.coverage - a.coverage || a.cents - b.cents : a.cents - b.cents || b.coverage - a.coverage) || a.name.localeCompare(b.name));
  // Coverage is shown only when it differs from the selected amount (unit plans, Desired Premium).
  return rows.map(({ cents, ...r }) => ({ ...r, coverageDiffers: byPremium || r.coverage !== input.coverage }));
}
