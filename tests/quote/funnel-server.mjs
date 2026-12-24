// Local stand-in for a Preview, for the quote funnel browser test: serves
// dist/ with the real /api/quote/ and /api/price-explorer/ handlers, a
// throwaway redis-server, the private rate tables (server/rates/private/,
// git-ignored) and preview test mode (V3.3: no SMS verification; not
// production, so no Agent CRM delivery and no notification). Aetna's question
// records are replaced by fictional TEST ONLY wording so the intake can be
// driven without the private Health Question Search data.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startRedis } from '../health-search/redis-test-server.js';
import { createEngine, loadDatasets } from '../../server/rates/engine.js';
import { handlePriceExplorer } from '../../server/rates/public-pricing.js';
import { handleQuote } from '../../server/quote/handler.js';
import { quoteStore } from '../../server/quote/store.js';
import { verifiedLead } from '../../server/quote/session.js';
import { TEST_LEAD_TTL_MS, TEST_NAMESPACE, ownerTestState } from '../../server/quote/owner-test.js';
import { handleTestPage } from '../../server/quote/test-page.js';
import { handleVcardDownload } from '../../server/quote/vcard.js';
import { config as hqsConfig } from '../../server/health-search/config.generated.js';

const DIST = fileURLToPath(new URL('../../dist/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.svg': 'image/svg+xml', '.json': 'application/json' };

// production: true runs the handlers as Production (crm: a fake Agent CRM API,
// switched with srv.crm.down; no real request); requests are given the
// funeralfunds.com origin.
// The video introduction over the results (tests/quote/video-intro.browser.mjs)
// is left out of the served pages unless `videoIntro: true`, so these suites
// keep testing the cards without the overlay in front of them.
// `datasets` replaces the private rate tables (server/rates/private/) with
// test-only tables, for machines without them (tests/quote/pricing-reliability.browser.mjs).
// ownerTest: a password (OWNER_TEST_PASSWORD) is configured and /test/ is served, as on
// production with FUNNEL_TEST_PASSWORD (tests/quote/owner-test.browser.mjs).
export const OWNER_TEST_PASSWORD = 'local test password only';
export async function startFunnelServer({ production = false, videoIntro = false, datasets = null, ownerTest = false, comparison = null, dialer = false } = {}) {
  // V3.3: a fake Agent CRM for production runs (srv.crm.down = true makes it fail).
  // V1.4: it also keeps the contact's Comments field (fieldKey contact.comments).
  const crm = { down: false, calls: [], comments: '' };
  const fetchImpl = async (url, init) => {
    const u = String(url);
    const method = init.method ?? 'POST';
    crm.calls.push({ url: u, method, body: init.body ? JSON.parse(init.body) : null });
    if (crm.down) return Response.json({ message: 'unavailable' }, { status: 503 });
    // Contact Randy form test: a fake Funeral Funds Dialer intake (dialer: true).
    if (u.startsWith('https://dialer.test/')) return Response.json({ ok: true, id: `dl-${crm.calls.length}` }, { status: 202 });
    if (u.endsWith('/contacts/upsert')) return Response.json({ new: true, contact: { id: 'fake-contact' } });
    if (method === 'GET' && u.includes('/customFields')) return Response.json({ customFields: [{ id: 'cf-other', fieldKey: 'contact.age' }, { id: 'cf-comments', fieldKey: 'contact.comments' }] });
    if (method === 'GET' && u.endsWith('/contacts/fake-contact')) return Response.json({ contact: { id: 'fake-contact', customFields: [{ id: 'cf-comments', value: crm.comments }] } });
    if (method === 'PUT' && u.endsWith('/contacts/fake-contact')) {
      const f = JSON.parse(init.body).customFields?.find((x) => x.id === 'cf-comments');
      if (f) crm.comments = f.field_value;
      return Response.json({ succeded: true });
    }
    return Response.json({ ok: true }, { status: 201 });
  };
  const redis = await startRedis();
  const concept = hqsConfig.concepts[0].id;
  const qs = [];
  for (const [sec, n, rule] of [['Part A', 13, 'part-a'], ['Part B', 5, 'part-b'], ['Part C', 4, 'part-c']])
    for (let i = 1; i <= n; i++)
      qs.push({ id: `aetna-${sec.slice(-1).toLowerCase()}${i}`, carrierId: 'aetna', section: sec, number: String(i), text: `TEST ONLY ${sec} question ${i}?`, yes: { rule }, no: { classification: 'none', explanation: 'No effect.' }, search: { direct: [concept], related: [] } });
  await redis.store.set('hqs:questions:preview', JSON.stringify({ format: 1, target: 'preview', publishedAt: 't', total: qs.length, complete: false, questions: qs }));
  const engine = createEngine(datasets ?? loadDatasets());
  const env = { HEALTH_SEARCH_SECRET: 'x'.repeat(40), QUOTE_SESSION_SECRET: 'y'.repeat(40), ...(production ? { VERCEL_ENV: 'production', AGENT_CRM_TOKEN: 'fake-token', AGENT_CRM_LOCATION_ID: 'fake-location' } : {}), ...(ownerTest ? { FUNNEL_TEST_PASSWORD: OWNER_TEST_PASSWORD } : {}), ...(dialer ? { FFD_LEAD_INTAKE_URL: 'https://dialer.test/api/leads/intake', FFD_LEAD_INTAKE_SIGNING_SECRET: 'z'.repeat(40) } : {}) };
  const store = quoteStore(redis.store, env);
  const testStore = quoteStore(redis.store, env, { ns: TEST_NAMESPACE, leadTtlMs: TEST_LEAD_TTL_MS });
  const getEngine = async () => ({ engine, publishedAt: 'local' });

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const send = async (out) => {
      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.end(await out.text());
    };
    if (url.pathname === '/__keys/') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(await redis.command(['KEYS', url.searchParams.get('p') ?? 'none'])));
    }
    if (url.pathname === '/__evidence/') {
      const ids = await redis.command(['KEYS', `qe:${url.searchParams.get('ns') ?? (production ? 'production' : 'preview')}:lead:*`]);
      const records = [];
      for (const k of ids) records.push(JSON.parse(await redis.store.get(k)));
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(records));
    }
    if (ownerTest && url.pathname === '/test/') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const headers = /** @type {any} */ ({ ...req.headers, ...(production && req.headers.origin ? { origin: 'https://funeralfunds.com' } : {}) });
      const out = await handleTestPage(new Request(url, { method: req.method, headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined }), env);
      const h = {};
      out.headers.forEach((v, k) => { if (k !== 'set-cookie') h[k] = v; });
      const cookies = out.headers.getSetCookie();
      res.writeHead(out.status, { ...h, ...(cookies.length ? { 'set-cookie': cookies } : {}) });
      return res.end(await out.text());
    }
    // The same store choice api/quote-vcard.js makes (owner test mode).
    if (url.pathname === '/api/quote-vcard/') {
      const r = new Request(url, { headers: /** @type {any} */ (req.headers) });
      return send(await handleVcardDownload(r, env, { store: ownerTestState(r, env, Date.now()) === 'valid' ? testStore : store, fetchImpl }));
    }
    if (url.pathname === '/api/quote/' || url.pathname === '/api/price-explorer/') {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const headers = /** @type {any} */ ({ ...req.headers, ...(production && req.headers.origin ? { origin: 'https://funeralfunds.com' } : {}) });
      const r = new Request(url, { method: req.method, headers, body: req.method === 'POST' ? Buffer.concat(chunks) : undefined });
      if (url.pathname === '/api/quote/') return send(await handleQuote(r, env, { store, testStore, raw: redis.store, getEngine, fetchImpl }));
      // The same store choice api/price-explorer.js makes (owner test mode).
      const owner = ownerTestState(r, env, Date.now());
      if (owner === 'invalid') return send(Response.json({ status: 'test-session-ended' }, { status: 403 }));
      const q = owner === 'valid' ? testStore : store;
      return send(await handlePriceExplorer(r, env, {
        store: redis.store, getEngine, unlimited: () => owner === 'valid',
        ...(comparison ? { getComparison: async () => comparison } : {}),
        isVerified: async (x) => (await verifiedLead(x, env, q))?.leadId ?? false,
        onPriced: async (id, input) => { const rec = await q.getLead(id); await q.putLead(id, { ...rec, lastQuote: input }); },
        // V1.5: as api/price-explorer.js: the lead's funnel picks its cards.
        funnelOf: async (id) => (await q.getLead(id))?.funnel ?? null,
      }));
    }
    let p = join(DIST, decodeURIComponent(url.pathname));
    if (existsSync(p) && statSync(p).isDirectory()) p = join(p, 'index.html');
    if (!existsSync(p)) {
      res.writeHead(404);
      return res.end('not found');
    }
    res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream' });
    if (!videoIntro && extname(p) === '.html') return res.end(readFileSync(p, 'utf8').replace(/<div[^>]*\bdata-qv\b[\s\S]*?<\/video>[\s\S]*?<\/div>\s*<\/div>/, ''));
    res.end(readFileSync(p));
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(undefined)));
  const { port } = /** @type {import('node:net').AddressInfo} */ (server.address());
  return {
    base: `http://127.0.0.1:${port}`,
    engine,
    crm,
    async close() {
      server.close();
      await redis.stop?.();
    },
  };
}

