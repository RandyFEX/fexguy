// Quote funnel server: the lead submission (V3.3, no SMS verification), Agent
// CRM delivery, quote sessions, the lead record and Apply Now. Uses a
// throwaway local redis-server (the real Lua scripts run) and a fake Agent CRM
// API; no SMS is ever sent and no lead is ever delivered.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startRedis } from '../health-search/redis-test-server.js';
import { createEngine, monthlyPremium } from '../../server/rates/engine.js';
import { toFixed } from '../../server/rates/decimal.js';
import { PRODUCTS } from '../../server/rates/products.js';
import { handleQuote, SUBMIT_LIMITS } from '../../server/quote/handler.js';
import { quoteStore } from '../../server/quote/store.js';
import { COOKIE, sign, sessionKey, verifiedLead, SESSION_MS } from '../../server/quote/session.js';
import { toE164US } from '../../server/quote/phone.js';
import { CONSENT_METHOD, CONSENT_TEXT, CONSENT_TEXT_GET_RATES, CONSENT_VERSION, CONSENT_VERSION_GET_RATES, SMS_CONSENT_TEXT, SMS_CONSENT_VERSION } from '../../server/quote/consent.js';
import { handlePriceExplorer } from '../../server/rates/public-pricing.js';
import { priceCategories } from '../../server/rates/pricing-categories.js';
import { RATE_FIELD_KEY, COVERAGE_FIELD_KEY, PREMIUM_FIELD_KEY } from '../../server/quote/crm.js';

let redis;
before(async () => { redis = await startRedis(); });
after(() => redis?.stop());

function fakeEngine() {
  const ds = {};
  for (const [id, p] of Object.entries(PRODUCTS)) {
    const records = [];
    for (let age = p.issueAges.min; age <= p.issueAges.max; age++)
      for (const gender of ['male', 'female'])
        for (const tobacco of p.tobaccoClasses)
          records.push({ issueAge: age, gender, tobacco, annualRatePer1000: (age + 0.41 + (tobacco === 'tobacco' ? 7 : 0)).toFixed(2), sourcePage: 1 });
    if (p.bands) records.splice(0, records.length, ...banded(p, records));
    ds[id] = { productId: id, extractedAt: 't', sourceSha256: 't', records };
    if (p.printedPremiums)
      ds[id].printedPremiums = records.flatMap((r) => p.printedPremiums.coverage.map((coverage) => ({ issueAge: r.issueAge, gender: r.gender, coverage, sourcePage: 1, monthlyPremium: toFixed(monthlyPremium({ coverage, annualRatePer1000: r.annualRatePer1000, policyFee: p.policyFee, modalFactor: p.modalFactor }), 2) })));
  }
  return createEngine(ds);
}
const engine = fakeEngine();

const SECRET = 'q'.repeat(48);
const PREVIEW = { VERCEL_ENV: 'preview', QUOTE_SESSION_SECRET: SECRET };
// Production with Agent CRM configured (the fake API below; no real request).
const PROD = { VERCEL_ENV: 'production', QUOTE_SESSION_SECRET: SECRET, AGENT_CRM_TOKEN: 'pit-test-token', AGENT_CRM_LOCATION_ID: 'loc123' };
const PO = { origin: 'https://funeralfunds.com' };
const ORIGIN = 'https://fexguy-test-final-expense-guys-projects.vercel.app';
let ipCounter = 0;

/** A fake Agent CRM (GoHighLevel) API that records calls; `fail` makes every call fail. */
function fakeCrm({ fail = false, smsFail = false } = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const u = String(url);
    calls.push({ url: u, headers: init.headers, body: JSON.parse(init.body) });
    if (fail) return Response.json({ message: 'Unauthorized' }, { status: 401 });
    if (init.method === 'PUT') return smsFail ? Response.json({ message: 'Unprocessable' }, { status: 422 }) : Response.json({ succeeded: true });
    if (u.endsWith('/contacts/upsert')) return Response.json({ new: true, contact: { id: 'c123' } });
    return Response.json({ ok: true }, { status: 201 });
  };
  return { calls, fetchImpl };
}

function client(env, { fetchImpl, ip = `10.0.0.${++ipCounter}`, now, visit = `visit${String(++ipCounter).padStart(12, '0')}`, ns, proposalTexting } = {}) {
  let cookie = '';
  const store = quoteStore(redis.store, env, ns ? { ns } : {});
  const deps = { store, getEngine: async () => ({ engine }), fetchImpl, now, proposalTexting };
  const call = async (body, { origin = ORIGIN, withCookie = true } = {}) => {
    const res = await handleQuote(new Request('https://x.test/api/quote/', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin, 'x-real-ip': ip, 'user-agent': 'TestAgent/1.0', 'x-quote-visit': visit, ...(withCookie && cookie ? { cookie } : {}) },
      body: JSON.stringify(body?.funnel === 'get-rates' && body.consentVersion === CONSENT_VERSION ? { ...body, consentVersion: CONSENT_VERSION_GET_RATES } : body),
    }), env, deps);
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { http: res.status, body: /^image\//.test(res.headers.get("content-type") ?? "") ? null : await res.json(), type: res.headers.get("content-type"), setCookie: set };
  };
  const price = async (q = { age: 65, gender: 'male', tobacco: false, coverage: 10000 }, { withCookie = true, cookieValue, visitId = visit } = {}) => {
    const c = cookieValue ?? (withCookie ? cookie : '');
    const res = await handlePriceExplorer(new Request('https://x.test/api/price-explorer/', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-real-ip': ip, ...(visitId ? { 'x-quote-visit': visitId } : {}), ...(c ? { cookie: c } : {}) }, body: JSON.stringify(q) }),
      { ...env, HEALTH_SEARCH_SECRET: SECRET }, { store: redis.store, getEngine: async () => ({ engine }), isVerified: async (r) => Boolean(await verifiedLead(r, env, store, now ? now() : Date.now())) });
    return { http: res.status, body: await res.json() };
  };
  return { call, price, store, visit, get cookie() { return cookie; } };
}

let phoneN = 2000;
const nextPhone = () => `(214) 77${String(phoneN++).slice(-1)}-${String(1000 + phoneN).slice(-4)}`;
const startBody = (o = {}) => ({
  action: 'start', email: 'pat@example.com', firstName: 'Mary Smith', phone: nextPhone(), state: 'Ohio', consentVersion: CONSENT_VERSION,
  quote: { age: 70, gender: 'female', tobacco: false, coverage: 10000 },
  source: { page: '/free-quote/', utmSource: 'google', utmCampaign: 'fall' }, ...o,
});

test('phone numbers: US only, normalized to E.164; toll-free, premium, N11 and fictional rejected', () => {
  assert.equal(toE164US('(214) 555-1212'), '+12145551212');
  assert.equal(toE164US('(214) 555-0123'), null, 'fictional 555-01xx');
  assert.equal(toE164US('214-867-5309'), '+12148675309');
  assert.equal(toE164US('+1 214 867 5309'), '+12148675309');
  assert.equal(toE164US('12148675309'), '+12148675309');
  // Autofill/paste punctuation (non-breaking hyphens, invisible marks, slashes) is ignored, as on the page.
  assert.equal(toE164US('214\u2011867\u20115309'), '+12148675309');
  assert.equal(toE164US('\u202a(214) 867-5309\u202c'), '+12148675309');
  assert.equal(toE164US('214/867/5309'), '+12148675309');
  assert.equal(toE164US('214-867-5309 ext 2'), null);
  for (const bad of ['888-862-9456', '900-555-0000', '411-555-1234', '214-411-1234', '555-867-5309', '+44 20 7946 0958', '123', '', null, 'abc', '014-867-5309'])
    assert.equal(toE164US(bad), null, String(bad));
});

const prodPrice = async (cl) => {
  const res = await handlePriceExplorer(new Request('https://x.test/api/price-explorer/', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://funeralfunds.com', 'x-real-ip': '10.9.9.9', 'x-quote-visit': cl.visit, ...(cl.cookie ? { cookie: cl.cookie } : {}) }, body: JSON.stringify({ age: 65, gender: 'male', tobacco: false, coverage: 10000 }) }),
    { ...PROD, HEALTH_SEARCH_SECRET: SECRET }, { store: redis.store, getEngine: async () => ({ engine }), isVerified: async (r) => Boolean(await verifiedLead(r, PROD, cl.store)) });
  return res.status;
};

test('V3.3: SEE MY RATES saves the lead, delivers it to Agent CRM (upsert, tag, note) and opens the rates at once; no SMS, no code', async () => {
  const crm = fakeCrm();
  const c = client(PROD, { fetchImpl: crm.fetchImpl });
  assert.equal(await prodPrice(c), 401, 'no prices before the submission');
  const start = await c.call(startBody({ firstName: 'Mary Ann Smith', source: { trafficSource: 'facebook / paid', utmSource: 'facebook', utmCampaign: 'launch' } }), PO);
  assert.equal(start.http, 200, JSON.stringify(start.body));
  assert.equal(start.body.status, 'verified');
  assert.equal(start.body.testMode, false);
  assert.equal(start.body.leadConversion, true, 'a delivered production lead counts once as an advertising lead');
  assert.match(start.setCookie, /HttpOnly; Secure; SameSite=Strict/);
  assert.equal((await prodPrice(c)), 200, 'the rates open at once');
  assert.ok(!['masked', 'resendAfterMs', 'temporaryCodeNote'].some((k) => k in start.body), 'nothing about a code');
  assert.deepEqual(crm.calls.map((x) => x.url), ['https://services.leadconnectorhq.com/contacts/upsert', 'https://services.leadconnectorhq.com/contacts/c123', 'https://services.leadconnectorhq.com/contacts/c123/tags', 'https://services.leadconnectorhq.com/contacts/c123/notes']);
  assert.equal(crm.calls[0].headers.authorization, 'Bearer pit-test-token');
  assert.equal(crm.calls[0].headers.version, '2021-07-28');
  const rec = await c.store.getLead(start.body.lead);
  const lowest10k = priceCategories(engine, { ...rec.quoteAtSubmission, coverage: 10000 }).filter((x) => x.status === 'ok').sort((a, b) => a.monthlyPremiumCents - b.monthlyPremiumCents)[0].monthlyPremium;
  assert.deepEqual(crm.calls[0].body, { locationId: 'loc123', name: 'Mary Ann Smith', firstName: 'Mary', lastName: 'Ann Smith', phone: rec.phone, email: 'pat@example.com', state: 'OH', source: 'Funeral Funds Website Quote', customFields: [{ key: 'original_funnel_url', field_value: 'https://funeralfunds.com/free-quote/' }, { key: 'age', field_value: '70' }, { key: 'gender', field_value: 'Female' }, { key: 'coverage_amount', field_value: '10000' }, { key: 'monthly_premium', field_value: lowest10k }] });
  assert.deepEqual(crm.calls[2].body, { tags: ['Funeral Funds - Website Quote'] });
  assert.equal((await c.store.events(start.body.lead)).find((e) => e.type === 'crm-delivered').customFields, 'accepted');
  const note = crm.calls[3].body.body;
  for (const line of [`Lead ID: ${start.body.lead}`, 'Coverage requested: $10,000', 'Estimated monthly rate, ', 'Lead source: facebook / paid', 'UTM source: facebook', 'UTM campaign: launch', 'Full name: Mary Ann Smith', 'Consent to calls: Yes, by clicking CALCULATE 13 PRICES INSTANTLY under the disclosure', 'SMS consent checkbox: NOT checked (no text messages) [sms-split-button-v5]', `Consent text: ${CONSENT_TEXT}`, `(${rec.consent.at}, ${CONSENT_VERSION})`, 'Phone verification: not verified (no SMS verification)'])
    assert.ok(note.includes(line), `note lacks ${line}:\n${note}`);
  assert.ok(!note.includes('TEST LEAD') && !note.includes('pit-test-token'));
  // The record never claims the phone was verified.
  assert.equal(rec.mode, 'direct');
  assert.deepEqual(rec.verification, { status: 'not-required', phoneVerified: false, provider: 'none', verifiedAt: null });
  assert.equal(rec.crm.delivered, true);
  assert.equal(rec.crm.contactId, 'c123');
  assert.equal('verifyNotice' in rec || 'temporaryCodeNotice' in rec, false);
  assert.deepEqual((await c.store.events(start.body.lead)).map((e) => e.type), ['contact-submitted', 'crm-delivered', 'lead-accepted']);
  // Production records stay in the production namespace, never the preview one.
  assert.equal(await quoteStore(redis.store, PREVIEW).getLead(start.body.lead), null);
  // Another visitor gets nothing from this lead.
  const other = client(PROD);
  assert.equal(await prodPrice(other), 401);
  assert.equal((await other.call({ action: 'session' }, PO)).body.status, 'not-verified');
  // A name with a suffix keeps it with the last name; the full name is sent as typed.
  const sfx = fakeCrm();
  await client(PROD, { fetchImpl: sfx.fetchImpl }).call(startBody({ firstName: 'John  Smith Jr.' }), PO);
  assert.deepEqual([sfx.calls[0].body.name, sfx.calls[0].body.firstName, sfx.calls[0].body.lastName], ['John Smith Jr.', 'John', 'Smith Jr.']);
});

test('V3.3: a failed Agent CRM delivery keeps the saved lead, reports no success (no session, no conversion), and the retry re-delivers the same lead', async () => {
  for (const fetchImpl of [fakeCrm({ fail: true }).fetchImpl, async () => { throw new TypeError('fetch failed'); }]) {
    let down = true;
    const good = fakeCrm();
    const c = client(PROD, { fetchImpl: (u, i) => (down ? fetchImpl(u, i) : good.fetchImpl(u, i)) });
    const phone = nextPhone();
    const first = await c.call(startBody({ phone }), PO);
    assert.equal(first.http, 502);
    assert.equal(first.body.status, 'delivery-failed');
    assert.match(first.body.message, /try again, or call 888-656-4648/);
    assert.equal(first.setCookie, null, 'no session');
    assert.equal(first.body.leadConversion, undefined);
    assert.equal(await prodPrice(c), 401, 'no rates without a delivered lead');
    const saved = await c.store.getLead(first.body.lead);
    assert.equal(saved.phone, toE164US(phone), 'the lead is saved, never discarded');
    assert.equal(saved.crm.delivered, false);
    assert.ok((await c.store.events(first.body.lead)).some((e) => e.type === 'crm-delivery-failed'));
    // The retry (same visit) re-sends that lead: no duplicate record.
    down = false;
    const retry = await c.call(startBody({ phone, retry: first.body.lead }), PO);
    assert.equal(retry.http, 200);
    assert.equal(retry.body.lead, first.body.lead, 'the same lead');
    assert.equal(retry.body.leadConversion, true);
    assert.equal(await prodPrice(c), 200);
    const rec = await c.store.getLead(first.body.lead);
    assert.equal(rec.crm.delivered, true);
    assert.equal(rec.attempts, 2);
    assert.deepEqual((await c.store.events(first.body.lead)).map((e) => e.type), ['contact-submitted', 'crm-delivery-failed', 'contact-resubmitted', 'crm-delivered', 'lead-accepted']);
    // A delivered lead, or another visit's lead, is never reused: a new lead.
    const again = await c.call(startBody({ retry: first.body.lead }), PO);
    assert.notEqual(again.body.lead, first.body.lead);
    const stranger = client(PROD, { fetchImpl: good.fetchImpl });
    const hijack = await stranger.call(startBody({ retry: again.body.lead }), PO);
    assert.notEqual(hijack.body.lead, again.body.lead);
  }
  // Agent CRM not configured on production: never reported as accepted.
  const none = [];
  const nc = client({ VERCEL_ENV: 'production', QUOTE_SESSION_SECRET: SECRET }, { fetchImpl: async (u) => { none.push(u); return Response.json({}); } });
  const r = await nc.call(startBody(), PO);
  assert.equal(r.http, 502);
  assert.deepEqual(none, []);
  assert.ok((await nc.store.events(r.body.lead)).some((e) => e.type === 'crm-not-configured'));
});

test('V3.3: a lead labeled TEST is never an advertising conversion; a repeat never counts twice; previews never count or reach the CRM', async () => {
  for (const [name, counted] of [['TEST Lead Smoke', false], ['test mary', false], ['Testa Rossi', true]]) {
    const crm = fakeCrm();
    const c = client(PROD, { fetchImpl: crm.fetchImpl });
    const start = await c.call(startBody({ firstName: name }), PO);
    assert.equal(start.http, 200, name);
    assert.equal(start.body.leadConversion, counted, name);
    if (!counted) assert.ok(crm.calls[3].body.body.startsWith('TEST LEAD'), 'the CRM note says TEST');
  }
  const none = [];
  const p = client({ ...PREVIEW, AGENT_CRM_TOKEN: 't', AGENT_CRM_LOCATION_ID: 'l' }, { fetchImpl: async (u) => { none.push(u); return Response.json({}); } });
  const pr = await p.call(startBody());
  assert.equal(pr.http, 200);
  assert.equal(pr.body.testMode, true);
  assert.equal(pr.body.leadConversion, false, 'preview test mode never counts a lead');
  assert.deepEqual(none, [], 'previews never send to Agent CRM');
  assert.equal((await p.store.getLead(pr.body.lead)).mode, 'test');
});

test('V3.3: without the lead store or session key the funnel is unavailable (503, with the phone number)', async () => {
  const res = await handleQuote(new Request('https://x.test/api/quote/', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, 'x-quote-visit': 'v'.repeat(20) }, body: JSON.stringify(startBody()) }), PREVIEW, { store: null });
  assert.equal(res.status, 503);
  assert.match((await res.json()).message, /888-656-4648/);
});

