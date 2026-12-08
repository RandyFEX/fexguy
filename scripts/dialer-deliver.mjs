#!/usr/bin/env node
// Funeral Funds Dialer recovery (Website-to-Dialer Integration V1.0): shows a lead's dialer delivery and,
// only with --send, re-sends it. Automatic delivery happens once at SEE MY RATES (server/quote/dialer.js).
// Re-sending is safe: the Idempotency-Key is the website lead id, so a lead the dialer already holds is
// answered "duplicate" and never created twice.
//
//   node scripts/dialer-deliver.mjs --lead <id> --by <name> --reason <why>          show the status
//   node scripts/dialer-deliver.mjs --lead <id> --by <name> --reason <why> --send   re-send a failed or never-sent lead
//   node scripts/dialer-deliver.mjs --attention --by <name> --reason <why>          list deliveries that need attention (V11)
//   node scripts/dialer-deliver.mjs --item <id> --by <name> --reason <why> --requeue   put one back for automatic delivery
// V11: automatic retries run every minute (POST /api/dialer-recovery/); rejected (400/401/422) and exhausted
// deliveries, initial leads and updates alike, wait in the attention list until fixed and requeued here.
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
const itemId = opt('--item');
if ((!id && !itemId && !args.includes('--attention')) || !by || !reason) { console.error('--lead, --item or --attention, plus --by and --reason, are required.'); process.exit(2); }
const cfg = redisConfig(process.env);
if (!cfg) { console.error('No store credentials (KV_REST_API_URL / KV_REST_API_TOKEN).'); process.exit(2); }
const env = { ...process.env, VERCEL_ENV: process.env.VERCEL_ENV || 'production' };
const raw = upstashStore(cfg);
const store = quoteStore(raw, env);
await store.logAccess({ at: new Date().toISOString(), by, reason, what: { leads: id ? [id] : [], item: itemId ?? null, dialer: args.includes('--send') ? 'send' : args.includes('--requeue') ? 'requeue' : 'status' } });
const brief = (i) => i && { id: i.id, kind: i.kind, status: i.status, attempts: i.attempts, http: i.http ?? null, error: i.error ?? null, createdAt: i.createdAt, lastAttemptAt: i.lastAttemptAt ?? null };
if (args.includes('--attention')) {
  const ids = await store.outboxAttentionIds();
  console.log(JSON.stringify({ attention: (await Promise.all(ids.map((x) => store.outboxGet(x)))).map(brief), pending: (await store.outboxPendingIds()).length }, null, 2));
  process.exit(0);
}
if (itemId) {
  const item = await store.outboxGet(itemId);
  if (!item) { console.error('No such delivery item.'); process.exit(1); }
  console.log(JSON.stringify(brief(item), null, 2));
  if (!args.includes('--requeue')) process.exit(0);
  if (['delivered', 'duplicate'].includes(item.status)) { console.error('Already accepted by the dialer. Nothing changed.'); process.exit(1); }
  await store.outboxRequeue({ ...item, status: 'pending', attempts: 0, nextAt: 0, requeuedBy: by, requeuedAt: new Date().toISOString() });
  console.log('Requeued: the next recovery run (within about a minute) delivers it.');
  process.exit(0);
}
const record = await store.getLead(id);
if (!record) { console.error('No such lead.'); process.exit(1); }
console.log(JSON.stringify({ lead: id, submittedAt: record.submittedAt, funnel: record.funnel, dialer: record.dialer ?? null }, null, 2));
if (!args.includes('--send')) process.exit(0);
if (['delivered', 'duplicate'].includes(record.dialer?.status)) { console.error('Already accepted by the dialer. Nothing sent.'); process.exit(1); }
const queued = await store.outboxGet(id);
if (queued) { console.error(`This lead is in the automatic delivery outbox (status ${queued.status}). Use --item ${id} --requeue instead.`); process.exit(1); }
let displayed = null;
try { const loaded = await loadRateEngine(raw, env); displayed = displayedCoverage(record.quoteAtSubmission, priceCategories(loaded.engine, record.quoteAtSubmission, record.funnel)); } catch {}
const iso = new Date().toISOString();
const r = await postToDialer(env, dialerPayload(record, displayed), record.leadId);
record.dialer = { ...r, at: iso, attempts: (record.dialer?.attempts ?? 0) + 1, auto: false, by, previous: record.dialer ?? null };
await store.putLead(id, record);
await store.event(id, { at: iso, type: `dialer-${r.status}`, manual: true, by, http: r.http ?? null, error: r.error ?? null });
console.log(JSON.stringify({ result: r }, null, 2));
