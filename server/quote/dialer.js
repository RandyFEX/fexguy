// @ts-check
// Funeral Funds Dialer lead delivery (Randy, December 2026, Website-to-Dialer Integration V1.0).
// Receiving endpoint: the dialer's POST /api/leads/intake (JSON; HMAC-SHA256 of the exact raw body in
// x-ffd-signature; Idempotency-Key; 202 queued, 200 {duplicate:true} already accepted, 401 auth,
// 422 invalid lead, 400 invalid JSON, 503 temporary).
//
// Server-only environment variables (never in the repository, the browser or logs):
//   FFD_LEAD_INTAKE_URL             the dialer's /api/leads/intake URL (without it nothing is sent)
//   FFD_LEAD_INTAKE_SIGNING_SECRET  the dialer's LEAD_INTAKE_SIGNING_SECRET (without it nothing is sent)
//   FFD_VERCEL_BYPASS_SECRET        the dialer project's Deployment Protection bypass secret (optional)
//
// Sent once automatically at SEE MY RATES, right after the existing GoHighLevel and DBGA deliveries,
// for genuine production leads; on previews and in owner test mode only for synthetic leads whose name
// starts with TEST. The Idempotency-Key is the website lead id, so any re-send of the same lead (the
// visitor's retry, scripts/dialer-deliver.mjs) is recognized by the dialer and never creates a second
// lead. The outcome is kept on the lead (`dialer`); a failure never changes what the visitor sees.
//
// Mapping: only what the lead record holds. Never sent: dob and zip (not collected), carrier (a
// displayed quote is not a selection), coverageType, preference, adSet/adId (not captured),
// trustedFormCertUrl / leadId (no TrustedForm or Jornaya on the funnel), health (answered later;
// see the report for the update contract the dialer still needs).

import { createHmac, timingSafeEqual } from 'node:crypto';
import { STATE_ABBR } from './comments.js';
import { funnelSource, funnelUrl } from './crm.js';
import { HEALTH_QUESTIONS, HEIGHT_PROMPT } from './application.js';

const TIMEOUT_MS = 5000;
/** Website lead IDs permanently excluded from the dialer (historical owner test submissions, identified 2026-12-08).
 *  Never sent, re-sent or retried, whatever the request key; the dialer enforces the same list. */
export const EXCLUDED_LEAD_IDS = new Set(['09fd210c-952b-4f90-9ece-fbc660b3f199', '0bac45bf-2fe3-4d20-9394-fd3ae81a8be8', '0e9449ed-9832-4994-842e-272a22119f62', '17690377-cb4e-4c9a-a838-f43497e4ba37', '26133b04-d996-40e0-ae0a-5d3442e6cbe7', '2729b027-679e-487c-9090-0ae5414fd0a7', '4ea7e235-48bc-4298-849b-c7668042a138', '51be95af-8074-435b-8f08-519a62a371f4', '532079a5-6cdc-4d91-ae70-b5b6865046c3', '56fec1cd-6387-454e-b3a0-582d5ebb78e6', '599a362b-19ab-48be-aee5-f3883790c608', '634f869c-0011-4aa8-8f30-41fdc4d7dda5', '6d5b3bc2-06b0-452e-a689-b342b5ba0a9d', '6f110222-de90-478b-b1a6-d62977ff0f4f', '731cd9c3-254f-436e-9467-ccd623cb450c', '80495ba7-24fe-4ed9-b2b3-77ec5b01dbe1', '850942fa-5b70-427f-a6c9-b0a6c0c9a814', '89d4d8c7-d80d-425d-ad57-6334e0b2874e', '976350d9-0107-4ef4-af44-8ced1c217466', '9ad6ffd7-4805-4b69-80b8-5abbd1c19b82', 'a5fd43b7-620c-4b95-927f-005ffabd4015', 'ad0102f2-6085-4aa5-8bd4-92042efd33b2', 'ae68c3ae-713f-47b6-a957-72902099e0c5', 'b4b257b0-8144-48d6-a646-7e22304495d3', 'b6c118d1-64d4-45a2-9d47-23454734a1f6', 'ce8df2c8-bdc5-4e8b-9b3c-18b1b164174b', 'd0cf74bc-d16c-4bb5-bfb0-60fa8ed3ca7d', 'ddc8ca13-1c90-4c96-9fd1-af6ac63ae284', 'eac6c15e-967b-4f93-800d-033351252751', 'f7fc19bb-2c04-4b37-a0f1-372fc7ff88b7']);
/** @param <built-in function any> payload */
const excludedPayload = (payload) => payload?.retract !== true && EXCLUDED_LEAD_IDS.has(String(payload?.websiteLeadId ?? ''));
/** Automatic retry schedule (minutes after each failed attempt); after MAX_ATTEMPTS the item needs attention. */
export const BACKOFF_MIN = [1, 2, 4, 8, 15, 30, 60];
export const MAX_ATTEMPTS = 20;

