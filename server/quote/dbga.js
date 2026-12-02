// DBGA CRM inbound lead delivery (Randy, November 2026). Specification: the DBGA
// "INBOUND LEAD IMPORT API INSTRUCTIONS" (updated January 30, 2025), as Randy
// supplied it: POST https://api.crm.digitalseniorbenefits.com/inbound-lead/ with
// URL-encoded form fields; api_user and api_key are body fields; success
// {"success":"... Lead UID ..."}, error {"error":"..."}.
//
// Server-only environment variables (never in the repository, the browser or logs):
//   DBGA_API_USER, DBGA_API_KEY   without both, nothing is sent ("not-configured")
//   DBGA_TEST_LEAD=allow          enables the one synthetic test lead on /test/
//
// Each lead is sent at most once automatically (store.once(lead, 'dbga')). The API
// documents no idempotency, so a timeout, network error, 5xx or unreadable answer is
// recorded as "ambiguous" and never retried automatically (the lead may exist in
// DBGA); "rejected" answers are recorded with DBGA's message. Both stay on the lead
// record (`dbga`) for recovery: scripts/dbga-deliver.mjs.
//
// Mapping notes: carrier_id/product_id/carrier/product are never sent (a displayed
// quote is not a selected carrier). tobacco is never sent: the funnel asks "Have you
// used any tobacco, nicotine, or vaping products in the last 12 months?", which
// establishes neither current use (75) nor never used (70); the answer is in
// sticky_note. date_of_birth and zip are not collected and are omitted. face_amount
// is omitted: the funnel has no coverage question (results start at a default).

import { STATE_ABBR } from './comments.js';
import { crmSource, funnelUrl } from './crm.js';

export const DBGA_URL = 'https://api.crm.digitalseniorbenefits.com/inbound-lead/';
export const DBGA_POLICY_FINAL_EXPENSE = '570';
const TIMEOUT_MS = 10_000;
/** DBGA's sticky_note limit (its own 400 error: "max length 250 characters"). */
export const DBGA_NOTE_MAX = 250;

/** DBGA's numeric state ids (from the API instructions; not alphabetical: MO 25, MS 26). */
export const DBGA_STATE = {
  AL: 1, AK: 2, AZ: 3, AR: 4, CA: 5, CO: 6, CT: 7, DE: 8, DC: 9, FL: 10, GA: 11, HI: 12, ID: 13, IL: 14, IN: 15, IA: 16, KS: 17,
  KY: 18, LA: 19, ME: 20, MD: 21, MA: 22, MI: 23, MN: 24, MO: 25, MS: 26, MT: 27, NE: 28, NV: 29, NH: 30, NJ: 31, NM: 32, NY: 33,
  NC: 34, ND: 35, OH: 36, OK: 37, OR: 38, PA: 39, RI: 40, SC: 41, SD: 42, TN: 43, TX: 44, UT: 45, VT: 46, VA: 47, WA: 48, WV: 49,
  WI: 50, WY: 51, PR: 52,
};
/** DBGA's numeric gender ids. */
export const DBGA_GENDER = { female: 30, male: 35 };

export const dbgaConfigured = (/** @type {Record<string, string | undefined>} */ env) => Boolean(env.DBGA_API_USER && env.DBGA_API_KEY);

const money = (/** @type {number} */ n) => `$${Number(n).toLocaleString('en-US')}`;

/**
 * The lead fields (credentials excluded). Only what the lead record actually holds.
 * @param {any} record the lead record
 * @param {any[]} [rates] the displayed rate cards at submission (priceCategories)
 */
export function dbgaFields(record, rates = []) {
  const full = String(record.firstName ?? '').trim().replace(/\s+/g, ' ');
  const [first0, ...rest0] = full.split(' ');
  const first = record.givenName || first0 || '';
  const last = record.givenName ? String(record.lastName ?? '') : rest0.join(' ');
  const abbr = STATE_ABBR[record.state] ?? record.state;
  const q = record.quoteAtSubmission ?? {};
  const shown = rates.filter((c) => c?.status === 'ok' && c.monthlyPremium);
  const tobaccoAnswer = q.tobacco === true ? 'Yes' : q.tobacco === false ? 'No' : 'not recorded';
  // DBGA limits sticky_note to 250 characters (it rejected longer notes with HTTP 400 "Wrong
  // sticky_note value (max length 250 characters)", December 2026). The most useful lines come
  // first; later ones are added only while they fit, and the note is cut at 250 as a last guard.
  // The funnel URL is in website_name; the consent record and traffic source stay on the lead.
  const parts = [
    `${crmSource(record)} ${String(record.submittedAt ?? '').slice(0, 10)}.`,
    [q.age ? `Age ${q.age}` : '', q.gender ? (q.gender === 'female' ? 'Female' : 'Male') : ''].filter(Boolean).join(', ').replace(/.$/, '$&.'),
    `Tobacco last 12 mo: ${tobaccoAnswer}.`,
    shown.length
      ? `Rates shown at ${money(shown[0].coverage ?? q.coverage)} (not a selection): ${shown.map((c) => `${c.carriers?.[0]?.carrier ?? c.label ?? 'Insurance company'} $${c.monthlyPremium}/mo`).join('; ')}.`
      : '',
    'Phone not verified.',
    `Lead ${record.leadId}`,
  ].filter(Boolean);
  let note = '';
  for (const t of parts) if ((note ? note.length + 1 : 0) + t.length <= DBGA_NOTE_MAX) note = note ? `${note} ${t}` : t;
  note = note.slice(0, DBGA_NOTE_MAX);
  /** @type {Record<string, string>} */
  const f = {};
  if (first && last) { f.first_name = first; f.last_name = last; } else if (full) f.full_name = full;
  if (record.email) f.email = record.email;
  const state = DBGA_STATE[/** @type {keyof typeof DBGA_STATE} */ (abbr)];
  if (state) f.state = String(state);
  const mobile = String(record.phone ?? '').replace(/\D/g, '').slice(-10);
  if (mobile.length === 10) f.mobile = mobile;
  const gender = DBGA_GENDER[/** @type {keyof typeof DBGA_GENDER} */ (q.gender)];
  if (gender) f.gender = String(gender);
  f.policy_type = DBGA_POLICY_FINAL_EXPENSE;
  f.website_name = `${crmSource(record)} - ${funnelUrl(record)}`;
  f.sticky_note = note;
  return f;
}

