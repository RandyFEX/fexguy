// Live Connect V2.3–V2.6 (Randy, December 2026; production approved in V2.6): on /get-rates/ and /free-quote/, 7 seconds after the
// visitor's real rates are unlocked and on screen, and only while a customer service agent is available, a centered
// invitation offers a live talk straight from the browser (Telnyx WebRTC through the Funeral Funds Dialer, which
// rings the agent's desktop and cell at once; first answer wins). The rates stay on screen during the call.
// Server side: api/live-connect.js (verified quote session only; disabled in production without owner approval).
// Nothing in the funnel waits on this script; every failure leaves the page exactly as it was.

import { jsonHeaders } from '@/scripts/quote-funnel';

type Phase = 'idle' | 'mic' | 'mic-denied' | 'connecting' | 'ringing' | 'connected' | 'declined' | 'unanswered' | 'failed' | 'ended';
type RtcCall = { id: string; state: string; direction: 'inbound' | 'outbound'; answer: () => unknown; hangup: () => unknown; muteAudio: () => void; unmuteAudio: () => void };
type QxQuote = { name: string; price: number; coverage?: number };

const PHONE = '888-862-9456';
const TEL = 'tel:+18888629456';
const DELAY_MS = 7_000;
const ACTIVE: Phase[] = ['mic', 'connecting', 'ringing', 'connected'];
const DONE: Phase[] = ['declined', 'unanswered', 'failed', 'ended'];

// Only the quote pages (not /apply/); the server refuses it in production unless the owner turns it on.
// Quote Funnel V3.0 trial (preview, ?preview=v3): the trial runs its own simulated invitation; no real presence or calls.
const results = document.querySelector('[data-live-connect]') && document.documentElement.dataset.ffTrial !== 'v3' ? document.querySelector<HTMLElement>('.qf-results') : null;
if (results) init(results);

