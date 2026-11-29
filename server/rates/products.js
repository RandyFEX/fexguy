// Product definitions for the Funeral Funds rate engine (Randy, November
// 2026, Rate Engine V2.0). Formula terms (policy fee, modal factor), rate
// class and issue ages are Randy's verified instructions, checked against
// the carriers' own guides where a guide was supplied. The rate tables
// themselves are NOT here: they are producer-only material and this
// repository is public, so they live in the git-ignored private/ folder
// (see README.md).
//
// Monthly premium = ROUND(((coverage / 1000 x annual rate) + policy fee)
//                         x monthly modal factor, 2)

/** @typedef {'male' | 'female'} Gender */
/** @typedef {'non-tobacco' | 'tobacco' | 'any'} TobaccoClass */

export const PRODUCTS = {
  // V4.8 (Randy, November 2026): the funnel prices Aetna's Preferred class
  // (it replaced the Standard class; Randy's explicit decision).
  'aetna-accendo-preferred': {
    id: 'aetna-accendo-preferred',
    carrier: 'Aetna CVS / Accendo Insurance Company',
    product: 'Final Expense Whole Life, Level plan',
    planClass: 'Preferred',
    policyFee: '40',
    modalFactor: '0.0875',
    modalMode: 'Monthly EFT',
    rounding: 'nearest whole cent (half up)',
    issueAges: { min: 40, max: 89 },
    tobaccoClasses: ['non-tobacco', 'tobacco'],
    // The supplied guide gives no face-amount limits or increments, and no
    // carrier document with them could be reached (V2.1 research): the engine
    // uses the working range and labels every result as such.
    faceAmount: { min: null, max: null, increment: null, verified: false, source: null },
    // The rate guide lists no state exceptions. That is not evidence of
    // nationwide availability, so availability is reported as unverified
    // until Randy supplies Accendo's product availability chart.
    availability: {
      verified: false,
      note: 'State availability not verified: the supplied rate guide lists no state exceptions and the carrier availability chart was not available.',
    },
    stateRules: {},
    source: {
      document: '2026 AETNA ACCENDO RATE GUIDE.pdf',
      form: 'ACCFE06153 (012021)',
      effective: 'Effective June 2020 (printed on the rate card)',
      ratePage: 2,
      termsPage: 1,
      verification: 'Confirmed by Randy against current agent quoting software (November 2026)',
    },
  },
  'moo-living-promise-level': {
    id: 'moo-living-promise-level',
    carrier: 'Mutual of Omaha (United of Omaha Life Insurance Company)',
    product: 'Living Promise Whole Life, Level Benefit plan',
    planClass: 'Level Benefit',
    policyFee: '36',
    modalFactor: '0.089',
    modalMode: 'Monthly bank draft (BSP)',
    rounding: 'nearest cent (half up)',
    issueAges: { min: 45, max: 85 },
    tobaccoClasses: ['non-tobacco', 'tobacco'],
    // Supplied guide page 2. Secondary (non-carrier) sources describe a $50,000
    // maximum after an August 2023 change; unconfirmed, so the guide stands.
    faceAmount: {
      min: 2000, max: 40000, increment: null, verified: true,
      source: 'Guide page 2: Face Amounts $2,000 - $40,000 (in WA, $5,000 - $40,000)',
    },
    availability: {
      verified: false,
      note: 'The supplied guide names only New York as unavailable; availability in other states is not confirmed by a state approval list.',
    },
    stateRules: {
      // Guide page 3: "In MT only, Unisex rates apply. The male rates listed
      // apply to Unisex rates in MT."
      MT: { genderTable: 'male', note: 'Unisex rates: the male rates apply (guide page 3).' },
      // Guide page 2: WA face amounts $5,000 - $40,000.
      WA: { faceAmount: { min: 5000, max: 40000 }, note: 'WA face amounts $5,000 - $40,000 (guide page 2).' },
      // Guide back page: "United of Omaha does not conduct business in New York."
      NY: { unavailable: true, note: 'United of Omaha does not conduct business in New York (guide back page).' },
    },
    source: {
      document: '2026 MOO LIVING PROMISE UNDERWRITING - RATE GUIDE.pdf',
      form: '461606',
      effective: null,
      ratePage: 3,
      termsPage: 2,
      verification: 'Confirmed by Randy against current agent quoting software (November 2026)',
    },
  },
  'gerber-guaranteed-life': {
    id: 'gerber-guaranteed-life',
    carrier: 'Gerber Life Insurance Company',
    product: 'Guaranteed Life Insurance (whole life)',
    planClass: 'Guaranteed acceptance',
    policyFee: '11',
    modalFactor: '0.083334',
    modalMode: 'Monthly ACH',
    rounding: 'nearest cent (half up)',
    issueAges: { min: 50, max: 80 },
    // One rate per age and gender: smokers and non-smokers pay the same.
    tobaccoClasses: ['any'],
    // The supplied card prints premiums for $5,000 - $25,000 only.
    faceAmount: {
      min: 5000, max: 25000, increment: null, verified: true,
      source: 'Rate card page 1 prints $5,000 - $25,000 (other amounts: Gerber agent portal)',
    },
    availability: { verified: true, note: 'Rate card footer: issued in all states except MT.' },
    // The card prints these monthly ACH premiums; they are stored apart from
    // the derived rates and every one must be reproduced exactly.
    printedPremiums: { coverage: [5000, 10000, 15000, 20000, 25000] },
    stateRules: {
      // Rate card footer: "Guaranteed Life is issued in all states except MT.
      // ... Maximum face amount is $15,000 in South Dakota. For New York
      // residents, the maximum issue age is 75."
      MT: { unavailable: true, note: 'Guaranteed Life is not issued in MT (rate card footer).' },
      SD: { faceAmount: { min: 5000, max: 15000 }, note: 'Maximum face amount $15,000 in SD (rate card footer).' },
      NY: { issueAges: { min: 50, max: 75 }, note: 'Maximum issue age 75 in NY (rate card footer).' },
    },
    source: {
      document: '2026 GERBER RATE CARD.pdf',
      form: 'GL-RC (0922)',
      effective: 'Form date 09/2022 (the GL-RC-2 10-25 calculator Randy named was not available)',
      ratePage: 1,
      termsPage: 1,
      verification:
        'The card prints monthly ACH premiums, not annual rates. Each annual rate per $1,000 is the one 2-decimal value that reproduces all five printed premiums with the $11 fee and 0.083334 factor (unique for all 62 age/gender rows). Needs Randy\'s approval.',
    },
    // Randy's verified premiums (age 60, $10,000, monthly ACH).
    benchmarks: [
      { age: 60, gender: 'male', coverage: 10000, monthly: '63.89' },
      { age: 60, gender: 'female', coverage: 10000, monthly: '51.06' },
    ],
  },
  // Quote results conversion redesign V1.5 (Randy, November 2026): Transamerica
  // replaces Aetna on /get-rates/. Source: the private knowledge base
  // (RandyFEX/funeral-funds-insurance-knowledge-base) pricing record
  // transamerica-fe-express-solution-rates-07-26, from the FE Express Solution
  // agent guide 07/26 (3247945R11): rate charts pp.19-26, policy fee and modal
  // factor p.4 and p.27, calculation example p.27 (male 55, $15,000, Select
  // Nonsmoker, monthly = $77.95). Rates differ by face-amount band. The
  // funnel prices the Select class (Select Nonsmoker / Select Smoker); the
  // Premier class (no tobacco split, $10,000 minimum, not in California) is
  // not used.
  'transamerica-fe-express-select': {
    id: 'transamerica-fe-express-select',
    carrier: 'Transamerica Life Insurance Company',
    product: 'Transamerica FE Express Solution',
    planClass: 'Premier or Select (best class the answers allow)',
    policyFee: '42',
    modalFactor: '0.0860',
    modalMode: 'Monthly',
    rounding: 'nearest cent (half up)',
    issueAges: { min: 18, max: 85 },
    tobaccoClasses: ['non-tobacco', 'tobacco'],
    faceAmount: {
      min: 5000, max: 100000, increment: null, verified: true,
      source: 'Agent guide 07/26 p.4: minimum $5,000; maximum ages 18-75 $100,000, ages 76-85 $25,000',
    },
    // Agent guide p.4: maximum face amount by issue age.
    faceAmountByAge: [{ minAge: 76, maxAge: 85, max: 25000 }],
    // Agent guide pp.19-26: the annual rate per $1,000 depends on the face-amount band.
    bands: [
      { band: 1, min: 5000, max: 9999 },
      { band: 2, min: 10000, max: 24999 },
      { band: 3, min: 25000, max: 49999 },
      { band: 4, min: 50000, max: 100000 },
    ],
    // V1.8 (Randy, November 2026: the best published class for the answers
    // collected, Premier wherever allowed). Agent guide 07/26: Premier rates
    // exist only in Bands 2-4 (minimum $10,000, p.4 and pp.21-26); one Premier
    // column per gender (no tobacco split); the p.10-14 decision chart gives
    // "Tobacco use <1 year: Select Tobacco, >1 year: Premier", matching the
    // funnel's 12-month tobacco question; Premier is not available in
    // California (p.4 footnote 1). Premier records use tobacco 'premier'.
    premier: { label: 'Premier', bands: [2, 3, 4], minFace: 10000, excludedStates: ['CA'] },
    // Knowledge base open issue T-002: Band 1 Male Select Smoker ages 80 and 82
    // are printed out of sequence (24.34 and 15.64 between 305.82 and 461.29).
    // Until Transamerica confirms them, those two cells are not quoted.
    unconfirmedRates: [
      { band: 1, age: 80, gender: 'male', tobacco: 'tobacco' },
      { band: 1, age: 82, gender: 'male', tobacco: 'tobacco' },
    ],
    availability: {
      verified: false,
      note: 'Agent guide 07/26 excludes GU, NY, PR and VI; the 08/24 materials also excluded CA and PA (knowledge base open issue T-003).',
    },
    stateRules: {
      NY: { unavailable: true, note: 'Not available in New York (agent guide 07/26 p.4).' },
    },
    source: {
      document: 'Transamerica_FE_Express_Solution_Agent_Guide.pdf (07/26, 3247945R11)',
      form: '3247945R11',
      effective: null,
      ratePage: 19,
      termsPage: 4,
      verification: 'Knowledge base pricing record transamerica-fe-express-solution-rates-07-26: 262/262 rate rows checked against the guide; the p.27 example reproduces to the cent.',
    },
    benchmarks: [{ age: 55, gender: 'male', tobacco: false, coverage: 15000, monthly: '77.95' }],
  },
};

/** The coverage amounts Randy listed for generated premium tables. Used as
 * the quotable range only where the carrier's own face limits weren't in
 * the supplied source (shown as such in every result). */
export const WORKING_COVERAGE = { min: 5000, max: 25000, amounts: [5000, 10000, 15000, 20000, 25000] };

export const STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