/**
 * POSTs one lead. Never throws; never logs or returns the credentials.
 * @param {Record<string, string | undefined>} env @param {Record<string, string>} fields @param {typeof fetch} [fetchImpl]
 * @returns {Promise<{ status: 'delivered' | 'rejected' | 'ambiguous' | 'not-configured', http?: number, uid?: string, response?: string, error?: string }>}
 */
export async function postToDbga(env, fields, fetchImpl = fetch) {
  if (!dbgaConfigured(env)) return { status: 'not-configured' };
  const body = new URLSearchParams({ api_user: String(env.DBGA_API_USER), api_key: String(env.DBGA_API_KEY), ...fields });
  /** @type {Response} */
  let res;
  try {
    res = await fetchImpl(DBGA_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body, signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    return { status: 'ambiguous', error: /** @type {any} */ (e)?.name === 'TimeoutError' ? 'timeout' : 'network-error' };
  }
  const text = await res.text().catch(() => '');
  /** @type {any} */
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (data && typeof data.success === 'string') {
    const uid = (data.success.match(/[A-Za-z0-9-]{6,}/g) ?? []).filter((t) => !/^(lead|uid)$/i.test(t)).at(-1);
    return { status: 'delivered', http: res.status, response: data.success.slice(0, 200), ...(uid ? { uid } : {}) };
  }
  if (data && typeof data.error === 'string') return { status: 'rejected', http: res.status, error: data.error.slice(0, 300) };
  if (res.status >= 400 && res.status < 500) return { status: 'rejected', http: res.status, error: text.slice(0, 200) || 'client-error' };
  return { status: 'ambiguous', http: res.status, error: text ? 'unrecognized-response' : 'empty-response' };
}

/**
 * Delivers a production lead once (the automatic delivery at SEE MY RATES).
 * Records the outcome on the lead (`dbga`) and as an event; logs only the outcome.
 * @param {Record<string, string | undefined>} env @param {any} store @param {any} record @param {any[]} rates @param {string} iso @param {typeof fetch} [fetchImpl]
 */
export async function deliverLeadToDbga(env, store, record, rates, iso, fetchImpl = fetch) {
  if (!dbgaConfigured(env)) return { status: 'not-configured' };
  if (record.dbga || !(await store.once(record.leadId, 'dbga'))) return { status: 'already-attempted' };
  const r = await postToDbga(env, dbgaFields(record, rates), fetchImpl).catch(() => ({ status: /** @type {const} */ ('ambiguous'), error: 'error' }));
  record.dbga = { ...r, at: iso, auto: true };
  await store.event(record.leadId, { at: iso, type: `dbga-${r.status}`, http: r.http ?? null, uid: r.uid ?? null, error: r.error ?? null }).catch(() => {});
  console.log(JSON.stringify({ event: 'quote-dbga', type: r.status, funnel: record.funnel, http: r.http ?? null, uid: r.uid ?? null }));
  return r;
}

/** The one synthetic test lead (owner test mode, DBGA_TEST_LEAD=allow): fake, clearly labeled contact details. */
export function syntheticTestFields(iso) {
  return {
    first_name: 'TEST',
    last_name: 'Funeral Funds Integration',
    email: 'test-lead@example.com',
    state: String(DBGA_STATE.TX),
    gender: String(DBGA_GENDER.male),
    policy_type: DBGA_POLICY_FINAL_EXPENSE,
    website_name: 'Funeral Funds integration test - https://funeralfunds.com/test/',
    sticky_note: `SYNTHETIC TEST LEAD from the Funeral Funds website integration, ${iso}. Not a real person: do not call, text or email. No phone number is included.`,
  };
}