function init(results: HTMLElement) {
  let profile: Record<string, unknown> = {};
  let started = false;
  let openAt = 0;
  let available = false;
  let invited = false;
  let shown = false;
  let dismissed = false;
  let disabled = false;

  window.addEventListener('ff:lc-quotes', (e) => {
    const d = (e as CustomEvent).detail ?? {};
    const quotes = ((d.quotes ?? []) as QxQuote[]).filter((q) => q.price > 0).sort((a, b) => a.price - b.price);
    profile = { age: d.age, gender: d.gender, tobacco: d.tobacco === true ? 'Tobacco' : d.tobacco === false ? 'Non-tobacco' : undefined, coverage: d.coverage, quotes: quotes.slice(0, 3).map((q) => ({ carrier: q.name, plan: '', monthly: q.price })) };
  });

  const ratesVisible = () => results.dataset.gate === 'open' && !results.hidden;
  const check = () => { if (!started && ratesVisible()) start(); };
  new MutationObserver(check).observe(results, { attributes: true, attributeFilter: ['data-gate', 'hidden'] });
  check();

  const call = createLiveCall();
  const phase = () => call.phase();

  function start() {
    started = true;
    openAt = Date.now();
    void beat(true);
    setInterval(() => { if (!disabled && !ACTIVE.includes(phase())) void beat(); }, 8000);
    setInterval(() => { if (!disabled && ACTIVE.includes(phase())) void beat(); }, 2000);
    // At 7 seconds the latest availability answer decides at once (no wait for another request); a fresh check follows.
    setTimeout(() => { if (disabled) return; maybeInvite(); void beat(); }, DELAY_MS);
  }

  async function beat(first = false) {
    const r = await api('presence', { profile }).catch(() => null);
    if (!r?.ok) return; // retried on the next heartbeat
    if (r.j.disabled) { disabled = true; return; }
    if (first) void api('event', { event: 'quote' }).catch(() => null);
    available = !!r.j.available;
    const wasInvited = invited;
    invited = !!r.j.invited;
    if (invited && !wasInvited) dismissed = false; // an agent's personal invitation shows again
    call.applyPresence(r.j);
    maybeInvite();
  }

  function maybeInvite() {
    const due = (available && Date.now() - openAt >= DELAY_MS) || invited;
    if (due && !dismissed && phase() === 'idle' && ratesVisible() && !modal.isConnected) {
      showModal();
      if (!shown) { shown = true; void api('event', { event: 'invite_shown' }).catch(() => null); }
    }
    if (!due && modal.isConnected && !invited && !available) hideModal();
  }

  // ---- Invitation ----
  injectStyles();
  const modal = el('div', 'ff-lc-overlay');
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', 'ff-lc-title');
  modal.innerHTML = `
    <div class="ff-lc-card" tabindex="-1">
      <button class="ff-lc-close" type="button" aria-label="Close" data-lc-close>
        <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none" /></svg>
      </button>
      <span class="ff-lc-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Zm0 0a9 9 0 1 1 18 0m0 0v5a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3Z"/><path d="M21 16v2a4 4 0 0 1-4 4h-5"/></svg>
      </span>
      <p class="ff-lc-avail"><span class="ff-lc-dot" aria-hidden="true"></span>Live Customer Service Available</p>
      <h2 class="ff-lc-title" id="ff-lc-title">Which of These Plans Is Best for You?</h2>
      <p class="ff-lc-sub">We've identified a potential match for your age and budget.</p>
      <button class="ff-lc-cta" type="button" data-lc-talk>
        <span class="ff-lc-cta__main">Connect With Customer Service Now</span>
        <span class="ff-lc-cta__small">No dialing required, just click here and talk.</span>
      </button>
      <button class="ff-lc-continue" type="button" data-lc-continue>Continue Viewing Rates</button>
    </div>`;
  modal.addEventListener('click', (e) => { if (e.target === modal) dismiss(); });
  modal.querySelector('[data-lc-close]')!.addEventListener('click', dismiss);
  modal.querySelector('[data-lc-continue]')!.addEventListener('click', dismiss);
  modal.querySelector('[data-lc-talk]')!.addEventListener('click', () => { hideModal(); void call.talkNow(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.isConnected) dismiss(); });

  function showModal() { document.body.appendChild(modal); modal.querySelector<HTMLElement>('.ff-lc-card')?.focus({ preventScroll: true }); }
  function hideModal() { modal.remove(); }
  function dismiss() { dismissed = true; hideModal(); }

}

async function api(action: string, extra: Record<string, unknown> = {}) {
  const r = await fetch('/api/live-connect/', { method: 'POST', headers: jsonHeaders(), credentials: 'same-origin', cache: 'no-store', body: JSON.stringify({ action, ...extra }) });
  return { ok: r.ok, status: r.status, j: (await r.json().catch(() => ({}))) as Record<string, any> };
}

/** Presence for this verified quote session (V6.1 preview reuses it): available only when the agent is logged in AND available. */
export async function livePresence(profile: Record<string, unknown> = {}): Promise<'available' | 'unavailable'> {
  const r = await api('presence', { profile }).catch(() => null);
  return r?.ok && !r.j.disabled && r.j.available ? 'available' : 'unavailable';
}

