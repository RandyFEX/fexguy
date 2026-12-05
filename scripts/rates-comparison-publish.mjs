// Three-column pricing comparison V1.0 (Randy, December 2026): builds the
// comparison payload from the private insurance knowledge base and uploads it
// to Redis `rates:cmp:v1:preview` (server/rates/comparison.js). Preview only.
// No rate data is written to this repository.
//
//   node scripts/rates-comparison-publish.mjs --kb <path to knowledge base> [--dry-run]
//
// Only records whose calculation is exactly (rate x face/1000 + fee) x monthly
// factor, rounded half up, are accepted; each is checked against its own
// validation examples (or, for Aetna, Randy's verified Preferred benchmark).

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { monthlyPremium } from '../server/rates/engine.js';
import { toFixed } from '../server/rates/decimal.js';
import { CMP_FORMAT } from '../server/rates/comparison.js';
import { redisConfig, upstashStore } from '../server/health-search/stores.js';

const args = process.argv.slice(2);
const kb = args[args.indexOf('--kb') + 1];
if (!kb || args.indexOf('--kb') < 0) { console.error('--kb <path> is required'); process.exit(1); }
const dry = args.includes('--dry-run');
// Production needs --production (Randy's approval); the default target is the preview store.
const target = args.includes('--production') ? 'production' : 'preview';

/** Knowledge-base records used, with the display names and the class picked from wide tables. */
const SOURCES = [
  { file: 'carriers/aetna/pricing/aetna-accendo-final-expense-level-june-2020.json', id: 'aetna-accendo-standard', name: 'Aetna', label: 'Standard', carrier: 'Aetna', classification: 'Accendo Standard', cls: 'standard' },
  { file: 'carriers/american-amicable/pricing/american-amicable-senior-choice-immediate-3079-2-20.json', id: 'american-amicable-senior-choice-immediate', name: 'American Amicable', carrier: 'American Amicable', classification: 'Senior Choice Immediate' },
  { file: 'carriers/trinity-life-and-family-benefit-life/pricing/trinity-life-and-family-benefit-life-golden-eagle-simplified-issue-fe-ag-06-2023.json', id: 'golden-eagle-simplified-issue', name: 'Trinity Life', label: 'First Day Coverage', carrier: 'Trinity Life / Family Benefit Life', classification: 'Golden Eagle Simplified Issue' },
  // American Amicable Senior Choice Return of Premium (agent guide 3079(2/20)): return of premium plus 10% interest
  // "for 3 years if under age 65, 2 years if age 65 or older"; issue ages 50-75 in MO, 50-76 in NJ; $5,000 minimum in WA.
  { file: 'carriers/american-amicable/pricing/american-amicable-senior-choice-return-of-premium-3079-2-20.json', id: 'american-amicable-senior-choice-rop', name: 'American Amicable', carrier: 'American Amicable', classification: 'Senior Choice Return of Premium',
    wait: true, waitByAge: [{ minAge: 50, maxAge: 64, label: '3-Yr Wait' }, { minAge: 65, maxAge: 85, label: '2-Yr Wait' }], stateOverrides: true },
  // Aflac Final Expense Whole Life, Preferred: (rate x units + $48) x 0.0875, rounded half up (live quote 2026-12-05: 65 male NS $10,000 = $55.81).
  { file: 'carriers/aflac/pricing/aflac-final-expense-whole-life-preferred-rate-sheet.json', id: 'aflac-final-expense-preferred', name: 'Aflac', label: 'Preferred', carrier: 'Aflac', classification: 'Final Expense Whole Life, Preferred' },
  // GTL Heritage Plan (graded: year 1 premiums paid plus 5%, year 2 50%, full face from year 3), rate sheet 16D217 (1/1/26):
  // (rate x units + $54) x 0.08333, rounded half up (live quotes 2026-12-05: 65 male $5,000 = $50.75, $10,000 = $97.00).
  { file: 'carriers/guarantee-trust-life/pricing/guarantee-trust-life-heritage-plan-graded-16d217-1-1-26.json', id: 'gtl-heritage-graded', name: 'GTL', carrier: 'Guarantee Trust Life', classification: 'Heritage Plan Graded', wait: true, waitByAge: [{ minAge: 0, maxAge: 150, label: 'Graded' }] },
];

