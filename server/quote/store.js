// @ts-check
// Quote-funnel storage in the private Upstash Redis (the store the Health
// Question Search and the rate tables use), namespaced by deployment so
// preview test leads never mix with production:
//
//   qe:<ns>:lead:<id>       evidence record (JSON, never expires)
//   qe:<ns>:ev:<id>         append-only event list for the lead (never expires)
//   qe:<ns>:phone:<hash>    set of lead ids for one phone (HMAC), for retrieval
//   qe:<ns>:access          append-only access log of evidence retrievals
//   qv:<ns>:<id>            pending verification (expires after 10 minutes)
//   qs:<ns>:<sid>           verified session (expires with the session)
//   ql:<ns>:...             rate-limit counters (expire with their window)
//   qf:<ns>:<id>:<what>     one-time notification flags
//
// ns = 'production' on the production deployment, 'preview' everywhere else.
// Owner test mode (server/quote/owner-test.js) uses its own ns 'owner-test',
// whose lead records and event lists expire on their own (leadTtlMs).

/** @param {Record<string, string | undefined>} env */
export const namespace = (env) => (env.VERCEL_ENV === 'production' ? 'production' : 'preview');

// KEYS: counters; ARGV: limit1, ttlMs1, limit2, ttlMs2, ...
// Increments every counter; returns the 1-based index of the first one over
// its limit, or 0.
export const COUNTERS_SCRIPT = `
local over = 0
for i = 1, #KEYS do
  local n = redis.call('INCR', KEYS[i])
  if n == 1 then redis.call('PEXPIRE', KEYS[i], ARGV[i * 2]) end
  if over == 0 and n > tonumber(ARGV[i * 2 - 1]) then over = i end
end
return over
`;
const SET_PX = `if ARGV[2] == '0' then return redis.call('SET', KEYS[1], ARGV[1]) else return redis.call('SET', KEYS[1], ARGV[1], 'PX', ARGV[2]) end`;
const SET_NX = `local r = redis.call('SET', KEYS[1], ARGV[1], 'NX') if r then return 1 else return 0 end`;
const RPUSH = `return redis.call('RPUSH', KEYS[1], ARGV[1])`;
const RPUSH_PX = `local n = redis.call('RPUSH', KEYS[1], ARGV[1]) redis.call('PEXPIRE', KEYS[1], ARGV[2]) return n`;
const LRANGE = `return redis.call('LRANGE', KEYS[1], 0, -1)`;
const SADD = `return redis.call('SADD', KEYS[1], ARGV[1])`;
const SMEMBERS = `return redis.call('SMEMBERS', KEYS[1])`;
const DEL = `return redis.call('DEL', KEYS[1])`;
// Dialer delivery outbox (Website-to-Dialer V11): an item is created once (NX) and listed in a set.
const OUTBOX_ADD = `local r = redis.call('SET', KEYS[1], ARGV[1], 'NX') if r then redis.call('SADD', KEYS[2], ARGV[2]) return 1 end return 0`;
const OUTBOX_MOVE = `redis.call('SET', KEYS[1], ARGV[1]) redis.call('SREM', KEYS[2], ARGV[2]) if KEYS[3] then redis.call('SADD', KEYS[3], ARGV[2]) end return 1`;
const SET_NX_PX = `local r = redis.call('SET', KEYS[1], ARGV[1], 'NX', 'PX', ARGV[2]) if r then return 1 else return 0 end`;
const DEL_IF = `if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end return 0`;

/**
 * @typedef {{ get(key: string): Promise<string | null>, eval(script: string, keys: string[], args: (string | number)[]): Promise<unknown> }} RawStore
 * @param {RawStore} raw @param {Record<string, string | undefined>} env
 * @param {{ ns?: string, leadTtlMs?: number }} [opts] a separate namespace (owner test mode) whose records expire
 */
