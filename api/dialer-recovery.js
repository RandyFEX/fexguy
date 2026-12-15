// Vercel Function: POST /api/dialer-recovery/ (Website-to-Dialer V11): automatic retries of pending Funeral Funds
// Dialer deliveries (initial leads and later coverage / 10 Easy Questions updates). Called every minute by the
// dialer's background worker; authenticated by HMAC with FFD_LEAD_INTAKE_SIGNING_SECRET. See server/quote/dialer.js.
// Uses the existing quote-funnel Redis (KV_REST_API_URL / KV_REST_API_TOKEN) and the FFD_* variables; nothing new.
import { handleDialerRecovery } from '../server/quote/dialer.js';
import { quoteStore } from '../server/quote/store.js';
import { TEST_NAMESPACE, TEST_LEAD_TTL_MS } from '../server/quote/owner-test.js';
import { redisConfig, upstashStore } from '../server/health-search/stores.js';

const cfg = redisConfig(process.env);
const raw = cfg ? upstashStore(cfg) : null;
const stores = raw ? [quoteStore(raw, process.env), quoteStore(raw, process.env, { ns: TEST_NAMESPACE, leadTtlMs: TEST_LEAD_TTL_MS })] : [];

export async function POST(request) {
  return handleDialerRecovery(request, process.env, { stores, raw });
}