/** The dialer's update endpoint, derived from the configured intake URL (…/api/leads/intake → …/api/leads/update). @param {Record<string, string | undefined>} env */
export const dialerUpdateUrl = (env) => String(env.FFD_LEAD_INTAKE_URL ?? '').trim().replace(/\/intake\/?$/, '/update');

/** @param {Record<string, string | undefined>} env */
export const dialerConfigured = (env) => Boolean(env.FFD_LEAD_INTAKE_URL && env.FFD_LEAD_INTAKE_SIGNING_SECRET);

/**
 * The dialer payload for one lead record.
 * @param {any} record the lead record @param {{ coverage: number, monthlyPremium: string } | null} [displayed] the quote shown at submission
 */
export function dialerPayload(record, displayed = null) {
  const full = String(record.firstName ?? '').trim().replace(/\s+/g, ' ');
  const [first0, ...rest0] = full.split(' ');
  const firstName = record.givenName || first0 || '';
  const lastName = record.givenName ? String(record.lastName ?? '') : rest0.join(' ');
  const src = record.source ?? {};
  const q = record.quoteAtSubmission ?? {};
  const consent = record.consent ?? {};
  /** @type {Record<string, unknown>} */
  const p = {
    firstName,
    lastName,
    phone: String(record.phone ?? '').replace(/\D/g, '').slice(-10),
    email: record.email,
    state: STATE_ABBR[record.state] ?? record.state,
    // Facebook (/get-rates/) or Website (/free-quote/); Policy Review CTA V1.0: "Website - Policy Review"
    // (dialer workflows match sources by substring, so "Website" routing still applies).
    source: record.followUp ? 'Website - Future Follow-Up' : src.leadIntent === 'policy-review' ? `${funnelSource(record)} - Policy Review` : record.funnel === 'contact' ? 'Website - Contact Randy' : funnelSource(record),
    leadIntent: src.leadIntent,
    // Contact Randy form V1.2 (/about/): what was requested (kept by the dialer with the original submission).
    // Future Follow-Up Request V2.0 (/future/): the prospect's own requested follow-up (the Dialer schedules it).
    ...(record.followUp ? { followUp: record.followUp } : {}),
    contactRequest: record.followUp ? `PROSPECT-REQUESTED FUTURE FOLLOW-UP (funeralfunds.com/future/): ${record.followUp.label}, ${record.followUp.dateLabel}` : record.funnel === 'contact' ? (src.leadIntent === 'policy-review' ? 'REQUEST: FREE POLICY REVIEW (already has life insurance)' : 'General contact request (About page form)') : undefined,
    originArticle: src.originUrl,
    campaign: src.utmCampaign,
    utm_source: src.utmSource,
    utm_medium: src.utmMedium,
    utm_campaign: src.utmCampaign,
    utm_content: src.utmContent,
    utm_term: src.utmTerm,
    pageUrl: funnelUrl(record),
    referrer: src.referrer,
    coverageAmount: displayed?.coverage,
    monthlyPremium: displayed ? Number(displayed.monthlyPremium) : undefined,
    // V13.4: SMS consent is the separate checkbox when the lead has one; older leads (v5 disclosure covered texts) keep
    // the recorded button consent.
    consentSms: consent.sms ? consent.sms.given === true : consent.given === true,
    consentCalls: consent.given === true,
    consentText: consent.sms ? `${consent.text ?? ''} | SMS checkbox ${consent.sms.given ? `CHECKED at ${consent.sms.at}` : 'NOT checked'}: ${consent.sms.text}` : consent.text ?? undefined,
    smsConsentText: consent.sms?.text,
    smsConsentVersion: consent.sms?.version,
    smsConsentTimestamp: consent.sms?.at ?? undefined,
    smsConsentMethod: consent.sms ? 'unchecked-by-default checkbox' : undefined,
    consentTimestamp: consent.at ?? undefined,
    formVersion: consent.version ? `${record.funnel ?? 'free-quote'} ${consent.version}` : record.funnel,
    ipAddress: record.client?.ip && record.client.ip !== 'unknown' ? record.client.ip : undefined,
    userAgent: record.client?.userAgent || undefined,
    submittedAt: record.submittedAt,
    // Kept by the dialer as original-submission evidence (not mapped to contact fields).
    websiteLeadId: record.leadId,
    quoteReferenceNumber: record.quoteRef,
    funnel: record.funnel,
    age: q.age,
    gender: q.gender,
    tobacco12Months: typeof q.tobacco === 'boolean' ? q.tobacco : undefined,
    consentMethod: consent.method,
    landingPage: src.landingPage,
    trafficSource: src.trafficSource,
    quoteNote: displayed ? 'Lowest monthly rate displayed at submission; not a carrier selection.' : undefined,
    ...(record.mode === 'test' || record.ownerTest ? { test: true } : {}),
  };
  for (const k of Object.keys(p)) if (p[k] === undefined || p[k] === null || p[k] === '' || (typeof p[k] === 'number' && !Number.isFinite(p[k]))) delete p[k];
  return p;
}

