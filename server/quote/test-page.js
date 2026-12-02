// @ts-check
// https://funeralfunds.com/test/ (Randy, November 2026, V1.1): the owner's
// permanent sign-in page for testing the live quote funnels without creating
// leads. Served only by api/test.js (vercel.json rewrite /test/ -> /api/test).
// Without FUNNEL_TEST_PASSWORD (12+ characters) it answers 404.
//
// GET   signed in: the hub (links to the real /free-quote/ and /get-rates/
//       pages, which then run in owner test mode); otherwise the password form
// POST  application/x-www-form-urlencoded, same-site only:
//       password=...  sign in (10 attempts per IP per hour)
//       action=logout sign out
// See server/quote/owner-test.js for how test mode works.
import { createHmac } from 'node:crypto';
import { dbgaConfigured, dbgaFields, postToDbga, syntheticTestFields } from './dbga.js';
import { TEST_DAYS, loginCookies, logoutCookies, passwordMatches, signedIn, testPassword } from './owner-test.js';
import { allowedOrigin } from '../rates/public-pricing.js';

const HOUR = 60 * 60 * 1000;
const LOGIN_LIMIT = 10;
const HEADERS = {
  'x-robots-tag': 'noindex, nofollow',
  'cache-control': 'no-store',
  'referrer-policy': 'same-origin',
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'content-type': 'text/html; charset=utf-8',
};