/** V4.16: the expected "Text to Chat or Apply" destination: phones and
 *  tablets get sms:+18886720762 with the prewritten text (iOS "&body=",
 *  others "?body="); computers get /facebook/ with the page's query string. */
export const textLinkOk = (href, { mobile, ios = false, search = '' } = {}) =>
  mobile ? new RegExp(`^sms:\\+18886720762${ios ? '&' : '\\?'}body=Hi(%2C%20this%20is%20|\\.)`).test(href ?? '') : href === `/facebook/${search}`;

/** Tap a card's "Text to Chat or Apply" and end on /facebook/ with the saved
 *  selection: on a computer the link itself opens it; on a phone (sms: link,
 *  the messaging app isn't opened in tests) the test opens it afterwards. */
export async function tapTextLink(page, id) {
  const sel = `[data-qf-card="${id}"] [data-qf-apply]`;
  const href = await page.getAttribute(sel, 'href');
  const saved = page.waitForResponse((r) => r.url().includes('/api/quote/') && /"action":"apply"/.test(r.request().postData() ?? ''), { timeout: 8000 }).catch(() => null);
  const url = new URL(page.url());
  if (href?.startsWith('sms:')) {
    if (!textLinkOk(href, { mobile: true, ios: href.includes('&body=') })) throw new Error(`text link for ${id}: ${href}`);
    await page.$eval(sel, (a) => a.addEventListener('click', (e) => e.preventDefault(), { once: true }));
    await page.click(sel);
    await saved;
    await page.goto(`${url.origin}/facebook/${url.search}`);
  } else {
    if (!textLinkOk(href, { mobile: false, search: url.search })) throw new Error(`text link for ${id}: ${href}`);
    await page.click(sel);
    await page.waitForURL(/\/facebook\//, { timeout: 8000 });
  }
}