/** The real browser call (Telnyx WebRTC through the Dialer) and its status bar; shared by the invitation and V6.1. */
export function createLiveCall(opts: { poll?: () => Record<string, unknown> } = {}) {
  let phase: Phase = 'idle';
  let callId: string | null = null;
  let since = 0;
  let muted = false;
  let rtc: { disconnect: () => void } | null = null;
  let local: RtcCall | null = null;
  let ring: ReturnType<typeof tone> | null = null;
  setInterval(() => { if (phase === 'connected') render(); }, 1000);
  // V6.1: a page without the invitation's heartbeat follows the call state itself (every 2 s while a call is active).
  if (opts.poll) setInterval(() => { if (ACTIVE.includes(phase)) void api('presence', { profile: opts.poll!() }).then((r) => { if (r.ok) applyPresence(r.j); }).catch(() => null); }, 2000);
  window.addEventListener('pagehide', () => {
    if (callId) fetch('/api/live-connect/', { method: 'POST', headers: jsonHeaders(), credentials: 'same-origin', keepalive: true, body: JSON.stringify({ action: 'hangup', callId }) }).catch(() => {});
  });
  function applyPresence(j: Record<string, any>) {
    const st = j.call?.state as string | undefined;
    if (st && callId && j.call.id === callId) {
      if (st === 'ringing' && phase === 'connecting') { setPhase('ringing'); ring?.start(); }
      if (st === 'connected' && phase !== 'connected') { ring?.stop(); since = Date.now(); setPhase('connected'); }
      if (DONE.includes(st as Phase) && ACTIVE.includes(phase)) { cleanup(); setPhase(st as Phase); }
    }
  }

  const bar = el('div', 'ff-lc-bar');
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  const audio = document.createElement('audio');
  audio.id = 'ff-lc-remote-audio';
  audio.autoplay = true;
  audio.setAttribute('playsinline', '');
  document.body.appendChild(audio);

  function setPhase(p: Phase) { phase = p; render(); }
  function render() {
    if (phase === 'idle') { bar.remove(); return; }
    const secs = since ? Math.floor((Date.now() - since) / 1000) : 0;
    const msg: Record<Phase, string> = {
      idle: '',
      mic: 'Please allow microphone access so you can talk with customer service.',
      'mic-denied': `Microphone access is blocked. Allow it in your browser settings, or call us at ${PHONE}.`, // V2.6 exact copy
      connecting: 'Connecting you with customer service...',
      ringing: 'Ringing customer service...',
      connected: `Connected with customer service · ${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`,
      declined: `Customer service could not answer just now. Please call us at ${PHONE}.`,
      unanswered: `Customer service could not answer just now. Please call us at ${PHONE}.`,
      failed: `We could not connect the call. Please call us at ${PHONE}.`,
      ended: 'Your call has ended. Thank you!',
    };
    const live = ACTIVE.includes(phase) && phase !== 'mic';
    bar.innerHTML = `
      <span class="ff-lc-bar__dot${phase === 'connected' ? ' is-on' : ''}" aria-hidden="true"></span>
      <span class="ff-lc-bar__msg">${msg[phase]}</span>
      <span class="ff-lc-bar__btns">
        ${phase === 'connected' ? `<button type="button" class="ff-lc-bar__btn" data-lc-mute>${muted ? 'Unmute' : 'Mute'}</button>` : ''}
        ${live ? '<button type="button" class="ff-lc-bar__btn ff-lc-bar__end" data-lc-end>End Call</button>' : ''}
        ${DONE.includes(phase) || phase === 'mic-denied' ? `<a class="ff-lc-bar__btn" href="${TEL}">Call ${PHONE}</a><button type="button" class="ff-lc-bar__btn" data-lc-hide aria-label="Close">Close</button>` : ''}
      </span>`;
    bar.querySelector('[data-lc-mute]')?.addEventListener('click', toggleMute);
    bar.querySelector('[data-lc-end]')?.addEventListener('click', hangUp);
    bar.querySelector('[data-lc-hide]')?.addEventListener('click', () => setPhase('idle'));
    if (!bar.isConnected) document.body.appendChild(bar);
  }

  function cleanup() {
    ring?.stop();
    try { local?.hangup(); } catch { /* already ended */ }
    local = null;
    try { rtc?.disconnect(); } catch { /* ignore */ }
    rtc = null;
    callId = null;
    muted = false;
  }

  async function talkNow() {
    // V2.6: the browser's own microphone request starts first, directly from the click.
    const mic = askMicrophone();
    void api('event', { event: 'click' }).catch(() => null);
    try { ring ??= tone(); } catch { ring = null; } // created inside the click (browser audio rules)
    setPhase('mic');
    const m = await mic;
    void api('event', { event: m === 'ok' ? 'mic_granted' : 'mic_denied' }).catch(() => null);
    if (m !== 'ok') { setPhase(m === 'denied' ? 'mic-denied' : 'failed'); return; }
    setPhase('connecting');
    const t = await api('token').catch(() => null);
    if (!t?.ok || !t.j.token) { setPhase(t?.status === 409 ? 'unanswered' : 'failed'); return; }
    let placed = false;
    const fail = setTimeout(() => { if (!placed) { cleanup(); setPhase('failed'); } }, 15000);
    try {
      const { TelnyxRTC } = await import('@telnyx/webrtc');
      const c = new TelnyxRTC({ login_token: t.j.token });
      c.remoteElement = 'ff-lc-remote-audio';
      rtc = c as unknown as { disconnect: () => void };
      c.on('telnyx.notification', (n: { type?: string; call?: RtcCall }) => {
        const call = n.call;
        if (n.type !== 'callUpdate' || !call) return;
        // Customer service's line calls this browser: answer it automatically (the visitor just asked to talk).
        if (call.direction === 'inbound' && call.state === 'ringing' && !local) { local = call; void call.answer(); }
        if (['hangup', 'destroy'].includes(call.state) && local?.id === call.id) local = null;
      });
      const onError = () => { if (!placed || phase === 'connecting') { clearTimeout(fail); cleanup(); setPhase('failed'); } };
      c.on('telnyx.error', onError);
      c.on('telnyx.socket.close', onError);
      c.on('telnyx.ready', async () => {
        if (placed) return;
        placed = true;
        clearTimeout(fail);
        const r = await api('call').catch(() => null);
        if (!r?.ok) { cleanup(); setPhase(r?.j.reason === 'failed' || !r ? 'failed' : 'unanswered'); return; }
        callId = r.j.callId;
      });
      c.connect();
    } catch {
      clearTimeout(fail);
      cleanup();
      setPhase('failed');
    }
  }
  function hangUp() { if (callId) void api('hangup', { callId }).catch(() => null); cleanup(); setPhase('ended'); }
  function toggleMute() { if (!local) return; if (muted) local.unmuteAudio(); else local.muteAudio(); muted = !muted; render(); }
  return { talkNow, applyPresence, phase: () => phase };
}

