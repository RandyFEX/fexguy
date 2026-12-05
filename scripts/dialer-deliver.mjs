#!/usr/bin/env node
// Funeral Funds Dialer recovery (Website-to-Dialer Integration V1.0): shows a lead's dialer delivery and,
// only with --send, re-sends it. Automatic delivery happens once at SEE MY RATES (server/quote/dialer.js).
// Re-sending is safe: the Idempotency-Key is the website lead id, so a lead the dialer already holds is
// answered "duplicate" and never created twice.
//
//   node scripts/dialer-deliver.mjs --lead <id> --by <name> --reason <why>          show the status
//   node scripts/dialer-deliver.mjs --lead <id> --by <name> --reason <why> --send   re-send a failed or never-sent lead
//
// Needs KV_REST_API_URL / KV_REST_API_TOKEN, and FFD_LEAD_INTAKE_URL / FFD_LEAD_INTAKE_SIGNING_SECRET
// (+ FFD_VERCEL_BYPASS_SECRET for a protected deployment) for --send. Reading is access-logged like
// scripts/quote-evidence.mjs. Never prints secrets or the payload.
import { redisConfig, upstashStore } from '../server/health-search/stores.js';
import { quoteStore } from '../server/quote/store.js';
import { dialerPayload, postToDialer } from '../server/quote/dialer.js';
import { displayedCoverage } from '../server/quote/crm.js';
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
const env = { ...process.env, VERCEL_ENV: process.env.VERCEL_ENV || 'production' };
const raw = upstashStore(cfg);
const store = quoteStore(raw, env);
await store.logAccess({ at: new Date().toISOString(), by, reason, what: { leads: [id], dialer: args.includes('--send') ? 'send' : 'status' } });
const record = await store.getLead(id);
if (!record) { console.error('No such lead.'); process.exit(1); }
console.log(JSON.stringify({ lead: id, submittedAt: record.submittedAt, funnel: record.funnel, dialer: record.dialer ?? null }, null, 2));
if (!args.includes('--send')) process.exit(0);
if (['delivered', 'duplicate'].includes(record.dialer?.status)) { console.error('Already accepted by the dialer. Nothing sent.'); process.exit(1); }
let displayed = null;
try { const loaded = await loadRateEngine(raw, env); displayed = displayedCoverage(record.quoteAtSubmission, priceCategories(loaded.engine, record.quoteAtSubmission, record.funnel)); } catch {}
const iso = new Date().toISOString();
const r = await postToDialer(env, dialerPayload(record, displayed), record.leadId);
record.dialer = { ...r, at: iso, attempts: (record.dialer?.attempts ?? 0) + 1, auto: false, by, previous: record.dialer ?? null };
await store.putLead(id, record);
await store.event(id, { at: iso, type: `dialer-${r.status}`, manual: true, by, http: r.http ?? null, error: r.error ?? null });
console.log(JSON.stringify({ result: r }, null, 2));