test('pricing gate: no session, forged, tampered or expired tokens get no prices', async () => {
  const c = client(PREVIEW);
  assert.equal((await c.price(undefined, { withCookie: false })).http, 401, 'calling the pricing endpoint directly is refused');
  const key = sessionKey(PREVIEW);
  const forged = sign(Buffer.alloc(32, 7), { sid: 'x', lid: 'y', exp: Date.now() + 10000 });
  assert.equal((await c.price(undefined, { cookieValue: `${COOKIE}=${forged}` })).http, 401, 'wrong key');
  const noRecord = sign(key, { sid: 'not-in-store', lid: 'y', exp: Date.now() + 10000 });
  assert.equal((await c.price(undefined, { cookieValue: `${COOKIE}=${noRecord}` })).http, 401, 'signed but no server session');
  const ok = await c.call(startBody());
  assert.equal(ok.body.status, 'verified');
  assert.equal(ok.body.leadConversion, false, 'preview test mode never counts a lead');
  assert.match(ok.setCookie, /HttpOnly; Secure; SameSite=Strict/);
  assert.match(ok.setCookie, /Max-Age=86400;/, '24-hour quote access from the unlock');
  assert.equal(typeof ok.body.expiresAt, 'number');
  assert.equal((await c.price()).http, 200, 'verified session gets prices');
  // Tampered payload (another lead id) fails the signature.
  const [body, mac] = c.cookie.split('=')[1].split('.');
  const claims = JSON.parse(Buffer.from(body, 'base64url'));
  const tampered = `${Buffer.from(JSON.stringify({ ...claims, lid: 'other' })).toString('base64url')}.${mac}`;
  assert.equal((await c.price(undefined, { cookieValue: `${COOKIE}=${tampered}` })).http, 401);
  // Expired (past the session lifetime).
  const later = client(PREVIEW, { now: () => Date.now() + SESSION_MS + 1000 });
  assert.equal((await later.price(undefined, { cookieValue: c.cookie })).http, 401);
});

test('12-hour quote access: fixed from the original unlock; returning never restarts the clock; then the quote starts again', async () => {
  let t = Date.now();
  const c = client(PREVIEW, { now: () => t });
  const start = await c.call(startBody());
  const ok = start;
  const unlockAt = t;
  assert.equal(ok.body.expiresAt, unlockAt + SESSION_MS);
  t = unlockAt + 6 * 3600 * 1000;
  const mid = await c.call({ action: 'session' });
  assert.equal(mid.body.status, 'verified');
  assert.equal(mid.body.expiresAt, unlockAt + SESSION_MS, 'returning does not restart the clock');
  assert.equal(mid.setCookie ?? null, null, 'no new cookie on return');
  t = unlockAt + SESSION_MS - 60 * 1000;
  assert.equal((await c.call({ action: 'session' })).body.status, 'verified', 'still open just before 12 hours');
  t = unlockAt + SESSION_MS + 1000;
  assert.equal((await c.call({ action: 'session' })).body.status, 'not-verified', 'expired after 12 hours');
  assert.ok(await c.store.getLead(start.body.lead), 'the lead record is kept');
});

test('free repricing after the submission', async () => {
  const c = client(PREVIEW);
  const start = await c.call(startBody());
  for (const q of [{ age: 55, gender: 'male', tobacco: true, coverage: 5000 }, { age: 80, gender: 'female', tobacco: false, coverage: 25000 }, { age: 85, gender: 'male', tobacco: false, coverage: 12000 }]) {
    const r = await c.price(q);
    assert.equal(r.http, 200);
    assert.equal(r.body.categories.length, 2, 'Funnel synchronization V1.0: both quote funnels show the two lowest of the shared pool');
  }
});

test('evidence: consent, verification, quote, source and client recorded; survives session expiry; Apply Now recorded with a server price', async () => {
  const c = client(PREVIEW);
  const start = await c.call(startBody());
  const id = start.body.lead;
  const apply = await c.call({ action: 'apply', category: 'lowest-preferred', quote: { age: 70, gender: 'female', tobacco: false, coverage: 10000 } });
  assert.equal(apply.body.status, 'ok');
  assert.equal(apply.body.saved, true);
  // A forged price in the request is ignored: the server re-prices.
  const r = await c.store.getLead(id);
  assert.equal(r.mode, 'test');
  assert.equal(r.firstName, 'Mary Smith');
  assert.match(r.phone, /^\+1\d{10}$/);
  assert.equal(r.state, 'Ohio');
  assert.ok(r.submittedAt);
  assert.deepEqual(r.verification, { status: 'not-required', phoneVerified: false, provider: 'none', verifiedAt: null });
  assert.deepEqual([r.consent.given, r.consent.method, r.consent.action, r.consent.version, r.consent.text], [true, 'button-submission', 'clicked SEE MY RATES (disclosure shown under the button)', CONSENT_VERSION, CONSENT_TEXT]);
  assert.equal(r.source.utmSource, 'google');
  assert.equal(r.client.userAgent, 'TestAgent/1.0');
  assert.ok(r.client.ip);
  assert.deepEqual(r.quoteAtSubmission, { age: 70, gender: 'female', tobacco: false, coverage: 10000 });
  assert.equal(r.applications[0].category, 'Lowest Competitive Preferred Rate');
  assert.equal(r.applications[0].monthlyPremium, apply.body.monthlyPremium);
  const types = (await c.store.events(id)).map((e) => e.type);
  assert.deepEqual(types, ['contact-submitted', 'lead-accepted', 'apply-now']);
  // Sessions expire; evidence doesn't (no TTL on the record or events).
  assert.equal(await redis.command(['TTL', `qe:preview:lead:${id}`]), -1);
  assert.equal(await redis.command(['TTL', `qe:preview:ev:${id}`]), -1);
  const sessTtl = await redis.command(['PTTL', `qs:preview:${c.cookie ? JSON.parse(Buffer.from(c.cookie.split('=')[1].split('.')[0], 'base64url')).sid : ''}`]);
  assert.ok(sessTtl > 0 && sessTtl <= SESSION_MS);
});

test('V3.8 consent: no checkbox; clicking SEE MY RATES under the disclosure is recorded as button submission with the exact text, version and time; no checkbox flag is required or recorded; old/unknown versions refused', async () => {
  assert.equal(CONSENT_VERSION, 'ff-quote-consent-v12-2026-12');
  assert.equal(CONSENT_METHOD, 'button-submission');
  assert.equal(CONSENT_TEXT, 'By clicking "Calculate 13 Prices," you consent to receive phone calls from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase. Privacy Policy | Terms of Use.');
  // Accepted without any consent flag; a stray old checkbox flag changes nothing.
  for (const o of [{}, { consent: false }, { consent: true }]) {
    const c = client(PREVIEW);
    const start = await c.call(startBody(o));
    assert.equal(start.http, 200, JSON.stringify(o));
    const r = await c.store.getLead(start.body.lead);
    assert.deepEqual([r.consent.given, r.consent.method, r.consent.version, r.consent.text, typeof r.consent.at], [true, 'button-submission', CONSENT_VERSION, CONSENT_TEXT, 'string']);
    assert.ok(!/check/i.test(r.consent.action), `action says a box was checked: ${r.consent.action}`);
  }
  // V3.9: no age above 85 can be submitted through the API (nothing saved, no session).
  for (const age of [86, 89]) {
    const x = client(PREVIEW);
    const res = await x.call(startBody({ quote: { age, gender: 'female', tobacco: false, coverage: 10000 } }));
    assert.equal(res.http, 400, String(age));
    assert.equal(res.setCookie, null);
  }
  assert.equal((await client(PREVIEW).call(startBody({ quote: { age: 85, gender: 'female', tobacco: false, coverage: 10000 } }))).http, 200);
  for (const v of ['made-up', 'ff-quote-consent-v4-2026-11', 'ff-quote-consent-v3-2026-11', undefined]) assert.equal((await client(PREVIEW).call(startBody({ consentVersion: v }))).http, 400, String(v));
});

