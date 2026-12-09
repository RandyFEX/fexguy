// @ts-check
// V1.2 Personalized Text Proposal (Randy, December 2026). The proposal picture and its premiums come only from the
// Funeral Funds Dialer (POST /api/proposal/render, signed like the lead delivery); the website never holds the rates.
// Personal data goes only in the signed request body, never in a URL.
import { createHmac } from 'node:crypto';
import { dialerConfigured } from './dialer.js';
import { funnelSource } from './crm.js';

/** The dialer's render endpoint, next to its lead intake. @param {Record<string, string | undefined>} env */
// Personalized Proposal Launch V1.0 (Randy, December 2026): texting the proposal stays OFF until Telnyx approval.
// The page shows VIEW MY PROPOSAL only, and the server refuses proposal-send. Set to true to reactivate V1.3.
export const PROPOSAL_TEXTING = false;
export const proposalRenderUrl = (env) => String(env.FFD_LEAD_INTAKE_URL ?? '').trim().replace(/\/api\/leads\/intake\/?$/, '/api/proposal/render');

/** The prospect's own submitted details for the proposal. @param {any} record */
export function proposalApplicant(record) {
  const q = record.quoteAtSubmission ?? {};
  const full = String(record.firstName ?? '').trim().split(/\s+/);
  const firstName = String(record.givenName ?? '').trim() || full[0] || '';
  const lastName = record.givenName ? String(record.lastName ?? '').trim() : full.slice(1).join(' ');
  // Proposal Design V1.3: the footer number by funnel (Facebook /get-rates/ 888-656-4648; the website 888-862-9456).
  const phone = funnelSource(record) === 'Facebook' ? '888-656-4648' : '888-862-9456';
  return { firstName, lastName, age: Number(q.age), gender: q.gender, tobacco: q.tobacco === true, state: String(record.state ?? ''), phone };
}

/**
 * One signed request to the dialer's render endpoint. Never throws; returns null when not configured or unreachable.
 * @param {Record<string, string | undefined>} env @param {Record<string, unknown>} payload @param {typeof fetch} [fetchImpl]
 */
export async function renderProposal(env, payload, fetchImpl = fetch) {
  if (!dialerConfigured(env)) return null;
  const body = JSON.stringify(payload);
  const signature = createHmac('sha256', String(env.FFD_LEAD_INTAKE_SIGNING_SECRET).trim()).update(body).digest('hex');
  /** @type {Record<string, string>} */
  const headers = { 'Content-Type': 'application/json', 'x-ffd-signature': signature };
  if (env.FFD_VERCEL_BYPASS_SECRET) headers['x-vercel-protection-bypass'] = String(env.FFD_VERCEL_BYPASS_SECRET).trim();
  try {
    return await fetchImpl(proposalRenderUrl(env), { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(15_000) });
  } catch {
    return null;
  }
}

/**
 * Whether the proposal plan is offered for this prospect (age and state). `previewFallback` (previews only): when the
 * dialer cannot answer (for example a dialer without the proposal endpoint), the section is shown for layout review.
 * @param {Record<string, string | undefined>} env @param {any} record @param {typeof fetch} [fetchImpl] @param {boolean} [previewFallback]
 */
export async function proposalOffered(env, record, fetchImpl = fetch, previewFallback = false) {
  const res = await renderProposal(env, { applicant: proposalApplicant(record), check: true }, fetchImpl);
  if (!res || res.status !== 200) return previewFallback && env.VERCEL_ENV !== 'production';
  const data = /** @type {any} */ (await res.json().catch(() => null));
  return data?.offered === true;
}
