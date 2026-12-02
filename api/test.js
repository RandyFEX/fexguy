// Vercel Function: https://funeralfunds.com/test/ (vercel.json rewrite), the
// owner's sign-in page for testing the live quote funnels without creating
// leads. See server/quote/test-page.js and server/quote/owner-test.js.
//
// Server-side environment variables:
//   FUNNEL_TEST_PASSWORD (12+ characters)   the page's password; without it /test/ is a 404
//   QUOTE_SESSION_SECRET (or HEALTH_SEARCH_SECRET)  part of the test cookie's signing key
//   KV_REST_API_URL / KV_REST_API_TOKEN     sign-in attempt limits

import { handleTestPage } from '../server/quote/test-page.js';
import { quoteStore } from '../server/quote/store.js';
import { redisConfig, upstashStore } from '../server/health-search/stores.js';
import { TEST_NAMESPACE } from '../server/quote/owner-test.js';
import { loadRateEngine } from '../server/rates/rate-store.js';
import { priceCategories } from '../server/rates/pricing-categories.js';

const cfg = redisConfig(process.env);
const raw = cfg ? upstashStore(cfg) : null;
const store = raw ? quoteStore(raw, process.env, { ns: TEST_NAMESPACE }) : null;
const once = store ? (id, what) => store.once(id, what) : undefined;
const limit = store ? async (key, max, windowMs) => (await store.limit([{ key, limit: max, windowMs }])) > 0 : undefined;

// TEMPORARY DBGA recovery (Randy, December 2026, V2.1): the production lead store, used only for
// the four rejected leads listed in server/quote/test-page.js. Production deployments only.
const prodStore = raw && process.env.VERCEL_ENV === 'production' ? quoteStore(raw, process.env) : null;
const recovery = prodStore
  ? { store: prodStore, rates: async (record) => priceCategories((await loadRateEngine(raw, process.env)).engine, record.quoteAtSubmission, record.funnel) }
  : undefined;

export async function GET(request) {
  return handleTestPage(request, process.env, { limit, once, recovery });
}

export async function POST(request) {
  return handleTestPage(request, process.env, { limit, once, recovery });
}