test('abuse and duplicate protection: per-IP and per-phone submission limits (production only)', async () => {
  const crm = fakeCrm();
  const c = client(PROD, { ip: '10.9.9.9', fetchImpl: crm.fetchImpl });
  for (let i = 0; i < SUBMIT_LIMITS.ipHour; i++) assert.equal((await c.call(startBody(), PO)).http, 200);
  assert.equal((await c.call(startBody(), PO)).http, 429, 'IP hourly limit');
  const phone = '214-867-0001';
  let last;
  for (let i = 0; i <= SUBMIT_LIMITS.phoneHour; i++) last = await client(PROD, { fetchImpl: crm.fetchImpl }).call(startBody({ phone }), PO);
  assert.equal(last.http, 429, 'phone hourly limit across IPs');
  // Previews (test mode: nothing sent anywhere) never limit the owner's testing (Randy, December 2026).
  const p = client(PREVIEW, { ip: '10.9.9.8' });
  for (let i = 0; i <= SUBMIT_LIMITS.ipHour + 2; i++) assert.equal((await p.call(startBody())).http, 200, 'no limit on previews');
});

test('requests from other origins and bad input are refused', async () => {
  const c = client(PREVIEW);
  assert.equal((await c.call(startBody(), { origin: 'https://evil.example' })).http, 403);
  assert.equal((await c.call(startBody({ state: 'Puerto Rico' }))).http, 400);
  assert.equal((await c.call(startBody({ firstName: '<script>' }))).http, 400);
  assert.equal((await c.call(startBody({ quote: { age: 40, gender: 'male', tobacco: false, coverage: 10000 } }))).http, 400);
  assert.equal((await c.call({ action: 'apply', category: 'guaranteed-acceptance', quote: { age: 60, gender: 'male', tobacco: false, coverage: 10000 } }, { withCookie: false })).http, 401, 'apply needs a verified session');
});

test('preview and production records never mix', async () => {
  const c = client(PREVIEW);
  const start = await c.call(startBody());
  assert.ok(await quoteStore(redis.store, PREVIEW).getLead(start.body.lead));
  assert.equal(await quoteStore(redis.store, { VERCEL_ENV: 'production' }).getLead(start.body.lead), null);
});

// ---- Quote System v2.5: Apply Now -> carrier-specific health questions ----
import { config as hqsConfig } from '../../server/health-search/config.generated.js';
import { intakePlan, INTAKE_CARRIER } from '../../server/quote/intake.js';
import { banded } from '../rates/banded-fixture.js';

function fakeAetnaQuestions() {
  const concept = hqsConfig.concepts[0].id;
  const qs = [];
  for (const [sec, n, rule] of [['Part A', 13, 'part-a'], ['Part B', 5, 'part-b'], ['Part C', 4, 'part-c']])
    for (let i = 1; i <= n; i++)
      qs.push({ id: `aetna-${sec.slice(-1).toLowerCase()}${i}`, carrierId: 'aetna', section: sec, number: String(i), text: `Test ${sec} question ${i}?`, yes: { rule }, no: { classification: 'none', explanation: 'No effect.' }, search: { direct: [concept], related: [] } });
  return { format: 1, target: 'preview', publishedAt: 't', total: qs.length, complete: false, questions: qs };
}

async function verifiedClient() {
  const c = client(PREVIEW);
  const start = await c.call(startBody());
  const quoteClient = { ...c, raw: redis.store };
  const call = async (body) => {
    const res = await handleQuote(new Request('https://x.test/api/quote/', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: c.cookie, 'x-quote-visit': c.visit }, body: JSON.stringify(body) }),
      PREVIEW, { store: c.store, raw: redis.store, getEngine: async () => ({ engine }) });
    return { http: res.status, body: await res.json() };
  };
  return { ...quoteClient, lead: start.body.lead, call };
}

test('intake map: Aetna -> its 22 verified questions; Gerber guaranteed issue; Mutual of Omaha no question set', async () => {
  assert.deepEqual(INTAKE_CARRIER, { 'FF-103': 'aetna', 'FF-102': null, 'FF-201': 'gerber-life' });
  await redis.store.set('hqs:questions:preview', JSON.stringify(fakeAetnaQuestions()));
  const a = await intakePlan(redis.store, PREVIEW, 'FF-103');
  assert.equal(a.mode, 'questions');
  assert.equal(a.questions.length, 22);
  assert.deepEqual(await intakePlan(redis.store, PREVIEW, 'FF-201'), { mode: 'none', reason: 'guaranteed-issue', carrierId: 'gerber-life' });
  assert.deepEqual(await intakePlan(redis.store, PREVIEW, 'FF-102'), { mode: 'none', reason: 'no-question-set', carrierId: null });
  // Never the fictional sample: no published records = no questions.
  await redis.command(['DEL', 'hqs:questions:preview']);
  assert.equal((await intakePlan(redis.store, PREVIEW, 'FF-103')).reason, 'no-question-set');
});

test('Funnel synchronization V1.0: no quote funnel offers the Guaranteed Acceptance (Gerber) card any more; Apply Now on it is refused', async () => {
  const c = await verifiedClient();
  const priced = (await c.price({ age: 70, gender: 'female', tobacco: false, coverage: 10000 })).body.categories;
  assert.deepEqual(priced.map((x) => x.id), ['lowest-preferred', 'average-standard']);
  const apply = await c.call({ action: 'apply', category: 'guaranteed-acceptance', quote: { age: 70, gender: 'female', tobacco: false, coverage: 10000 } });
  assert.notEqual(apply.body.status, 'ok');
  assert.equal(((await c.store.getLead(c.lead)).applications ?? []).length, 0);
});

test('V3.9 Apply Now on each competitive card records that card\'s own product (ranked by premium); Mutual of Omaha has no question set', async () => {
  const c = await verifiedClient();
  const quote = { age: 70, gender: 'female', tobacco: false, coverage: 10000 };
  const priced = (await c.price(quote)).body.categories;
  const codes = Object.fromEntries(priced.map((x) => [x.id, x.attribution[0]]));
  // Funnel synchronization V1.0: the two lowest of Transamerica (FF-104), Mutual of Omaha (FF-102) and Aetna (FF-103).
  assert.ok([codes['lowest-preferred'], codes['average-standard']].every((x) => ['FF-104', 'FF-102', 'FF-103'].includes(x)), JSON.stringify(codes));
  const first = await c.call({ action: 'apply', category: 'lowest-preferred', quote });
  assert.equal(first.body.status, 'ok');
  assert.equal(first.body.category, 'Lowest Competitive Preferred Rate');
  const second = await c.call({ action: 'apply', category: 'average-standard', quote });
  assert.equal(second.body.category, 'Second Competitive Preferred Rate');
  const apps = (await c.store.getLead(c.lead)).applications;
  assert.deepEqual(apps.map((a) => a.attribution[0]), [codes['lowest-preferred'], codes['average-standard']]);
  assert.ok(Number(apps[0].monthlyPremium) <= Number(apps[1].monthlyPremium), 'lowest first');
  const mooCard = Object.keys(codes).find((k) => codes[k] === 'FF-102');
  if (mooCard) assert.equal((await c.call({ action: 'intake-next', category: mooCard })).body.reason, 'no-question-set');
});

test('carrier questions one at a time; answers kept; a declining YES stops and flags without ending the lead', async () => {
  await redis.store.set('hqs:questions:preview', JSON.stringify(fakeAetnaQuestions()));
  const c = await verifiedClient();
  // An Aetna application on the lead (Aetna has the question set).
  const rec = await c.store.getLead(c.lead);
  rec.applications = [{ at: 't', categoryId: 'average-standard', category: 'Standard Rate', monthlyPremium: '1.00', quote: rec.quoteAtSubmission, attribution: ['FF-103'] }];
  await c.store.putLead(c.lead, rec);
  assert.equal((await c.call({ action: 'intake-next', category: 'guaranteed-acceptance' })).http, 409, 'no Apply Now for that category');
  let r = await c.call({ action: 'intake-next', category: 'average-standard' });
  assert.equal(r.body.question.index, 1);
  assert.equal(r.body.question.total, 22);
  assert.ok(!('yes' in r.body.question) && !('no' in r.body.question), 'no outcomes or rules sent to the browser');
  // Wrong question id is refused (answers must follow the order).
  assert.equal((await c.call({ action: 'intake-answer', category: 'average-standard', questionId: 'aetna-a5', answer: 'no' })).http, 400);
  for (let i = 1; i <= 2; i++) {
    r = await c.call({ action: 'intake-answer', category: 'average-standard', questionId: r.body.question.id, answer: 'no' });
    assert.equal(r.body.question.index, i + 1);
  }
  r = await c.call({ action: 'intake-answer', category: 'average-standard', questionId: r.body.question.id, answer: 'yes' });
  assert.deepEqual([r.body.status, r.body.reason, r.body.flag], ['done', 'stopped', 'may-not-qualify']);
  const saved = (await c.store.getLead(c.lead)).intakes['average-standard'];
  assert.deepEqual(saved.answers.map((a) => [a.questionId, a.answer, a.outcome]), [['aetna-a1', 'no', 'none'], ['aetna-a2', 'no', 'none'], ['aetna-a3', 'yes', 'decline']]);
  assert.equal(saved.answers[0].text, 'Test Part A question 1?');
  const evs = (await c.store.events(c.lead)).filter((e) => e.type === 'intake-answer');
  assert.equal(evs.length, 3);
  await redis.command(['DEL', 'hqs:questions:preview']);
});

test('repricing updates the lead\'s current quote; session restore returns it', async () => {
  const c = client(PREVIEW);
  const start = await c.call(startBody());
  const q = { age: 77, gender: 'male', tobacco: true, coverage: 15000 };
  const res = await handlePriceExplorer(new Request('https://x.test/api/price-explorer/', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: c.cookie, 'x-quote-visit': c.visit }, body: JSON.stringify(q) }),
    { ...PREVIEW, HEALTH_SEARCH_SECRET: SECRET }, {
      store: redis.store, getEngine: async () => ({ engine }),
      isVerified: async (r) => (await verifiedLead(r, PREVIEW, c.store))?.leadId ?? false,
      onPriced: async (leadId, input) => { const rec = await c.store.getLead(leadId); await c.store.putLead(leadId, { ...rec, lastQuote: input }); },
    });
  assert.equal(res.status, 200);
  assert.deepEqual((await c.call({ action: 'session' })).body.quote, q);
});

// ---- Quote System v2.7: visit-scoped verification ----
test('a verified session works only for the visit (tab) it was verified in', async () => {
  const c = client(PREVIEW);
  const start = await c.call(startBody());
  assert.equal((await c.price()).http, 200, 'same visit');
  assert.equal((await c.price(undefined, { visitId: 'another-visit-0000001' })).http, 401, 'a new tab or visit reusing the cookie');
  assert.equal((await c.price(undefined, { visitId: null })).http, 401, 'no visit id');
  // The session action used on page load: a new visit is not verified.
  const other = await handleQuote(new Request('https://x.test/api/quote/', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN, cookie: c.cookie, 'x-quote-visit': 'another-visit-0000002' }, body: JSON.stringify({ action: 'session' }) }), PREVIEW, { store: c.store });
  assert.equal((await other.json()).status, 'not-verified');
  // Opening a session needs a visit id.
  const noVisit = await handleQuote(new Request('https://x.test/api/quote/', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: JSON.stringify(startBody()) }), PREVIEW, { store: c.store });
  assert.equal(noVisit.status, 400);
});

test('Start New Quote ends the session but keeps the lead, its consent record and events', async () => {
  const c = client(PREVIEW);
  const start = await c.call(startBody());
  const before = await c.store.getLead(start.body.lead);
  const end = await c.call({ action: 'end-session' });
  assert.equal(end.body.status, 'ended');
  assert.match(end.setCookie, /Max-Age=0/);
  assert.equal((await c.price()).http, 401, 'prices need a new submission');
  const after = await c.store.getLead(start.body.lead);
  assert.deepEqual(after.consent, before.consent);
  assert.equal(after.verification.phoneVerified, false);
  assert.deepEqual((await c.store.events(start.body.lead)).map((e) => e.type), ['contact-submitted', 'lead-accepted', 'quote-restarted']);
  // A repeat request from the same phone is a new lead (the CRM handles duplicates), with its own consent record.
  const again = await c.call(startBody({ phone: '214-867-5309' }));
  assert.equal(again.http, 200);
  assert.notEqual(again.body.lead, start.body.lead);
  assert.equal((await c.store.getLead(again.body.lead)).consent.given, true);
});

// ---- V4.2: the burial/cremation question is gone ----
test('V4.2: no intended-use question: a submission without it is accepted, a stray value is ignored, and nothing about it is stored', async () => {
  const c = client(PREVIEW);
  const start = await c.call(startBody());
  assert.equal(start.http, 200);
  assert.equal((await client(PREVIEW).call(startBody({ intendedUse: 'vacation' }))).http, 200, 'an old page sending the field still works');
  const apply = await c.call({ action: 'apply', category: 'lowest-preferred', quote: { age: 70, gender: 'female', tobacco: false, coverage: 10000 } });
  assert.equal(apply.body.status, 'ok');
  await c.call({ action: 'intake-next', category: 'lowest-preferred' });
  const r = await c.store.getLead(start.body.lead);
  assert.ok(!('intendedUse' in r) && !('intendedUse' in r.applications[0]) && !('intendedUse' in (r.intakes?.['lowest-preferred'] ?? {})), JSON.stringify(r).slice(0, 200));
  // The pricing endpoint only accepts the four rating inputs.
  assert.equal((await c.price({ age: 65, gender: 'male', tobacco: false, coverage: 10000, intendedUse: 'burial' })).http, 400);
});