/** @param {Request} request */
const clientIp = (request) =>
  (request.headers.get('x-real-ip') || request.headers.get('x-vercel-forwarded-for') || request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';

/** @param {string} title @param {string} body */
const page = (title, body) => `<!doctype html>
<html lang="en-US">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${title} | Funeral Funds</title>
<link rel="icon" href="/images/favicon/funeral-funds-favicon-32.png" sizes="32x32">
<style>
*{box-sizing:border-box}
body{margin:0;background:#efebe2;color:#202522;font-family:system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;font-size:1.0625rem;line-height:1.5}
.top{display:flex;justify-content:center;padding:1rem}
.top img{width:11rem;height:auto;display:block}
main{max-width:30rem;margin:0 auto;padding:0 1rem 2rem}
.card{background:#fff;border:1px solid #ddd7ca;border-radius:.75rem;padding:1.25rem}
h1{margin:0 0 .75rem;font-size:1.5rem;line-height:1.2;color:#173f35}
p{margin:0 0 1rem}
label{display:block;font-weight:700;margin-bottom:.25rem}
input{width:100%;font:inherit;border:1px solid #8a8f8b;border-radius:.5rem;padding:.625rem .75rem;min-height:2.75rem;margin-bottom:1rem}
input:focus,button:focus,a:focus{outline:3px solid #1a1a1a;outline-offset:2px}
button,.go{display:flex;align-items:center;justify-content:center;width:100%;min-height:3rem;border:0;border-radius:.625rem;background:#c2410c;color:#fff;font:inherit;font-size:1.125rem;font-weight:700;cursor:pointer;text-decoration:none;margin:0 0 .75rem}
.go{background:#173f35}
.out{background:#fff;color:#173f35;border:2px solid #173f35;font-size:1rem;min-height:2.75rem}
.note{font-size:.9375rem;color:#4a5552}
.err{color:#b91c1c;font-weight:600}
ul{margin:0 0 1rem;padding-left:1.25rem}
</style>
</head>
<body>
<div class="top"><a href="https://funeralfunds.com/" aria-label="Funeral Funds home"><img src="/images/logo/funeral-funds-wordmark-400.webp" width="1987" height="285" alt="Funeral Funds"></a></div>
<main><div class="card">${body}</div></main>
</body>
</html>`;

/** @param {string} [error] */
const loginPage = (error = '') =>
  page(
    'Funnel Test Mode',
    `<h1>Funnel Test Mode</h1>
<form method="post" action="/test/">
<label for="pw">Password</label>
<input id="pw" name="password" type="password" autocomplete="current-password" required autofocus>
<button type="submit">Sign In</button>
${error ? `<p class="err" role="alert">${error}</p>` : ''}
</form>`,
  );

/**
 * DBGA synthetic test lead (Randy, November 2026): shown only while DBGA_TEST_LEAD starts with
 * "allow" and the DBGA credentials are set. Each DBGA_TEST_LEAD value sends at most one lead.
 * @param {Record<string, string | undefined>} env @param {string} [result]
 */
const dbgaPanel = (env, result = '') =>
  /^allow/.test(env.DBGA_TEST_LEAD ?? '') && dbgaConfigured(env)
    ? `<h2>DBGA integration test</h2>
<p class="note">Sends ONE synthetic lead named "TEST Funeral Funds Integration" (no phone number, email test-lead@example.com, Texas, Final Expense) to DBGA. It can be sent once for the current DBGA_TEST_LEAD value.</p>
${result}
<form method="post" action="/test/"><input type="hidden" name="action" value="dbga-test">
<label><input type="checkbox" name="confirm" value="yes" required> I authorize sending one synthetic test lead to DBGA</label>
<button type="submit">Send One Test Lead to DBGA</button></form>`
    : '';

/**
 * TEMPORARY DBGA recovery (Randy, December 2026, DBGA correction V2.1): the four production leads
 * DBGA rejected for a sticky_note over 250 characters. Only these lead ids, only leads still marked
 * "rejected", each at most once (flag dbga-recovery). Sends nothing to GoHighLevel, starts no
 * workflow and fires no conversion. Remove once the four are confirmed in DBGA.
 */
export const DBGA_RECOVERY_LEADS = Object.freeze([
  '287c1f0a-1928-4983-aed0-90999d85f8f1',
  '591169bf-e05a-4546-a94a-d5c948db8f0f',
  'a12564f5-bab2-4b08-ae93-61267f67b329',
  '541b81ee-56f7-4eae-8b57-02581a1a6758',
]);

const esc = (/** @type {string} */ t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

const recoveryPanel = (env, deps, result = '') =>
  dbgaConfigured(env) && deps.recovery
    ? `<h2>Resend the 4 rejected leads to DBGA</h2>
<p class="note">Sends the four leads DBGA rejected on December 1-2 (note over 250 characters) again with the corrected note. Each lead is sent at most once; nothing goes to GoHighLevel and no conversion is counted.</p>
${result}
<form method="post" action="/test/"><input type="hidden" name="action" value="dbga-recover">
<label><input type="checkbox" name="confirm" value="yes" required> I authorize resending these 4 leads to DBGA</label>
<button type="submit">Resend the 4 Rejected Leads to DBGA</button></form>`
    : '';

/**
 * @param {Record<string, string | undefined>} env
 * @param {{ store: any, rates: (record: any) => Promise<any[]> }} recovery
 * @param {typeof fetch} fetchImpl @param {string} iso
 */
export async function recoverDbgaLeads(env, recovery, fetchImpl, iso) {
  const out = [];
  for (const [i, id] of DBGA_RECOVERY_LEADS.entries()) {
    const n = `Lead ${i + 1} (${id.slice(0, 8)})`;
    const record = await recovery.store.getLead(id).catch(() => null);
    if (!record) { out.push({ n, status: 'not-found' }); continue; }
    if (record.dbga?.status !== 'rejected') { out.push({ n, status: `skipped: already ${record.dbga?.status ?? 'not attempted'}`, uid: record.dbga?.uid }); continue; }
    if (!(await recovery.store.once(id, 'dbga-recovery').catch(() => false))) { out.push({ n, status: 'skipped: recovery already attempted' }); continue; }
    let rates = [];
    try { rates = await recovery.rates(record); } catch {}
    const r = await postToDbga(env, dbgaFields(record, rates), fetchImpl).catch(() => ({ status: /** @type {const} */ ('ambiguous'), error: 'error' }));
    record.dbga = { ...r, at: iso, auto: false, recovery: true, previous: record.dbga };
    await recovery.store.putLead(id, record).catch(() => {});
    await recovery.store.event(id, { at: iso, type: `dbga-${r.status}`, recovery: true, http: r.http ?? null, uid: r.uid ?? null, error: r.error ?? null }).catch(() => {});
    console.log(JSON.stringify({ event: 'quote-dbga', type: `recovery-${r.status}`, funnel: record.funnel, http: r.http ?? null, uid: r.uid ?? null }));
    out.push({ n, ...r });
  }
  return out;
}

const hubPage = (env = /** @type {Record<string, string | undefined>} */ ({}), result = '', deps = /** @type {any} */ ({}), recoveryResult = '') =>
  page(
    'Funnel Test Mode',
    `<h1>Funnel Test Mode</h1>
<p>This browser is in test mode for ${TEST_DAYS} days. Choose a quote funnel:</p>
<a class="go" href="/get-rates/">Test /get-rates/</a>
<a class="go" href="/free-quote/">Test /free-quote/</a>
<a class="go" href="/apply/">Test /apply/ without a quote (direct visit)</a>
<p class="note">To test the application from a quote: open /get-rates/ or /free-quote/, get the three rates, then tap APPLY NOW - 10 EASY QUESTIONS. After SUBMIT MY ANSWERS the page shows the Agent CRM update it would make (nothing is sent).</p>
<p class="note">These buttons open the real, current funnel pages with the live rates. While this browser is in test mode:</p>
<ul class="note">
<li>nothing is sent to Agent CRM, so no contact, workflow, text or call;</li>
<li>no production lead record is created, and nothing counts toward the submission limits;</li>
<li>nothing is sent to Google Analytics or Meta.</li>
</ul>
<p class="note">The results show a yellow TEST MODE note. Use Start New Quote to begin again.</p>
${dbgaPanel(env, result)}
${recoveryPanel(env, deps, recoveryResult)}
<form method="post" action="/test/"><input type="hidden" name="action" value="logout"><button class="out" type="submit">Sign Out of Test Mode</button></form>`,
  );

/**
 * @param {Request} request @param {Record<string, string | undefined>} env
 * @param {{ limit?: (key: string, limit: number, windowMs: number) => Promise<boolean>, once?: (id: string, what: string) => Promise<boolean>, fetchImpl?: typeof fetch, now?: () => number, recovery?: { store: any, rates: (record: any) => Promise<any[]> } }} [deps]
 */
export async function handleTestPage(request, env, deps = {}) {
  if (!testPassword(env)) return new Response('Not found', { status: 404, headers: { ...HEADERS, 'content-type': 'text/plain; charset=utf-8' } });
  const now = (deps.now ?? Date.now)();
  const html = (/** @type {number} */ status, /** @type {string} */ body, /** @type {string[]} */ cookies = []) => {
    const h = new Headers(HEADERS);
    for (const c of cookies) h.append('set-cookie', c);
    return new Response(body, { status, headers: h });
  };
  if (request.method === 'GET' || request.method === 'HEAD') return html(200, signedIn(request, env, now) ? hubPage(env, '', deps) : loginPage());
  if (request.method !== 'POST') return html(405, loginPage());
  if (!allowedOrigin(request.headers.get('origin'), env)) return html(403, loginPage('Please open this page directly and try again.'));
  if (!/^application\/x-www-form-urlencoded\b/i.test(request.headers.get('content-type') ?? '')) return html(415, loginPage());
  const text = await request.text();
  if (text.length > 1000) return html(413, loginPage());
  const form = new URLSearchParams(text);
  const back = (/** @type {string[]} */ cookies) => {
    const h = new Headers({ ...HEADERS, location: '/test/' });
    for (const c of cookies) h.append('set-cookie', c);
    return new Response(null, { status: 303, headers: h });
  };
  if (form.get('action') === 'logout') return back(logoutCookies());
  if (form.get('action') === 'dbga-test') {
    if (!signedIn(request, env, now) || !/^allow/.test(env.DBGA_TEST_LEAD ?? '') || !dbgaConfigured(env) || !deps.once) return html(403, loginPage());
    if (form.get('confirm') !== 'yes') return html(400, hubPage(env, '<p class="err" role="alert">Please tick the box to authorize the test lead.</p>', deps));
    if (!(await deps.once('dbga-synthetic', String(env.DBGA_TEST_LEAD)).catch(() => false)))
      return html(409, hubPage(env, '<p class="err" role="alert">The test lead for this DBGA_TEST_LEAD value was already sent. Nothing was sent again.</p>', deps));
    const iso = new Date(now).toISOString();
    const r = await postToDbga(env, syntheticTestFields(iso), deps.fetchImpl ?? fetch);
    console.log(JSON.stringify({ event: 'quote-dbga', type: `synthetic-${r.status}`, http: r.http ?? null, uid: r.uid ?? null }));
    return html(200, hubPage(env, `<p class="note" role="status"><strong>DBGA result: ${esc(r.status)}</strong>${r.http ? ` (HTTP ${r.http})` : ''}${r.uid ? `, lead UID ${esc(r.uid)}` : ''}${r.response ? `<br>${esc(r.response)}` : ''}${r.error ? `<br>${esc(r.error)}` : ''}</p>`, deps));
  }
  if (form.get('action') === 'dbga-recover') {
    if (!signedIn(request, env, now) || !dbgaConfigured(env) || !deps.recovery) return html(403, loginPage());
    if (form.get('confirm') !== 'yes') return html(400, hubPage(env, '', deps, '<p class="err" role="alert">Please tick the box to authorize the resend.</p>'));
    const results = await recoverDbgaLeads(env, deps.recovery, deps.fetchImpl ?? fetch, new Date(now).toISOString());
    const rows = results.map((r) => `<li><strong>${esc(r.n)}: ${esc(r.status)}</strong>${r.http ? ` (HTTP ${r.http})` : ''}${r.uid ? `, DBGA lead UID ${esc(r.uid)}` : ''}${r.response ? `<br>${esc(r.response)}` : ''}${r.error ? `<br>${esc(r.error)}` : ''}</li>`).join('');
    return html(200, hubPage(env, '', deps, `<div class="note" role="status"><p><strong>DBGA results:</strong></p><ul>${rows}</ul></div>`));
  }
  // Sign-in attempts per IP per hour (stored as an HMAC, never the IP itself).
  const ipKey = createHmac('sha256', env.QUOTE_SESSION_SECRET || env.HEALTH_SEARCH_SECRET || 'ff-test').update(`test-login:${clientIp(request)}`).digest('hex').slice(0, 32);
  if (deps.limit && (await deps.limit(`tl:${ipKey}:${Math.floor(now / HOUR)}`, LOGIN_LIMIT, HOUR).catch(() => true)))
    return html(429, loginPage('Too many attempts. Please try again in an hour.'));
  if (!passwordMatches(form.get('password'), env)) return html(401, loginPage('That password is not correct.'));
  return back(loginCookies(env, now));
}
