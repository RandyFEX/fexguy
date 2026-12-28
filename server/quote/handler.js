// @ts-check
// POST /api/quote/: the lead submission, the quote session and the lead
// record for /free-quote/.
//
// Actions (JSON body { action, ... }):
//   start    full name, mobile number, state, quote inputs (consent: the button click, V3.8)
//            -> lead record, Agent CRM delivery (production), quote session
//            (V3.3, Randy, November 2026: no SMS verification, no code)
//   session  does this visit have a quote session? (restores the results after a refresh)
//   apply    Apply Now on a category: server re-prices and records it
//
// v6.2: no notifications. The funnel makes no Formspark, Turnstile or email
// requests; every lead (contact details, quote, attribution, consent) is
// saved in the Redis evidence record, which is the lead record.
//
// Security: same-site Origin only; strict input whitelists; per-IP,
// per-phone and global submission limits (US numbers only); sessions are
// signed, HttpOnly, visit-scoped (12 hours max), and checked against the
// store on every use. The phone number is never verified, and nothing says
// it is. Personal data never goes into logs, URLs or analytics.

import { createHmac, randomUUID } from 'node:crypto';
import { followUpFor } from './followup.js';
import { CONTACT_CONSENT_TEXT, CONTACT_CONSENT_VERSION, FUTURE_CONSENT_TEXT, FUTURE_CONSENT_VERSION, CONSENT_METHOD, CONSENT_VERSION, CONSENT_VERSION_GET_RATES, CONSENT_VERSIONS, QUESTIONNAIRE_CONSENT_TEXT, QUESTIONNAIRE_CONSENT_VERSION, PROPOSAL_CONSENT_TEXT, PROPOSAL_CONSENT_VERSION, SMS_CONSENT_TEXT, SMS_CONSENT_VERSION, SMS_PRESENTATION_VERSION, SMS_PRESENTATION_VERSIONS, SMS_CONSENT_WINDOW_SECONDS, SMS_ACCESS_CONSENT_SOURCE, SMS_ACCESS_CONSENT_TEXT, SMS_ACCESS_PRESENTATION_VERSION } from './consent.js';
import { firstNameOf, isValidName } from './name.js';
import { toE164US } from './phone.js';
import { APPLICATION_TAG, COVERAGE_FIELD_KEY, FUNNEL_URL_FIELD_KEY, PREMIUM_FIELD_KEY, RATE_FIELD_COVERAGE, crmContact, crmSource, displayedCoverage, funnelSource, funnelUrl, sendApplicationToCrm, sendCoverageToCrm, sendLeadToCrm } from './crm.js';
import { SESSION_MS, clearCookie, newSid, readCookie, sessionKey, setCookie, sign, unsign, verifiedLead, visitHash, visitOf } from './session.js';
import { allowedOrigin, parseInput, parsePricingInput } from '../rates/public-pricing.js';
import { CATEGORIES, priceCategories } from '../rates/pricing-categories.js';
import { intakePlan, outcomeOf, publicQuestion } from './intake.js';
import { TEST_SESSION_ENDED, ownerTestState } from './owner-test.js';
import { TOKEN_TTL_MS, newToken, quoteLines, vcardNote } from './vcard.js';
import { applicationLines, parseApplication } from './application.js';
import { STATE_ABBR, commentRates, commentsSummary } from './comments.js';
import { deliverLeadToDbga } from './dbga.js';
import { PROPOSAL_TEXTING, proposalApplicant, proposalOffered, renderProposal } from './proposal.js';
import { applicationHealth, deferLeadToDialer, deliverLeadToDialer, dialerConfigured, dialerPayload, postToDialer, dialerEligible, queueDialerUpdate, queueSmsConsent, releaseDeferredLead } from './dialer.js';

/** Direct preview access (preview/local only): the one fixed sample record and its quote. */
export const PREVIEW_SAMPLE_LEAD = '00000000-0000-4000-8000-000000000000';
/** V3.4: how long a lead submitted with the SMS box unchecked is held for the visitor's decision (window plus margin). */
const SMS_DEFER_MS = (SMS_CONSENT_WINDOW_SECONDS + 120) * 1000;
/** V4.0: the default quote access code (QUOTE_ACCESS_CODE overrides it). */
const QUOTE_ACCESS_CODE_DEFAULT = '333';
/** The current access code: QUOTE_ACCESS_CODE (3 digits) or 333. */
const accessCode = (env) => { const c = String(env.QUOTE_ACCESS_CODE ?? '').replace(/\D/g, ''); return c.length === 3 ? c : QUOTE_ACCESS_CODE_DEFAULT; };
export const PREVIEW_SAMPLE_QUOTE = Object.freeze({ age: 60, gender: 'male', tobacco: false, coverage: 10000 });
const HOUR = 60 * 60 * 1000;
// v1.3 session recovery (action `resume`): requests per IP per hour.
const RESUME_LIMIT_HOUR = 60;
const DAY = 24 * HOUR;
// Abuse and duplicate protection (the former SMS limits, kept as submission limits).
export const SUBMIT_LIMITS = { ipHour: 5, ipDay: 15, phoneHour: 4, phoneDay: 6, globalDayDefault: 300 };
// v5.8: room for the entry fields (article title and URL) in the start request.
const MAX_BODY = 4096;

export const US_STATES = [
  'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado', 'Connecticut', 'Delaware', 'Florida', 'Georgia',
  'Hawaii', 'Idaho', 'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana', 'Maine', 'Maryland',
  'Massachusetts', 'Michigan', 'Minnesota', 'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada', 'New Hampshire',
  'New Jersey', 'New Mexico', 'New York', 'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon', 'Pennsylvania',
  'Rhode Island', 'South Carolina', 'South Dakota', 'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington',
  'West Virginia', 'Wisconsin', 'Wyoming',
];
const SOURCE_KEYS = ['page', 'landingPage', 'trafficSource', 'referrer', 'utmSource', 'utmMedium', 'utmCampaign', 'utmTerm', 'utmContent',
  // v5.8: where the funnel visit started (src/scripts/quote-entry.ts).
  'entryType', 'originTitle', 'originUrl', 'entryGender', 'entryAt',
  // Policy Review CTA V1.0: why the visitor came ('policy-review' only).
  'leadIntent'];
const ENTRY_LABELS = { 'article-sidebar': 'Article sidebar', direct: 'Direct funnel entry', campaign: 'Campaign' };
// V3.7: the funnel's own phone number (Randy's advertising number on /free-quote/).
const FUNNEL_PHONE = '888-656-4648';
// Contact Randy form: the site's main number (Phone rule; 888-656-4648 is only for the funnel and ad pages).
const CONTACT_PHONE = '888-862-9456';

/** @param {number} status @param {Record<string, unknown>} body @param {Record<string, string>} [headers] */
function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff', ...headers },
  });
}
const bad = (message = 'Please check your answers and try again.') => json(400, { status: 'bad-request', message });

/** @param {Request} request */
const clientIp = (request) =>
  (request.headers.get('x-real-ip') || request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';

/** @param {unknown} s @param {number} max */
const clean = (s, max) => (typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, max) : '');

/** @param {any} src */
/** V4.42: the quote page the lead came from: 'get-rates' (Facebook ads) or 'free-quote' (website). @param {unknown} v */
/** V1.8: the funnel page's own URL (only the known quote pages; otherwise the funnel's page). @param {unknown} page @param {string} funnel */
export function entryUrlOf(page, funnel) {
  const known = ['/get-rates/', '/free-quote/', '/apply/'];
  const path = typeof page === 'string' && known.includes(page) ? page : `/${funnel}/`;
  return `https://funeralfunds.com${path}`;
}

export function parseFunnel(v) {
  return v === 'get-rates' ? 'get-rates' : 'free-quote';
}

function parseSource(src) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!src || typeof src !== 'object') return out;
  for (const key of SOURCE_KEYS) {
    const v = clean(src[key], 300);
    if (v) out[key] = v;
  }
  if (out.entryType && !Object.hasOwn(ENTRY_LABELS, out.entryType)) delete out.entryType;
  if (out.entryGender && !['male', 'female'].includes(out.entryGender)) delete out.entryGender;
  if (out.leadIntent && out.leadIntent !== 'policy-review') delete out.leadIntent;
  if (out.originUrl && !/^https?:\/\/[^\s]+$/.test(out.originUrl)) delete out.originUrl;
  return out;
}

/**
 * @typedef {ReturnType<typeof import('./store.js').quoteStore>} QuoteStore
 * @typedef {{ store: QuoteStore | null, testStore?: QuoteStore | null, raw?: { get(key: string): Promise<string | null> } | null, getEngine?: () => Promise<{ engine: any } | null>, fetchImpl?: typeof fetch, now?: () => number }} Deps
 * @param {Request} request @param {Record<string, string | undefined>} env @param {Deps} deps
 */
/** Dual-Entry Health Questionnaire V1.7: the details entered on /apply/ (validated as on the quote form). */
function parseQContact(raw) {
  const c = raw && typeof raw === 'object' ? raw : {};
      const givenName = clean(c.firstName, 30).replace(/\s+/g, ' ');
      const lastName = clean(c.lastName, 30).replace(/\s+/g, ' ');
      if (!isValidName(givenName) || !isValidName(lastName)) return { error: json(400, { status: 'bad-request', field: 'name', message: 'Please enter your first and last name.' }) };
      const age = Number.isInteger(c.age) && c.age >= 18 && c.age <= 100 ? c.age : null;
      if (!age) return { error: json(400, { status: 'bad-request', field: 'age', message: 'Please enter your age.' }) };
      if (c.gender !== 'male' && c.gender !== 'female') return { error: json(400, { status: 'bad-request', field: 'gender', message: 'Please choose your gender.' }) };
      const state = typeof c.state === 'string' && US_STATES.includes(c.state) ? c.state : null;
      if (!state) return { error: json(400, { status: 'bad-request', field: 'state', message: 'Please choose your state.' }) };
      const email = typeof c.email === 'string' ? c.email.trim().toLowerCase() : '';
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: json(400, { status: 'bad-request', field: 'email', message: 'Please enter a valid email address.' }) };
      const phone = toE164US(c.phone);
      if (!phone) return { error: json(400, { status: 'bad-request', field: 'phone', message: 'Please enter a valid 10-digit US mobile number.' }) };
      if (typeof c.tobacco !== 'boolean') return { error: json(400, { status: 'bad-request', field: 'tobacco', message: 'Please answer the tobacco question.' }) };
  return { givenName, lastName, age, gender: c.gender, state, email, phone, tobacco: c.tobacco };
}