test('Call to Get Approved tap (v3.7): verified session only, server price and official product name recorded, no completed call claimed', async () => {
  const c = await verifiedClient();
  const quote = { age: 70, gender: 'female', tobacco: false, coverage: 10000 };
  const ok = await c.call({ action: 'call-click', category: 'lowest-preferred', quote, quoteRef: 'abcDEF1234567890', monthlyPremium: '0.01' });
  assert.equal(ok.http, 200);
  const r = await c.store.getLead(c.lead);
  const click = r.callClicks[0];
  assert.deepEqual([click.categoryId, click.coverage, click.quoteRef], ['lowest-preferred', 10000, 'abcDEF1234567890']);
  assert.ok(['Transamerica', 'Mutual of Omaha', 'Aetna'].includes(click.carrier) && click.product, JSON.stringify(click));
  assert.match(click.monthlyPremium, /^\d+\.\d{2}$/);
  assert.notEqual(click.monthlyPremium, '0.01', 'the browser price is never trusted');
  assert.ok(click.at && !('callCompleted' in click) && !('approved' in click));
  assert.equal((await c.store.events(c.lead)).filter((e) => e.type === 'call-click').length, 1);
  assert.equal((await client(PREVIEW).call({ action: 'call-click', category: 'lowest-preferred', quote })).http, 401, 'needs a verified session');
  assert.equal((await c.call({ action: 'call-click', category: 'nope', quote })).http, 400);
});

test('V1.1 Your Name: a first name alone or a full name (hyphens, apostrophes, suffixes) is accepted and stored as typed; empty or junk is refused', async () => {
  for (const name of ['Randy', 'Randy VanderVaate', 'J. R.', 'Mary Smith', 'Mary Ann Smith', "Mary-Jo O'Neil Smith", 'Pat O\u2019Neil', 'John Smith Jr.', 'Robert King III', 'José Álvarez', 'Smith, John']) {
    const c = client(PREVIEW);
    const r = await c.call(startBody({ firstName: name }));
    assert.equal(r.http, 200, name);
    assert.equal((await c.store.getLead(r.body.lead)).firstName, name);
  }
  assert.equal((await client(PREVIEW).call(startBody({ firstName: `Mary ${'x'.repeat(61)}` }))).http, 200, 'over-long names are trimmed, not refused');
  for (const bad of ['', '   ', 'Mary 2', '2',  '<b>Mary</b> Smith']) {
    const refused = await client(PREVIEW).call(startBody({ firstName: bad }));
    assert.equal(refused.http, 400, bad);
    assert.equal(refused.body.field, 'name', 'the page reopens the name field');
    assert.equal(refused.body.message, 'Please enter your name.');
  }
  const badPhone = await client(PREVIEW).call(startBody({ phone: '214-555-0123' }));
  assert.equal(badPhone.body.field, 'phone', 'the page reopens the phone field');
});

test('v5.8: the article-sidebar entry is stored with the lead and is saved with the lead', async () => {
  const c = client(PREVIEW);
  const source = { page: 'https://funeralfunds.com/free-quote/', utmSource: 'newsletter', entryType: 'article-sidebar', originTitle: 'Cancer Burial Insurance', originUrl: 'https://funeralfunds.com/burial-insurance/cancer/', entryGender: 'female', entryAt: '2026-11-03T22:00:00.000Z' };
  const start = await c.call(startBody({ source }));
  const rec = await c.store.getLead(start.body.lead);
  assert.deepEqual({ ...rec.source }, source);
  const apply = await c.call({ action: 'apply', category: 'lowest-preferred', quote: { age: 70, gender: 'female', tobacco: false, coverage: 10000 } });
  assert.equal(apply.body.saved, true);
  assert.equal((await c.store.getLead(start.body.lead)).applications[0].categoryId, 'lowest-preferred');
  // Unknown entry types, genders and non-URL origins are dropped, never stored.
  const bad = await client(PREVIEW).call(startBody({ source: { entryType: 'popup', entryGender: 'x', originUrl: 'javascript:alert(1)', originTitle: 'T' } }));
  const badRec = await c.store.getLead(bad.body.lead);
  assert.deepEqual({ ...badRec.source }, { originTitle: 'T' });
  // A direct entry is labelled as one.
  const d = client(PREVIEW);
  const ds = await d.call(startBody({ source: { entryType: 'direct', entryAt: '2026-11-03T22:00:00.000Z' } }));
  assert.equal((await d.store.getLead(ds.body.lead)).source.entryType, 'direct');
});

test('v6.2: the funnel saves the lead and makes no outbound request but Agent CRM (no Formspark, Turnstile, SMS or email service)', async () => {
  const calls = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, ...rest) => { calls.push(String(url)); return realFetch(url, ...rest); };
  try {
    const crm = fakeCrm();
    const c = client(PROD, { fetchImpl: crm.fetchImpl });
    const source = { entryType: 'article-sidebar', originTitle: 'Cancer Burial Insurance', originUrl: 'https://funeralfunds.com/burial-insurance/cancer/', entryGender: 'male', entryAt: '2026-11-03T22:00:00.000Z' };
    const start = await c.call(startBody({ source }), PO);
    assert.equal(start.http, 200);
    assert.equal(start.body.status, 'verified');
    const apply = await c.call({ action: 'apply', category: 'lowest-preferred', quote: { age: 70, gender: 'female', tobacco: false, coverage: 10000 } }, PO);
    assert.equal(apply.body.status, 'ok');
    assert.equal(apply.body.saved, true);
    const rec = await c.store.getLead(start.body.lead);
    assert.equal(rec.firstName, 'Mary Smith');
    assert.deepEqual({ ...rec.source }, source);
    assert.equal(rec.consent.given, true);
    assert.equal(rec.applications.length, 1);
    assert.deepEqual(calls, [], 'no outbound request');
    assert.ok(crm.calls.every((x) => x.url.startsWith('https://services.leadconnectorhq.com/')), 'only Agent CRM');
  } finally {
    globalThis.fetch = realFetch;
  }
});

test('direct preview access: preview-sample makes no CRM call, never in production', async () => {
  for (const env of [PREVIEW, { ...PREVIEW, AGENT_CRM_TOKEN: 'tok', AGENT_CRM_LOCATION_ID: 'loc' }]) {
    const tw = fakeCrm();
    const c = client(env, { fetchImpl: tw.fetchImpl });
    const r = await c.call({ action: 'preview-sample' });
    assert.equal(r.http, 200);
    assert.equal(r.body.status, 'verified');
    assert.equal(tw.calls.length, 0, 'a CRM request was made');
    assert.equal((await c.price()).http, 200, 'prices for the sample session');
    const lead = await c.store.getLead('00000000-0000-4000-8000-000000000000');
    assert.equal(lead.mode, 'preview-sample');
    assert.equal(lead.phone, null);
  }
  const prod = client(PROD);
  const p = await prod.call({ action: 'preview-sample' }, { origin: 'https://funeralfunds.com' });
  assert.equal(p.http, 404);
  assert.equal(p.setCookie, null);
});

