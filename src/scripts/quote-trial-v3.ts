// Quote Funnel V3.0 TRIAL (Randy, December 2026): PREVIEW BUILDS ONLY, /get-rates/?preview=v3 (or /free-quote/?preview=v3).
// After the "Creating 13 Personalized Quotes" sequence the 13 rates open unblurred (quote-access.ts, opts.v3). Seven
// seconds later: the Live Connect invitation (agent available) or the quote confirmation window (agent unavailable).
// SIMULATED: agent availability, ringing outcome and the confirmation text (trial controls, bottom left). The browser's
// real microphone permission request is used; no call is placed, no text is sent and no lead is created or changed.
import { quoteRef } from '@/scripts/quote-access';
import { askMicrophone, tone, injectStyles } from '@/scripts/live-connect';
import { toE164US } from '../../server/quote/phone.js';

type Agent = 'answers' | 'noanswer' | 'unavailable';
type Settings = { agent: Agent; sms: 'yes' | 'no' };
const KEY = 'ff:trial-v3';
const VIEW_MS = 7_000;
/** About four US ring cycles (2 s on / 4 s off). The dialer's real mechanism is Telnyx timeout_secs per ring leg. */
const RING_MS = 24_000;
const ANSWER_MS = 7_000;
const SAMPLE_PHONE = '(214) 555-0148'; // fictional (555-01xx is reserved for fiction)

const settings = (): Settings => {
  try { return { agent: 'answers', sms: 'no', ...JSON.parse(sessionStorage.getItem(KEY) ?? '{}') }; } catch { return { agent: 'answers', sms: 'no' }; }
};
const fmt = (raw: string) => { const d = raw.replace(/\D/g, '').slice(-10); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : raw; };

/** The sample prospect shown in the trial (the server's preview sample quote supplies age, gender and tobacco). */
export function trialProspect(_age: number) { return { name: 'Sample Prospect', phone: SAMPLE_PHONE, state: 'Texas' }; }