/**
 * POSTs one lead. Never throws; never logs or returns secrets or the payload.
 * @param {Record<string, string | undefined>} env @param {Record<string, unknown>} payload @param {string} key Idempotency-Key @param {typeof fetch} [fetchImpl]
 * @returns {Promise<{ status: 'delivered' | 'duplicate' | 'rejected' | 'failed' | 'not-configured', http?: number, id?: string, error?: string }>}
 */
export async function postToDialer(env, payload, key, fetchImpl = fetch, url = String(env.FFD_LEAD_INTAKE_URL ?? '').trim()) {
  if (!dialerConfigured(env)) return { status: 'not-configured' };
  if (excludedPayload(payload)) return { status: 'excluded' };
  const body = JSON.stringify(payload); // serialized once: the signature covers exactly these bytes
  const signature = createHmac('sha256', String(env.FFD_LEAD_INTAKE_SIGNING_SECRET).trim()).update(body).digest('hex');
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json', 'x-ffd-signature': signature, 'Idempotency-Key': key };
  if (env.FFD_VERCEL_BYPASS_SECRET) headers['x-vercel-protection-bypass'] = String(env.FFD_VERCEL_BYPASS_SECRET).trim();
  /** @type {Response} */
  let res;
  try {
    res = await fetchImpl(url, { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (e) {
    return { status: 'failed', error: /** @type {any} */ (e)?.name === 'TimeoutError' ? 'timeout' : 'network-error' };
  }
  /** @type {any} */
  let data = null;
  try { data = await res.json(); } catch {}
  if (res.status === 202 && data?.ok) return { status: 'delivered', http: 202, id: String(data.id ?? '') };
  if (res.status === 200 && data?.ok && data.duplicate) return { status: 'duplicate', http: 200, id: String(data.id ?? '') };
  if ([400, 401, 422].includes(res.status)) return { status: 'rejected', http: res.status, error: String(data?.error ?? 'rejected').slice(0, 200) };
  // 503, other 5xx, a Vercel sign-in redirect (protection not bypassed) or an unexpected answer:
  // safe to re-send with the same Idempotency-Key.
  return { status: 'failed', http: res.status, error: String(data?.error ?? (res.status >= 300 && res.status < 400 ? 'redirected (deployment protection?)' : 'unexpected-response')).slice(0, 200) };
}

/** Production leads, plus synthetic TEST leads on previews / owner test mode. @param {any} record @param {boolean} test */
export const dialerEligible = (record, test) => !test || /^\s*test\b/i.test(String(record.firstName ?? ''));

/**
 * The automatic delivery at SEE MY RATES. Records the outcome on the lead (`dialer`) and as an event;
 * logs only the outcome. Re-sends only a lead whose earlier attempt failed (same Idempotency-Key).
 * @param {Record<string, string | undefined>} env @param {any} store @param {any} record
 * @param {{ coverage: number, monthlyPremium: string } | null} displayed @param {string} iso @param {boolean} test @param {typeof fetch} [fetchImpl]
 */
export async function deliverLeadToDialer(env, store, record, displayed, iso, test, fetchImpl = fetch) {
  if (!dialerConfigured(env)) return { status: 'not-configured' };
  if (!dialerEligible(record, test)) return { status: 'skipped-test' };
  if (EXCLUDED_LEAD_IDS.has(String(record.leadId))) return { status: 'excluded' };
  if (record.dialer?.status === 'delivered' || record.dialer?.status === 'duplicate') return { status: 'already-delivered' };
  // V11: once queued, only the recovery run (or the manual script) sends this lead again.
  if (record.dialer?.queued) return { status: 'queued' };
  const payload = dialerPayload(record, displayed);
  const r = await postToDialer(env, payload, record.leadId, fetchImpl).catch(() => ({ status: /** @type {const} */ ('failed'), error: 'error' }));
  record.dialer = { ...r, at: iso, attempts: (record.dialer?.attempts ?? 0) + 1, auto: true };
  // V11: a failed or rejected first attempt goes to the durable outbox (automatic retries / attention list).
  if (r.status === 'failed' || r.status === 'rejected') {
    const item = { id: record.leadId, kind: 'lead', leadId: record.leadId, key: record.leadId, payload, createdAt: iso, attempts: 1, status: r.status, http: r.http ?? null, error: r.error ?? null, nextAt: Date.parse(iso) + BACKOFF_MIN[0] * 60_000 };
    if (await store.outboxAdd(item).catch(() => false)) {
      if (r.status === 'rejected') await store.outboxSave(item, 'attention').catch(() => {});
      record.dialer.queued = true;
    }
  }
  await store.event(record.leadId, { at: iso, type: `dialer-${r.status}`, http: r.http ?? null, error: r.error ?? null }).catch(() => {});
  console.log(JSON.stringify({ event: 'quote-dialer', type: r.status, funnel: record.funnel, http: r.http ?? null }));
  return r;
}

/**
 * V3.4 Split Button: a lead submitted with the SMS box unchecked is held in the durable outbox for the consent window
 * (delivered by the recovery run after `delayMs`, or as soon as the visitor's decision arrives, releaseDeferredLead), so
 * the dialer receives the actual SMS consent decision with the original lead: one lead, one Idempotency-Key.
 * Falls back to immediate delivery when the outbox is unavailable.
 * @param {Record<string, string | undefined>} env @param {any} store @param {any} record @param {any} displayed @param {string} iso @param {boolean} test @param {number} delayMs @param {typeof fetch} [fetchImpl]
 */
export async function deferLeadToDialer(env, store, record, displayed, iso, test, delayMs, fetchImpl = fetch) {
  if (!dialerConfigured(env) || !dialerEligible(record, test) || EXCLUDED_LEAD_IDS.has(String(record.leadId)) || record.dialer?.queued || ['delivered', 'duplicate'].includes(record.dialer?.status))
    return deliverLeadToDialer(env, store, record, displayed, iso, test, fetchImpl);
  const item = { id: record.leadId, kind: 'lead', leadId: record.leadId, key: record.leadId, payload: dialerPayload(record, displayed), createdAt: iso, attempts: 0, status: 'pending', nextAt: Date.parse(iso) + delayMs, deferred: 'sms-consent-window' };
  if (!(await store.outboxAdd(item).catch(() => false))) return deliverLeadToDialer(env, store, record, displayed, iso, test, fetchImpl);
  record.dialer = { status: 'deferred', at: iso, attempts: 0, auto: true, queued: true };
  await store.event(record.leadId, { at: iso, type: 'dialer-deferred', reason: 'sms-consent-window' }).catch(() => {});
  return { status: 'deferred' };
}

/** V3.4: rebuilds a held lead with the record's current consent and makes it due now. @param {any} store @param {any} record */
export async function releaseDeferredLead(store, record) {
  const item = await store.outboxGet(record.leadId).catch(() => null);
  if (!item || item.kind !== 'lead' || !item.deferred || (item.attempts ?? 0) > 0) return false;
  const p = item.payload ?? {};
  const displayed = p.coverageAmount ? { coverage: p.coverageAmount, monthlyPremium: String(p.monthlyPremium ?? '') } : null;
  await store.outboxSave({ ...item, payload: dialerPayload(record, displayed), nextAt: 0 }, 'pending');
  return true;
}

/** The 10 Easy Questions answers as question/answer pairs (the questionnaire's exact prompts and option labels). @param {any} ans */
export function applicationHealth(ans) {
  return [
    { question: HEIGHT_PROMPT, answer: `${ans.heightFeet} ft ${ans.heightInches} in, ${ans.weight} lb` },
    ...HEALTH_QUESTIONS.map((q) => ({ question: q.prompt, answer: (ans.health?.[q.id] ?? []).map((/** @type {string} */ id) => q.options.find((o) => o.id === id)?.label ?? id).join(', ') })),
  ];
}

/**
 * V11: queues a later change for the dialer (POST /api/leads/update), once per website event. The item id is also
 * the Idempotency-Key, so every retry carries the same key. Nothing is sent here (no waiting in the quote handler):
 * the recovery run delivers it, normally within a minute.
 * @param {Record<string, string | undefined>} env @param {any} store @param {any} record @param {boolean} test
 * @param {{ type: 'coverage' | 'application' | 'proposal' | 'access-code', event: string | number, accessCode?: string, at: string, coverageAmount?: number, monthlyPremium?: number, health?: { question: string, answer: string }[], selection?: unknown, phone?: string, consent?: Record<string, unknown>, applicant?: Record<string, unknown> }} u
 */
export async function queueDialerUpdate(env, store, record, test, u) {
  if (!dialerConfigured(env) || !dialerEligible(record, test)) return false;
  const id = `${record.leadId}:${u.type}:${u.event}`;
  /** @type {Record<string, unknown>} */
  const payload = { websiteLeadId: record.leadId, type: u.type, at: u.at };
  if (u.coverageAmount && u.coverageAmount > 0) payload.coverageAmount = u.coverageAmount;
  if (u.monthlyPremium && u.monthlyPremium > 0) payload.monthlyPremium = u.monthlyPremium;
  if (u.health?.length) payload.health = u.health;
  if (u.selection) payload.selection = u.selection;
  // V1.2 Personalized Text Proposal: the confirmed mobile number, the SMS consent evidence and the applicant details.
  if (u.phone) payload.phone = u.phone;
  if (u.consent) payload.consent = u.consent;
  if (u.applicant) payload.applicant = u.applicant;
  // Standalone Health Questionnaire V1.0: the prospect's own details (the dialer matches them by phone and email).
  if (u.contact) payload.contact = u.contact;
  if (u.pageUrl) payload.pageUrl = u.pageUrl;
  // V4.3 quote access: the 3-digit code the Funeral Funds Dialer texts back (consent, when given at the access step, rides along).
  if (u.accessCode) payload.accessCode = u.accessCode;
  const added = await store.outboxAdd({ id, kind: 'update', leadId: record.leadId, key: id, payload, createdAt: u.at, attempts: 0, status: 'pending', nextAt: 0 });
  if (added) await store.event(record.leadId, { at: u.at, type: 'dialer-update-queued', update: u.type, event: String(u.event) }).catch(() => {});
  return added;
}

/**
 * V4.6 SMS consent sync: the lead's documented affirmative SMS consent (Step 5 checkbox, the 5-second window or the
 * access code step) sent to the Funeral Funds Dialer as its own update, with the original evidence (time, wording,
 * version, method, IP, user agent, page). It reaches the contact even when the lead itself was delivered before the
 * box was checked. Never queued without given === true and a consent time; the Dialer never texts because of it.
 * @param {any} record
 */
export function smsConsentUpdate(record) {
  const s = record?.consent?.sms;
  if (!s || s.given !== true || !s.at || !s.text || !s.version) return null;
  return {
    type: 'sms-consent', event: s.at, at: s.at, phone: record.phone, pageUrl: record.entryUrl ?? record.source?.page,
    consent: { given: true, text: s.text, version: s.version, at: s.at, method: s.method ?? 'checkbox', ip: s.ip ?? record.client?.ip, userAgent: s.userAgent ?? record.client?.userAgent, source: s.source ?? [s.presentation, s.timing].filter(Boolean).join(' · ') },
  };
}
/** @param {Record<string, string | undefined>} env @param {any} store @param {any} record @param {boolean} test */
export async function queueSmsConsent(env, store, record, test) {
  const u = smsConsentUpdate(record);
  return u ? queueDialerUpdate(env, store, record, test, u) : false;
}

/** Lua: every key matching ARGV[1] (bounded SCAN loop). */
const SCAN_ALL = "local r={} local cur='0' repeat local x=redis.call('SCAN',cur,'MATCH',ARGV[1],'COUNT',1000) cur=x[1] for _,k in ipairs(x[2]) do r[#r+1]=k end until cur=='0' return r";
/**
 * V4.6 one-time historical repair: queues the SMS consent update for every stored production lead with documented
 * affirmative SMS consent (once; flag qf:<ns>:sms-consent-backfill-v1). The Dialer records the original evidence on
 * the matching contact, or confirms it was already there. Leads without consent are never touched.
 * @param {Record<string, string | undefined>} env @param {any} store @param {any} raw
 */
export async function backfillSmsConsent(env, store, raw) {
  if (!dialerConfigured(env) || !raw || env.VERCEL_ENV !== 'production') return null;
  if (!(await store.once('sms-consent-backfill', 'v1'))) return null;
  const keys = /** @type {string[]} */ ((await raw.eval(SCAN_ALL, [], [store.keys.lead('*')])) ?? []);
  let queued = 0, consented = 0;
  for (const k of keys) {
    const record = await store.getLead(k.slice(k.lastIndexOf(':') + 1)).catch(() => null);
    if (!smsConsentUpdate(record)) continue;
    consented++;
    if (await queueSmsConsent(env, store, record, false).catch(() => false)) queued++;
  }
  console.log(JSON.stringify({ event: 'quote-sms-consent-backfill', leads: keys.length, consented, queued }));
  return { leads: keys.length, consented, queued };
}

/**
 * V11 automatic recovery: sends due outbox items (initial leads first, then updates, oldest first), in a bounded batch
 * under a lock, with backoff. Delivered/duplicate items leave the outbox; rejected (400/401/422) and exhausted items
 * move to the attention list for manual recovery (scripts/dialer-deliver.mjs); temporary failures are retried.
 * @param {Record<string, string | undefined>} env @param {any} store @param {number} now @param {typeof fetch} [fetchImpl]
 */
export async function runDialerRecovery(env, store, now, fetchImpl = fetch, { batch = 20, budgetMs = 20_000 } = {}) {
  const out = { delivered: 0, retrying: 0, needsAttention: 0, pending: 0, skipped: /** @type {string | null} */ (null) };
  if (!dialerConfigured(env)) return { ...out, skipped: 'not-configured' };
  const holder = `${now}-${Math.random()}`;
  if (!(await store.lockOutbox(holder, 60_000))) return { ...out, skipped: 'another run is in progress' };
  try {
    const items = (await Promise.all((await store.outboxPendingIds()).map((/** @type {string} */ id) => store.outboxGet(id)))).filter(Boolean);
    const due = items.filter((i) => (i.nextAt ?? 0) <= now).sort((a, b) => (a.kind === b.kind ? String(a.createdAt).localeCompare(String(b.createdAt)) : a.kind === 'lead' ? -1 : 1)).slice(0, batch);
    const start = Date.now();
    for (const item of due) {
      if (Date.now() - start > budgetMs) break;
      const url = item.kind === 'update' ? dialerUpdateUrl(env) : String(env.FFD_LEAD_INTAKE_URL).trim();
      const r = await postToDialer(env, item.payload, item.key, fetchImpl, url).catch(() => ({ status: /** @type {const} */ ('failed'), error: 'error' }));
      const next = { ...item, attempts: (item.attempts ?? 0) + 1, status: r.status, http: r.http ?? null, error: r.error ?? null, lastAttemptAt: new Date(now).toISOString() };
      if (r.status === 'delivered' || r.status === 'duplicate' || r.status === 'excluded') { await store.outboxSave({ ...next, deliveredAt: next.lastAttemptAt }, 'done'); out.delivered++; }
      else if (r.status === 'rejected' || next.attempts >= MAX_ATTEMPTS) { await store.outboxSave({ ...next, status: r.status === 'rejected' ? 'rejected' : 'exhausted' }, 'attention'); }
      else { await store.outboxSave({ ...next, nextAt: now + BACKOFF_MIN[Math.min(next.attempts - 1, BACKOFF_MIN.length - 1)] * 60_000 }, 'pending'); out.retrying++; }
      await store.event(item.leadId, { at: next.lastAttemptAt, type: `dialer-${item.kind}-${r.status}`, item: item.id, attempt: next.attempts, http: r.http ?? null }).catch(() => {});
      console.log(JSON.stringify({ event: 'quote-dialer-recovery', kind: item.kind, type: r.status, attempt: next.attempts, http: r.http ?? null }));
    }
    out.pending = (await store.outboxPendingIds()).length;
    out.needsAttention = (await store.outboxAttentionIds()).length;
    return out;
  } finally {
    await store.unlockOutbox(holder).catch(() => {});
  }
}

/**
 * POST /api/dialer-recovery/ (V11): called by the Funeral Funds Dialer's background worker every minute (its existing
 * Supabase pg_cron schedule), so the website needs no scheduler. Authenticated with the shared signing secret:
 * x-ffd-signature = HMAC-SHA256 of the exact body {"purpose":"ffd-delivery-recovery","ts":"<ISO>"}; ts within 5 minutes.
 * Returns only counts (no lead data).
 * @param {Request} request @param {Record<string, string | undefined>} env @param {{ stores: any[], now?: () => number, fetchImpl?: typeof fetch }} deps
 */
export async function handleDialerRecovery(request, env, deps) {
  const json = (/** @type {number} */ status, /** @type {unknown} */ body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  if (request.method !== 'POST') return json(405, { error: 'method-not-allowed' });
  if (!dialerConfigured(env)) return json(503, { error: 'not-configured' });
  const raw = await request.text();
  if (raw.length > 1024) return json(413, { error: 'too-large' });
  const expected = createHmac('sha256', String(env.FFD_LEAD_INTAKE_SIGNING_SECRET).trim()).update(raw).digest('hex');
  const got = String(request.headers.get('x-ffd-signature') ?? '').trim().toLowerCase();
  if (got.length !== expected.length || !timingSafeEqual(Buffer.from(got), Buffer.from(expected))) return json(401, { error: 'unauthorized' });
  const now = (deps.now ?? Date.now)();
  /** @type {any} */
  let body = null;
  try { body = JSON.parse(raw); } catch {}
  if (body?.purpose !== 'ffd-delivery-recovery' || !(Math.abs(now - Date.parse(body.ts)) <= 5 * 60_000)) return json(401, { error: 'unauthorized' });
  const total = { ok: true, delivered: 0, retrying: 0, needsAttention: 0, pending: 0, skipped: /** @type {string[]} */ ([]) };
  // V4.6: one-time historical SMS consent sync (production store only; flagged so it runs once).
  if (deps.raw && deps.stores[0]) await backfillSmsConsent(env, deps.stores[0], deps.raw).catch((e) => console.log(JSON.stringify({ event: 'quote-sms-consent-backfill-error', error: String(e?.message ?? e).slice(0, 200) })));
  for (const store of deps.stores.filter(Boolean)) {
    const r = await runDialerRecovery(env, store, now, deps.fetchImpl).catch(() => ({ delivered: 0, retrying: 0, needsAttention: 0, pending: 0, skipped: 'error' }));
    total.delivered += r.delivered; total.retrying += r.retrying; total.needsAttention += r.needsAttention; total.pending += r.pending;
    if (r.skipped) total.skipped.push(`${store.ns}: ${r.skipped}`);
  }
  return json(200, total);
}