export function quoteStore(raw, env, opts = {}) {
  const ns = opts.ns ?? namespace(env);
  const ttl = opts.leadTtlMs ?? 0;
  const k = {
    lead: (/** @type {string} */ id) => `qe:${ns}:lead:${id}`,
    events: (/** @type {string} */ id) => `qe:${ns}:ev:${id}`,
    phone: (/** @type {string} */ h) => `qe:${ns}:phone:${h}`,
    access: () => `qe:${ns}:access`,
    pending: (/** @type {string} */ id) => `qv:${ns}:${id}`,
    session: (/** @type {string} */ sid) => `qs:${ns}:${sid}`,
    limit: (/** @type {string} */ name) => `ql:${ns}:${name}`,
    flag: (/** @type {string} */ id, /** @type {string} */ what) => `qf:${ns}:${id}:${what}`,
    outboxItem: (/** @type {string} */ id) => `qd:${ns}:item:${id}`,
    outboxPending: () => `qd:${ns}:pending`,
    outboxAttention: () => `qd:${ns}:attention`,
    outboxLock: () => `qd:${ns}:lock`,
  };
  const getJson = async (/** @type {string} */ key) => {
    const v = await raw.get(key);
    if (!v) return null;
    try { return JSON.parse(v); } catch { return null; }
  };
  const setJson = (/** @type {string} */ key, /** @type {unknown} */ value, ttlMs = 0) => raw.eval(SET_PX, [key], [JSON.stringify(value), ttlMs]);
  return {
    ns,
    keys: k,
    /** @param {{ key: string, limit: number, windowMs: number }[]} counters returns the 1-based index of the first exceeded counter, or 0 */
    limit: async (counters) =>
      Number(await raw.eval(COUNTERS_SCRIPT, counters.map((c) => k.limit(c.key)), counters.flatMap((c) => [c.limit, c.windowMs]))),
    getLead: (/** @type {string} */ id) => getJson(k.lead(id)),
    putLead: (/** @type {string} */ id, /** @type {any} */ rec) => setJson(k.lead(id), rec, ttl),
    event: (/** @type {string} */ id, /** @type {any} */ ev) => (ttl ? raw.eval(RPUSH_PX, [k.events(id)], [JSON.stringify(ev), ttl]) : raw.eval(RPUSH, [k.events(id)], [JSON.stringify(ev)])),
    events: async (/** @type {string} */ id) => /** @type {string[]} */ ((await raw.eval(LRANGE, [k.events(id)], [])) ?? []).map((s) => JSON.parse(s)),
    indexPhone: (/** @type {string} */ hash, /** @type {string} */ id) => (ttl ? Promise.resolve(0) : raw.eval(SADD, [k.phone(hash)], [id])),
    leadsForPhone: async (/** @type {string} */ hash) => /** @type {string[]} */ ((await raw.eval(SMEMBERS, [k.phone(hash)], [])) ?? []),
    logAccess: (/** @type {any} */ entry) => raw.eval(RPUSH, [k.access()], [JSON.stringify(entry)]),
    accessLog: async () => /** @type {string[]} */ ((await raw.eval(LRANGE, [k.access()], [])) ?? []).map((s) => JSON.parse(s)),
    getPending: (/** @type {string} */ id) => getJson(k.pending(id)),
    putPending: (/** @type {string} */ id, /** @type {any} */ p, /** @type {number} */ ttlMs) => setJson(k.pending(id), p, ttlMs),
    dropPending: (/** @type {string} */ id) => raw.eval(DEL, [k.pending(id)], []),
    getSession: (/** @type {string} */ sid) => getJson(k.session(sid)),
    putSession: (/** @type {string} */ sid, /** @type {any} */ s, /** @type {number} */ ttlMs) => setJson(k.session(sid), s, ttlMs),
    dropSession: (/** @type {string} */ sid) => raw.eval(DEL, [k.session(sid)], []),
    // Dialer delivery outbox: one durable item per initial lead / update event (never expires; status kept for review).
    /** Adds the item once; false if an item with this id already exists. @param {{ id: string }} item */
    outboxAdd: async (item) => Number(await raw.eval(OUTBOX_ADD, [k.outboxItem(item.id), k.outboxPending()], [JSON.stringify(item), item.id])) === 1,
    outboxGet: (/** @type {string} */ id) => getJson(k.outboxItem(id)),
    /** Saves the item and moves it out of pending ('done') or into attention ('attention'); 'pending' keeps it listed. @param {any} item @param {'pending' | 'done' | 'attention'} to */
    outboxSave: (item, to) => (to === 'pending'
      ? setJson(k.outboxItem(item.id), item)
      : raw.eval(OUTBOX_MOVE, to === 'attention' ? [k.outboxItem(item.id), k.outboxPending(), k.outboxAttention()] : [k.outboxItem(item.id), k.outboxPending()], [JSON.stringify(item), item.id])),
    outboxPendingIds: async () => /** @type {string[]} */ ((await raw.eval(SMEMBERS, [k.outboxPending()], [])) ?? []),
    outboxAttentionIds: async () => /** @type {string[]} */ ((await raw.eval(SMEMBERS, [k.outboxAttention()], [])) ?? []),
    /** Manual recovery: back into pending (out of attention). @param {any} item */
    outboxRequeue: (item) => raw.eval(OUTBOX_MOVE, [k.outboxItem(item.id), k.outboxAttention(), k.outboxPending()], [JSON.stringify(item), item.id]),
    /** Prevents overlapping recovery runs. */
    lockOutbox: async (/** @type {string} */ holder, /** @type {number} */ ttlMs) => Number(await raw.eval(SET_NX_PX, [k.outboxLock()], [holder, ttlMs])) === 1,
    unlockOutbox: (/** @type {string} */ holder) => raw.eval(DEL_IF, [k.outboxLock()], [holder]),
    /** true the first time only */
    once: async (/** @type {string} */ id, /** @type {string} */ what) => Number(await raw.eval(SET_NX, [k.flag(id, what)], [new Date().toISOString()])) === 1,
  };
}
