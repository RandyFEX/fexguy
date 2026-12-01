#!/usr/bin/env node
// DBGA recovery (Randy, November 2026): shows a lead's DBGA delivery and, only with --send,
// delivers it by hand. Automatic delivery happens once at SEE MY RATES (server/quote/dbga.js);
// failed ("rejected") and ambiguous deliveries stay on the lead for this script.
//
//   node scripts/dbga-deliver.mjs --lead <id> --by <name> --reason <why>          show the status
//   node scripts/dbga-deliver.mjs --lead <id> --by <name> --reason <why> --send   send a rejected or never-sent lead
//   ... --send --after-checking-dbga   also send an "ambiguous" lead, ONLY after confirming in DBGA that it is not there
//
// Needs KV_REST_API_URL / KV_REST_API_TOKEN, and DBGA_API_USER / DBGA_API_KEY for --send.
// Reading is access-logged like scripts/quote-evidence.mjs. Never prints the credentials.
import { redisConfig, upstashStore } from '../server/health-search/stores.js';
import { quoteStore } from '../server/quote/store.js';
import { dbgaFields, postToDbga } from '../server/quote/dbga.js';
import { loadRateEngine } from '../server/rates/rate-store.js';
import { priceCategories } from '../server/rates/pricing-categories.js';

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const id = opt('--lead');
const by = opt('--by');
const reason = opt('--reason');
if (!id || !by || !reason) { console.error('--lead, --by and --reason are required.'); process.exit(2); }
const cfg = redisConfig(process.env);
if (!cfg) { console.error('No store credentials (KV_REST_API_URL / KV_REST_API_TOKEN).'); process.exit(2); }
const env = { ...process.env, VERCEL_ENV: 'production' };
const raw = upstashStore(cfg);
const store = quoteStore(raw, env);
await store.logAccess({ at: new Date().toISOString(), by, reason, what: { leads: [id], dbga: args.includes('--send') ? 'send' : 'status' } });
const record = await store.getLead(id);
if (!record) { console.error('No such lead.'); process.exit(1); }
console.log(JSON.stringify({ lead: id, submittedAt: record.submittedAt, funnel: record.funnel, dbga: record.dbga ?? null }, null, 2));
if (!args.includes('--send')) process.exit(0);
const status = record.dbga?.status;
if (status === 'delivered') { console.error('Already delivered to DBGA. Nothing sent.'); process.exit(1); }
if (status === 'ambiguous' && !args.includes('--after-checking-dbga')) {
  console.error('The earlier attempt was ambiguous: the lead may already be in DBGA. Check DBGA first, then add --after-checking-dbga.');
  process.exit(1);
}
let rates = [];
try { const loaded = await loadRateEngine(raw, env); rates = priceCategories(loaded.engine, record.quoteAtSubmission, record.funnel); } catch {}
const iso = new Date().toISOString();
const r = await postToDbga(env, dbgaFields(record, rates));
record.dbga = { ...r, at: iso, auto: false, by, previous: record.dbga ?? null };
await store.putLead(id, record);
await store.event(id, { at: iso, type: `dbga-${r.status}`, manual: true, by, http: r.http ?? null, uid: r.uid ?? null, error: r.error ?? null });
console.log(JSON.stringify({ result: r }, null, 2));