function el(tag: string, cls: string) { const e = document.createElement(tag); e.className = cls; return e; }

/** Microphone permission, asked from the click itself (tracks released at once; the call opens its own). */
export async function askMicrophone(): Promise<'ok' | 'denied' | 'error'> {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
    return 'ok';
  } catch (e) {
    const n = (e as { name?: string })?.name;
    return n === 'NotAllowedError' || n === 'SecurityError' || n === 'PermissionDeniedError' ? 'denied' : 'error';
  }
}

/** US ringback (440+480 Hz, 2 s on / 4 s off), Web Audio (no files). Created from the click. */
export function tone() {
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
  for (const f of [440, 480]) { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(gain); o.start(); }
  let playing = false; let timer: ReturnType<typeof setTimeout> | null = null;
  const cycle = () => { gain.gain.value = 0.08; timer = setTimeout(() => { gain.gain.value = 0; timer = setTimeout(cycle, 4000); }, 2000); };
  return {
    start() { if (playing) return; playing = true; ctx.resume().catch(() => null); cycle(); },
    stop() { playing = false; if (timer) clearTimeout(timer); timer = null; gain.gain.value = 0; },
  };
}

export function injectStyles() {
  const s = document.createElement('style');
  s.textContent = `
  @keyframes ff-lc-fade { from { opacity: 0; } to { opacity: 1; } }
  .ff-lc-overlay { position: fixed; inset: 0; z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 1rem; background: rgb(107 114 128 / 0.25); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); animation: ff-lc-fade 250ms ease-out both; }
  .ff-lc-card { position: relative; width: 100%; max-width: 28rem; padding: 2rem 1.5rem 1.25rem; outline: none; border-radius: 1rem; background: #fff; box-shadow: 0 10px 30px rgb(0 0 0 / 0.15); text-align: center; color: #1f2937; font-family: var(--font-sans, system-ui, sans-serif); }
  .ff-lc-close { position: absolute; top: 0.5rem; right: 0.5rem; display: inline-flex; align-items: center; justify-content: center; width: 2.75rem; height: 2.75rem; padding: 0; border: 0; border-radius: 50%; background: transparent; color: #fff; cursor: pointer; }
  .ff-lc-close::before { content: ''; position: absolute; width: 1.375rem; height: 1.375rem; box-sizing: border-box; border: 1px solid #fff; border-radius: 50%; background: #1f2926; }
  .ff-lc-close svg { position: relative; }
  .ff-lc-close:hover { filter: brightness(0.9); }
  .ff-lc-icon { display: inline-flex; align-items: center; justify-content: center; width: 4rem; height: 4rem; border-radius: 50%; background: #173F35; color: #fff; }
  .ff-lc-avail { display: flex; align-items: center; justify-content: center; gap: 0.5rem; margin: 0.875rem 0 0; font-size: 0.9375rem; font-weight: 600; color: #173F35; }
  .ff-lc-dot { width: 0.625rem; height: 0.625rem; border-radius: 50%; background: #16a34a; box-shadow: 0 0 0 3px rgb(22 163 74 / 0.2); }
  .ff-lc-title { margin: 0.75rem 0 0; font-size: 1.5rem; line-height: 1.2; font-weight: 800; color: #111827; }
  .ff-lc-sub { margin: 0.5rem 0 0; font-size: 1rem; line-height: 1.4; color: #4b5563; }
  .ff-lc-cta { display: flex; flex-direction: column; align-items: center; gap: 0.25rem; width: 100%; margin-top: 1.25rem; padding: 0.875rem 1rem; border: 0; border-radius: 0.625rem; background: #173F35; color: #fff; cursor: pointer; }
  .ff-lc-cta:hover { filter: brightness(1.15); }
  .ff-lc-cta__main { font-size: 1.25rem; line-height: 1.2; font-weight: 800; }
  .ff-lc-cta__small { font-size: 0.875rem; line-height: 1.3; font-weight: 400; opacity: 0.95; }
  .ff-lc-continue { margin-top: 0.75rem; padding: 0.625rem 1rem; min-height: 2.75rem; border: 0; background: transparent; color: #374151; font-size: 1rem; font-weight: 600; text-decoration: underline; cursor: pointer; }
  .ff-lc-bar { position: fixed; left: 50%; bottom: max(0.75rem, env(safe-area-inset-bottom)); transform: translateX(-50%); z-index: 999; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.5rem 0.75rem; width: calc(100% - 1.5rem); max-width: 40rem; padding: 0.75rem 1rem; border-radius: 0.75rem; background: #173F35; color: #fff; box-shadow: 0 8px 24px rgb(0 0 0 / 0.2); font-family: var(--font-sans, system-ui, sans-serif); font-size: 1rem; animation: ff-lc-fade 250ms ease-out both; }
  .ff-lc-bar__dot { width: 0.625rem; height: 0.625rem; border-radius: 50%; background: #9ca3af; flex: none; }
  .ff-lc-bar__dot.is-on { background: #4ade80; }
  .ff-lc-bar__msg { flex: 1 1 14rem; font-weight: 600; }
  .ff-lc-bar__btns { display: flex; gap: 0.5rem; }
  .ff-lc-bar__btn { display: inline-flex; align-items: center; min-height: 2.75rem; padding: 0 0.875rem; border: 1px solid rgb(255 255 255 / 0.6); border-radius: 0.5rem; background: transparent; color: #fff; font: inherit; font-weight: 700; text-decoration: none; cursor: pointer; }
  .ff-lc-bar__end { background: #B91C1C; border-color: #B91C1C; }
  `;
  document.head.appendChild(s);
}
