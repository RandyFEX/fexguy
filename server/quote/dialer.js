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

import { createHmac } from 'node:crypto';
import { STATE_ABBR } from './comments.js';
import { funnelSource, funnelUrl } from './crm.js';

const TIMEOUT_MS = 5000;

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
    source: funnelSource(record), // Facebook (/get-rates/) or Website (/free-quote/)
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
    consentSms: consent.given === true,
    consentCalls: consent.given === true,
    consentText: consent.text ?? undefined,
    consentTimestamp: consent.at ?? undefined,
    formVersion: consent.version ? `${record.funnel ?? 'free-quote'} ${consent.version}` : record.funnel,
    ipAddress: record.client?.ip && record.client.ip !== 'unknown' ? record.client.ip : undefined,
    userAgent: record.client?.userAgent || undefined,
    submittedAt: record.submittedAt,
    // Kept by the dialer as original-submission evidence (not mapped to contact fields).
    websiteLeadId: record.leadId,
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
export async function postToDialer(env, payload, key, fetchImpl = fetch) {
  if (!dialerConfigured(env)) return { status: 'not-configured' };
  const body = JSON.stringify(payload); // serialized once: the signature covers exactly these bytes
  const signature = createHmac('sha256', String(env.FFD_LEAD_INTAKE_SIGNING_SECRET).trim()).update(body).digest('hex');
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json', 'x-ffd-signature': signature, 'Idempotency-Key': key };
  if (env.FFD_VERCEL_BYPASS_SECRET) headers['x-vercel-protection-bypass'] = String(env.FFD_VERCEL_BYPASS_SECRET).trim();
  /** @type {Response} */
  let res;
  try {
    res = await fetchImpl(String(env.FFD_LEAD_INTAKE_URL).trim(), { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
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
  if (record.dialer?.status === 'delivered' || record.dialer?.status === 'duplicate') return { status: 'already-delivered' };
  const r = await postToDialer(env, dialerPayload(record, displayed), record.leadId, fetchImpl).catch(() => ({ status: /** @type {const} */ ('failed'), error: 'error' }));
  record.dialer = { ...r, at: iso, attempts: (record.dialer?.attempts ?? 0) + 1, auto: true };
  await store.event(record.leadId, { at: iso, type: `dialer-${r.status}`, http: r.http ?? null, error: r.error ?? null }).catch(() => {});
  console.log(JSON.stringify({ event: 'quote-dialer', type: r.status, funnel: record.funnel, http: r.http ?? null }));
  return r;
}
