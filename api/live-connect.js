// Vercel Function: POST /api/live-connect/ (Live Connect V2.3–V2.6, Randy, December 2026; production approved in V2.6).
// The /get-rates/ and /free-quote/ results page offers a live talk with customer service once the real rates are
// unlocked. This function forwards the page's requests to the Funeral Funds Dialer's Live Connect API (which owns
// availability, Telnyx WebRTC credentials and the agent ringing), server to server, with the dialer deployment's
// protection bypass, so the dialer stays private and no secret reaches the browser.
//
// Only a verified quote session can use it: the dialer session id is derived from that session (HMAC), and the
// visitor's name, phone and state come from the stored lead record, never from the browser.
// Every request is signed (x-ffd-signature, HMAC-SHA256 of the body with FFD_LEAD_INTAKE_SIGNING_SECRET, the same
// scheme as lead delivery); the production dialer refuses unsigned requests.
//
// Server-side environment variables:
//   LIVE_CONNECT_DIALER_URL (optional)   the dialer hosting /api/live-connect/p (default: dialer.funeralfunds.com in
//                                        production, the dialer preview elsewhere)
//   FFD_LEAD_INTAKE_SIGNING_SECRET       request signature
//   FFD_VERCEL_BYPASS_SECRET (previews)  the dialer preview's protection bypass
//   QUOTE_SESSION_SECRET                 session verification (server/quote/session.js)

import { createHmac } from 'node:crypto';
import { quoteStore } from '../server/quote/store.js';
import { TEST_LEAD_TTL_MS, TEST_NAMESPACE } from '../server/quote/owner-test.js';
import { sessionKey, verifiedLead } from '../server/quote/session.js';
import { redisConfig, upstashStore } from '../server/health-search/stores.js';

// V2.5 preview: the dialer branch claude/live-connect-tollfree (/get-rates/ rings 888-656-4648).
const DIALER_PREVIEW = 'https://funeral-funds-dialer-git-cla-cc5269-final-expense-guys-projects.vercel.app';
const DIALER_PRODUCTION = 'https://dialer.funeralfunds.com';
const ACTIONS = new Set(['presence', 'event', 'token', 'call', 'hangup']);
const cfg = redisConfig(process.env);
const raw = cfg ? upstashStore(cfg) : null;
const store = raw ? quoteStore(raw, process.env) : null;
const testStore = raw ? quoteStore(raw, process.env, { ns: TEST_NAMESPACE, leadTtlMs: TEST_LEAD_TTL_MS }) : null;

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : undefined);


async function lead(request) {
  for (const s of [store, testStore]) {
    if (!s) continue;
    const v = await verifiedLead(request, process.env, s).catch(() => null);
    if (!v) continue;
    const record = await s.getLead(v.leadId).catch(() => null);
    if (record) return { v, record };
  }
  return null;
}

function profile(record, client) {
  const q = record.lastQuote ?? record.quoteAtSubmission ?? {};
  const d = String(record.phone ?? '').replace(/\D/g, '').slice(-10);
  const quotes = Array.isArray(client?.quotes)
    ? client.quotes.slice(0, 13).map((x) => ({ carrier: str(x?.carrier, 60) ?? '', plan: str(x?.plan, 60) ?? '', monthly: Number(x?.monthly) || 0 })).filter((x) => x.monthly > 0)
    : [];
  return {
    name: String(record.firstName ?? '').trim().slice(0, 80) || 'Website visitor',
    // V2.5: the dialer rings the toll-free number (server-side) for /get-rates/ prospects.
    funnel: record.funnel === 'get-rates' ? 'get-rates' : 'free-quote',
    phone: d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : undefined,
    state: str(record.state ?? q.state, 2),
    age: Number(q.age ?? client?.age) || undefined,
    gender: str(q.gender ?? client?.gender, 10),
    tobacco: str(q.tobacco ?? client?.tobacco, 20),
    coverage: Number(client?.coverage ?? q.coverage) || undefined,
    quotes,
  };
}

export async function POST(request) {
  const env = process.env;
  const key = sessionKey(env);
  const signing = String(env.FFD_LEAD_INTAKE_SIGNING_SECRET ?? '').trim();
  if (!key || !signing) return json(200, { available: false, disabled: true });
  const body = await request.json().catch(() => ({}));
  if (!ACTIONS.has(body?.action)) return json(422, { error: 'unknown action' });
  const l = await lead(request);
  if (!l) return json(401, { error: 'verify-required' });
  // The dialer session id: this verified quote session's, never chosen by the browser.
  const sid = createHmac('sha256', key).update(`ff-live-connect:${l.v.sid}`).digest('base64url').slice(0, 32);
  const out = { action: body.action, sid, ts: Date.now() };
  if (body.action === 'presence') out.profile = profile(l.record, body.profile);
  if (body.action === 'event') out.event = str(body.event, 20);
  if (body.action === 'hangup') out.callId = str(body.callId, 120);
  const base = (env.LIVE_CONNECT_DIALER_URL || (env.VERCEL_ENV === 'production' ? DIALER_PRODUCTION : DIALER_PREVIEW)).replace(/\/$/, '');
  const payload = JSON.stringify(out);
  const headers = { 'Content-Type': 'application/json', 'x-ffd-signature': createHmac('sha256', signing).update(payload).digest('hex') };
  if (env.FFD_VERCEL_BYPASS_SECRET && env.VERCEL_ENV !== 'production') headers['x-vercel-protection-bypass'] = env.FFD_VERCEL_BYPASS_SECRET;
  try {
    const r = await fetch(`${base}/api/live-connect/p`, {
      method: 'POST',
      headers,
      body: payload,
      signal: AbortSignal.timeout(12000),
    });
    const text = await r.text();
    let j;
    try { j = JSON.parse(text); } catch { return json(502, { error: 'Live Connect is not reachable right now' }); }
    return json(r.status, j);
  } catch {
    return json(502, { error: 'Live Connect is not reachable right now' });
  }
}