export async function handleQuote(request, env, deps) {
  if (request.method !== 'POST') return json(405, { status: 'method-not-allowed' }, { Allow: 'POST' });
  if (!allowedOrigin(request.headers.get('origin'), env)) return json(403, { status: 'forbidden' });
  if (!/^application\/json\b/i.test(request.headers.get('content-type') ?? '')) return json(415, { status: 'bad-request' });
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY) return json(413, { status: 'bad-request' });
  const text = await request.text();
  if (text.length > MAX_BODY) return json(413, { status: 'bad-request' });
  /** @type {any} */
  let body;
  try { body = JSON.parse(text); } catch { return bad(); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return bad();

  const now = (deps.now ?? Date.now)();
  // Owner test mode (V1.1, server/quote/owner-test.js): only a valid signed
  // /test/ cookie switches it on. Then every action uses the separate
  // owner-test store and runs as test mode: no production lead record, no
  // Agent CRM, no conversion, no submission limits. A page that asks for
  // test mode without a valid cookie is refused, never treated as a lead.
  const owner = ownerTestState(request, env, now);
  if (owner === 'invalid') return json(403, { status: 'test-session-ended', message: TEST_SESSION_ENDED });
  const ownerTest = owner === 'valid';
  const store = ownerTest ? deps.testStore ?? null : deps.store;
  const key = sessionKey(env);
  const secret = env.QUOTE_SESSION_SECRET || env.HEALTH_SEARCH_SECRET || '';
  // V3.3 (Randy, November 2026): no phone verification. Preview and local
  // builds are test mode (records marked test, no Agent CRM delivery); the
  // production deployment delivers every lead to Agent CRM.
  const test = env.VERCEL_ENV !== 'production' || ownerTest;
  if (!store || !key)
    return json(503, { status: 'unavailable', message: `Quotes are not available right now. Please call ${FUNNEL_PHONE}.` });
  const iso = new Date(now).toISOString();
  const hash = (/** @type {string} */ s) => createHmac('sha256', secret).update(s).digest('hex').slice(0, 32);
  const ipHash = hash(`ip:${clientIp(request)}`);

  switch (body.action) {
    // SEE MY RATES: validate, save the lead, deliver it to Agent CRM
    // (production), then open this visit's quote session. A failed delivery
    // keeps the saved lead and returns a recoverable error (no session, no
    // conversion); the visitor's retry sends `retry` (that lead's id) and
    // re-delivers the same lead instead of creating a duplicate.
    case 'start': {
      // V3.7: one name field ("Your Name" since V1.1; server/quote/name.js), stored as typed in `firstName`.
      const firstName = clean(body.firstName, 60).replace(/\s+/g, ' ');
      // Contact form V1.1: separate first and last names when the page sends them (the full name stays in `firstName`).
      const givenName = clean(body.givenName, 30).replace(/\s+/g, ' ');
      const lastName = clean(body.lastName, 30).replace(/\s+/g, ' ');
      if ((givenName || lastName) && (!isValidName(givenName) || !isValidName(lastName))) return json(400, { status: 'bad-request', field: 'name', message: 'Please enter your first and last name.' });
      const phone = toE164US(body.phone);
      const state = typeof body.state === 'string' && US_STATES.includes(body.state) ? body.state : null;
      const quote = parseInput(body.quote);
      if (!isValidName(firstName)) return json(400, { status: 'bad-request', field: 'name', message: 'Please enter your name.' });
      if (!phone) return json(400, { status: 'bad-request', field: 'phone', message: 'Please enter a valid 10-digit US mobile number.' });
      // CRM contact integration V1.0 (Randy, November 2026): the email address goes to Agent CRM's
      // native email field. Required from the form that sends separate first and last names;
      // optional (checked when present) for the older single-name form.
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if ((givenName || email) && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return json(400, { status: 'bad-request', field: 'email', message: 'Please enter a valid email address.' });
      if (!state) return bad('Please choose your state.');
      if (!quote) return bad();
      // V3.8: no checkbox. Clicking SEE MY RATES under the disclosure is the
      // consent; the page must have shown the current disclosure version.
      // Inbound V2.7 (/get-rates/ and the owner test page /test/get-rates/): the page shows the v13 disclosure.
      const consentVersion = body.consentVersion === CONSENT_VERSION_GET_RATES && parseFunnel(body.funnel) === 'get-rates' ? CONSENT_VERSION_GET_RATES : CONSENT_VERSION;
      if (body.consentVersion !== consentVersion) return bad('Please reload the page and try again.');
      // V13.4: SMS consent only from the optional checkbox, and only with the wording this page showed.
      const smsGiven = body.smsConsent === true;
      // V3.4: the visitor clicked CALCULATE 13 PRICES INSTANTLY with the SMS box unchecked (the consent window follows).
      const smsWindow = !smsGiven && body.smsWindow === true;
      // V13.5.4: which checkbox treatment this page showed (cached older pages report theirs).
      const smsPresentation = SMS_PRESENTATION_VERSIONS.includes(body.smsPresentation) ? body.smsPresentation : SMS_PRESENTATION_VERSION;
      if (smsGiven && body.smsConsentVersion !== SMS_CONSENT_VERSION) return bad('Please reload the page and try again.');
      // The session will belong to this visit (tab) only.
      const visit = visitOf(request);
      if (!visit) return bad('Please reload the page and try again.');

      const phoneHash = hash(`phone:${phone}`);
      const globalDay = Number(env.QUOTE_SMS_DAILY_LIMIT) > 0 ? Number(env.QUOTE_SMS_DAILY_LIMIT) : SUBMIT_LIMITS.globalDayDefault;
      // Preview journey (?preview=journey; Randy, November 2026): previews only
      // (test mode: no Agent CRM, no conversion) skip the per-IP and per-phone
      // limits so the owner can repeat the whole journey; production ignores it.
      const previewJourney = test && body.previewJourney === true;
      // Owner test mode and every preview deployment (test mode: no Agent CRM, no lead, no
      // conversion; Randy, December 2026): no limits at all, so the owner can test as often as
      // needed. Production visitors keep the limits.
      const over = test ? 0 : await store.limit([
        ...(previewJourney ? [] : [
        { key: `ip:h:${ipHash}:${Math.floor(now / HOUR)}`, limit: SUBMIT_LIMITS.ipHour, windowMs: HOUR },
        { key: `ip:d:${ipHash}:${Math.floor(now / DAY)}`, limit: SUBMIT_LIMITS.ipDay, windowMs: DAY },
        { key: `ph:h:${phoneHash}:${Math.floor(now / HOUR)}`, limit: SUBMIT_LIMITS.phoneHour, windowMs: HOUR },
        { key: `ph:d:${phoneHash}:${Math.floor(now / DAY)}`, limit: SUBMIT_LIMITS.phoneDay, windowMs: DAY },
        ]),
        { key: `all:d:${Math.floor(now / DAY)}`, limit: globalDay, windowMs: DAY },
      ]);
      if (over) return json(429, { status: 'rate-limited', message: `Too many quote requests. Please try again later or call ${FUNNEL_PHONE}.` }, { 'Retry-After': '3600' });

      const consentText = CONSENT_VERSIONS[consentVersion];
      const fields = {
        mode: test ? 'test' : 'direct',
        ...(ownerTest ? { ownerTest: true } : {}),
        firstName,
        ...(givenName ? { givenName, lastName } : {}),
        phone,
        ...(email ? { email } : {}),
        state,
        submittedAt: iso,
        consent: {
          given: true,
          // V3.8: the visitor clicked SEE MY RATES with the disclosure shown directly under it (no checkbox).
          method: CONSENT_METHOD,
          action: 'clicked SEE MY RATES (disclosure shown under the button)',
          at: iso,
          version: consentVersion,
          text: consentText,
          // V13.4: separate optional SMS checkbox (unchecked = no SMS consent; never inferred from the phone number).
          sms: { given: smsGiven, method: 'checkbox', at: smsGiven ? iso : null, version: SMS_CONSENT_VERSION, text: SMS_CONSENT_TEXT, presentation: smsPresentation },
        },
        // V3.3: the phone number is never verified (no SMS, no code).
        verification: { status: 'not-required', phoneVerified: false, provider: 'none', verifiedAt: null },
        quoteAtSubmission: quote,
        // Quote Access Funnel V1.0: the Quote Reference Number shown on the results (FF-, two-digit age, last 4 of the
        // phone), the number visitors text or say to get their access code; sent to the dialer for matching.
        quoteRef: `FF-${String(quote.age).replace(/\D/g, '').padStart(2, '0').slice(-2)}${String(phone).replace(/\D/g, '').slice(-4).padStart(4, '0')}`,
        source: parseSource(body.source),
        // V4.42: which quote page (validated; anything else is the website funnel).
        funnel: parseFunnel(body.funnel),
        // V1.9: the original funnel page, kept on the lead for the whole journey.
        entryUrl: entryUrlOf(body.page, parseFunnel(body.funnel)),
        client: { ip: clientIp(request), userAgent: clean(request.headers.get('user-agent'), 400) },
      };
      // A retry after a failed delivery: the same lead, from the same visit, not yet delivered.
      const retryId = typeof body.retry === 'string' && /^[0-9a-f-]{36}$/.test(body.retry) ? body.retry : null;
      const previous = retryId ? await store.getLead(retryId) : null;
      const reuse = previous && previous.visit === visitHash(visit) && previous.crm?.delivered !== true && previous.accepted !== true && previous.leadId !== PREVIEW_SAMPLE_LEAD;
      const leadId = reuse ? retryId : randomUUID();
      /** The evidence record (durable; see store.js); it is the lead record. */
      const record = reuse
        ? { ...previous, ...fields, firstSubmittedAt: previous.firstSubmittedAt ?? previous.submittedAt, attempts: (previous.attempts ?? 1) + 1 }
        : { leadId, ...fields, visit: visitHash(visit), attempts: 1, applications: [], crm: { delivered: false } };
      // The lead is saved before anything else can fail.
      await store.putLead(leadId, record);
      if (!reuse) await store.indexPhone(phoneHash, leadId);
      await store.event(leadId, { at: iso, type: reuse ? 'contact-resubmitted' : 'contact-submitted', attempt: record.attempts });

      // Agent CRM (production only): the contact is created or updated with
      // the three estimated monthly rates. Not configured counts as a failure:
      // a lead is never reported as accepted unless it reached the CRM.
      if (!test) {
        const loaded = deps.getEngine ? await deps.getEngine().catch(() => null) : null;
        /** @type {any[]} */
        let rates = [];
        try { rates = loaded ? priceCategories(loaded.engine, quote, record.funnel) : []; } catch {}
        // The lowest displayed monthly rate for $10,000, saved on the contact for
        // GoHighLevel's first text (server/quote/crm.js RATE_FIELD_KEY).
        /** @type {string | null} */
        let lowest10k = null;
        try {
          const at10k = loaded ? priceCategories(loaded.engine, { ...quote, coverage: RATE_FIELD_COVERAGE }, record.funnel).filter((c) => c.status === 'ok' && c.monthlyPremium) : [];
          lowest10k = at10k.sort((a, b) => (a.monthlyPremiumCents ?? 0) - (b.monthlyPremiumCents ?? 0))[0]?.monthlyPremium ?? null;
        } catch {}
        /** @type {{ sent: boolean, ok?: boolean, step?: string, status?: number, contactId?: string, isNew?: boolean, error?: string, rateField?: number | string | null, customFields?: string | null }} */
        // V1.4: the compact Comments summary (server/quote/comments.js).
        const comments = rates.length ? commentsSummary(record, quote, commentRates(rates)) : null;
        // CRM coverage sync V1.0: coverage_amount / monthly_premium are the quote the visitor sees ($5,000 start).
        const displayed = displayedCoverage(quote, rates);
        const crm = await sendLeadToCrm(env, record, rates, deps.fetchImpl, lowest10k, comments, displayed).catch(() => ({ sent: true, ok: false, error: 'error' }));
        if (displayed) record.coverageSync = { ...displayed, seq: 0, at: iso, delivered: crm.sent && crm.ok === true };
        const delivered = crm.sent && crm.ok === true;
        await store.event(leadId, { at: iso, type: delivered ? 'crm-delivered' : crm.sent ? 'crm-delivery-failed' : 'crm-not-configured', step: crm.step ?? null, status: crm.status ?? null, contactId: crm.contactId ?? null, isNew: crm.isNew ?? null, error: crm.error ?? null, lowest10k, rateField: crm.rateField ?? null, customFields: crm.customFields ?? null, commentsField: /** @type {any} */ (crm).commentsField ?? null }).catch(() => {});
        // V1.9: each CRM step's outcome in the runtime logs (no name, phone or answers).
        console.log(JSON.stringify({ event: 'quote-crm', type: delivered ? 'crm-delivered' : crm.sent ? 'crm-delivery-failed' : 'crm-not-configured', funnel: record.funnel, step: crm.step ?? null, status: crm.status ?? null, isNew: crm.isNew ?? null, rateField: crm.rateField ?? null, customFields: crm.customFields ?? null, commentsField: /** @type {any} */ (crm).commentsField ?? null }));
        // DBGA integration (Randy, November 2026): GHL_LEAD_DELIVERY=off turns GoHighLevel off;
        // the lead is then accepted once saved (and sent to DBGA below).
        const ghlOff = /** @type {any} */ (crm).disabled === true;
        record.crm = { delivered, at: iso, contactId: crm.contactId ?? record.crm?.contactId ?? null, ...(ghlOff ? { disabled: true } : {}) };
        // DBGA CRM: every genuine production lead, once, at this lead creation event (server/quote/dbga.js).
        await deliverLeadToDbga(env, store, record, rates, iso, deps.fetchImpl).catch(() => null);
        // Funeral Funds Dialer (server/quote/dialer.js): once, same Idempotency-Key on any re-send; never blocks the visitor.
        // V3.4: SMS box unchecked at CALCULATE 13 PRICES INSTANTLY: held for the consent window so the dialer gets the actual decision.
        if (smsWindow) await deferLeadToDialer(env, store, record, displayed, iso, false, SMS_DEFER_MS, deps.fetchImpl).catch(() => null);
        else await deliverLeadToDialer(env, store, record, displayed, iso, false, deps.fetchImpl).catch(() => null);
        // Dialer independence (December 2026): a lead the dialer accepted, or that is held in the durable dialer
        // outbox for automatic retry, is accepted even if GoHighLevel failed, so GoHighLevel is never required.
        const dialerHas = ['delivered', 'duplicate'].includes(record.dialer?.status) || record.dialer?.queued === true;
        if (delivered || ghlOff || dialerHas) record.accepted = true;
        await store.putLead(leadId, record);
        if (!delivered && !ghlOff && !dialerHas)
          return json(502, { status: 'delivery-failed', lead: leadId, message: `We could not send your request just now. Please try again, or call ${FUNNEL_PHONE}.` });
      }
      // Previews / owner test mode: only a synthetic lead named TEST... goes to the dialer (when configured).
      if (test && dialerConfigured(env) && dialerEligible(record, true)) {
        const loaded = deps.getEngine ? await deps.getEngine().catch(() => null) : null;
        /** @type {{ coverage: number, monthlyPremium: string } | null} */
        let shown = null;
        try { shown = loaded ? displayedCoverage(quote, priceCategories(loaded.engine, quote, record.funnel)) : null; } catch {}
        if (smsWindow) await deferLeadToDialer(env, store, record, shown, iso, true, SMS_DEFER_MS, deps.fetchImpl).catch(() => null);
        else await deliverLeadToDialer(env, store, record, shown, iso, true, deps.fetchImpl).catch(() => null);
        await store.putLead(leadId, record);
      }

      const sid = newSid();
      const exp = now + SESSION_MS;
      await store.putSession(sid, { lid: leadId, createdAt: iso, visit: visitHash(visit) }, SESSION_MS);
      // leadConversion: the lead reached Agent CRM on the production
      // deployment (GA4 generate_lead, Meta Lead), once per lead and never for
      // a name labeled TEST. Never on previews.
      const leadConversion = !test && !/^\s*test\b/i.test(firstName) && (await store.once(leadId, 'conversion'));
      await store.event(leadId, { at: iso, type: 'lead-accepted', conversion: leadConversion });
      return json(200, { status: 'verified', lead: leadId, quote, testMode: test, leadConversion, expiresAt: exp }, { 'Set-Cookie': setCookie(sign(key, { sid, lid: leadId, exp })) });
    }

    // Contact Randy form V1.2 (Randy, December 2026; /about/): First Name, Last Name, Email Address and Mobile
    // Number (the quote contact step's fields), STEP 1: REQUEST RANDY CONTACT ME. The lead is saved at once and
    // delivered to the Funeral Funds Dialer (source "Website - Policy Review" from the policy review ad, otherwise
    // "Website - Contact Randy"); with the SMS box unchecked it is held for the 5-second consent window, exactly like
    // the quote form, and `contact-sms` records the decision on the same lead. No quote, no Agent CRM (its quote tag
    // starts the rate text workflow), no DBGA (needs state and gender), no conversion, no quote session.
    case 'contact': {
      const givenName = clean(body.givenName, 30).replace(/\s+/g, ' ');
      const lastName = clean(body.lastName, 30).replace(/\s+/g, ' ');
      if (!isValidName(givenName)) return json(400, { status: 'bad-request', field: 'first', message: 'Please enter your first name.' });
      if (!isValidName(lastName)) return json(400, { status: 'bad-request', field: 'last', message: 'Please enter your last name.' });
      const phone = toE164US(body.phone);
      if (!phone) return json(400, { status: 'bad-request', field: 'phone', message: 'Please enter a valid 10-digit US mobile number.' });
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(400, { status: 'bad-request', field: 'email', message: 'Please enter a valid email address.' });
      // Future Follow-Up Request V2.0 (/future/): the same form with the prospect's chosen interval (required).
      const future = body.form === 'future';
      const followUp = future ? followUpFor(typeof body.followUp === 'string' ? body.followUp : '', now) : null;
      if (future && !followUp) return json(400, { status: 'bad-request', field: 'followUp', message: 'Please choose when you would like Randy to follow up.' });
      if (body.consentVersion !== (future ? FUTURE_CONSENT_VERSION : CONTACT_CONSENT_VERSION)) return bad('Please reload the page and try again.');
      const smsGiven = body.smsConsent === true;
      if (smsGiven && body.smsConsentVersion !== SMS_CONSENT_VERSION) return bad('Please reload the page and try again.');
      const smsWindow = !smsGiven && body.smsWindow === true;
      const phoneHash = hash(`phone:${phone}`);
      const over = test ? 0 : await store.limit([
        { key: `ip:h:${ipHash}:${Math.floor(now / HOUR)}`, limit: SUBMIT_LIMITS.ipHour, windowMs: HOUR },
        { key: `ip:d:${ipHash}:${Math.floor(now / DAY)}`, limit: SUBMIT_LIMITS.ipDay, windowMs: DAY },
        { key: `ph:h:${phoneHash}:${Math.floor(now / HOUR)}`, limit: SUBMIT_LIMITS.phoneHour, windowMs: HOUR },
        { key: `ph:d:${phoneHash}:${Math.floor(now / DAY)}`, limit: SUBMIT_LIMITS.phoneDay, windowMs: DAY },
      ]);
      if (over) return json(429, { status: 'rate-limited', message: `Too many requests. Please try again later or call ${CONTACT_PHONE}.` }, { 'Retry-After': '3600' });
      const source = parseSource(body.source);
      const policyReview = source.leadIntent === 'policy-review';
      const fields = {
        mode: test ? 'test' : 'direct',
        ...(ownerTest ? { ownerTest: true } : {}),
        firstName: `${givenName} ${lastName}`,
        givenName,
        lastName,
        phone,
        email,
        submittedAt: iso,
        contactRequest: future ? 'future-follow-up' : policyReview ? 'policy-review' : 'general',
        ...(followUp ? { followUp: { ...followUp, requestedAt: iso, requestedBy: 'prospect' } } : {}),
        consent: {
          given: true,
          method: CONSENT_METHOD,
          action: future ? 'clicked REQUEST FOLLOW-UP (disclosure shown under the button)' : 'clicked REQUEST RANDY CONTACT ME (disclosure shown under the button)',
          at: iso,
          version: future ? FUTURE_CONSENT_VERSION : CONTACT_CONSENT_VERSION,
          text: future ? FUTURE_CONSENT_TEXT : CONTACT_CONSENT_TEXT,
          sms: { given: smsGiven, method: 'checkbox', at: smsGiven ? iso : null, version: SMS_CONSENT_VERSION, text: SMS_CONSENT_TEXT, presentation: SMS_PRESENTATION_VERSION },
        },
        verification: { status: 'not-required', phoneVerified: false, provider: 'none', verifiedAt: null },
        source,
        funnel: 'contact',
        entryUrl: future ? 'https://funeralfunds.com/future/' : 'https://funeralfunds.com/about/',
        client: { ip: clientIp(request), userAgent: clean(request.headers.get('user-agent'), 400) },
      };
      // A retry after a failed delivery re-sends the same lead (never a duplicate).
      const retryId = typeof body.retry === 'string' && /^[0-9a-f-]{36}$/.test(body.retry) ? body.retry : null;
      const previous = retryId ? await store.getLead(retryId) : null;
      const reuse = previous && previous.funnel === 'contact' && previous.phone === phone && previous.accepted !== true;
      const leadId = reuse ? retryId : randomUUID();
      const record = reuse
        ? { ...previous, ...fields, firstSubmittedAt: previous.firstSubmittedAt ?? previous.submittedAt, attempts: (previous.attempts ?? 1) + 1 }
        : { leadId, ...fields, attempts: 1, crm: { delivered: false, skipped: 'contact-form' } };
      await store.putLead(leadId, record);
      if (!reuse) await store.indexPhone(phoneHash, leadId);
      await store.event(leadId, { at: iso, type: reuse ? 'contact-resubmitted' : 'contact-submitted', form: future ? 'future' : 'contact-randy', attempt: record.attempts, ...(followUp ? { followUp: followUp.interval } : {}) });
      if (!test || (dialerConfigured(env) && dialerEligible(record, true))) {
        if (smsWindow) await deferLeadToDialer(env, store, record, null, iso, test, SMS_DEFER_MS, deps.fetchImpl).catch(() => null);
        else await deliverLeadToDialer(env, store, record, null, iso, test, deps.fetchImpl).catch(() => null);
      }
      const dialerHas = ['delivered', 'duplicate'].includes(record.dialer?.status) || record.dialer?.queued === true;
      if (test || dialerHas) record.accepted = true;
      await store.putLead(leadId, record);
      if (!record.accepted)
        return json(502, { status: 'delivery-failed', lead: leadId, message: `We could not send your request just now. Please try again, or call ${CONTACT_PHONE}.` });
      return json(200, { status: 'ok', lead: leadId, token: hash(`contact:${leadId}`), testMode: test, dialer: record.dialer?.status ?? (record.dialer?.queued ? 'queued' : null), ...(record.followUp ? { followUp: { label: record.followUp.label, date: record.followUp.date, dateLabel: record.followUp.dateLabel } } : {}) });
    }
    // The optional STEP 2 box after REQUEST RANDY CONTACT ME: recorded on the same lead (never a new one).
    case 'contact-sms': {
      const leadId = typeof body.lead === 'string' && /^[0-9a-f-]{36}$/.test(body.lead) ? body.lead : '';
      if (!leadId || typeof body.token !== 'string' || body.token !== hash(`contact:${leadId}`) || typeof body.given !== 'boolean') return bad();
      const record = await store.getLead(leadId);
      if (!record?.consent?.sms || record.funnel !== 'contact') return bad();
      if (body.given && record.consent.sms.given !== true) {
        record.consent.sms = { ...record.consent.sms, given: true, at: iso, timing: `checked within the ${SMS_CONSENT_WINDOW_SECONDS}-second consent window after REQUEST RANDY CONTACT ME` };
        await store.putLead(leadId, record);
        await store.event(leadId, { at: iso, type: 'sms-consent-given', window: true }).catch(() => {});
      }
      // Speed to lead: the held lead goes to the dialer now, with the decision (the recovery run retries a failure).
      let released = false;
      const item = record.dialer?.status === 'deferred' ? await store.outboxGet(leadId).catch(() => null) : null;
      if (item?.kind === 'lead' && item.deferred && !((item.attempts ?? 0) > 0)) {
        const payload = dialerPayload(record, null);
        const r = await postToDialer(env, payload, leadId, deps.fetchImpl).catch(() => ({ status: 'failed' }));
        if (r.status === 'delivered' || r.status === 'duplicate') {
          await store.outboxSave({ ...item, payload, attempts: 1, status: r.status, lastAttemptAt: iso, deliveredAt: iso }, 'done').catch(() => {});
          record.dialer = { ...r, at: iso, attempts: 1, auto: true };
          await store.putLead(leadId, record);
          await store.event(leadId, { at: iso, type: `dialer-${r.status}`, http: /** @type {any} */ (r).http ?? null }).catch(() => {});
          released = true;
        } else released = await releaseDeferredLead(store, record).catch(() => false);
      }
      if (body.given) await queueSmsConsent(env, store, record, test).catch(() => false);
      return json(200, { status: 'ok', given: record.consent.sms.given === true, released, dialer: record.dialer?.status ?? null });
    }

    case 'session': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(200, { status: 'not-verified' });
      const record = await store.getLead(v.leadId);
      if (!record) return json(200, { status: 'not-verified' });
      // Texting handoff V4.0: the first word of the visitor's own name, for the
      // prewritten text on /facebook/ (this verified visit only; kept in memory there).
      const firstName = firstNameOf(record.firstName);
      // Application summary V1.9 (Randy, November 2026): /apply/ shows the visitor's own
      // name, phone and state above the questions (this verified browser only; no-store).
      const d = String(record.phone ?? '').replace(/\D/g, '').slice(-10);
      const contact = { name: String(record.firstName ?? '').trim(), phone: d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : '', state: String(record.state ?? '') };
      return json(200, { status: 'verified', lead: v.leadId, quote: record.lastQuote ?? record.quoteAtSubmission, testMode: record.mode === 'test' || record.mode === 'preview-sample', expiresAt: v.exp, firstName, contact, smsConsent: record.consent?.sms?.given === true });
    }

    // Pricing reliability v1.3 (Randy, November 2026): the page that received
    // an accepted lead lost its session cookie (another tab of this browser
    // submitted a quote or pressed Start New Quote; every tab shares the one
    // cookie). It re-opens that lead's session without submitting again: no
    // new lead, no Agent CRM call, no conversion. Only for a lead this visit
    // submitted and that was accepted (delivered to Agent CRM on production;
    // test mode elsewhere), within the original 12 hours (never extended),
    // and never after that lead's own Start New Quote.
    case 'resume': {
      const leadId = typeof body.lead === 'string' && /^[0-9a-f-]{36}$/.test(body.lead) ? body.lead : null;
      const visit = visitOf(request);
      if (!leadId || !visit || leadId === PREVIEW_SAMPLE_LEAD) return json(401, { status: 'verify-required' });
      const over = await store.limit([{ key: `rs:h:${ipHash}:${Math.floor(now / HOUR)}`, limit: RESUME_LIMIT_HOUR, windowMs: HOUR }]);
      if (over) return json(429, { status: 'rate-limited' });
      const record = await store.getLead(leadId);
      const exp = record ? Date.parse(record.submittedAt) + SESSION_MS : 0;
      const accepted = record && (test ? record.mode === 'test' : record.mode !== 'test' && (record.crm?.delivered === true || record.accepted === true));
      if (!accepted || record.visit !== visitHash(visit) || !(exp > now) || record.restartedAt) return json(401, { status: 'verify-required' });
      const sid = newSid();
      await store.putSession(sid, { lid: leadId, createdAt: iso, visit: visitHash(visit), resumed: true }, exp - now);
      await store.event(leadId, { at: iso, type: 'session-resumed' });
      return json(200, { status: 'verified', lead: leadId, expiresAt: exp }, { 'Set-Cookie': setCookie(sign(key, { sid, lid: leadId, exp })) });
    }

    case 'apply': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const category = CATEGORIES.find((c) => c.id === body.category);
      const quote = parsePricingInput(body.quote);
      if (!category || !quote) return bad();
      const loaded = deps.getEngine ? await deps.getEngine().catch(() => null) : null;
      if (!loaded) return json(503, { status: 'unavailable', message: 'Prices are not available right now.' });
      // Re-priced on the server: the browser's displayed price is never trusted.
      // V1.5: priced with the lead's own funnel's categories (/get-rates/: Transamerica and Mutual of Omaha).
      const priced = priceCategories(loaded.engine, quote, (await store.getLead(v.leadId))?.funnel).find((c) => c.id === category.id);
      if (!priced || priced.status !== 'ok') return json(409, { status: 'unavailable', message: 'This price is not available for these choices.' });
      const record = await store.getLead(v.leadId);
      if (!record) return json(401, { status: 'verify-required' });
      const application = { at: iso, categoryId: category.id, category: priced.label, ...(priced.coverage ? { coverage: priced.coverage } : {}), monthlyPremium: priced.monthlyPremium, quote, attribution: priced.attribution };
      record.applications = [...(record.applications ?? []), application];
      record.lastQuote = quote;
      await store.putLead(v.leadId, record);
      await store.event(v.leadId, { at: iso, type: 'apply-now', ...application });
      const plan = deps.raw ? await intakePlan(deps.raw, env, priced.attribution[0]) : { mode: 'none', reason: 'no-question-set' };
      const intake = plan.mode === 'questions' ? { mode: 'questions', total: plan.questions.length } : { mode: 'none', reason: plan.reason };
      return json(200, { status: 'ok', category: priced.label, ...(priced.coverage ? { coverage: priced.coverage } : {}), monthlyPremium: priced.monthlyPremium, testMode: record.mode === 'test' || record.mode === 'preview-sample', saved: true, intake });
    }

    // "Call to Get Approved" tap on a revealed card (v3.7): a first-party
    // record of the tap only (never a completed call or an approval). The
    // price is re-calculated here; the browser's value is never trusted.
    case 'call-click': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const category = CATEGORIES.find((c) => c.id === body.category);
      const quote = parsePricingInput(body.quote);
      const ref = typeof body.quoteRef === 'string' && /^[A-Za-z0-9]{12,32}$/.test(body.quoteRef) ? body.quoteRef : null;
      if (!category || !quote) return bad();
      if (await store.limit([{ key: `call:h:${v.leadId}:${Math.floor(now / HOUR)}`, limit: 30, windowMs: HOUR }])) return json(429, { status: 'rate-limited' });
      const loaded = deps.getEngine ? await deps.getEngine().catch(() => null) : null;
      if (!loaded) return json(503, { status: 'unavailable' });
      // V1.5: priced with the lead's own funnel's categories (/get-rates/: Transamerica and Mutual of Omaha).
      const priced = priceCategories(loaded.engine, quote, (await store.getLead(v.leadId))?.funnel).find((c) => c.id === category.id);
      if (!priced || priced.status !== 'ok') return json(409, { status: 'unavailable' });
      const record = await store.getLead(v.leadId);
      if (!record) return json(401, { status: 'verify-required' });
      const shown = priced.carriers?.[0] ?? null;
      const click = { at: iso, type: 'call-click', categoryId: category.id, category: priced.label, carrier: shown?.carrier ?? null, product: shown?.plan ?? null, coverage: priced.coverage ?? quote.coverage, monthlyPremium: priced.monthlyPremium, quote, attribution: priced.attribution, quoteRef: ref };
      record.callClicks = [...(record.callClicks ?? []), click].slice(-50);
      await store.putLead(v.leadId, record);
      await store.event(v.leadId, click);
      return json(200, { status: 'ok' });
    }

    // Inbound Pricing Funnel V2.0 (/get-rates/): "Is this for burial, cremation, or other funeral expenses?" Saved once
    // on the existing lead (never a new lead, contact or conversion) and sent to the Dialer through the existing
    // lead-update path (shown with the contact's website answers). Never sent to analytics or ad platforms.
    case 'purpose': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const PURPOSES = /** @type {Record<string, string>} */ ({ burial: 'Burial', cremation: 'Cremation', other: 'Other Funeral Expenses' });
      const label = typeof body.purpose === 'string' && Object.hasOwn(PURPOSES, body.purpose) ? PURPOSES[body.purpose] : null;
      if (!label) return bad();
      const record = await store.getLead(v.leadId);
      if (!record) return json(401, { status: 'verify-required' });
      if (record.purpose) return json(200, { status: 'ok', saved: false });
      record.purpose = { value: body.purpose, label, at: iso };
      await store.putLead(v.leadId, record);
      await store.event(v.leadId, { at: iso, type: 'purpose-selected', purpose: body.purpose }).catch(() => {});
      const queued = await queueDialerUpdate(env, store, record, test, { type: 'application', event: 'purpose', at: iso, health: [{ question: 'Coverage purpose', answer: label }] }).catch(() => false);
      return json(200, { status: 'ok', saved: true, queued });
    }

    // Carrier-specific health questions, one at a time, after Apply Now.
    case 'intake-next':
    case 'intake-answer': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const category = CATEGORIES.find((c) => c.id === body.category);
      if (!category) return bad();
      const record = await store.getLead(v.leadId);
      if (!record) return json(401, { status: 'verify-required' });
      const applied = [...(record.applications ?? [])].reverse().find((a) => a.categoryId === category.id || a.category === category.label);
      if (!applied) return json(409, { status: 'apply-first' });
      const code = applied.attribution?.[0] ?? '';
      const plan = deps.raw ? await intakePlan(deps.raw, env, code) : { mode: 'none', reason: 'no-question-set', carrierId: null };
      record.intakes = record.intakes ?? {};
      const intake = (record.intakes[category.id] ??= { code, carrierId: plan.carrierId ?? null, startedAt: iso, status: 'in-progress', flag: null, quote: applied.quote, answers: [] });
      if (plan.mode !== 'questions') {
        intake.status = 'no-questions';
        intake.reason = plan.reason;
        await store.putLead(v.leadId, record);
        return json(200, { status: 'done', reason: plan.reason, flag: null });
      }
      if (body.action === 'intake-answer' && intake.status === 'in-progress') {
        const expected = plan.questions[intake.answers.length];
        if (!expected || body.questionId !== String(expected.id) || !['yes', 'no'].includes(body.answer)) return bad();
        const outcome = outcomeOf(plan.carrierId, expected, body.answer);
        intake.answers.push({ at: iso, questionId: String(expected.id), section: expected.section, number: expected.number, text: expected.text, answer: body.answer, outcome });
        await store.event(v.leadId, { at: iso, type: 'intake-answer', category: category.label, questionId: String(expected.id), answer: body.answer, outcome });
        // A YES that the carrier treats as a decline: stop this carrier's
        // questions, keep the lead, and offer other coverage help.
        if (outcome === 'decline') {
          intake.status = 'stopped';
          intake.flag = 'may-not-qualify';
        } else if (intake.answers.length >= plan.questions.length) intake.status = 'complete';
      }
      await store.putLead(v.leadId, record);
      if (intake.status !== 'in-progress') {
        return json(200, { status: 'done', reason: intake.status, flag: intake.flag });
      }
      const next = plan.questions[intake.answers.length];
      return json(200, { status: 'question', question: publicQuestion(next, intake.answers.length + 1, plan.questions.length) });
    }

    // Direct preview access (Randy, November 2026, V1.1): PREVIEW AND LOCAL
    // ONLY. Opens this visit's quote results with a fixed, non-personal
    // sample, without the contact step or a CRM delivery: one fixed
    // sample record (mode 'preview-sample', reset on every use) in the
    // preview store and a normal visit-scoped session. Refused on the
    // production deployment (VERCEL_ENV=production).
    case 'preview-sample': {
      if (env.VERCEL_ENV === 'production') return json(404, { status: 'not-found' });
      const visit = visitOf(request);
      if (!visit) return bad('Please reload the page and try again.');
      const over = await store.limit([{ key: `pv:h:${ipHash}:${Math.floor(now / HOUR)}`, limit: 60, windowMs: HOUR }]);
      if (over) return json(429, { status: 'rate-limited', message: 'Too many preview requests. Please try again later.' });
      const record = {
        leadId: PREVIEW_SAMPLE_LEAD,
        mode: 'preview-sample',
        sample: true,
        firstName: 'Preview Sample',
        phone: null,
        state: 'Texas',
        submittedAt: iso,
        consent: { given: false, action: 'preview sample (no visitor)', at: iso, version: null, text: null },
        verification: { status: 'preview-sample', requestedAt: iso, verifiedAt: null, provider: 'preview-sample', startSid: null, checkSid: null, phoneVerified: false },
        quoteAtSubmission: PREVIEW_SAMPLE_QUOTE,
        source: { entryType: 'direct' },
        client: { ip: null, userAgent: null },
        applications: [],
      };
      await store.putLead(PREVIEW_SAMPLE_LEAD, record);
      const sid = newSid();
      const exp = now + SESSION_MS;
      await store.putSession(sid, { lid: PREVIEW_SAMPLE_LEAD, createdAt: iso, visit: visitHash(visit) }, SESSION_MS);
      return json(200, { status: 'verified', quote: PREVIEW_SAMPLE_QUOTE, testMode: true, sample: true, expiresAt: exp }, { 'Set-Cookie': setCookie(sign(key, { sid, lid: PREVIEW_SAMPLE_LEAD, exp })) });
    }

    // SAVE THIS QUOTE TO YOUR PHONE (Randy, November 2026; server/quote/vcard.js):
    // re-prices the displayed quote and saves a one-time, 2-minute download
    // token for this browser's session. Nothing personal in the returned URL.
    case 'vcard': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const quote = parsePricingInput(body.quote);
      if (!quote) return bad();
      if (await store.limit([{ key: `vcard:h:${v.leadId}:${Math.floor(now / HOUR)}`, limit: 20, windowMs: HOUR }])) return json(429, { status: 'rate-limited' });
      const loaded = deps.getEngine ? await deps.getEngine().catch(() => null) : null;
      if (!loaded) return json(503, { status: 'unavailable' });
      const categories = priceCategories(loaded.engine, quote, (await store.getLead(v.leadId))?.funnel);
      const lines = quoteLines(quote, categories);
      if (!lines.length) return json(409, { status: 'unavailable' });
      const record = await store.getLead(v.leadId);
      if (!record) return json(401, { status: 'verify-required' });
      const token = newToken();
      const at = new Date(now);
      const note = vcardNote({ firstName: firstNameOf(record.firstName ?? '') || 'you', quote, categories, at });
      await store.putPending(`vc:${token}`, { leadId: v.leadId, sid: v.sid, at: at.toISOString(), quote, lines, note, test }, TOKEN_TTL_MS);
      return json(200, { status: 'ok', url: `/api/quote-vcard/?t=${token}` });
    }

    // 10 Easy Questions (Randy, November 2026; server/quote/application.js):
    // the answers are saved on the EXISTING lead with the displayed quote
    // (re-priced here), then (production only) its existing Agent CRM contact
    // gets the answers note and the Application Questionnaire Completed tag.
    // Success is reported only once saved (and, on production, delivered); a
    // repeat never sends a second CRM update, and a failed delivery is retried
    // with the same saved answers.
    case 'application': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const answers = parseApplication(body.answers);
      const quote = parsePricingInput(body.quote);
      if (!answers || !quote) return bad();
      // V1.7 (/apply/ with a quote session): the details shown for review, corrections included (noted in the dialer).
      const qc = body.contact === undefined ? null : parseQContact(body.contact);
      if (qc && 'error' in qc) return qc.error;
      if (await store.limit([{ key: `app:h:${v.leadId}:${Math.floor(now / HOUR)}`, limit: 10, windowMs: HOUR }])) return json(429, { status: 'rate-limited' });
      const record = await store.getLead(v.leadId);
      if (!record) return json(401, { status: 'verify-required' });
      const live = !test && record.mode !== 'test' && record.mode !== 'preview-sample';
      // V1.5: test mode (previews, /test/) shows the Agent CRM update it would make, and sends nothing.
      const crmPreview = () => ({ contact: record.crm?.contactId ? `existing contact ${record.crm.contactId}` : 'the existing contact saved for this lead at SEE MY RATES (none in test mode)', newContact: false, note: false, commentsField: 'contact.comments', comments: record.application.comments, tagAfterComments: APPLICATION_TAG, lead: v.leadId, state: crmContact(record, '').state ?? '', contactSource: crmSource(record), leadSource: funnelSource(record), url: funnelUrl(record), funnelUrlField: FUNNEL_URL_FIELD_KEY });
      if (record.application && (!live || record.application.crm?.delivered === true)) return json(200, { status: 'ok', saved: true, testMode: !live, ...(!live ? { crmPreview: crmPreview() } : {}) });
      if (!record.application) {
        const loaded = deps.getEngine ? await deps.getEngine().catch(() => null) : null;
        if (!loaded) return json(503, { status: 'unavailable', message: `Please try again, or call ${FUNNEL_PHONE}.` });
        const categories = priceCategories(loaded.engine, quote, record.funnel);
        const rateLines = quoteLines(quote, categories);
        record.application = { at: iso, quote, rateLines, answers, answerLines: applicationLines(answers), comments: commentsSummary(record, quote, commentRates(categories), answers), crm: { delivered: false } };
        await store.putLead(v.leadId, record);
        await store.event(v.leadId, { at: iso, type: 'application-submitted' });
        // Funeral Funds Dialer (V11): queued once per application submission (event = its timestamp); sent by the recovery run.
        const shown = displayedCoverage(quote, categories);
        await queueDialerUpdate(env, store, record, test, { type: 'application', event: iso, at: iso, health: applicationHealth(answers), ...(shown ? { coverageAmount: shown.coverage, monthlyPremium: Number(shown.monthlyPremium) } : {}), ...(qc ? { contact: { firstName: qc.givenName, lastName: qc.lastName, age: qc.age, gender: qc.gender, state: STATE_ABBR[qc.state] ?? qc.state, email: qc.email, phone: qc.phone, tobacco: qc.tobacco } } : {}) }).catch(() => false);
      }
      if (!live) return json(200, { status: 'ok', saved: true, testMode: true, crmPreview: crmPreview() });
      const app = record.application;
      const crm = await sendApplicationToCrm(env, record, { comments: app.comments }, deps.fetchImpl).catch(() => ({ sent: true, ok: false, error: 'error' }));
      // GHL_LEAD_DELIVERY=off: the answers are saved on the lead; nothing goes to GoHighLevel.
      const delivered = (crm.sent && crm.ok === true) || /** @type {any} */ (crm).disabled === true;
      await store.event(v.leadId, { at: iso, type: delivered ? 'crm-application-delivered' : crm.sent ? 'crm-application-failed' : 'crm-not-configured', ...crm }).catch(() => {});
      console.log(JSON.stringify({ event: 'quote-crm', type: delivered ? 'crm-application-delivered' : crm.sent ? 'crm-application-failed' : 'crm-not-configured', funnel: record.funnel, step: /** @type {any} */ (crm).step ?? null, status: /** @type {any} */ (crm).status ?? null, commentsField: /** @type {any} */ (crm).commentsField ?? null }));
      record.application.crm = { delivered, at: iso };
      await store.putLead(v.leadId, record);
      if (!delivered) return json(502, { status: 'delivery-failed', message: `We saved your answers but couldn't send them just now. Please tap SUBMIT MY ANSWERS again, or call ${FUNNEL_PHONE}.` });
      return json(200, { status: 'ok', saved: true, testMode: false });
    }

    // CRM coverage synchronization V1.0 (Randy, November 2026): after a
    // coverage (or Desired Premium) change on the results, the page sends the
    // displayed quote (debounced, one request at a time, with an increasing
    // `seq`). The server re-prices it, ignores an older or unchanged one, and
    // (production only) updates coverage_amount and monthly_premium on the
    // lead's EXISTING contact. Never an upsert, tag, note or conversion; test
    // mode (previews, /test/) sends nothing and returns what it would send.
    // V12.1 coverage selection history: one deliberate coverage choice (client-generated selectionId, page order n).
    // Priced here with the same engine as the page (no premium when pricing is unavailable). Stored and queued for
    // the dialer once per selectionId (a retried request adds nothing); genuine repeats have new ids.
    // V3.4 Split Button: the visitor's decision during the consent window after CALCULATE 13 PRICES INSTANTLY (box unchecked
    // at the click). given:true records affirmative consent on the original lead (never inferred: only the checkbox
    // sends it); either way the held dialer delivery is released with the actual decision. No new lead or conversion.
    case 'sms-consent': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      if (typeof body.given !== 'boolean') return bad();
      const record = await store.getLead(v.leadId);
      if (!record?.consent?.sms) return json(401, { status: 'verify-required' });
      if (body.given && record.consent.sms.given !== true) {
        record.consent.sms = { ...record.consent.sms, given: true, at: iso, presentation: SMS_PRESENTATION_VERSION, timing: `checked within the ${SMS_CONSENT_WINDOW_SECONDS}-second consent window after CALCULATE 13 PRICES INSTANTLY` };
        await store.putLead(v.leadId, record);
        await store.event(v.leadId, { at: iso, type: 'sms-consent-given', window: true }).catch(() => {});
      }
      const released = await releaseDeferredLead(store, record).catch(() => false);
      // V4.6: the consent also goes to the Dialer on its own, so it is recorded even if the lead was already delivered.
      if (body.given) await queueSmsConsent(env, store, record, test).catch(() => false);
      return json(200, { status: 'ok', given: record.consent.sms.given === true, released });
    }
    // V4.0.1 Second texting authorization: at the access code step, a visitor without SMS consent can check the box and
    // press YES, AUTHORIZE TEXT MESSAGES. Updates the original lead (no new lead or conversion) with the timestamp, IP,
    // exact disclosure and source. Nothing is sent from here: the access code text goes out only through the authorized
    // messaging integration once outbound messaging is approved and operational (codeSent is always false today).
    case 'sms-consent-access': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      if (body.checked !== true || body.confirmed !== true || body.version !== SMS_CONSENT_VERSION) return bad();
      if (await store.limit([{ key: `smsacc:h:${v.leadId}:${Math.floor(now / HOUR)}`, limit: 10, windowMs: HOUR }])) return json(429, { status: 'rate-limited' });
      const record = await store.getLead(v.leadId);
      if (!record?.consent?.sms) return json(401, { status: 'verify-required' });
      if (record.consent.sms.given !== true) {
        record.consent.sms = { ...record.consent.sms, given: true, method: 'checkbox-and-button', at: iso, version: SMS_CONSENT_VERSION, text: SMS_ACCESS_CONSENT_TEXT, presentation: SMS_ACCESS_PRESENTATION_VERSION, source: SMS_ACCESS_CONSENT_SOURCE, ip: clientIp(request), userAgent: clean(request.headers.get('user-agent'), 400), initial: { given: false, at: record.consent.sms.at ?? null, presentation: record.consent.sms.presentation ?? null } };
        await store.putLead(v.leadId, record);
        await store.event(v.leadId, { at: iso, type: 'sms-consent-given', source: 'access-code-step' }).catch(() => {});
        await releaseDeferredLead(store, record).catch(() => false);
      }
      // V4.3: the Funeral Funds Dialer records this consent on the same contact and texts the access code (Telnyx,
      // +14699680782), once per lead for this step (the Idempotency-Key is lead:access-code:consent).
      const s = record.consent.sms;
      const queued = await queueDialerUpdate(env, store, record, test, { type: 'access-code', event: 'consent', at: iso, accessCode: accessCode(env), consent: { text: s.text, version: s.version, at: s.at, method: s.method, ip: s.ip, userAgent: s.userAgent, source: s.source } }).catch(() => false);
      return json(200, { status: 'ok', given: true, codeQueued: queued === true });
    }
    // V4.3: TEXT ME MY 3-DIGIT ACCESS CODE (visitors with SMS consent): the Dialer texts the code. At most one request a
    // minute (the minute is in the Idempotency-Key) and five an hour per lead.
    case 'access-code-text': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const record = await store.getLead(v.leadId);
      if (!record) return json(401, { status: 'verify-required' });
      if (record.consent?.sms?.given !== true) return json(403, { status: 'no-sms-consent' });
      if (await store.limit([{ key: `acctxt:h:${v.leadId}:${Math.floor(now / HOUR)}`, limit: 5, windowMs: HOUR }])) return json(429, { status: 'rate-limited' });
      const queued = await queueDialerUpdate(env, store, record, test, { type: 'access-code', event: `request-${Math.floor(now / 60_000)}`, at: iso, accessCode: accessCode(env) }).catch(() => false);
      await store.event(v.leadId, { at: iso, type: 'access-code-text-requested', queued: queued === true }).catch(() => {});
      return json(200, { status: 'ok', codeQueued: queued === true });
    }
    // V4.0 Quote access: the 3-digit access code that unlocks the displayed quotes (a display gate, not identity
    // verification). QUOTE_ACCESS_CODE overrides the default; checked here so the code is never in the page.
    case 'access-code': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const code = typeof body.code === 'string' ? body.code.replace(/\D/g, '') : '';
      if (code.length !== 3) return bad();
      if (await store.limit([{ key: `acc:h:${v.leadId}:${Math.floor(now / HOUR)}`, limit: 30, windowMs: HOUR }])) return json(429, { status: 'rate-limited' });
      const ok = code === accessCode(env);
      await store.event(v.leadId, { at: iso, type: ok ? 'access-code-accepted' : 'access-code-rejected' }).catch(() => {});
      return json(200, { status: ok ? 'ok' : 'wrong-code' });
    }
    case 'coverage-select': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const quote = parsePricingInput(body.quote);
      const sid = typeof body.selectionId === 'string' && /^[0-9a-f-]{36}$/i.test(body.selectionId) ? body.selectionId.toLowerCase() : null;
      const n = Number.isSafeInteger(body.n) && body.n > 0 && body.n < 10_000 ? body.n : null;
      const t = typeof body.at === 'string' ? Date.parse(body.at) : NaN;
      if (!quote || !quote.coverage || !sid || !n) return bad();
      if (await store.limit([{ key: `sel:h:${v.leadId}:${Math.floor(now / HOUR)}`, limit: 120, windowMs: HOUR }])) return json(429, { status: 'rate-limited' });
      const record = await store.getLead(v.leadId);
      if (!record) return json(401, { status: 'verify-required' });
      // Client time orders the history; it is bounded to the last hour so a wrong clock cannot misplace it.
      const at = Number.isFinite(t) && t <= now && t > now - HOUR ? new Date(t).toISOString() : iso;
      const loaded = deps.getEngine ? await deps.getEngine().catch(() => null) : null;
      const d = loaded ? displayedCoverage(quote, priceCategories(loaded.engine, quote, record.funnel)) : null;
      const premium = d && d.coverage === quote.coverage ? Number(d.monthlyPremium) : undefined;
      const queued = await queueDialerUpdate(env, store, record, test, { type: 'coverage', event: `sel:${sid}`, at, coverageAmount: quote.coverage, monthlyPremium: premium, selection: { id: sid, sequence: n, funnel: record.funnel ?? null } }).catch(() => false);
      await store.event(v.leadId, { at, type: 'coverage-selected', selectionId: sid, n, coverage: quote.coverage, monthlyPremium: premium ?? null, funnel: record.funnel ?? null }).catch(() => {});
      return json(200, { status: 'ok', queued });
    }
    case 'coverage-sync': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const quote = parsePricingInput(body.quote);
      const seq = Number.isSafeInteger(body.seq) && body.seq > 0 ? body.seq : null;
      if (!quote || !seq) return bad();
      if (await store.limit([{ key: `cov:h:${v.leadId}:${Math.floor(now / HOUR)}`, limit: 120, windowMs: HOUR }])) return json(429, { status: 'rate-limited' });
      const record = await store.getLead(v.leadId);
      if (!record) return json(401, { status: 'verify-required' });
      const prev = record.coverageSync ?? null;
      if (prev && prev.seq >= seq) return json(200, { status: 'ok', skipped: 'stale' });
      const loaded = deps.getEngine ? await deps.getEngine().catch(() => null) : null;
      if (!loaded) return json(503, { status: 'unavailable' });
      const d = displayedCoverage(quote, priceCategories(loaded.engine, quote, record.funnel));
      if (!d) return json(409, { status: 'unavailable' });
      const live = !test && record.mode !== 'test' && record.mode !== 'preview-sample';
      const fields = { [COVERAGE_FIELD_KEY]: String(d.coverage), [PREMIUM_FIELD_KEY]: d.monthlyPremium };
      const same = prev && prev.coverage === d.coverage && prev.monthlyPremium === d.monthlyPremium && (prev.delivered || !live);
      if (same) {
        record.coverageSync = { ...prev, seq };
        await store.putLead(v.leadId, record);
        return json(200, { status: 'ok', skipped: 'unchanged', fields, ...(!live ? { testMode: true } : {}) });
      }
      /** @type {{ sent: boolean, ok?: boolean, status?: number, error?: string }} */
      let crm = { sent: false };
      if (live && record.crm?.contactId) crm = await sendCoverageToCrm(env, record.crm.contactId, d, deps.fetchImpl);
      // A newer request may have finished while this one waited on Agent CRM: never overwrite it.
      const latest = (await store.getLead(v.leadId)) ?? record;
      if ((latest.coverageSync?.seq ?? 0) >= seq) return json(200, { status: 'ok', skipped: 'stale' });
      latest.coverageSync = { ...d, seq, at: iso, delivered: crm.sent && crm.ok === true };
      await store.putLead(v.leadId, latest);
      // Funeral Funds Dialer (V11): one update per coverage change (event = seq); sent by the recovery run.
      await queueDialerUpdate(env, store, latest, test, { type: 'coverage', event: seq, at: iso, coverageAmount: d.coverage, monthlyPremium: Number(d.monthlyPremium) }).catch(() => false);
      await store.event(v.leadId, { at: iso, type: live ? (crm.ok ? 'crm-coverage-updated' : crm.sent ? 'crm-coverage-failed' : 'crm-coverage-skipped') : 'coverage-sync-test', ...d, status: crm.status ?? null, error: crm.error ?? null }).catch(() => {});
      if (live) console.log(JSON.stringify({ event: 'quote-crm', type: crm.ok ? 'crm-coverage-updated' : crm.sent ? 'crm-coverage-failed' : 'crm-coverage-skipped', funnel: record.funnel, status: crm.status ?? null }));
      return json(200, { status: 'ok', synced: live && crm.ok === true, fields, ...(!live ? { testMode: true, crmPreview: { contact: 'existing contact (none in test mode)', newContact: false, tag: false, note: false, fields } } : {}) });
    }

    // V1.2 Personalized Text Proposal (Randy, December 2026; server/quote/proposal.js). `proposal-info`: the
    // submitted mobile number for the reconfirm field, whether the proposal plan is offered for this prospect, and
    // whether it was already sent. `proposal-image`: the visitor's own proposal picture (View My Proposal; no consent
    // needed; nothing sent). `proposal-send`: SMS consent with the exact wording shown, the confirmed number (a
    // correction updates THIS lead and keeps the old number in its history) and one queued dialer update, once per lead.
    case 'proposal-info': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const record = await store.getLead(v.leadId);
      // Previews: the direct preview sample (?preview=results, no phone) shows the section too, for review.
      const sample = record?.mode === 'preview-sample' && env.VERCEL_ENV !== 'production';
      if (!record || (!record.phone && !sample)) return json(200, { status: 'ok', offered: false });
      const d = String(record.phone ?? '').replace(/\D/g, '').slice(-10);
      // V2.1 (Randy, December 2026): test mode (owner test and previews) always shows both proposal buttons so the page
      // can be reviewed with any test quote; production visitors see them only when the plan is offered for them.
      const offered = (await proposalOffered(env, record, deps.fetchImpl, test).catch(() => false)) || test;
      return json(200, { status: 'ok', offered, phone: d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : '', sent: Boolean(record.proposalSms), consentVersion: PROPOSAL_CONSENT_VERSION });
    }

    case 'proposal-image': {
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      if (await store.limit([{ key: `prop:img:${v.leadId}:${Math.floor(now / HOUR)}`, limit: 30, windowMs: HOUR }])) return json(429, { status: 'rate-limited' });
      const record = await store.getLead(v.leadId);
      if (!record || (!record.phone && !(record.mode === 'preview-sample' && env.VERCEL_ENV !== 'production'))) return json(404, { status: 'unavailable' });
      let res = await renderProposal(env, { applicant: proposalApplicant(record) }, deps.fetchImpl);
      // V2.1 test mode only: when the plan is not offered for the test quote's age or state, the same report is rendered
      // as a SAMPLE (marked on the picture) with the test quote's name, gender and tobacco, a supported age and state.
      if (test && res?.status === 422) {
        const a = proposalApplicant(record);
        res = await renderProposal(env, { applicant: { ...a, age: Math.min(85, Math.max(50, Number(a.age) || 65)), state: 'TX' }, sample: true }, deps.fetchImpl);
      }
      if (!res || res.status !== 200 || !/^image\/png/.test(res.headers.get('content-type') ?? '')) return json(res?.status === 422 ? 409 : 503, { status: 'unavailable', message: `Your proposal is not available right now. Please call ${FUNNEL_PHONE}.` });
      return new Response(await res.arrayBuffer(), { status: 200, headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow', 'X-Content-Type-Options': 'nosniff' } });
    }

    case 'proposal-send': {
      // Personalized Proposal Launch V1.0: no proposal texts until texting is reactivated (nothing recorded or queued).
      if (!(deps.proposalTexting ?? PROPOSAL_TEXTING)) return json(409, { status: 'unavailable', message: `Please call ${FUNNEL_PHONE} for your proposal.` });
      const v = await verifiedLead(request, env, store, now);
      if (!v) return json(401, { status: 'verify-required' });
      const phone = toE164US(body.phone);
      if (!phone) return json(400, { status: 'bad-request', field: 'phone', message: 'Please enter a valid 10-digit US mobile number.' });
      if (body.consent !== true || body.consentVersion !== PROPOSAL_CONSENT_VERSION) return bad('Please reload the page and try again.');
      if (await store.limit([{ key: `prop:send:${v.leadId}:${Math.floor(now / HOUR)}`, limit: 5, windowMs: HOUR }])) return json(429, { status: 'rate-limited' });
      const record = await store.getLead(v.leadId);
      if (!record || (!record.phone && !(record.mode === 'preview-sample' && env.VERCEL_ENV !== 'production'))) return json(401, { status: 'verify-required' });
      if (record.proposalSms) return json(200, { status: 'ok', duplicate: true });
      if (!(await proposalOffered(env, record, deps.fetchImpl, test).catch(() => false))) return json(409, { status: 'unavailable', message: `Please call ${FUNNEL_PHONE} for your proposal.` });
      // Duplicate sends: once per lead (the record flag, plus an atomic once-marker against two taps at the same time).
      if (record.mode !== 'preview-sample' && !(await store.once(v.leadId, 'proposal-send'))) return json(200, { status: 'ok', duplicate: true });
      const applicant = proposalApplicant(record);
      if (record.phone && phone !== record.phone) {
        record.phoneHistory = [...(record.phoneHistory ?? []), { phone: record.phone, replacedAt: iso, source: 'proposal-reconfirm' }];
        await store.indexPhone(hash(`phone:${phone}`), v.leadId).catch(() => {});
      }
      record.phone = phone;
      const consent = { given: true, method: 'checkbox-and-button', action: 'checked the box and tapped SEND PROPOSAL NOW', at: iso, version: PROPOSAL_CONSENT_VERSION, text: PROPOSAL_CONSENT_TEXT, phone, ip: clientIp(request), userAgent: clean(request.headers.get('user-agent'), 400) };
      record.proposalSms = consent;
      await store.putLead(v.leadId, record);
      await store.event(v.leadId, { at: iso, type: 'proposal-consent', version: PROPOSAL_CONSENT_VERSION, phoneChanged: record.phoneHistory?.at(-1)?.replacedAt === iso });
      // The dialer sends the MMS (its opt-out, texting-hours and live-texting checks apply; simulated while live texting is off).
      const queued = await queueDialerUpdate(env, store, record, test, { type: 'proposal', event: 'send', at: iso, phone, consent: { text: PROPOSAL_CONSENT_TEXT, version: PROPOSAL_CONSENT_VERSION, at: iso, method: consent.method, ip: consent.ip, userAgent: consent.userAgent }, applicant }).catch(() => false);
      return json(200, { status: 'ok', queued, testMode: test });
    }

    // Start New Quote: end this visit's verified session. The lead's
    // evidence and events are kept; only the session record is removed.
    // Standalone Health Questionnaire V1.0 (Randy, December 2026; /apply/, src/components/quote/ApplicationQuestions.astro
    // with `standalone`). No quote session needed. `questionnaire-info`: the details of this visit's verified quote
    // session, to prefill the form (nothing without one). `questionnaire`: the prospect's details, the answers and the
    // consent shown, saved as its own record (never a new quote lead: no Agent CRM, no conversion) and queued once for
    // the dialer, which attaches it to the matching contact (phone or email) or creates one contact.
    case 'questionnaire-info': {
      const v = await verifiedLead(request, env, store, now).catch(() => null);
      const r = v ? await store.getLead(v.leadId) : null;
      if (!r) return json(200, { status: 'ok', prefill: null });
      const [first0, ...rest0] = String(r.firstName ?? '').trim().split(/\s+/);
      const q = r.application?.quote ?? r.quoteAtSubmission ?? {};
      const d = String(r.phone ?? '').replace(/\D/g, '').slice(-10);
      return json(200, { status: 'ok', prefill: {
        firstName: r.givenName || first0 || '', lastName: r.givenName ? r.lastName ?? '' : rest0.join(' '), email: r.email ?? '', state: r.state ?? '',
        phone: d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : '',
        age: Number.isInteger(q.age) ? q.age : null, gender: q.gender === 'male' || q.gender === 'female' ? q.gender : '', tobacco: typeof q.tobacco === 'boolean' ? q.tobacco : null,
      } });
    }

    case 'questionnaire': {
      const pc = parseQContact(body.contact);
      if ('error' in pc) return pc.error;
      const { givenName, lastName, age, state, email, phone } = pc;
      const c = body.contact;
      const answers = parseApplication(body.answers);
      if (!answers) return bad();
      if (body.consentVersion !== QUESTIONNAIRE_CONSENT_VERSION) return bad('Please reload the page and try again.');
      const smsGiven = body.smsConsent === true;
      if (smsGiven && body.smsConsentVersion !== SMS_CONSENT_VERSION) return bad('Please reload the page and try again.');
      const phoneHash = hash(`phone:${phone}`);
      const over = test ? 0 : await store.limit([
        { key: `hq:ip:h:${ipHash}:${Math.floor(now / HOUR)}`, limit: SUBMIT_LIMITS.ipHour, windowMs: HOUR },
        { key: `hq:ip:d:${ipHash}:${Math.floor(now / DAY)}`, limit: SUBMIT_LIMITS.ipDay, windowMs: DAY },
        { key: `hq:ph:d:${phoneHash}:${Math.floor(now / DAY)}`, limit: SUBMIT_LIMITS.phoneDay, windowMs: DAY },
      ]);
      if (over) return json(429, { status: 'rate-limited', message: `Too many submissions. Please try again later or call ${FUNNEL_PHONE}.` }, { 'Retry-After': '3600' });
      const leadId = `hq-${randomUUID()}`;
      const client = { ip: clientIp(request), userAgent: clean(request.headers.get('user-agent'), 400) };
      const record = {
        leadId, kind: 'questionnaire', mode: test ? 'test' : 'direct', ...(ownerTest ? { ownerTest: true } : {}),
        firstName: `${givenName} ${lastName}`, givenName, lastName, phone, email, state, age, gender: c.gender, tobacco: c.tobacco, submittedAt: iso,
        consent: {
          given: true, method: CONSENT_METHOD, action: 'clicked SUBMIT MY ANSWERS (disclosure shown under the button)', at: iso, version: QUESTIONNAIRE_CONSENT_VERSION, text: QUESTIONNAIRE_CONSENT_TEXT,
          sms: { given: smsGiven, method: 'checkbox', at: smsGiven ? iso : null, version: SMS_CONSENT_VERSION, text: SMS_CONSENT_TEXT, presentation: SMS_PRESENTATION_VERSION },
        },
        answers, answerLines: applicationLines(answers), client,
      };
      await store.putLead(leadId, record);
      await store.event(leadId, { at: iso, type: 'questionnaire-submitted' });
      const contact = { firstName: givenName, lastName, age, gender: c.gender, state: STATE_ABBR[state] ?? state, email, phone, tobacco: c.tobacco };
      const consent = { calls: true, sms: smsGiven, text: QUESTIONNAIRE_CONSENT_TEXT, smsText: smsGiven ? SMS_CONSENT_TEXT : undefined, version: QUESTIONNAIRE_CONSENT_VERSION, at: iso, ip: client.ip !== 'unknown' ? client.ip : undefined, userAgent: client.userAgent || undefined };
      const queued = await queueDialerUpdate(env, store, record, test, { type: 'application', event: iso, at: iso, health: applicationHealth(answers), contact, consent, pageUrl: 'https://funeralfunds.com/apply/' }).catch(() => false);
      return json(200, { status: 'ok', saved: true, testMode: test, queued });
    }

    case 'end-session': {
      const claims = unsign(key, readCookie(request), now);
      // v1.3: a tab names the lead it shows. When the shared cookie now holds
      // another tab's newer lead, that session is left alone.
      const own = typeof body.lead === 'string' && /^[0-9a-f-]{36}$/.test(body.lead) ? body.lead : null;
      if (own && claims && claims.lid !== own) return json(200, { status: 'ended' });
      if (claims) {
        const s = await store.getSession(claims.sid);
        if (s && s.lid === claims.lid) {
          await store.dropSession(claims.sid);
          await store.event(claims.lid, { at: iso, type: 'quote-restarted' });
          const record = await store.getLead(claims.lid);
          if (record && claims.lid !== PREVIEW_SAMPLE_LEAD) await store.putLead(claims.lid, { ...record, restartedAt: iso });
        }
      }
      return json(200, { status: 'ended' }, { 'Set-Cookie': clearCookie() });
    }

    default:
      return bad();
  }
}