function csv(path) {
  const [head, ...lines] = readFileSync(path, 'utf8').trim().split(/\r?\n/);
  const cols = head.split(',');
  return lines.map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v])));
}

/** CSV with quoted headers such as "Male $5,000". */
function csvQuoted(path) {
  const split = (l) => l.match(/("[^"]*"|[^,]*)(,|$)/g).filter((x, i, a) => i < a.length - 1 || x !== '').map((x) => x.replace(/,$/, '').replace(/^"|"$/g, ''));
  const [head, ...lines] = readFileSync(path, 'utf8').trim().split(/\r?\n/);
  const cols = split(head);
  return lines.map((l) => Object.fromEntries(split(l).map((v, i) => [cols[i], v])));
}

const products = [];
for (const s of SOURCES) {
  const rec = JSON.parse(readFileSync(join(kb, s.file), 'utf8'));
  const steps = rec.calculation.steps.map((x) => x.op).join(',');
  if (steps !== 'lookup,divide,multiply,add,choose,multiply,round') throw new Error(`${s.id}: unexpected calculation ${steps}`);
  const [lookup, , , addStep, choose, , roundStep] = rec.calculation.steps;
  if (roundStep.places !== 2 || roundStep.rounding !== 'half_up') throw new Error(`${s.id}: unexpected rounding`);
  const fee = addStep.args[1];
  const factor = choose.options.monthly;
  const table = rec.rate_tables.find((t) => t.table_id === lookup.table_id);
  const rows = csv(join(kb, s.file.replace(/[^/]+$/, ''), table.data_file));
  const vmap = lookup.value_column_map;
  const rates = {};
  for (const row of rows) {
    const keyIn = {};
    for (const k of lookup.keys) {
      const raw = row[k.column];
      keyIn[k.input] = k.value_map ? Object.entries(k.value_map).find(([, v]) => v === raw)?.[0] : Number(raw);
    }
    for (const gender of ['male', 'female']) for (const tobacco of ['non_tobacco', 'tobacco']) {
      if (keyIn.gender && keyIn.gender !== gender) continue;
      const inp = { underwriting_class: s.cls, gender, tobacco };
      const colKey = vmap.inputs.map((i) => inp[i]).join('|');
      const col = vmap.columns[colKey];
      const v = row[col]?.replace(/^\$/, '');
      if (v && /^\d+\.\d{2}$/.test(v)) rates[`${keyIn.age}|${gender}|${tobacco}`] = v;
    }
  }
  const e = rec.eligibility;
  const p = {
    id: s.id, name: s.name, ...(s.label ? { label: s.label } : {}), carrier: s.carrier, classification: s.classification, fee, factor,
    ages: { min: e.min_issue_age, max: e.max_issue_age },
    face: { min: e.min_face_amount, max: e.max_face_amount },
    faceByAge: (e.face_limits_by_age ?? []).map((b) => ({ minAge: b.min_age, maxAge: b.max_age, min: b.min_face_amount, max: b.max_face_amount })),
    states: rec.applicable_states?.length ? rec.applicable_states.filter((x) => !(rec.excluded_states ?? []).includes(x)) : null,
    source: rec.pricing_id,
    rates,
  };
  if (s.wait) { p.wait = true; p.waitByAge = s.waitByAge; }
  if (s.stateOverrides) p.stateOverrides = (e.state_overrides ?? []).map((o) => ({ states: o.states, maxAge: o.max_issue_age ?? null, minFace: o.min_face_amount ?? null }));
  // Check against the record's own monthly validation examples.
  let checked = 0, bad = 0;
  for (const ex of rec.validation_examples ?? []) {
    const i = ex.inputs ?? {};
    if (i.mode !== 'monthly' || (s.cls && i.underwriting_class !== s.cls)) continue;
    // Aetna's 2020 quote-tool screenshots match no class (Preferred included); the rate guide's own example and Randy's benchmark are checked below.
    if (s.cls && ex.source_type === 'carrier_quote_result') continue;
    const r = rates[`${i.age}|${i.gender}|${i.tobacco ?? 'non_tobacco'}`]; // no tobacco input = no tobacco classes (GTL)
    const got = r ? toFixed(monthlyPremium({ coverage: i.face_amount, annualRatePer1000: r, policyFee: fee, modalFactor: factor }), 2) : null;
    checked++;
    if (got !== String(ex.expected?.premium ?? ex.expected_premium ?? ex.expected)) bad++;
  }
  console.log(`${s.id}: ${Object.keys(rates).length} rates, ${checked} examples checked, ${bad} mismatched`);
  if (bad) throw new Error(`${s.id}: validation examples do not reproduce`);
  products.push(p);
}

// Aetna: Randy's verified benchmark (age 61 male non-tobacco $25,000 Preferred = $126.00) on the same table and formula.
{
  const rec = JSON.parse(readFileSync(join(kb, SOURCES[0].file), 'utf8'));
  const rows = csv(join(kb, 'carriers/aetna/pricing', rec.rate_tables[0].data_file));
  const r = rows.find((x) => x['Attained Age'] === '61')['PREFERRED MALE NON SMOKER'];
  const got = toFixed(monthlyPremium({ coverage: 25000, annualRatePer1000: r, policyFee: '40', modalFactor: '0.0875' }), 2);
  if (got !== '126.00') throw new Error(`Aetna benchmark ${got}`);
  const r50 = rows.find((x) => x['Attained Age'] === '50')['PREFERRED MALE NON SMOKER'];
  const ex = toFixed(monthlyPremium({ coverage: 15000, annualRatePer1000: r50, policyFee: '40', modalFactor: '0.0875' }), 2);
  if (ex !== '49.83') throw new Error(`Aetna rate guide example ${ex}`);
  console.log('aetna: Randy benchmark 126.00 and rate guide p.1 example 49.83 reproduced');
}

// Lincoln Heritage Final Expense (rate book FERATE24, p.20 method #2, bank draft/PAC):
// monthly = PAC rate x thousands of face + monthly riders (none here) + $3.00 policy fee.
// Stored as (rate x face/1000 + 3.00) x 1. Minimum premium $15 per month before riders.
{
  const file = 'carriers/lincoln-heritage/pricing/lincoln-heritage-final-expense-ferate24.json';
  const rec = JSON.parse(readFileSync(join(kb, file), 'utf8'));
  const pac = rec.calculation.steps.find((x) => x.op === 'lookup' && x.into === 'pac_rate');
  const fee = rec.calculation.steps.find((x) => x.into === 'policy_fee').options.monthly;
  if (fee !== '3.00') throw new Error(`Lincoln Heritage fee ${fee}`);
  const rows = csv(join(kb, 'carriers/lincoln-heritage/pricing', rec.rate_tables[0].data_file));
  const rates = {};
  for (const row of rows) for (const gender of ['male', 'female']) for (const tobacco of ['non_tobacco', 'tobacco']) {
    const v = row[pac.value_column_map.columns[`${tobacco}|${gender}`]];
    if (v && /^\d+\.\d{2}$/.test(v)) rates[`${row.Age}|${gender}|${tobacco}`] = v;
  }
  // Printed example #2 (58 female non-tobacco $10,000 PAC with $3.00 of AD&D rider = $46.50).
  const ex = rec.validation_examples.find((e) => e.inputs.mode === 'monthly');
  const i = ex.inputs;
  const got = toFixed(monthlyPremium({ coverage: i.face_amount, annualRatePer1000: rates[`${i.age}|${i.gender}|${i.tobacco}`], policyFee: (Number(fee) + Number(i.rider_monthly_premium)).toFixed(2), modalFactor: '1' }), 2);
  if (got !== ex.expected_premium) throw new Error(`Lincoln Heritage example ${got} vs ${ex.expected_premium}`);
  console.log(`lincoln-heritage-final-expense: ${Object.keys(rates).length} rates, printed PAC example ${got} reproduced`);
  const e = rec.eligibility;
  products.push({
    id: 'lincoln-heritage-final-expense', name: 'Lincoln Heritage', carrier: 'Lincoln Heritage', classification: 'Final Expense', fee, factor: '1', minBase: '15',
    ages: { min: e.min_issue_age, max: e.max_issue_age }, face: { min: null, max: e.max_face_amount },
    faceByAge: e.face_limits_by_age.map((b) => ({ minAge: b.min_age, maxAge: b.max_age, min: b.min_face_amount, max: b.max_face_amount })),
    states: null, source: rec.pricing_id, rates,
  });
}

// Corebridge Guaranteed Issue Whole Life (American General Life; Rate Calculator AGLC200470 REV1221,
// "Rates good as of 02/05/2021"; not confirmed current): (rate x face/1000, rounded to the cent, + $24) x 0.0834,
// rounded to the cent. Rates are printed only for $5,000/$10,000/$15,000/$20,000/$25,000 columns, ages 50-80,
// by sex (no tobacco classes). Not issued in NY; Montana uses unisex rates that are not printed, so MT is left out.
{
  const file = 'carriers/corebridge/pricing/corebridge-giwl-rates-0221.json';
  const rec = JSON.parse(readFileSync(join(kb, file), 'utf8'));
  const steps = rec.calculation.steps.map((x) => x.op).join(',');
  if (steps !== 'lookup,multiply,divide,round,add,choose,multiply,round') throw new Error(`corebridge: unexpected calculation ${steps}`);
  const fee = rec.calculation.steps[4].args[1];
  const factor = rec.calculation.steps[5].options.monthly;
  if (fee !== '24' || factor !== '0.0834') throw new Error(`corebridge: fee ${fee} factor ${factor}`);
  const lookup = rec.calculation.steps[0];
  const rows = csvQuoted(join(kb, 'carriers/corebridge/pricing', rec.rate_tables[0].data_file));
  const faces = [5000, 10000, 15000, 20000, 25000];
  const rates = {};
  for (const row of rows) for (const gender of ['male', 'female']) for (const face of faces) {
    const v = row[lookup.value_column_map.columns[`${gender}|${face}`]];
    if (!v || !/^\d+\.\d{2}$/.test(v)) continue;
    for (const tobacco of ['non_tobacco', 'tobacco']) rates[`${row['Issue Age']}|${gender}|${tobacco}|${face}`] = v;
  }
  let bad = 0;
  for (const ex of rec.validation_examples) {
    const i = ex.inputs;
    const got = toFixed(monthlyPremium({ coverage: i.face_amount, annualRatePer1000: rates[`${i.age}|${i.gender}|non_tobacco|${i.face_amount}`], policyFee: fee, modalFactor: factor }), 2);
    if (got !== ex.expected_premium) bad++;
  }
  if (bad || rec.validation_examples.length !== 33) throw new Error(`corebridge: ${bad} of ${rec.validation_examples.length} examples mismatched`);
  console.log(`corebridge-giwl: ${Object.keys(rates).length} rates, 33 carrier examples reproduced`);
  const e = rec.eligibility;
  products.push({
    id: 'corebridge-giwl', name: 'Corebridge', carrier: 'Corebridge', classification: 'Guaranteed Issue Whole Life', wait: true, fee, factor, faces,
    ages: { min: e.min_issue_age, max: e.max_issue_age }, face: { min: e.min_face_amount, max: e.max_face_amount }, faceByAge: [],
    states: rec.applicable_states.filter((x) => !rec.excluded_states.includes(x) && x !== 'MT'),
    rateDate: '2021-02-05', rateCurrency: 'not confirmed current', source: rec.pricing_id, rates,
  });
}

const cpData = JSON.parse(readFileSync(new URL('../src/data/colonial-penn-units.json', import.meta.url), 'utf8'));
const colonialPenn = { unitPrice: '9.95', maxUnits: cpData.maxUnits, male: cpData.male.map(({ age, perUnit }) => ({ age, perUnit })), female: cpData.female.map(({ age, perUnit }) => ({ age, perUnit })) };

const payload = { format: CMP_FORMAT, target, publishedAt: new Date().toISOString(), products, colonialPenn };
if (dry) { console.log('dry run: nothing uploaded'); process.exit(0); }
const cfg = redisConfig(process.env);
if (!cfg) { console.error('No Redis configuration (KV_REST_API_URL / KV_REST_API_TOKEN).'); process.exit(1); }
await upstashStore(cfg).set(`rates:cmp:v1:${target}`, JSON.stringify(payload));
console.log(`uploaded rates:cmp:v1:${target}`);