export function startTrialV3(callback: string, visitorPhone?: string) {
  const s = settings();
  const age = Number((document.querySelector('[data-qx-sum="Age"]')?.textContent ?? '').replace(/\D/g, '')) || 0;
  const confirm = document.querySelector<HTMLElement>('[data-qt-confirm]')!;
  const panel = document.querySelector<HTMLElement>('[data-qt-panel]')!;
  const log = (t: string) => { const li = document.createElement('li'); li.textContent = t; panel.querySelector('[data-qt-log]')!.appendChild(li); };
  injectStyles();
  // V3.3 trial-only overrides of the approved Live Connect modal (the production modal is untouched).
  if (!document.getElementById('qt-lc-styles')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'qt-lc-styles', textContent: `
    .qt-lc.ff-lc-overlay { -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px); }
    .qt-lc .qt-lc-sub { font-size: 1.25rem; font-weight: 800; color: #111111; text-align: center; }
    .qt-lc .qt-lc-cta { background: #FF9900; color: #111111; }
    .qt-lc .qt-lc-main { display: flex; align-items: center; justify-content: center; gap: 0.5rem; }
    .qt-lc .qt-lc-phone { flex: none; color: #111111; }
    .qt-lc .qt-lc-cta .ff-lc-cta__small { color: #111111; opacity: 1; font-weight: 400; margin-top: 0.125rem; }
    .qt-lc .qt-lc-head { display: flex; align-items: center; justify-content: center; gap: 0.75rem; margin: 0.25rem auto 0; }
    .qt-lc .qt-lc-photo { flex: none; width: 56px; height: 56px; border-radius: 50%; object-fit: cover; }
    .qt-lc .qt-lc-who { text-align: left; }
    .qt-lc .qt-lc-name { margin: 0; font-size: 1.0625rem; line-height: 1.25; font-weight: 800; color: #111111; }
    .qt-lc .qt-lc-avail { justify-content: flex-start; margin: 0.125rem 0 0; }
    .qt-lc .qt-lc-qa { margin-top: 0.875rem; display: grid; gap: 0.5rem; }
    .qt-lc .qt-lc-qa p { margin: 0; font-size: 0.9375rem; line-height: 1.4; text-align: center; }
    .qt-lc .qt-lc-qa strong { font-weight: 700; color: #173F35; }
    .qt-lc .qt-lc-qa span { font-weight: 400; color: #A52222; }
    .qt-lc .ff-lc-card[hidden] { display: none; }
    .qt-lc .qt-why { text-align: center; background: #fff; }
    .qt-lc .qt-why-title { margin: 0; font-size: 1.5rem; line-height: 1.2; font-weight: 800; color: #173F35; }
    .qt-lc .qt-why-photo { display: block; width: 96px; height: 96px; margin: 0.75rem auto 0; border-radius: 50%; object-fit: cover; }
    .qt-lc .qt-why-p { margin: 0.75rem 0 0; font-size: 1rem; line-height: 1.45; font-weight: 400; color: #111111; }
    .qt-lc .qt-why-last { font-weight: 700; color: #173F35; }
    .qt-lc .qt-why-btn { display: block; width: 100%; margin-top: 1.125rem; padding: 0.875rem 1rem; border: 0; border-radius: 0.625rem; background: #173F35; color: #fff; font-size: 1.125rem; font-weight: 800; text-align: center; cursor: pointer; }
    .qt-lc .qt-conn-title { margin: 0.875rem 0 0; font-size: 1.375rem; line-height: 1.2; font-weight: 800; color: #173F35; text-align: center; }
    .qt-lc .ff-lc-card { max-height: calc(100dvh - 2rem); overflow-y: auto; }
    .qt-lc .qt-why .qt-lc-qa { margin-top: 0.875rem; }
    .qt-lc .qt-conn .qt-conn-title { margin-top: 0.5rem; }
    .qt-lc .qt-conn .qt-conn-spin { display: block; width: 2.25rem; height: 2.25rem; margin: 1rem auto 0; border-width: 4px; }
    .qt-lc .qt-conn-mic p { margin: 0.25rem 0 0; }
    .qt-lc .qt-conn-arrow { display: block; margin: 0.75rem auto 0; animation: qt-arrow-pulse 0.7s ease-in-out infinite alternate; }
    @keyframes qt-arrow-pulse { from { transform: translateY(4px) scale(0.92); opacity: 0.75; } to { transform: translateY(-6px) scale(1.08); opacity: 1; } }
    html[data-ff-trial='v3'] .ff-lc-bar__end { background: #456B60; border-color: #456B60; }
    @media (prefers-reduced-motion: reduce) { .qt-lc .qt-conn-arrow { animation-duration: 1.6s; } }
    .qt-lc .qt-conn-status { display: flex; align-items: center; justify-content: center; gap: 0.5rem; margin: 0.5rem 0 0; font-size: 1rem; color: #111111; }
    .qt-lc .qt-conn-spin { flex: none; width: 1.125rem; height: 1.125rem; border: 3px solid #D1E7DD; border-top-color: #173F35; border-radius: 50%; animation: qt-spin 0.9s linear infinite; }
    @keyframes qt-spin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .qt-lc .qt-conn-spin { animation-duration: 2.4s; } }
    .qt-lc .qt-conn-mic { margin: 0; font-size: 1.0625rem; line-height: 1.4; font-weight: 700; color: #111111; text-align: center; }
    .qt-lc .qt-conn-mic[hidden] { display: none; }
    .qt-lc .ff-lc-continue { margin-top: 0.5rem; font-size: 0.875rem; font-weight: 400; color: #777777; }
  ` }));
  document.body.append(confirm, panel); // outside the results (no stacking or blur from the page)

  // ---- Trial controls (outside the customer design) ----
  panel.hidden = false;
  panel.querySelector<HTMLInputElement>(`input[name="qt-agent"][value="${s.agent}"]`)!.checked = true;
  panel.querySelector<HTMLInputElement>(`input[name="qt-sms"][value="${s.sms}"]`)!.checked = true;
  panel.querySelector('[data-qt-restart]')!.addEventListener('click', () => {
    const v = (n: string) => panel.querySelector<HTMLInputElement>(`input[name="${n}"]:checked`)!.value;
    sessionStorage.setItem(KEY, JSON.stringify({ agent: v('qt-agent'), sms: v('qt-sms') }));
    location.assign(`${location.pathname}?preview=v3`);
  });
  panel.querySelector('[data-qt-open]')!.addEventListener('click', () => { if (invite.isConnected) dismiss(); openConfirm(false); });
  log(`Rates visible (13 unblurred). Agent: ${s.agent}; SMS: ${s.sms === 'yes' ? 'previously opted in' : 'not opted in'}.`);

  let modalOpen = false;
  // ---- 7 seconds of rate viewing, then exactly one window ----
  // V3.2: the 7 seconds start only once all 13 unblurred cards are rendered and on screen (scroll settled).
  whenRatesVisible(() => { log('All 13 unblurred rates visible: 7-second viewing timer started.'); setTimeout(() => {
    if (modalOpen) return;
    if (s.agent === 'unavailable') { log('Agent unavailable: invitation skipped, confirmation window shown.'); openConfirm(false); }
    else { log('Agent available: Live Connect invitation shown.'); openInvite(); }
  }, VIEW_MS); });

  // ---- Live Connect invitation (the approved Live Connect modal and styles; V3.0 wording) ----
  const invite = document.createElement('div');
  invite.className = 'ff-lc-overlay qt-lc';
  invite.setAttribute('role', 'dialog');
  invite.setAttribute('aria-modal', 'true');
  invite.setAttribute('aria-labelledby', 'qt-why-title');
  invite.innerHTML = `
    <div class="ff-lc-card qt-why" tabindex="-1" data-qt-why>
      <h2 class="qt-why-title" id="qt-why-title">Why Choose Funeral Funds?</h2>
      <img class="qt-why-photo" src="/images/randy/randy-vandervaate-240.jpg" width="96" height="96" alt="Randy VanderVaate" />
      <p class="qt-why-p">At 62 years old, Randy is a senior just like you. He understands what it's like to live on a budget and make every dollar count.</p>
      <p class="qt-why-p">With over 11 years of life insurance experience, Randy sees you as a person who needs help, not just another commission check.</p>
      <p class="qt-why-p qt-why-last">You deserve an agent who understands that family comes first, but it's just got to fit in your budget.</p>
      <div class="qt-lc-qa">
        <p><strong>Can I get approved if I don't have money now?</strong> <span>Yes, with our delayed payment program.</span></p>
        <p><strong>Should I choose the cheapest plan?</strong> <span>Yes, if I can get you qualified for it.</span></p>
        <p><strong>Do I have to sign up today?</strong> <span>No, let's find out what you qualify for first.</span></p>
      </div>
      <button class="qt-why-btn" type="button" data-qt-why-next>Connect With Randy to Qualify</button>
    </div>
    <div class="ff-lc-card qt-conn" tabindex="-1" data-qt-stage2 hidden>
      <button class="ff-lc-close" type="button" aria-label="Close" data-lc-close>
        <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none" /></svg>
      </button>
      <h2 class="qt-conn-title" id="qt-lc-title">Connecting With Randy</h2>
      <span class="qt-conn-spin" role="status" aria-label="Connecting"></span>
      <div class="qt-conn-mic" data-qt-conn-mic hidden>
        <svg class="qt-conn-arrow" viewBox="0 0 24 24" width="44" height="44" aria-hidden="true" focusable="false"><path fill="#FF9900" stroke="#111111" stroke-width="1" stroke-linejoin="round" d="M12 2 3 12h5.5v10h7V12H21z"/></svg>
        <p>Please allow microphone access so we can speak with you directly.</p>
      </div>
      <button class="ff-lc-continue" type="button" data-lc-continue>Cancel Connection</button>
    </div>`;
  // V3.8: one overlay, two stages. Stage One (trust) has no dismissal; Continue swaps to Stage Two inside the same blurred overlay.
  const why = invite.querySelector<HTMLElement>('[data-qt-why]')!;
  const stage2 = invite.querySelector<HTMLElement>('[data-qt-stage2]')!;
  const inStageOne = () => !why.hidden;
  const openInvite = () => { modalOpen = true; why.hidden = false; stage2.hidden = true; invite.setAttribute('aria-labelledby', 'qt-why-title'); document.body.appendChild(invite); why.focus({ preventScroll: true }); };
  invite.querySelector('[data-qt-why-next]')!.addEventListener('click', () => {
    // V3.9: this click is the call request. The microphone request and ringback start inside it (user gesture); no second button.
    why.hidden = true; stage2.hidden = false; invite.setAttribute('aria-labelledby', 'qt-lc-title'); stage2.focus({ preventScroll: true });
    log('Connect With Randy to Qualify: connecting screen shown; connection started.');
    void talk();
  });
  function closeInvite() { if (invite.isConnected) { invite.remove(); modalOpen = false; } }
  const dismiss = () => {
    const pending = attempt > 0 && !settled;
    attempt++; settled = true; stopCall(); bar.remove(); closeInvite();
    log(pending ? 'Connection cancelled by prospect: no call will connect; rates unblurred.' : 'Window dismissed: rates stay unblurred.');
  };
  invite.addEventListener('click', (e) => { if (e.target === invite && !inStageOne()) dismiss(); });
  invite.querySelector('[data-lc-close]')!.addEventListener('click', dismiss);
  invite.querySelector('[data-lc-continue]')!.addEventListener('click', dismiss);

  // ---- Call (the existing Live Connect status bar; the ringing outcome is SIMULATED) ----
  const bar = document.createElement('div');
  bar.className = 'ff-lc-bar';
  bar.setAttribute('role', 'status');
  bar.setAttribute('aria-live', 'polite');
  const PHONE = '888-862-9456', TEL = 'tel:+18888629456'; // live-connect.ts fallback (unchanged)
  let ring: ReturnType<typeof tone> | null = null;
  let timers: number[] = [];
  const setBar = (msg: string, btns = '') => { bar.innerHTML = `<span class="ff-lc-bar__dot" aria-hidden="true"></span><span class="ff-lc-bar__msg">${msg}</span><span class="ff-lc-bar__btns">${btns}</span>`; if (!bar.isConnected) document.body.appendChild(bar); };
  const endBtn = '<button type="button" class="ff-lc-bar__btn ff-lc-bar__end" data-lc-end>End Call</button>';
  bar.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t.closest('[data-lc-end]')) { stopCall(); setBar('Your call has ended. Thank you!', '<button type="button" class="ff-lc-bar__btn" data-lc-hide>Close</button>'); log('Call ended by prospect.'); }
    if (t.closest('[data-lc-hide]')) bar.remove();
  });
  function stopCall() { ring?.stop(); timers.forEach(clearTimeout); timers = []; }
  let attempt = 0, settled = true;
  const micLine = invite.querySelector<HTMLElement>('[data-qt-conn-mic]')!;
  async function talk() {
    const my = ++attempt; settled = false;
    const live = () => my === attempt;
    const mic = askMicrophone(); // the real browser microphone request, from the click
    try { ring ??= tone(); } catch { ring = null; }
    let done = false;
    // Already granted: resolves at once and the line never shows. Otherwise the native prompt is up: ask for it.
    timers.push(window.setTimeout(() => { if (!done && live()) micLine.hidden = false; }, 300));
    const m = await mic;
    done = true; micLine.hidden = true;
    if (!live()) { log(`Microphone answer (${m}) arrived after cancellation: ignored.`); return; }
    log(`Microphone: ${m}.`);
    if (m !== 'ok') {
      settled = true; stopCall(); closeInvite();
      setBar(m === 'denied' ? `Microphone access is blocked. Allow it in your browser settings, or call us at ${PHONE}.` : `We could not connect the call. Please call us at ${PHONE}.`, `<a class="ff-lc-bar__btn" href="${TEL}">Call ${PHONE}</a><button type="button" class="ff-lc-bar__btn" data-lc-hide>Close</button>`);
      return;
    }
    timers.push(window.setTimeout(() => {
      if (!live()) return;
      ring?.start();
      log(`Simulated: agent desktop + cell ringing (${s.agent === 'answers' ? 'will answer' : `no answer after ~${RING_MS / 1000} s`}).`);
      if (s.agent === 'answers') {
        timers.push(window.setTimeout(() => {
          if (!live()) return;
          settled = true; ring?.stop(); closeInvite();
          const t0 = Date.now();
          const tick = () => { const n = Math.floor((Date.now() - t0) / 1000); setBar(`Connected with customer service · ${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`, endBtn); bar.querySelector('.ff-lc-bar__dot')?.classList.add('is-on'); };
          tick();
          timers.push(window.setInterval(tick, 1000));
          log('Simulated: agent answered (no real audio in the trial).');
        }, ANSWER_MS));
      } else {
        timers.push(window.setTimeout(() => { if (!live()) return; settled = true; stopCall(); closeInvite(); log('Simulated: unanswered. Confirmation window with the intro line.'); openConfirm(true); }, RING_MS));
      }
    }, 1500));
  }

  // ---- Quote confirmation window ----
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => confirm.querySelector<T>(q)!;
  const original = visitorPhone && toE164US(visitorPhone) ? fmt(visitorPhone) : SAMPLE_PHONE; // V4.3: the visitor's own number on the real journey
  let phone = original;
  let editing = false;
  const sms = $<HTMLInputElement>('[data-qt-sms]');
  const input = $<HTMLInputElement>('[data-qt-input]');
  const err = $('[data-qt-error]');
  const status = $('[data-qt-status]');
  const call = $<HTMLAnchorElement>('[data-qt-call]');
  call.textContent = callback;
  call.href = `tel:+1${callback.replace(/\D/g, '').slice(-10)}`;
  const priorConsent = () => s.sms === 'yes' && !editing && phone === original;
  function paint() {
    const shownPhone = editing ? input.value : phone;
    const d = shownPhone.replace(/\D/g, '');
    $('[data-qt-ref]').textContent = quoteRef(age, d.length >= 4 ? d : phone);
    $('[data-qt-phone]').textContent = phone;
    $('[data-qt-view]').hidden = editing;
    $('[data-qt-editor]').hidden = !editing;
    const have = priorConsent();
    $('[data-qt-have]').hidden = !have;
    $('[data-qt-checkrow]').hidden = have;
  }
  function openConfirm(unanswered: boolean) {
    if (!confirm.hidden) return;
    modalOpen = true;
    $('[data-qt-intro]').hidden = !unanswered;
    editing = false; err.hidden = true; status.textContent = ''; sms.checked = false;
    paint();
    confirm.hidden = false;
    $('.qt-card').focus({ preventScroll: true });
  }
  const closeConfirm = () => { confirm.hidden = true; modalOpen = false; log('Confirmation window closed: rates stay unblurred.'); };
  $('[data-qt-close]').addEventListener('click', closeConfirm);
  $('[data-qt-continue]').addEventListener('click', closeConfirm);
  confirm.addEventListener('click', (e) => { if (e.target === confirm) closeConfirm(); });
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (!confirm.hidden) closeConfirm(); else if (invite.isConnected && !inStageOne()) dismiss(); });
  $('[data-qt-edit]').addEventListener('click', () => { editing = true; input.value = phone; sms.checked = false; status.textContent = ''; paint(); input.focus(); });
  input.addEventListener('input', paint);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  $('[data-qt-submit]').addEventListener('click', submit);
  function submit() {
    if (editing) {
      if (!toE164US(input.value)) { err.textContent = 'Please enter a 10-digit US mobile number.'; err.hidden = false; input.focus(); return; }
      err.hidden = true;
      const next = fmt(input.value);
      if (next !== phone) log(`Phone corrected: ${phone} → ${next} (trial only; production would update the same lead).`);
      phone = next; editing = false;
    }
    const consent = priorConsent() ? 'existing' : sms.checked ? 'new' : null;
    const ref = quoteRef(age, phone);
    paint();
    if (!consent) { status.textContent = 'Thank you. Your phone number is confirmed.'; log(`Phone confirmed ${phone}. No SMS consent: no text.`); return; }
    status.textContent = `Thank you. Your quote confirmation number is on its way to ${phone}.`;
    if (consent === 'new') { log(`Fresh SMS authorization recorded for ${phone} (trial: not saved).`); $('[data-qt-checkrow]').hidden = true; }
    log(`SIMULATED TEXT to ${phone}: "Your Funeral Funds quote confirmation number is ${ref}. We'll follow up with you during business hours, but you're welcome to call us between 9 a.m. and 6 p.m. Central Time at ${callback}."`);
 
  }
}

function whenRatesVisible(cb: () => void) {
  let lastY = -1, still = 0;
  const tick = () => {
    const results = document.querySelector<HTMLElement>('[data-qx-results]');
    const prices = [...document.querySelectorAll<HTMLElement>('[data-qx-slot]:not([hidden]) [data-f="price"]')].filter((e) => /[1-9]/.test(e.textContent || '') && e.getClientRects().length);
    const unblurred = results?.dataset.locked !== 'true' && document.querySelector('.qf-results')?.getAttribute('data-gate') === 'open';
    const r = results?.getBoundingClientRect();
    const onScreen = !!r && r.top < innerHeight && r.bottom > 0;
    still = scrollY === lastY ? still + 1 : 0; lastY = scrollY;
    if (prices.length >= 13 && unblurred && onScreen && still >= 10) cb(); else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