test('texting handoff V4.0: the approved prewritten text and the iOS/Android SMS link formats', async () => {
  const { dollars, firstNameOf, isIOS, prewrittenText, smsHref } = await import('../../src/scripts/sms-link.js');
  assert.equal(dollars(15000), '$15,000');
  assert.equal(dollars('60.00'), '$60');
  assert.equal(dollars('61.69'), '$61.69');
  assert.equal(firstNameOf('  Mary Ann Smith '), 'Mary');
  assert.equal(prewrittenText({ firstName: 'Brandon', coverage: 15000, monthlyPremium: '60.00' }), 'Hi, this is Brandon. I have a few questions about my $15,000 final expense insurance quote for $60/month.');
  assert.equal(prewrittenText({ firstName: 'Mary Ann', coverage: 10000, monthlyPremium: '61.69' }), 'Hi, this is Mary. I have a few questions about my $10,000 final expense insurance quote for $61.69/month.');
  assert.equal(prewrittenText({ firstName: '', coverage: 10000, monthlyPremium: '61.69' }), 'Hi. I have a few questions about my $10,000 final expense insurance quote for $61.69/month.');
  assert.equal(prewrittenText({ firstName: 'Mary', coverage: 0, monthlyPremium: '61.69' }), '');
  const body = 'Hi, this is Mary. I have a few questions about my $10,000 final expense insurance quote for $61.69/month.';
  const enc = encodeURIComponent(body);
  assert.equal(smsHref('(555) 555-0100'.replace('555) 555', '214) 555'), body, true), `sms:+12145550100&body=${enc}`);
  assert.equal(smsHref('2145550100', body, false), `sms:+12145550100?body=${enc}`);
  assert.equal(smsHref('12145550100', body, false), `sms:+12145550100?body=${enc}`);
  assert.equal(smsHref(null, body, true), '');
  assert.equal(smsHref('123', body, true), '');
  assert.equal(decodeURIComponent(smsHref('2145550100', body, false).split('?body=')[1]), body, 'body round-trips (& and $ encoded)');
  assert.ok(isIOS({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' }));
  assert.ok(isIOS({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 }));
  assert.ok(!isIOS({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }));
  assert.ok(!isIOS({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }));
});

test('texting handoff V4.0: the session answer carries the first name of this verified visit only', async () => {
  const c = client(PREVIEW);
  assert.equal((await c.call({ action: 'session' })).body.firstName, undefined, 'no name without a verified session');
  const r = await c.call({ action: 'preview-sample' });
  assert.equal(r.http, 200);
  assert.equal((await c.call({ action: 'session' })).body.firstName, 'Preview');
});

test('two-option handoff V1.9: the QR code text for the computer option', async () => {
  const { qrPayload } = await import('../../src/scripts/sms-link.js');
  const body = 'Hi, this is Mary. I have a few questions about my $10,000 final expense insurance quote for $61.69/month.';
  assert.equal(qrPayload('8886720762', body), `SMSTO:+18886720762:${body}`);
  assert.equal(qrPayload(null, body), '');
  assert.equal(qrPayload('8886720762', ''), '');
});

test('V4.16: phones and tablets text from the result cards; computers open /facebook/', async () => {
  const { isMobileDevice } = await import('../../src/scripts/sms-link.js');
  assert.ok(isMobileDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148' }));
  assert.ok(isMobileDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile Safari/537.36' }));
  assert.ok(isMobileDevice({ userAgent: 'Mozilla/5.0 (Linux; Android 13; SM-X700) Safari/537.36' }), 'Android tablet');
  assert.ok(isMobileDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 5 }), 'iPad');
  assert.ok(!isMobileDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0' }));
  assert.ok(!isMobileDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', platform: 'MacIntel', maxTouchPoints: 0 }));
});

test('rate text by GoHighLevel: the lowest $10,000 rate is saved on the contact before the tag; the site itself sends no SMS; a failed save never blocks the lead', async () => {
  const crm = fakeCrm();
  const c = client(PROD, { fetchImpl: crm.fetchImpl });
  const start = await c.call(startBody({ quote: { age: 70, gender: 'female', tobacco: false, coverage: 10000 } }), PO);
  assert.equal(start.http, 200, JSON.stringify(start.body));
  const lowest = priceCategories(engine, { age: 70, gender: 'female', tobacco: false, coverage: 10000 }).filter((x) => x.status === 'ok').sort((a, b) => a.monthlyPremiumCents - b.monthlyPremiumCents)[0].monthlyPremium;
  const put = crm.calls.find((x) => x.url.endsWith('/contacts/c123') && !x.url.endsWith('/tags'));
  assert.deepEqual(put.body, { customFields: [{ key: RATE_FIELD_KEY, field_value: lowest }] });
  assert.equal(RATE_FIELD_KEY, 'lowest_10k_rate');
  assert.ok(crm.calls.indexOf(put) < crm.calls.findIndex((x) => x.url.endsWith('/tags')), 'the rate is saved before the tag that triggers the workflow');
  assert.equal(crm.calls.filter((x) => /conversations/.test(x.url)).length, 0, 'the site sends no SMS');
  const ev = (await c.store.events(start.body.lead)).find((e) => e.type === 'crm-delivered');
  assert.equal(ev.lowest10k, lowest);
  assert.equal(ev.rateField, 200);
  // A failed field save: logged, lead delivered, rates open.
  const bad = fakeCrm({ smsFail: true });
  const c2 = client(PROD, { fetchImpl: bad.fetchImpl });
  const s2 = await c2.call(startBody(), PO);
  assert.equal(s2.http, 200, 'a failed field save blocked the rates');
  assert.equal((await c2.store.events(s2.body.lead)).find((e) => e.type === 'crm-delivered').rateField, 422);
});

test('V4.36: coverage_amount ($10,000) and monthly_premium (lowest $10,000 rate) go on the contact upsert; a refused upsert is repeated without them, once', async () => {
  assert.equal(COVERAGE_FIELD_KEY, 'coverage_amount');
  assert.equal(PREMIUM_FIELD_KEY, 'monthly_premium');
  const quote = { age: 67, gender: 'male', tobacco: true, coverage: 10000 };
  const lowest = priceCategories(engine, quote).filter((x) => x.status === 'ok').sort((a, b) => a.monthlyPremiumCents - b.monthlyPremiumCents)[0].monthlyPremium;
  const crm = fakeCrm();
  const c = client(PROD, { fetchImpl: crm.fetchImpl });
  const start = await c.call(startBody({ quote }), PO);
  assert.equal(start.http, 200, JSON.stringify(start.body));
  const ups = crm.calls.filter((x) => x.url.endsWith('/contacts/upsert'));
  assert.equal(ups.length, 1, 'one upsert');
  assert.deepEqual(ups[0].body.customFields, [{ key: 'original_funnel_url', field_value: 'https://funeralfunds.com/free-quote/' }, { key: 'age', field_value: '67' }, { key: 'gender', field_value: 'Male' }, { key: 'coverage_amount', field_value: '10000' }, { key: 'monthly_premium', field_value: lowest }]);
  // Same quote as lowest_10k_rate.
  assert.equal(crm.calls.find((x) => x.headers && x.body.customFields && !x.url.endsWith('/upsert')).body.customFields[0].field_value, lowest);
  // The rest of the lead is unchanged: one tag call and one note.
  assert.equal(crm.calls.filter((x) => x.url.endsWith('/tags')).length, 1);
  assert.equal(crm.calls.filter((x) => x.url.endsWith('/notes')).length, 1);
  // GoHighLevel refuses the custom fields: the upsert is repeated once without them and the lead still goes through.
  const calls = [];
  let first = true;
  const picky = async (url, init) => {
    const u = String(url); const body = JSON.parse(init.body); calls.push({ u, body });
    if (u.endsWith('/contacts/upsert')) {
      if (body.customFields && first) { first = false; return Response.json({ message: 'customFields invalid' }, { status: 422 }); }
      return Response.json({ new: false, contact: { id: 'c9' } });
    }
    return Response.json({ ok: true }, { status: 201 });
  };
  const c2 = client(PROD, { fetchImpl: picky });
  const s2 = await c2.call(startBody({ quote }), PO);
  assert.equal(s2.http, 200, 'a refused field blocked the lead');
  const ups2 = calls.filter((x) => x.u.endsWith('/contacts/upsert'));
  assert.equal(ups2.length, 2);
  assert.ok(ups2[0].body.customFields && !ups2[1].body.customFields);
});

test('V4.42: /get-rates/ leads get the Facebook source and tag; /free-quote/ and unknown pages keep the website values; one tag only', async () => {
  for (const [funnel, source, tag, page] of [
    ['get-rates', 'Funeral Funds Facebook Quote', 'funeral funds - facebook quote', '/get-rates/'],
    ['free-quote', 'Funeral Funds Website Quote', 'Funeral Funds - Website Quote', '/free-quote/'],
    ['something-else', 'Funeral Funds Website Quote', 'Funeral Funds - Website Quote', '/free-quote/'],
  ]) {
    const crm = fakeCrm();
    const c = client(PROD, { fetchImpl: crm.fetchImpl });
    const start = await c.call(startBody({ funnel }), PO);
    assert.equal(start.http, 200, JSON.stringify(start.body));
    const urls = crm.calls.map((x) => x.url.replace('https://services.leadconnectorhq.com', ''));
    assert.deepEqual(urls, ['/contacts/upsert', '/contacts/c123', '/contacts/c123/tags', '/contacts/c123/notes'], 'contact and fields before the tag');
    assert.equal(crm.calls[0].body.source, source);
    assert.equal(crm.calls[0].body.customFields.length, 5, 'original funnel URL, age, gender, coverage and premium kept');
    assert.deepEqual(crm.calls[0].body.customFields[0], { key: 'original_funnel_url', field_value: `https://funeralfunds.com${page}` }, 'V2.1: the funnel URL is on the upsert, before the tag');
    assert.deepEqual(crm.calls[2].body, { tags: [tag] });
    assert.ok(crm.calls[3].body.body.includes(`Quote page: ${page}`));
    assert.equal((await c.store.getLead(start.body.lead)).funnel, funnel === 'get-rates' ? 'get-rates' : 'free-quote');
  }
});

test('V1.1: a first name alone reaches Agent CRM as name and first name, with no last name invented', async () => {
  const crm = fakeCrm();
  const c = client(PROD, { fetchImpl: crm.fetchImpl });
  const start = await c.call(startBody({ firstName: 'Randy' }), PO);
  assert.equal(start.http, 200, JSON.stringify(start.body));
  const up = crm.calls[0].body;
  assert.equal(up.name, 'Randy');
  assert.equal(up.firstName, 'Randy');
  assert.ok(!('lastName' in up), 'no last name sent');
  assert.deepEqual(crm.calls.map((x) => x.url.replace('https://services.leadconnectorhq.com', '')), ['/contacts/upsert', '/contacts/c123', '/contacts/c123/tags', '/contacts/c123/notes']);
});

// ---- Pricing reliability v1.3: session recovery without a new submission ----
test('v1.3 resume: a lost cookie is re-opened for this visit\'s own accepted lead, with no new lead, CRM call or conversion; never another visit, a forged id, after Start New Quote or after 12 hours', async () => {
  const crm = fakeCrm();
  const c = client(PROD, { fetchImpl: crm.fetchImpl });
  const start = await c.call(startBody(), { origin: PO.origin });
  assert.equal(start.http, 200);
  const lead = start.body.lead;
  const crmCalls = crm.calls.length;
  // Another tab of this browser replaced the shared cookie: this page has none for its lead.
  const lost = client(PROD, { fetchImpl: crm.fetchImpl, visit: c.visit });
  assert.equal(await prodPrice(lost), 401);
  const r = await lost.call({ action: 'resume', lead }, { origin: PO.origin });
  assert.equal(r.http, 200);
  assert.equal(r.body.status, 'verified');
  assert.equal(r.body.lead, lead);
  assert.equal(r.body.leadConversion, undefined, 'never a conversion');
  assert.ok(r.body.expiresAt <= start.body.expiresAt + 1000, 'the 12 hours are never extended');
  assert.equal(await prodPrice(lost), 200);
  assert.equal(crm.calls.length, crmCalls, 'no Agent CRM call');
  assert.deepEqual((await c.store.events(lead)).map((e) => e.type).filter((t) => t !== 'crm-delivered'), ['contact-submitted', 'lead-accepted', 'session-resumed']);
  // Another visit, a made-up id or the preview sample: refused.
  const other = client(PROD, { fetchImpl: crm.fetchImpl });
  assert.equal((await other.call({ action: 'resume', lead }, { origin: PO.origin })).http, 401);
  assert.equal((await lost.call({ action: 'resume', lead: '00000000-0000-4000-8000-000000000000' }, { origin: PO.origin })).http, 401);
  assert.equal((await lost.call({ action: 'resume', lead: 'not-a-lead' }, { origin: PO.origin })).http, 401);
  // After 12 hours: refused.
  const late = client(PROD, { fetchImpl: crm.fetchImpl, visit: c.visit, now: () => Date.now() + SESSION_MS + 60_000 });
  assert.equal((await late.call({ action: 'resume', lead }, { origin: PO.origin })).http, 401);
  // After this lead's own Start New Quote: refused.
  assert.equal((await lost.call({ action: 'end-session', lead }, { origin: PO.origin })).body.status, 'ended');
  assert.equal((await lost.call({ action: 'resume', lead }, { origin: PO.origin })).http, 401);
});

test('v1.3 resume: a lead whose Agent CRM delivery failed is never re-opened', async () => {
  const c = client(PROD, { fetchImpl: fakeCrm({ fail: true }).fetchImpl });
  const start = await c.call(startBody(), { origin: PO.origin });
  assert.equal(start.http, 502);
  assert.equal((await c.call({ action: 'resume', lead: start.body.lead }, { origin: PO.origin })).http, 401);
});

test('v1.3 Start New Quote in an older tab never ends the newer quote another tab holds in the shared cookie', async () => {
  const c = client(PREVIEW);
  const older = await c.call(startBody());
  const newer = await c.call(startBody());
  assert.notEqual(older.body.lead, newer.body.lead);
  const end = await c.call({ action: 'end-session', lead: older.body.lead });
  assert.equal(end.body.status, 'ended');
  assert.equal(end.setCookie, null, 'the shared cookie is kept');
  assert.equal((await c.price()).http, 200, 'the newer quote keeps its prices');
  // The session answer names its lead, so each tab knows which quote it shows.
  assert.equal((await c.call({ action: 'session' })).body.lead, newer.body.lead);
});

test('preview journey (?preview=journey): previews skip the per-IP and per-phone limits for repeat runs; production never does', async () => {
  const c = client(PREVIEW, { ip: '10.9.9.77' });
  const phone = '214-867-0077';
  for (let i = 0; i < SUBMIT_LIMITS.ipHour + 2; i++) assert.equal((await c.call(startBody({ phone, previewJourney: true }))).http, 200);
  const crm = fakeCrm();
  const p = client(PROD, { ip: '10.9.9.78', fetchImpl: crm.fetchImpl });
  let last;
  for (let i = 0; i <= SUBMIT_LIMITS.ipHour; i++) last = await p.call(startBody({ previewJourney: true }), { origin: PO.origin });
  assert.equal(last.http, 429, 'production keeps its limits');
});

// CRM coverage synchronization V1.0 (Randy, November 2026).
const lowestAt = (q) => priceCategories(engine, q).filter((x) => x.status === 'ok').sort((a, b) => a.monthlyPremiumCents - b.monthlyPremiumCents)[0].monthlyPremium;
const fieldsOf = (body) => Object.fromEntries((body.customFields ?? []).map((f) => [f.key, f.field_value]));

test('CRM coverage sync V1.0: the $5,000 start reaches the contact as $5,000 with its own lowest premium (lowest_10k_rate keeps the $10,000 rate)', async () => {
  const quote = { age: 70, gender: 'female', tobacco: false, coverage: 5000 };
  const crm = fakeCrm();
  const c = client(PROD, { fetchImpl: crm.fetchImpl });
  const start = await c.call(startBody({ quote }), PO);
  assert.equal(start.http, 200, JSON.stringify(start.body));
  const up = fieldsOf(crm.calls.find((x) => x.url.endsWith('/contacts/upsert')).body);
  assert.equal(up.coverage_amount, '5000');
  assert.equal(up.monthly_premium, lowestAt(quote));
  assert.notEqual(up.monthly_premium, lowestAt({ ...quote, coverage: 10000 }));
  const rateField = crm.calls.find((x) => x.url.endsWith('/contacts/c123') && fieldsOf(x.body)[RATE_FIELD_KEY]);
  assert.equal(fieldsOf(rateField.body)[RATE_FIELD_KEY], lowestAt({ ...quote, coverage: 10000 }), 'the $10,000 field keeps its meaning');
});

test('CRM coverage sync V1.0: later changes update only coverage_amount and monthly_premium on the same contact; unchanged, older and test-mode requests send nothing', async () => {
  const q5 = { age: 70, gender: 'female', tobacco: false, coverage: 5000 };
  const crm = fakeCrm();
  const c = client(PROD, { fetchImpl: crm.fetchImpl });
  const start = await c.call(startBody({ quote: q5 }), PO);
  assert.equal(start.http, 200);
  const before = crm.calls.length;
  const sync = (quote, seq) => c.call({ action: 'coverage-sync', quote, seq }, PO);
  // The first render repeats the submitted quote: no Agent CRM call.
  assert.equal((await sync(q5, 1)).body.skipped, 'unchanged');
  assert.equal(crm.calls.length, before);
  const puts = () => crm.calls.slice(before);
  for (const [cov, seq] of [[15000, 2], [20000, 3], [10000, 4]]) {
    const r = await sync({ ...q5, coverage: cov }, seq);
    assert.equal(r.body.synced, true, JSON.stringify(r.body));
    const last = puts().at(-1);
    assert.equal(last.url, 'https://services.leadconnectorhq.com/contacts/c123', 'the existing contact');
    assert.deepEqual(fieldsOf(last.body), { coverage_amount: String(cov), monthly_premium: lowestAt({ ...q5, coverage: cov }) });
    assert.deepEqual(Object.keys(last.body), ['customFields'], 'no name, phone, tags or other fields');
  }
  // An older request arriving late never overwrites the newer selection.
  assert.equal((await sync({ ...q5, coverage: 25000 }, 3)).body.skipped, 'stale');
  assert.equal(puts().length, 3);
  const rec = await c.store.getLead(start.body.lead);
  assert.equal(rec.coverageSync.coverage, 10000);
  // Desired Premium: the most coverage that premium buys, with that card's premium.
  const pr = await sync({ age: 70, gender: 'female', tobacco: false, premium: '50.00' }, 5);
  assert.equal(pr.body.synced, true);
  const cats = priceCategories(engine, { age: 70, gender: 'female', tobacco: false, premium: '50.00' }).filter((x) => x.status === 'ok');
  const best = cats.sort((a, b) => b.coverage - a.coverage)[0];
  assert.deepEqual(fieldsOf(puts().at(-1).body), { coverage_amount: String(best.coverage), monthly_premium: best.monthlyPremium });
  // Never an upsert, tag, note or second lead.
  assert.ok(puts().every((x) => !/upsert|tags|notes/.test(x.url)));
  assert.equal(puts().length, 4);
  // Test mode (previews, /test/): nothing is sent; the would-be fields are returned.
  const tcrm = fakeCrm();
  const t = client(PREVIEW, { fetchImpl: tcrm.fetchImpl });
  assert.equal((await t.call(startBody({ quote: q5 }))).http, 200);
  const tr = await t.call({ action: 'coverage-sync', quote: { ...q5, coverage: 15000 }, seq: 2 });
  assert.equal(tr.body.testMode, true);
  assert.equal(tr.body.fields.coverage_amount, '15000');
  assert.equal(tcrm.calls.length, 0, 'no Agent CRM request in test mode');
  // No session: refused.
  assert.equal((await c.call({ action: 'coverage-sync', quote: q5, seq: 9 }, { ...PO, withCookie: false })).http, 401);
});

test('Form order V1.0: the email address is required (new form), validated and sent to the native Agent CRM email field', async () => {
  const crm = fakeCrm();
  const c = client(PROD, { fetchImpl: crm.fetchImpl });
  for (const bad of ['', 'nope', 'a@b', 'x y@z.com']) {
    const r = await c.call({ ...startBody(), givenName: 'Mary', lastName: 'Smith', email: bad }, PO);
    assert.equal(r.http, 400, bad);
    assert.equal(r.body.field, 'email');
  }
  const ok = await c.call({ ...startBody(), email: ' Pat.Smith@Example.COM ' }, PO);
  assert.equal(ok.http, 200, JSON.stringify(ok.body));
  assert.equal(crm.calls.find((x) => x.url.endsWith('/contacts/upsert')).body.email, 'pat.smith@example.com');
  assert.equal((await c.store.getLead(ok.body.lead)).email, 'pat.smith@example.com');
});

test('Contact form V1.1: separate first and last names reach the native Agent CRM first/last name fields; the full name is kept', async () => {
  const crm = fakeCrm();
  const c = client(PROD, { fetchImpl: crm.fetchImpl });
  assert.equal((await c.call({ ...startBody(), firstName: 'Mary', givenName: 'Mary', lastName: '' }, PO)).body.field, 'name');
  const ok = await c.call({ ...startBody(), firstName: 'Mary Ann Van Dyke', givenName: 'Mary Ann', lastName: 'Van Dyke', email: 'mary@example.com' }, PO);
  assert.equal(ok.http, 200, JSON.stringify(ok.body));
  const up = crm.calls.find((x) => x.url.endsWith('/contacts/upsert')).body;
  assert.deepEqual([up.name, up.firstName, up.lastName, up.email, up.phone.startsWith('+1')], ['Mary Ann Van Dyke', 'Mary Ann', 'Van Dyke', 'mary@example.com', true]);
  const rec = await c.store.getLead(ok.body.lead);
  assert.deepEqual([rec.firstName, rec.givenName, rec.lastName], ['Mary Ann Van Dyke', 'Mary Ann', 'Van Dyke']);
});

// CRM contact integration V1.0 (Randy, November 2026): separate first name, last name and email
// go to Agent CRM's native firstName, lastName and email on the contact upsert (before the tag).
test('CRM contact integration V1.0: firstName, lastName and email reach the native contact fields on the upsert, before the tag', async () => {
  for (const funnel of ['get-rates', 'free-quote']) {
    const crm = fakeCrm();
    const c = client(PROD, { fetchImpl: crm.fetchImpl });
    const ok = await c.call({ ...startBody(), funnel, firstName: 'Mary Ann Van Dyke', givenName: 'Mary Ann', lastName: 'Van Dyke', email: ' Mary@Example.COM ' }, PO);
    assert.equal(ok.http, 200, JSON.stringify(ok.body));
    const upAt = crm.calls.findIndex((x) => x.url.endsWith('/contacts/upsert'));
    const tagAt = crm.calls.findIndex((x) => x.url.endsWith('/tags'));
    const up = crm.calls[upAt].body;
    assert.ok(upAt >= 0 && tagAt > upAt, 'the fields are on the contact before the tag');
    assert.equal(crm.calls.filter((x) => x.url.endsWith('/contacts/upsert')).length, 1, 'one contact');
    assert.deepEqual([up.name, up.firstName, up.lastName, up.email, up.phone.startsWith('+1'), up.state], ['Mary Ann Van Dyke', 'Mary Ann', 'Van Dyke', 'mary@example.com', true, 'OH']);
    assert.ok(up.customFields.some((f) => f.key === 'original_funnel_url' && f.field_value.endsWith(`/${funnel}/`)), 'existing custom fields kept');
    assert.ok(['coverage_amount', 'monthly_premium', 'age', 'gender'].every((k) => up.customFields.some((f) => f.key === k)));
  }
  // The new form must send a valid email and both names.
  const c = client(PROD, { fetchImpl: fakeCrm().fetchImpl });
  assert.equal((await c.call({ ...startBody(), givenName: 'Mary', lastName: 'Smith', email: 'nope' }, PO)).body.field, 'email');
  assert.equal((await c.call({ ...startBody(), givenName: 'Mary', lastName: '', email: 'm@example.com' }, PO)).body.field, 'name');
  // The current single-name form (no email) keeps working; no empty email is sent.
  const crm = fakeCrm();
  const old = client(PROD, { fetchImpl: crm.fetchImpl });
  const r = await old.call({ ...startBody(), firstName: 'Mary Ann Smith', email: undefined }, PO);
  assert.equal(r.http, 200);
  const up = crm.calls.find((x) => x.url.endsWith('/contacts/upsert')).body;
  assert.deepEqual([up.firstName, up.lastName, 'email' in up], ['Mary', 'Ann Smith', false]);
});

// DBGA CRM integration (Randy, November 2026): delivered once at SEE MY RATES on production,
// alongside GoHighLevel; never in test mode; GHL_LEAD_DELIVERY=off removes GoHighLevel only.
function fakeBoth({ ghlFail = false, dbga = () => Response.json({ success: 'X1 Lead UID dbgauid1' }) } = {}) {
  const ghl = fakeCrm({ fail: ghlFail });
  const dbgaCalls = [];
  const fetchImpl = async (url, init) => {
    if (String(url).startsWith('https://api.crm.digitalseniorbenefits.com/')) { dbgaCalls.push(new URLSearchParams(String(init.body))); return dbga(); }
    return ghl.fetchImpl(url, init);
  };
  return { ghl, dbgaCalls, fetchImpl };
}
const DB = { ...PROD, DBGA_API_USER: 'u', DBGA_API_KEY: 'k' };

test('DBGA: each production lead is sent once (also when GoHighLevel fails and the visitor retries), UID recorded', async () => {
  const f = fakeBoth({ ghlFail: true });
  const c = client(DB, { fetchImpl: f.fetchImpl });
  const first = await c.call({ ...startBody(), givenName: 'Mary', lastName: 'Smith', firstName: 'Mary Smith' }, PO);
  assert.equal(first.http, 502);
  assert.equal(f.dbgaCalls.length, 1);
  assert.deepEqual([f.dbgaCalls[0].get('first_name'), f.dbgaCalls[0].get('state'), f.dbgaCalls[0].get('policy_type'), f.dbgaCalls[0].has('tobacco')], ['Mary', '36', '570', false]);
  const again = await c.call({ ...startBody(), givenName: 'Mary', lastName: 'Smith', firstName: 'Mary Smith', retry: first.body.lead }, PO);
  assert.equal(again.body.lead, first.body.lead);
  assert.equal(f.dbgaCalls.length, 1, 'no second DBGA delivery for the same lead');
  const rec = await c.store.getLead(first.body.lead);
  assert.deepEqual([rec.dbga.status, rec.dbga.uid], ['delivered', 'dbgauid1']);
});

test('DBGA: ambiguous failures are kept and not retried; the lead is still accepted through GoHighLevel', async () => {
  const f = fakeBoth({ dbga: () => { throw new Error('timeout'); } });
  const c = client(DB, { fetchImpl: f.fetchImpl });
  const r = await c.call(startBody(), PO);
  assert.equal(r.http, 200);
  assert.equal((await c.store.getLead(r.body.lead)).dbga.status, 'ambiguous');
  assert.equal(f.dbgaCalls.length, 1);
});

test('DBGA: GHL_LEAD_DELIVERY=off sends nothing to GoHighLevel, accepts the lead and still delivers to DBGA; test mode sends nothing', async () => {
  const f = fakeBoth();
  const c = client({ ...DB, GHL_LEAD_DELIVERY: 'off' }, { fetchImpl: f.fetchImpl });
  const r = await c.call(startBody(), PO);
  assert.equal(r.http, 200, JSON.stringify(r.body));
  assert.equal(r.body.leadConversion, true);
  assert.equal(f.ghl.calls.length, 0);
  assert.equal(f.dbgaCalls.length, 1);
  const t = fakeBoth();
  const tc = client({ ...DB, VERCEL_ENV: 'preview' }, { fetchImpl: t.fetchImpl });
  assert.equal((await tc.call(startBody())).http, 200);
  assert.equal(t.dbgaCalls.length + t.ghl.calls.length, 0);
});

// Funeral Funds Dialer (Website-to-Dialer Integration V1.0): mocked receiving endpoint only.
let nsN = 0;
const FFD = { FFD_LEAD_INTAKE_URL: 'https://dialer.test/api/leads/intake', FFD_LEAD_INTAKE_SIGNING_SECRET: 's'.repeat(40), FFD_VERCEL_BYPASS_SECRET: 'b'.repeat(32) };
function fakeAll({ ghlFail = false, dialer = () => Response.json({ ok: true, id: 'li_x', status: 'queued' }, { status: 202 }) } = {}) {
  const both = fakeBoth({ ghlFail });
  const dialerCalls = [];
  const fetchImpl = async (url, init) => {
    if (String(url) === FFD.FFD_LEAD_INTAKE_URL) { dialerCalls.push({ headers: init.headers, body: init.body }); return dialer(dialerCalls.length); }
    return both.fetchImpl(url, init);
  };
  return { ...both, dialerCalls, fetchImpl };
}
const { createHmac: hmacOf } = await import('node:crypto');
const { runDialerRecovery, handleDialerRecovery, MAX_ATTEMPTS } = await import('../../server/quote/dialer.js');
const { HEALTH_QUESTIONS: HQ } = await import('../../server/quote/application.js');

test('Dialer: both funnels delivered once with source, mapping, exact-body signature, bypass and idempotency; GHL/DBGA unchanged', async () => {
  for (const [funnel, page, source] of [['free-quote', '/free-quote/', 'Website'], ['get-rates', '/get-rates/', 'Facebook']]) {
    const base = fakeBoth();
    const r0 = await client(DB, { ns: `dlr${++nsN}`, fetchImpl: base.fetchImpl }).call(startBody({ funnel, page }), PO);
    const f = fakeAll();
    const c = client({ ...DB, ...FFD }, { ns: `dlr${++nsN}`, fetchImpl: f.fetchImpl });
    const r = await c.call({ ...startBody({ funnel, page, source: { page, utmSource: 'facebook', utmMedium: 'paid', utmCampaign: 'fe-dec', referrer: 'm.facebook.com' } }), givenName: 'Mary', lastName: 'Smith', firstName: 'Mary Smith' }, PO);
    assert.equal(r.http, 200); assert.equal(r0.http, 200);
    assert.deepEqual([f.ghl.calls.length, f.dbgaCalls.length], [base.ghl.calls.length, base.dbgaCalls.length], 'existing deliveries unchanged');
    assert.equal(f.dialerCalls.length, 1);
    const { headers, body } = f.dialerCalls[0];
    assert.equal(headers['x-ffd-signature'], hmacOf('sha256', FFD.FFD_LEAD_INTAKE_SIGNING_SECRET).update(body).digest('hex'));
    assert.equal(headers['x-vercel-protection-bypass'], FFD.FFD_VERCEL_BYPASS_SECRET);
    assert.equal(headers['Content-Type'], 'application/json');
    assert.equal(headers['Idempotency-Key'], r.body.lead);
    const p = JSON.parse(body);
    assert.deepEqual([p.firstName, p.lastName, p.phone, p.email, p.state, p.source, p.pageUrl], ['Mary', 'Smith', p.phone, 'pat@example.com', 'OH', source, `https://funeralfunds.com${page}`]);
    assert.match(p.phone, /^\d{10}$/);
    assert.deepEqual([p.utm_source, p.utm_medium, p.utm_campaign, p.campaign, p.referrer], ['facebook', 'paid', 'fe-dec', 'fe-dec', 'm.facebook.com']);
    assert.deepEqual([p.consentSms, p.consentCalls, p.consentText.startsWith(page === "/get-rates/" ? CONSENT_TEXT_GET_RATES : CONSENT_TEXT), p.consentTimestamp], [false, true, true, p.submittedAt]); // V13.4: SMS only via the checkbox
    assert.equal(p.coverageAmount, 10000); assert.equal(typeof p.monthlyPremium, 'number');
    assert.deepEqual([p.ipAddress, p.userAgent, p.websiteLeadId, p.age, p.gender, p.tobacco12Months], [p.ipAddress, 'TestAgent/1.0', r.body.lead, 70, 'female', false]);
    assert.match(p.ipAddress, /^10\.0\.0\./);
    for (const k of ['dob', 'zip', 'carrier', 'coverageType', 'preference', 'health', 'leadId', 'trustedFormCertUrl', 'adSet', 'adId', 'test']) assert.ok(!(k in p), k);
    for (const secret of [FFD.FFD_LEAD_INTAKE_SIGNING_SECRET]) assert.ok(!body.includes(secret));
    assert.equal((await c.store.getLead(r.body.lead)).dialer.status, 'delivered');
  }
});

test('Dialer: failures never block the visitor; re-sends reuse the same Idempotency-Key; delivered/duplicate leads are not re-sent', async () => {
  // Dialer down: the visitor still sees rates; the failure is kept on the lead.
  const down = fakeAll({ dialer: () => { throw new Error('reset'); } });
  const c1 = client({ ...DB, ...FFD }, { ns: `dlr${++nsN}`, fetchImpl: down.fetchImpl });
  const r1 = await c1.call(startBody(), PO);
  assert.equal(r1.http, 200);
  assert.equal((await c1.store.getLead(r1.body.lead)).dialer.status, 'failed');
  // GoHighLevel fails (502) and the dialer answers 503: the lead is queued; the visitor's retry does not re-send
  // (no waiting); the automatic recovery run re-sends it with the same Idempotency-Key and records the duplicate.
  const f = fakeAll({ ghlFail: true, dialer: (n) => (n === 1 ? Response.json({ error: 'Could not store the lead' }, { status: 503 }) : Response.json({ ok: true, duplicate: true, id: 'li_x' })) });
  const c = client({ ...DB, ...FFD }, { ns: `dlr${++nsN}`, fetchImpl: f.fetchImpl });
  const a = await c.call(startBody(), PO);
  assert.equal(a.http, 200, 'GoHighLevel is not required: a lead held in the dialer outbox is accepted');
  assert.equal(f.dialerCalls.length, 1, 'queued: the visitor does not wait on the dialer');
  const early = await runDialerRecovery({ ...DB, ...FFD }, c.store, Date.now(), f.fetchImpl);
  assert.equal(f.dialerCalls.length, 1, 'backoff: not due yet');
  assert.equal(early.pending, 1);
  const rr = await runDialerRecovery({ ...DB, ...FFD }, c.store, Date.now() + 61_000, f.fetchImpl);
  assert.equal(rr.delivered, 1);
  assert.equal(f.dialerCalls.length, 2);
  assert.equal(f.dialerCalls[0].headers['Idempotency-Key'], f.dialerCalls[1].headers['Idempotency-Key']);
  assert.equal(f.dialerCalls[0].body, f.dialerCalls[1].body, 'same payload snapshot');
  assert.equal((await c.store.outboxGet(a.body.lead)).status, 'duplicate');
  await runDialerRecovery({ ...DB, ...FFD }, c.store, Date.now() + 999_000, f.fetchImpl);
  assert.equal(f.dialerCalls.length, 2, 'not re-sent once accepted');
  // 422 is recorded as rejected (no automatic re-send).
  const rj = fakeAll({ dialer: () => Response.json({ error: 'valid 10-digit US phone required (phone)' }, { status: 422 }) });
  const c3 = client({ ...DB, ...FFD }, { ns: `dlr${++nsN}`, fetchImpl: rj.fetchImpl });
  const r3 = await c3.call(startBody(), PO);
  assert.equal(r3.http, 200);
  assert.equal((await c3.store.getLead(r3.body.lead)).dialer.status, 'rejected');
  assert.ok((await c3.store.outboxAttentionIds()).includes(r3.body.lead), 'rejected lead kept for manual recovery');
  await runDialerRecovery({ ...DB, ...FFD }, c3.store, Date.now() + 999_000, rj.fetchImpl);
  assert.equal(rj.dialerCalls.length, 1, 'rejected deliveries are not retried automatically');
});

test('Dialer: previews send only synthetic TEST leads (marked test); not configured sends nothing', async () => {
  const f = fakeAll();
  const c = client({ ...PREVIEW, ...FFD }, { ns: `dlr${++nsN}`, fetchImpl: f.fetchImpl });
  assert.equal((await c.call(startBody())).http, 200);
  assert.equal(f.dialerCalls.length, 0, 'real-looking preview lead not sent');
  const t = await c.call(startBody({ firstName: 'TEST Synthetic', funnel: 'get-rates', page: '/get-rates/' }));
  assert.equal(t.http, 200);
  assert.equal(f.dialerCalls.length, 1);
  const p = JSON.parse(f.dialerCalls[0].body);
  assert.deepEqual([p.firstName, p.lastName, p.source, p.test], ['TEST', 'Synthetic', 'Facebook', true]);
  assert.equal(f.ghl.calls.length + f.dbgaCalls.length, 0, 'previews still send nothing to GoHighLevel/DBGA');
  const n = fakeAll();
  const nc = client(DB, { ns: `dlr${++nsN}`, fetchImpl: n.fetchImpl });
  assert.equal((await nc.call(startBody(), PO)).http, 200);
  assert.equal(n.dialerCalls.length, 0);
});

test('Dialer V11: coverage changes and 10 Easy Questions answers are queued once per event and delivered to /api/leads/update; GoHighLevel unchanged', async () => {
  const q5 = { age: 70, gender: 'female', tobacco: true, coverage: 5000 };
  const f = fakeAll({ dialer: () => Response.json({ ok: true, id: 'x', status: 'queued' }, { status: 202 }) });
  const updates = [];
  const fetchImpl = async (url, init) => (String(url) === 'https://dialer.test/api/leads/update' ? (updates.push({ headers: init.headers, body: init.body }), Response.json({ ok: true, id: 'lu', status: 'queued' }, { status: 202 })) : f.fetchImpl(url, init));
  const env = { ...DB, ...FFD };
  const c = client(env, { fetchImpl, ns: `dlr${++nsN}` });
  const start = await c.call(startBody({ quote: q5, funnel: 'get-rates', page: '/get-rates/' }), PO);
  assert.equal(start.http, 200);
  const lead = start.body.lead;
  const p0 = JSON.parse(f.dialerCalls[0].body);
  assert.deepEqual([p0.source, p0.age, p0.gender, p0.tobacco12Months], ['Facebook', 70, 'female', true]);
  const ghlBefore = f.ghl.calls.length;
  for (const [cov, seq] of [[15000, 2], [20000, 3]]) assert.equal((await c.call({ action: 'coverage-sync', quote: { ...q5, coverage: cov }, seq }, PO)).body.synced, true);
  assert.equal((await c.call({ action: 'coverage-sync', quote: { ...q5, coverage: 25000 }, seq: 3 }, PO)).body.skipped, 'stale');
  const none = Object.fromEntries(HQ.map((q) => [q.id, ['none']]));
  const answers = { heightFeet: 5, heightInches: 6, weight: 165, health: { ...none, [HQ[0].id]: [HQ[0].options[0].id] } };
  const app = await c.call({ action: 'application', answers, quote: { ...q5, coverage: 20000 } }, PO);
  // The test's fake GoHighLevel API does not accept the application update (502 "saved your answers"); the dialer
  // update is queued when the answers are saved, before (and independently of) the GoHighLevel call.
  assert.ok([200, 502].includes(app.http), JSON.stringify(app.body));
  await c.call({ action: 'application', answers, quote: { ...q5, coverage: 20000 } }, PO); // repeated submit
  assert.equal(updates.length, 0, 'nothing sent synchronously from the quote handler');
  assert.ok(f.ghl.calls.length > ghlBefore, 'GoHighLevel coverage/application updates still sent');
  const r = await runDialerRecovery(env, c.store, Date.now(), fetchImpl);
  assert.equal(r.delivered, 3);
  assert.deepEqual(updates.map((u) => u.headers['Idempotency-Key']), [`${lead}:coverage:2`, `${lead}:coverage:3`, `${lead}:application:${JSON.parse(updates[2].body).at}`]);
  for (const u of updates) assert.equal(u.headers['x-ffd-signature'], hmacOf('sha256', FFD.FFD_LEAD_INTAKE_SIGNING_SECRET).update(u.body).digest('hex'));
  assert.equal(updates[0].headers['x-vercel-protection-bypass'], FFD.FFD_VERCEL_BYPASS_SECRET);
  const [u1, , ua] = updates.map((u) => JSON.parse(u.body));
  assert.deepEqual([u1.websiteLeadId, u1.type, u1.coverageAmount, typeof u1.monthlyPremium, 'health' in u1], [lead, 'coverage', 15000, 'number', false]);
  assert.equal(ua.type, 'application');
  assert.equal(ua.health.length, HQ.length + 1);
  assert.deepEqual(ua.health[0], { question: 'What is your height and weight?', answer: '5 ft 6 in, 165 lb' });
  assert.deepEqual(ua.health[1], { question: HQ[0].prompt, answer: HQ[0].options[0].label });
  assert.equal(ua.coverageAmount, 20000);
  assert.ok(!('carrier' in ua));
  assert.equal((await runDialerRecovery(env, c.store, Date.now() + 999_000, fetchImpl)).delivered, 0, 'each update delivered once');
});

test('Dialer V11 recovery: temporary failures back off and retry, exhausted items wait for attention, overlapping runs are refused, endpoint is authenticated', async () => {
  let fail = true;
  const updates = [];
  const f = fakeAll();
  const fetchImpl = async (url, init) => (String(url).endsWith('/update') ? (updates.push(init.headers['Idempotency-Key']), fail ? Response.json({ error: 'busy' }, { status: 429 }) : Response.json({ ok: true, id: 'lu' }, { status: 202 })) : f.fetchImpl(url, init));
  const env = { ...DB, ...FFD };
  const c = client(env, { fetchImpl, ns: `dlr${++nsN}` });
  const s = await c.call(startBody({ quote: { age: 70, gender: 'female', tobacco: false, coverage: 5000 } }), PO);
  await c.call({ action: 'coverage-sync', quote: { age: 70, gender: 'female', tobacco: false, coverage: 15000 }, seq: 2 }, PO);
  const t0 = Date.now();
  let r = await runDialerRecovery(env, c.store, t0, fetchImpl);
  assert.deepEqual([r.retrying, r.pending], [1, 1], '429 retried later');
  r = await runDialerRecovery(env, c.store, t0 + 30_000, fetchImpl);
  assert.equal(updates.length, 1, 'backoff respected');
  fail = false;
  r = await runDialerRecovery(env, c.store, t0 + 61_000, fetchImpl);
  assert.deepEqual([r.delivered, updates.length, updates[0], updates[1]], [1, 2, `${s.body.lead}:coverage:2`, `${s.body.lead}:coverage:2`]);
  // Exhaustion: always failing → attention list after MAX_ATTEMPTS, then no more automatic sends.
  fail = true;
  await c.call({ action: 'coverage-sync', quote: { age: 70, gender: 'female', tobacco: false, coverage: 20000 }, seq: 3 }, PO);
  let t = t0 + 100_000;
  for (let i = 0; i < MAX_ATTEMPTS + 3; i++) { await runDialerRecovery(env, c.store, t, fetchImpl); t += 61 * 60_000; }
  const id = `${s.body.lead}:coverage:3`;
  assert.equal(updates.filter((k) => k === id).length, MAX_ATTEMPTS);
  assert.equal((await c.store.outboxGet(id)).status, 'exhausted');
  assert.ok((await c.store.outboxAttentionIds()).includes(id));
  // Overlap protection.
  assert.equal(await c.store.lockOutbox('other', 60_000), true);
  assert.equal((await runDialerRecovery(env, c.store, t, fetchImpl)).skipped, 'another run is in progress');
  await c.store.unlockOutbox('other');
  // Endpoint authentication.
  const body = JSON.stringify({ purpose: 'ffd-delivery-recovery', ts: new Date().toISOString() });
  const sig = hmacOf('sha256', FFD.FFD_LEAD_INTAKE_SIGNING_SECRET).update(body).digest('hex');
  const call = (b, sg) => handleDialerRecovery(new Request('https://x.test/api/dialer-recovery/', { method: 'POST', body: b, headers: { 'x-ffd-signature': sg } }), env, { stores: [c.store], fetchImpl });
  assert.equal((await call(body, sig)).status, 200);
  assert.equal((await call(body, '00')).status, 401);
  const old = JSON.stringify({ purpose: 'ffd-delivery-recovery', ts: new Date(Date.now() - 10 * 60_000).toISOString() });
  assert.equal((await call(old, hmacOf('sha256', FFD.FFD_LEAD_INTAKE_SIGNING_SECRET).update(old).digest('hex'))).status, 401, 'stale timestamp refused');
  const res = await (await call(body, sig)).json();
  assert.equal(res.needsAttention >= 1, true);
  assert.ok(!JSON.stringify(res).includes(s.body.lead), 'counts only, no lead data');
});

test('Dialer V11: preview updates only for synthetic TEST leads', async () => {
  const f = fakeAll();
  const env = { ...PREVIEW, ...FFD };
  const c = client(env, { ns: `dlr${++nsN}`, fetchImpl: f.fetchImpl });
  await c.call(startBody({ quote: { age: 70, gender: 'female', tobacco: false, coverage: 5000 } }));
  await c.call({ action: 'coverage-sync', quote: { age: 70, gender: 'female', tobacco: false, coverage: 15000 }, seq: 2 });
  assert.equal((await c.store.outboxPendingIds()).length, 0, 'real-looking preview lead: nothing queued');
  const t = client(env, { ns: `dlr${++nsN}`, fetchImpl: f.fetchImpl });
  await t.call(startBody({ firstName: 'TEST Synthetic', quote: { age: 70, gender: 'female', tobacco: false, coverage: 5000 } }));
  await t.call({ action: 'coverage-sync', quote: { age: 70, gender: 'female', tobacco: false, coverage: 15000 }, seq: 2 });
  assert.equal((await t.store.outboxPendingIds()).length, 1);
  assert.equal(JSON.parse(f.dialerCalls[0].body).test, true);
});

test('Dialer V12.1: each deliberate coverage selection is queued once with its own id, order and server-priced premium', async () => {
  const q5 = { age: 70, gender: 'female', tobacco: false, coverage: 5000 };
  const f = fakeAll({ dialer: () => Response.json({ ok: true, id: 'x', status: 'queued' }, { status: 202 }) });
  const updates = [];
  const fetchImpl = async (url, init) => (String(url) === 'https://dialer.test/api/leads/update' ? (updates.push({ headers: init.headers, body: init.body }), Response.json({ ok: true, id: 'lu', status: 'queued' }, { status: 202 })) : f.fetchImpl(url, init));
  const env = { ...DB, ...FFD };
  const c = client(env, { fetchImpl, ns: `dlr${++nsN}` });
  const start = await c.call(startBody({ quote: q5, funnel: 'free-quote', page: '/free-quote/' }), PO);
  assert.equal(start.http, 200);
  const initial = JSON.parse(f.dialerCalls[0].body);
  const base = Date.now() - 60_000;
  const picks = [10000, 15000, 25000, 10000].map((cov, i) => ({ action: 'coverage-select', quote: { ...q5, coverage: cov }, selectionId: crypto.randomUUID(), n: i + 1, at: new Date(base + i * 1000).toISOString() }));
  for (const p of picks) assert.equal((await c.call(p, PO)).body.queued, true);
  assert.equal((await c.call(picks[1], PO)).body.queued, false, 'retried request adds nothing');
  assert.equal((await c.call({ ...picks[0], selectionId: 'nope' }, PO)).http, 400);
  const r = await runDialerRecovery(env, c.store, Date.now(), fetchImpl);
  assert.equal(r.delivered, 4);
  const bodies = updates.map((u) => JSON.parse(u.body));
  assert.deepEqual(bodies.map((b) => [b.coverageAmount, b.selection.sequence, b.selection.funnel]), [[10000, 1, 'free-quote'], [15000, 2, 'free-quote'], [25000, 3, 'free-quote'], [10000, 4, 'free-quote']]);
  assert.ok(bodies.every((b) => b.monthlyPremium > 0 && b.type === 'coverage'));
  assert.equal(bodies[0].monthlyPremium, bodies[3].monthlyPremium, 'same coverage, same premium');
  assert.ok(bodies[2].monthlyPremium > bodies[1].monthlyPremium && bodies[1].monthlyPremium > bodies[0].monthlyPremium);
  if (process.env.V121_OUT) (await import('node:fs')).writeFileSync(process.env.V121_OUT, JSON.stringify({ initial, updates: [...bodies, bodies[1]], keys: updates.map((u) => u.headers['Idempotency-Key']) }));
});

test('V13.4: SMS consent comes only from the optional checkbox; unchecked leads still get rates and reach the dialer without SMS consent', async () => {
  const f = fakeAll({ dialer: () => Response.json({ ok: true, id: 'x', status: 'queued' }, { status: 202 }) });
  const env = { ...DB, ...FFD };
  const off = client(env, { fetchImpl: f.fetchImpl, ns: `dlr${++nsN}` });
  const r0 = await off.call(startBody({ funnel: 'free-quote', page: '/free-quote/' }), PO);
  assert.equal(r0.http, 200, 'rates without SMS consent');
  const on = client(env, { fetchImpl: f.fetchImpl, ns: `dlr${++nsN}` });
  const r1 = await on.call({ ...startBody({ funnel: 'get-rates', page: '/get-rates/' }), smsConsent: true, smsConsentVersion: SMS_CONSENT_VERSION }, PO);
  assert.equal(r1.http, 200);
  const stale = client(env, { fetchImpl: f.fetchImpl, ns: `dlr${++nsN}` });
  assert.equal((await stale.call({ ...startBody({}), smsConsent: true, smsConsentVersion: 'old' }, PO)).http, 400, 'checked box with unknown wording refused');
  const [p0, p1] = f.dialerCalls.map((c) => JSON.parse(c.body));
  assert.deepEqual([p0.consentSms, p0.consentCalls, p0.smsConsentTimestamp], [false, true, undefined]);
  assert.match(p0.consentText, /SMS checkbox NOT checked/);
  assert.deepEqual([p1.consentSms, p1.consentCalls, p1.smsConsentText, typeof p1.smsConsentTimestamp, p1.smsConsentVersion], [true, true, SMS_CONSENT_TEXT, 'string', SMS_CONSENT_VERSION]);
  assert.ok(!/SMS text messages/.test(CONSENT_TEXT), 'button disclosure no longer covers texts');
});

test('V13.5: SMS consent comes only from the optional checkbox; checked selection, wording, version and time reach GoHighLevel and the record', async () => {
  const f = fakeBoth();
  const c = client(DB, { fetchImpl: f.fetchImpl });
  const r = await c.call({ ...startBody({ funnel: 'get-rates', page: '/get-rates/' }), smsConsent: true, smsConsentVersion: SMS_CONSENT_VERSION }, PO);
  assert.equal(r.http, 200);
  const rec = await c.store.getLead(r.body.lead);
  assert.deepEqual([rec.consent.given, rec.consent.sms.given, rec.consent.sms.text, rec.consent.sms.version, typeof rec.consent.sms.at, rec.consent.sms.presentation], [true, true, SMS_CONSENT_TEXT, SMS_CONSENT_VERSION, 'string', 'sms-split-button-v5']);
  const note = f.ghl.calls.find((x) => x.url.endsWith('/notes')).body.body;
  assert.ok(note.includes(`SMS consent checkbox: CHECKED (${rec.consent.sms.at})`), note);
  assert.equal(f.dbgaCalls.length, 1, 'DBGA unchanged');
  const stale = client(DB, { fetchImpl: fakeBoth().fetchImpl });
  assert.equal((await stale.call({ ...startBody({}), smsConsent: true, smsConsentVersion: 'old' }, PO)).http, 400, 'checked box with unknown wording refused');
  assert.ok(!/SMS text messages/.test(CONSENT_TEXT), 'button disclosure no longer covers texts');
});

test('V1.2 proposal: info, consent, phone correction with history, one queued dialer update, no duplicate', async () => {
  const { PROPOSAL_CONSENT_VERSION, PROPOSAL_CONSENT_TEXT } = await import('../../server/quote/consent.js');
  const renders = [];
  const fetchImpl = async (url, init) => {
    if (String(url) === 'https://dialer.test/api/proposal/render') {
      renders.push(JSON.parse(init.body));
      assert.ok(init.headers['x-ffd-signature'] && init.headers['x-vercel-protection-bypass']);
      return Response.json({ offered: true });
    }
    return Response.json({ ok: true, id: 'x', status: 'queued' }, { status: 202 });
  };
  const env = { ...PREVIEW, ...FFD };
  const c = client(env, { fetchImpl, ns: `prop${++nsN}`, proposalTexting: true });
  const start = await c.call(startBody({ firstName: 'TEST Proposal', phone: '(214) 867-5309', state: 'Texas', quote: { age: 50, gender: 'male', tobacco: false, coverage: 10000 } }));
  assert.equal(start.http, 200);
  const info = await c.call({ action: 'proposal-info' });
  assert.equal(info.body.offered, true);
  assert.equal(info.body.phone, '(214) 867-5309');
  assert.equal(info.body.sent, false);
  assert.deepEqual({ ...renders[0].applicant }, { firstName: 'TEST', lastName: 'Proposal', age: 50, gender: 'male', tobacco: false, state: 'Texas', phone: '888-862-9456' });
  assert.equal((await c.call({ action: 'proposal-send', phone: '2148675310', consent: false, consentVersion: PROPOSAL_CONSENT_VERSION })).http, 400, 'consent required');
  const sent = await c.call({ action: 'proposal-send', phone: '(214) 867-5310', consent: true, consentVersion: PROPOSAL_CONSENT_VERSION });
  assert.equal(sent.body.status, 'ok');
  assert.equal(sent.body.queued, true);
  const again = await c.call({ action: 'proposal-send', phone: '(214) 867-5310', consent: true, consentVersion: PROPOSAL_CONSENT_VERSION });
  assert.equal(again.body.duplicate, true);
  const rec = await c.store.getLead(start.body.lead);
  assert.equal(rec.phone, '+12148675310');
  assert.equal(rec.phoneHistory[0].phone, '+12148675309');
  assert.equal(rec.proposalSms.text, PROPOSAL_CONSENT_TEXT);
  assert.ok(rec.proposalSms.ip && rec.proposalSms.at);
  const ids = await c.store.outboxPendingIds();
  const items = (await Promise.all(ids.map((id) => c.store.outboxGet(id)))).filter((i) => i.payload.type === 'proposal');
  assert.equal(items.length, 1);
  assert.equal(items[0].payload.phone, '+12148675310');
  assert.equal(items[0].payload.consent.version, PROPOSAL_CONSENT_VERSION);
  assert.equal(items[0].payload.applicant.age, 50);
});

test('Proposal Launch V1.0: VIEW MY PROPOSAL renders the prospect\'s own proposal; proposal texting is off', async () => {
  const { PROPOSAL_CONSENT_VERSION } = await import('../../server/quote/consent.js');
  const renders = [];
  const fetchImpl = async (url, init) => {
    if (String(url) === 'https://dialer.test/api/proposal/render') {
      const b = JSON.parse(init.body);
      renders.push(b);
      return b.check ? Response.json({ offered: true }) : new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'content-type': 'image/png' } });
    }
    return Response.json({ ok: true, id: 'x', status: 'queued' }, { status: 202 });
  };
  const c = client({ ...PREVIEW, ...FFD }, { fetchImpl, ns: `prop${++nsN}` });
  const start = await c.call(startBody({ firstName: 'TEST Viewer', phone: '(214) 867-5309', state: 'Texas', quote: { age: 62, gender: 'female', tobacco: true, coverage: 15000 } }));
  assert.equal(start.http, 200);
  assert.equal((await c.call({ action: 'proposal-info' })).body.offered, true);
  const before = (await c.store.outboxPendingIds()).length;
  const img = await c.call({ action: 'proposal-image' });
  assert.equal(img.http, 200);
  assert.match(img.type, /^image\/png/);
  const r = renders.find((x) => !x.check);
  assert.deepEqual({ ...r.applicant }, { firstName: 'TEST', lastName: 'Viewer', age: 62, gender: 'female', tobacco: true, state: 'Texas', phone: '888-862-9456' });
  const send = await c.call({ action: 'proposal-send', phone: '(214) 867-5309', consent: true, consentVersion: PROPOSAL_CONSENT_VERSION });
  assert.equal(send.http, 409, 'proposal texting is off');
  const { proposalApplicant } = await import('../../server/quote/proposal.js');
  assert.equal(proposalApplicant({ funnel: 'get-rates', quoteAtSubmission: {} }).phone, '888-656-4648', 'Facebook funnel number');
  assert.equal(proposalApplicant({ funnel: 'free-quote', quoteAtSubmission: {} }).phone, '888-862-9456', 'website number');
  const rec = await c.store.getLead(start.body.lead);
  assert.equal(rec.proposalSms, undefined);
  const ids = await c.store.outboxPendingIds();
  assert.equal(ids.length, before, 'nothing queued');
});

test('V1.2 proposal: the preview sample (?preview=results) shows the section; previews show it when the dialer cannot answer', async () => {
  const fetchImpl = async () => new Response('not found', { status: 404 });
  const c = client({ ...PREVIEW, ...FFD }, { fetchImpl, ns: `prop${++nsN}` });
  assert.equal((await c.call({ action: 'preview-sample' })).http, 200);
  const info = await c.call({ action: 'proposal-info' });
  assert.equal(info.body.offered, true);
  assert.equal(info.body.phone, '');
});
