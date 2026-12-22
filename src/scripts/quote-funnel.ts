// Quote funnel (Quote System v2.2; v3.5 layout and cards) for /free-quote/ (moved from /final-expense-insurance-prices/ in v5.8).
//
// Steps 1-5 collect sex, age, tobacco, coverage and state, one
// per screen (they advance on their own). Step 6 takes the full name, mobile
// number; clicking SEE MY RATES under the disclosure is the consent (V3.8, no checkbox). V3.3 (Randy, November 2026):
// no SMS verification. SEE MY RATES sends them to the server, which saves the
// lead, delivers it to Agent CRM (production) and sets this visit's HttpOnly
// quote session cookie; the rates then show at once. Prices come from
// api/price-explorer.js only for that session, so nothing here can open them.
// The visitor can change age, sex, tobacco and coverage freely; a refresh
// returns to the results while the session lasts (12 hours).
//
// Privacy: the name and phone number stay in memory only (never storage,
// URLs, the console or analytics). Analytics get event names and step
// numbers only (tracking.ts, GA4). Leads are saved in the server's Redis
// record (v6.2); this page makes no Formspark, Turnstile or email requests.
import { lead } from '@/config/lead';
import { leadSourceFields, recordVisit } from '@/scripts/lead-source';
import { entryAnalytics, entrySource, readFunnelEntry } from '@/scripts/quote-entry';
import { offerExpiresAt, resetOffers, restartQuote, runCountdown } from '@/scripts/quote-offer';
import { previewRequest, previewSession, startPreviewVisit } from '@/scripts/quote-preview';
import { toE164US } from '../../server/quote/phone.js';
import { isValidName } from '../../server/quote/name.js';
import { createIntro } from '@/scripts/quote-intro';
import { initProposal } from '@/scripts/quote-proposal';
import { createApplication } from '@/scripts/quote-application';
import { createAccessGate, quoteRef, type QxQuote } from '@/scripts/quote-access';

// Direct preview access (preview and local builds only): ?preview=results
// opens the real results with the fixed sample (src/scripts/quote-preview.ts).
// ?preview=video: the same sample, with the video overlay opened on every load.
declare const __FF_PREVIEW_TOOLS__: boolean;
/** V4.2 trial: false in production builds, so the live funnel keeps its approved arrow sequence. */
// Live Connect V6.1 (Randy, December 2026: production approved): /get-rates/ and /free-quote/ run the V6.1 flow after the
// contact form (src/scripts/quote-trial-v6.ts) instead of the access-code sequence; the invitation's auto-start stays off.
const TRIAL_ARROW = true;
const previewKind = previewRequest();
// ?preview=v3: Quote Funnel V3.0 trial (preview builds only; src/scripts/quote-trial-v3.ts). Live Connect stays off.
// V4.3: in preview builds the real contact-form journey runs the approved V4.x trial flow too (never in production).
if (previewKind === 'v3' || TRIAL_ARROW) document.documentElement.dataset.ffTrial = 'v3';
const preview = previewKind === 'results' || previewKind === 'video' || previewKind === 'v3' ? startPreviewVisit() : null;
// ?preview=journey: a fresh visit (this browser's quote storage cleared) at the first question.
const previewJourney = previewKind === 'journey' ? (startPreviewVisit(), true) : false;
// Owner test fresh start (Randy, November 2026): in owner test mode (signed in at /test/),
// opening /get-rates/ or /free-quote/ always starts a brand-new quote at the first question
// (this browser's quote storage cleared: new visit, video plays again, fresh 72-hour expiry).
// A refresh of the page keeps the current quote. Real visitors are unchanged.
const ownerFresh =
  !preview && !previewJourney && location.pathname !== '/apply/' && /(?:^|;\s*)ff_tm_ui=1(?:;|$)/.test(document.cookie) &&
  (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type !== 'reload'
    ? (startPreviewVisit(), true)
    : false;

// The session's traffic source (first landing, UTM, ad click) is kept for
// /facebook/'s phone number and the lead record (src/scripts/lead-source.ts).
recordVisit();

type Gender = 'male' | 'female';
type Quote = { age: number; gender: Gender; tobacco: boolean; coverage: number };
// V4.29: the results page can price by a Desired Premium ("50.00") instead of a coverage amount.
type PriceQuote = { age: number; gender: Gender; tobacco: boolean } & ({ coverage: number; premium?: never } | { premium: string; coverage?: never });
type CmpRow = { name: string; label?: string; wait: boolean; waitLabel?: string; carrier: string; classification: string; monthlyPremium: string; coverage: number; coverageDiffers: boolean };
type Category = { id: string; label: string; status: 'ok' | 'pending' | 'unavailable'; monthlyPremium?: string; coverage?: number; premium?: string; message?: string; attribution: string[]; carriers?: (Carrier | null)[] };
type Carrier = { carrier: string; plan: string; subtitle?: string; timing?: string; logo?: string | null };

const root = document.querySelector<HTMLElement>('[data-quote-funnel]');
// Default coverage V1.0 (Randy, November 2026): every quote starts at $5,000 (was $10,000).
const RESULTS_START_COVERAGE = 5000;
const TOTAL = 5;
const STEPS_KEY = 'ff:quote-steps'; // non-personal answers only (sex, age, tobacco, coverage)
const money = (n: number) => `$${n.toLocaleString('en-US')}`;
// v5.8: where this visit started (article sidebar, campaign or direct); every
// funnel event carries the entry type and the article's path (never personal data).
const arrival = root ? readFunnelEntry() : null;
// Policy Review CTA V1.0: acknowledge a policy-review request on every step.
if (arrival?.entry.intent === 'policy-review') root?.querySelector<HTMLElement>('[data-qf-policy-review]')?.removeAttribute('hidden');
const track = (name: string, extra: Record<string, unknown> = {}) =>
  window.dispatchEvent(new CustomEvent('ff:funnel', { detail: { name, ...(arrival ? entryAnalytics(arrival.entry) : {}), ...extra } }));

// Visit-scoped sessions (v2.7): one random visit id, sent with every
// request; the server only accepts a quote session for the visit it was
// opened in. 12-hour quote access (Randy, November 2026): the id is kept in
// localStorage, so the same browser returns to its unlocked quote for 12
// hours after the original unlock (the server's fixed session expiry), even
// after closing and reopening it.
const VISIT_KEY = 'ff:quote-visit';
let memoryVisit = '';
const newVisitId = () => (crypto.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^A-Za-z0-9]/g, '').slice(0, 32).padEnd(16, '0');
// Pricing reliability v1.3: read once per page. Another tab of this browser
// can clear or replace the stored id (Start New Quote); this page keeps the id
// its own quote session was opened with.
let pageVisit = '';
function visitId() {
  if (pageVisit) return pageVisit;
  try {
    let v = localStorage.getItem(VISIT_KEY) ?? '';
    if (!/^[A-Za-z0-9_-]{16,64}$/.test(v)) {
      v = newVisitId();
      localStorage.setItem(VISIT_KEY, v);
    }
    pageVisit = v;
    return v;
  } catch {
    if (!memoryVisit) memoryVisit = newVisitId();
    return memoryVisit;
  }
}
// Owner test mode (V1.1): a browser signed in at /test/ asks for test mode on
// every request; the server decides from its signed HttpOnly cookie and
// refuses the request if that cookie is no longer valid (server/quote/owner-test.js).
/** Live Connect V2.4: the same visit and owner-test headers on its requests (the verified session is visit-bound). */
export const jsonHeaders = () => ({ 'Content-Type': 'application/json', Accept: 'application/json', 'X-Quote-Visit': visitId(), ...ownerTestHeader() });

function ownerTestHeader(): Record<string, string> {
  return /(?:^|;\s*)ff_tm_ui=1(?:;|$)/.test(document.cookie) ? { 'X-Owner-Test': '1' } : {};
}

async function api(body: Record<string, unknown>) {
  try {
    const res = await fetch('/api/quote/', { method: 'POST', headers: jsonHeaders(), body: JSON.stringify(body), credentials: 'same-origin' });
    return { http: res.status, body: (await res.json().catch(() => ({}))) as Record<string, any> };
  } catch {
    return { http: 0, body: {} as Record<string, any> };
  }
}

if (root) {
  const $ = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel)!;
  const steps = new Map(Array.from(root.querySelectorAll<HTMLElement>('[data-step]')).map((el) => [Number(el.dataset.step), el]));
  const back = $<HTMLButtonElement>('[data-qf-back]');
  const progress = $('[data-qf-progress]');
  const progressLabel = $('[data-qf-progress-label]');
  const progressWrap = $('[data-qf-progress-wrap]');
  const testBanner = $('[data-qf-test]');
  // V1.2 Personalized Text Proposal (src/scripts/quote-proposal.ts).
  initProposal(root, jsonHeaders);
  // Video introduction over the results (Randy, November 2026; src/scripts/quote-intro.ts).
  // v1.3: while the video is open only the price figures behind it are blurred
  // (presentation only; pricing, loading and expiry are unaffected).
  const intro = createIntro(root, track, visitId, (on) => root.toggleAttribute('data-video-veil', on));

  const answers: Partial<Quote> & { state?: string } = {};
  try {
    Object.assign(answers, JSON.parse(sessionStorage.getItem(STEPS_KEY) ?? '{}'));
  } catch {}
  // V4.31: no coverage question; every quote starts at RESULTS_START_COVERAGE (the results page changes it).
  answers.coverage ??= RESULTS_START_COVERAGE;
  const saveSteps = () => {
    try {
      const { age, gender, tobacco, coverage } = answers;
      sessionStorage.setItem(STEPS_KEY, JSON.stringify({ age, gender, tobacco, coverage }));
    } catch {}
  };
  let leadId = '';
  let current = 1;
  let started = false;
  let unlocked = false;
  // V4.16: the visitor's own name (first word goes into the prewritten text).
  let visitorName = '';

  function show(n: number, focus = true) {
    current = n;
    for (const [i, el] of steps) el.hidden = i !== n;
    const results = n >= 7;
    back.hidden = n === 1 || results;
    root!.querySelector<HTMLElement>('[data-qf-top]')!.hidden = results;
    progressWrap.hidden = results;
    progressLabel.hidden = results;
    // V4.31: the coverage question (internal step 4) is gone; the steps after it show one lower.
    const shownStep = Math.min(n > 4 ? n - 1 : n, TOTAL);
    progress.style.width = `${(shownStep / TOTAL) * 100}%`;
    progressLabel.textContent = `Step ${shownStep} of ${TOTAL}`;
    // V1.1: from the age question on, download the video for an instant start (quote-intro.ts).
    if (n >= 2 && n <= 6) intro.warm();
    if (!focus) return;
    if (n === 6) {
      fillSummary();
      intro.prepare();
    }
    const target = steps.get(n)?.querySelector<HTMLElement>('.qf-q');
    target?.focus({ preventScroll: true });
    root!.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  /** Step 6: the visitor's own selections (Gender | Age | State | Tobacco | Coverage). */
  function fillSummary() {
    const put = (k: string, v: string) => {
      const el = root!.querySelector<HTMLElement>(`[data-qf-sum="${k}"]`);
      if (el) el.textContent = v;
    };
    put('gender', answers.gender === 'female' ? 'Female' : answers.gender === 'male' ? 'Male' : '');
    put('age', answers.age ? String(answers.age) : '');
    put('state', answers.state ?? '');
    put('tobacco', typeof answers.tobacco === 'boolean' ? (answers.tobacco ? 'Smoker' : 'Non-Smoker') : '');
    put('coverage', answers.coverage ? money(answers.coverage) : '');
  }
  const complete = (step: number) => {
    if (!started) {
      started = true;
      track('quote_funnel_start');
    }
    track('quote_step_complete', { step });
  };
  // V4.31: no coverage question; tobacco (3) is followed by the state question (5).
  const nextStep = (n: number) => (n === 3 ? 5 : n + 1);
  back.addEventListener('click', () => show(Math.max(1, current === 5 ? 3 : current - 1)));

  // Steps 1-3: tap to answer and advance.
  root.addEventListener('click', (e) => {
    const btn = (e.target as Element).closest<HTMLButtonElement>('[data-pick]');
    if (!btn) return;
    const { pick, value } = btn.dataset;
    btn.parentElement?.querySelectorAll('[data-pick]').forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
    if (pick === 'gender') answers.gender = value === 'female' ? 'female' : 'male';
    if (pick === 'age') answers.age = Number(value);
    if (pick === 'tobacco') answers.tobacco = value === 'yes';
    saveSteps();
    complete(current);
    show(nextStep(current));
  });


  // Step 5: state (lead information only; never changes prices).
  const stateSelect = $<HTMLSelectElement>('[data-qf-state]');
  stateSelect.addEventListener('change', () => {
    if (!stateSelect.value) return;
    answers.state = stateSelect.value;
    complete(5);
    show(6);
  });


  // Step 6: the visitor's full name and mobile number (V3.8: no consent checkbox).
  // The funnel's phone number (888-656-4648 on /free-quote/) comes from the page HTML.
  const funnelPhone = root.dataset.funnelPhone || lead.phone.display;
  /** V4.3 (preview builds only): the approved V4.x sequence on the real journey: no access code, rates open by themselves, then the trial modals. */
  function startTrialFlow(_id: string, q: PriceQuote, _phone: string, _info: Parameters<NonNullable<typeof gate>['start']>[3]) {
    // V4.4: a returning visit whose results already expired (the hidden 10-minute viewing timer or the midnight quote
    // expiry) loads no prices, so the calculation could never finish. It shows the existing expired-results state
    // (Start New Quote, which runs a fresh quote) instead of a calculation with placeholder cards.
    // The obsolete three-column cards stay hidden (existing `.qf-results[data-gate] .qf-cards` rule); Start New Quote remains.
    if (expired) { pricing.dataset.gate = 'expired'; return; }
    // Live Connect V6.1 (preview builds only): calculation with real premiums, health questions, real Live Connect.
    // Inbound Pricing Funnel V2.7 (owner test page /test/get-rates/ only): the calculation-to-connection flow.
    if (root!.dataset.inbound === 'v2') { void import('@/scripts/quote-inbound-v2').then((m) => m.startInboundV2(pricing, q, { state: String((_info as Record<string, string> | undefined)?.State || answers.state || '') })); return; }
    void import('@/scripts/quote-trial-v6').then((m) => m.startLiveV61(pricing, q));
  }
  const contactForm = $<HTMLFormElement>('[data-qf-contact]');
  const firstInput = $<HTMLInputElement>('#qf-first');
  const lastInput = $<HTMLInputElement>('#qf-last');
  const phoneInput = $<HTMLInputElement>('#qf-phone');
  const emailInput = $<HTMLInputElement>('#qf-email');
  const submitBtn = $<HTMLButtonElement>('[data-qf-submit]');
  const contactStatus = $('[data-qf-contact-status]');
  const fieldError = (input: HTMLInputElement, message: string) => {
    const err = root!.querySelector<HTMLElement>(`#${input.id}-error`)!;
    err.textContent = message;
    err.hidden = !message;
    input.setAttribute('aria-invalid', String(Boolean(message)));
  };
  const setStatus = (el: HTMLElement, text: string, isError = false) => {
    el.textContent = text;
    el.classList.toggle('is-error', isError);
  };
  // The server's own check (server/quote/phone.js), so a number accepted here is never refused there.
  const phoneOk = (v: string) => toE164US(v) !== null;
  const quoteReady = (): Quote | null =>
    answers.gender && answers.age && typeof answers.tobacco === 'boolean' && answers.coverage
      ? { age: answers.age, gender: answers.gender, tobacco: answers.tobacco, coverage: answers.coverage }
      : null;

  // A delivery that failed: the retry re-sends the same saved lead (no duplicate).
  let retryLead = '';
  let submitting = false;
  // V3.4 Split Button: after CALCULATE 13 PRICES INSTANTLY with the SMS box unchecked, the lead is saved at once, then the
  // curved arrow invites the optional consent for data-sms-window seconds (server/quote/consent.js). The results open
  // when the box is checked (consent recorded on the same lead), the button is clicked again, or the time runs out.
  // The box is never checked automatically and inactivity is never consent.
  const smsBox = root.querySelector<HTMLInputElement>('[data-qf-sms-consent]');
  const cgroup = root.querySelector<HTMLElement>('[data-qf-cgroup]');
  const arrowSvg = root.querySelector<SVGSVGElement>('[data-qf-arrow]');
  const arrowPath = root.querySelector<SVGPathElement>('[data-qf-arrow-path]');
  const smsPara = root.querySelector<HTMLElement>('[data-qf-sms-para]');
  const WINDOW_MS = Math.max(0, Number(root.dataset.smsWindow ?? 5)) * 1000;
  /** The curved arrow: from the start of the SMS disclosure, curving up to the checkbox (redrawn on resize). */
  /** V4.2 two-stage arrow: hidden until the contact fields are valid, then at CALCULATE 13 PRICES ('cta'); at the click
   *  (no SMS consent) it moves to the TEXT ME checkbox for the consent window ('sms'). */
  let arrowAt: 'none' | 'cta' | 'sms' = 'none';
  // V4.9: the trial uses the approved two-stage arrow above (CALCULATE 13 PRICES, then the TEXT ME checkbox).
  function setArrow(at: 'none' | 'cta' | 'sms') {
    arrowAt = at;
    if (!cgroup) return;
    cgroup.dataset.arrow = at;
    cgroup.dataset.window = at === 'none' ? 'off' : 'on';
    drawArrow();
  }
  function drawArrow() {
    if (!cgroup || !arrowSvg || !arrowPath || !smsBox || !smsPara || !cgroup.offsetParent || arrowAt === 'none') return;
    const g = cgroup.getBoundingClientRect();
    if (arrowAt === 'cta') {
      // From the lane under the buttons, curving up into the bottom centre of CALCULATE 13 PRICES.
      const btn = cgroup.querySelector('.qf-split__left')!.getBoundingClientRect();
      const cx = btn.left - g.left + btn.width / 2, by = btn.bottom - g.top;
      const sx = cx - 90, sy = by + 32, ex = cx, ey = by + 9;
      const d = `M ${sx} ${sy} C ${cx - 40} ${sy + 4}, ${cx} ${sy}, ${ex} ${ey}`;
      arrowPath.setAttribute('d', d);
      root!.querySelector('[data-qf-arrow-halo]')?.setAttribute('d', d);
      cgroup.style.setProperty('--qf-ax', '0px');
      cgroup.style.setProperty('--qf-ay', '-9px');
      return;
    }
    const b = smsBox.getBoundingClientRect();
    // V3.5.1: tail at the horizontal centre under the buttons (the lane above the telephone consent), curving up and
    // right, head aimed at the checkbox centre.
    const btns = smsBox.closest('.qf-split')!.querySelector('.qf-split__left')!.getBoundingClientRect();
    const tx = b.left - g.left + b.width / 2, ty = b.top - g.top + b.height / 2;
    const sx = g.width / 2 - 40, sy = btns.bottom - g.top + 26;
    const c1x = g.width / 2 + 40, c1y = sy + 10;
    const c2x = tx - 30, c2y = ty + 56;
    const ux0 = tx - c2x, uy0 = ty - c2y, ul = Math.hypot(ux0, uy0) || 1, ux = ux0 / ul, uy = uy0 / ul;
    const back = b.height / 2 + 14;
    const ex = tx - ux * back, ey = ty - uy * back;
    const d = `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${ey}`;
    arrowPath.setAttribute('d', d);
    root!.querySelector('[data-qf-arrow-halo]')?.setAttribute('d', d);
    const dx = ex - c2x, dy = ey - c2y, len = Math.hypot(dx, dy) || 1;
    cgroup.style.setProperty('--qf-ax', `${((dx / len) * 9).toFixed(1)}px`);
    cgroup.style.setProperty('--qf-ay', `${((dy / len) * 9).toFixed(1)}px`);
  }
  window.addEventListener('resize', drawArrow);
  new ResizeObserver(drawArrow).observe(root);
  let windowDone: ((given: boolean) => void) | null = null;
  function consentWindow(): Promise<boolean> {
    return new Promise((resolve) => {
      let timer = 0;
      const end = (given: boolean) => {
        if (!windowDone) return;
        windowDone = null;
        window.clearTimeout(timer);
        smsBox?.removeEventListener('change', onChange);
        setArrow('none');
        resolve(given);
      };
      const onChange = () => { if (smsBox?.checked) end(true); };
      windowDone = end;
      smsBox?.addEventListener('change', onChange);
      setArrow('sms');
      timer = window.setTimeout(() => end(false), WINDOW_MS);
    });
  }
  // V4.2: the first stage appears as soon as every required contact field is valid (no error messages shown here).
  const contactValid = () => isValidName(firstInput.value.trim().replace(/\s+/g, ' ')) && isValidName(lastInput.value.trim().replace(/\s+/g, ' ')) && phoneOk(phoneInput.value) && emailInput.value.trim() !== '' && emailInput.checkValidity();
  const updateCtaArrow = () => { if (!windowDone && !submitting) setArrow(contactValid() ? 'cta' : 'none'); };
  contactForm.addEventListener('input', updateCtaArrow);
  contactForm.addEventListener('change', updateCtaArrow);
  contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    // V3.4: CALCULATE 13 PRICES INSTANTLY again during the consent window opens the results now.
    if (windowDone) return windowDone(smsBox?.checked === true);
    if (submitting) return;
    // Contact form V1.1: separate first and last names (each required); the full name keeps
    // travelling as `firstName` for everything downstream that uses it.
    const givenName = firstInput.value.trim().replace(/\s+/g, ' ');
    const lastName = lastInput.value.trim().replace(/\s+/g, ' ');
    const firstOk = isValidName(givenName);
    const lastOk = isValidName(lastName);
    const firstName = `${givenName} ${lastName}`.trim();
    const nameOk = firstOk && lastOk;
    fieldError(firstInput, firstOk ? '' : 'Please enter your first name.');
    fieldError(lastInput, lastOk ? '' : 'Please enter your last name.');
    fieldError(phoneInput, phoneOk(phoneInput.value) ? '' : 'Please enter a 10-digit US mobile number.');
    // Form order V1.0: a required email address (the browser's own email check).
    const email = emailInput.value.trim();
    const emailOk = email !== '' && emailInput.checkValidity();
    fieldError(emailInput, emailOk ? '' : 'Please enter a valid email address.');
    if (!firstOk) return firstInput.focus();
    if (!lastOk) return lastInput.focus();
    if (!phoneOk(phoneInput.value)) return phoneInput.focus();
    if (!emailOk) return emailInput.focus();
    const quote = quoteReady();
    if (!quote || !answers.state) return show(1);
    track('quote_contact_submit');
    // Must run synchronously in this click/submit, before any await (quote-intro.ts).
    intro.prime();
    submitting = true;
    submitBtn.disabled = true;
    setStatus(contactStatus, 'Getting your rates…');
    const smsWindow = smsBox?.checked !== true && WINDOW_MS > 0;
    // V3.5: the arrow starts at the click (the lead is saved meanwhile); the window's time counts from the click.
    const windowP = smsWindow ? consentWindow() : null;
    if (!smsWindow) setArrow('none');
    const { http, body } = await api({
      action: 'start', ...(smsWindow ? { smsWindow: true } : {}), firstName, givenName, lastName, phone: phoneInput.value.trim(), email, state: answers.state, quote,
      consentVersion: root!.dataset.consentVersion,
      // V13.4: the optional SMS checkbox exactly as the visitor left it (false when unchecked).
      smsConsent: root!.querySelector<HTMLInputElement>('[data-qf-sms-consent]')?.checked === true,
      smsConsentVersion: root!.dataset.smsConsentVersion,
      smsPresentation: root!.dataset.smsPresentation,
      // V4.42: which quote page this is (/free-quote/ or /get-rates/); the server validates it.
      funnel: root!.dataset.funnel,
      // V1.8: the quote page the funnel was completed on (its own URL is kept as the lead's entry URL).
      page: location.pathname,
      ...(previewJourney ? { previewJourney: true } : {}),
      source: sourceInfo(), ...(retryLead ? { retry: retryLead } : {}),
    });
    submitting = false;
    submitBtn.disabled = false;
    if (http !== 200 || body.status !== 'verified') {
      windowDone?.(false);
      // Nothing is lost: the answers and both fields stay as typed.
      if (body.field === 'email') {
        setStatus(contactStatus, '');
        fieldError(emailInput, body.message ?? 'Please enter a valid email address.');
        return emailInput.focus();
      }
      if (body.field === 'phone' || body.field === 'name') {
        const input = body.field === 'phone' ? phoneInput : firstInput;
        setStatus(contactStatus, '');
        fieldError(input, body.message ?? (body.field === 'phone' ? 'Please enter a 10-digit US mobile number.' : 'Please enter your name.'));
        return input.focus();
      }
      if (typeof body.lead === 'string') retryLead = body.lead;
      setStatus(contactStatus, body.message ?? `Sorry, we couldn't send your request. Please try again, or call ${funnelPhone}.`, true);
      contactStatus.focus();
      return;
    }
    retryLead = '';
    leadId = body.lead;
    setStatus(contactStatus, '');
    track('quote_lead_accepted');
    // The conversion (GA4 generate_lead, Meta Lead) is counted once, by
    // tracking.ts, when the server reports leadConversion: the lead reached
    // Agent CRM on the production deployment (never on previews, for a name
    // labeled TEST, a resumed session, Apply Now or /facebook/).
    if (body.leadConversion === true) window.dispatchEvent(new CustomEvent('ff:lead', { detail: { id: leadId } }));
    // V3.4: the consent window (the lead is already saved); the decision updates the same lead.
    if (smsWindow) {
      const given = await windowP!;
      const rec = api({ action: 'sms-consent', given }).catch(() => null);
      if (given) await Promise.race([rec, new Promise((r) => setTimeout(r, 2500))]);
      gate?.setSmsConsent(given);
    } else gate?.setSmsConsent(smsBox?.checked === true);
    complete(6);
    visitorName = firstName;
    // Randy (November 2026): the results always open at RESULTS_START_COVERAGE for everyone
    // (the amount chosen on the coverage question stays in the lead record).
    answers.coverage = RESULTS_START_COVERAGE;
    saveSteps();
    // A new lead: fresh 10-minute results window (never an old visit's expired one).
    resetOffers();
    unlock({ ...quote, coverage: RESULTS_START_COVERAGE }, body.testMode, body.expiresAt);
    // A new lead: an earlier quote handed to /apply/ no longer applies.
    applyQuote = null;
    try {
      sessionStorage.removeItem(APPLY_QUOTE_KEY);
    } catch {}
    // /apply/ without an earlier quote: the quote form first, then straight to the questions.
    if (applyPage) {
      const d = phoneInput.value.replace(/\D/g, '').slice(-10);
      who = { name: firstName, phone: d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : '', state: answers.state ?? '' };
      fillAppSummary({ ...quote, coverage: RESULTS_START_COVERAGE });
      return show(9);
    }
    // Randy (December 2026): the video opens five seconds after the results show, if they still do.
    // Quote Access Funnel V1.0: on /get-rates/ and /free-quote/ only after the access code unlocks the rates.
    const openIntro = () => intro.open(() => resultsTitle.focus({ preventScroll: true }), () => current === 7);
    if (gate && TRIAL_ARROW) startTrialFlow(leadId, quote, phoneInput.value, gateInfo(phoneInput.value, quote));
    else if (gate) gate.start(leadId, quoteRef(quote.age, phoneInput.value), openIntro, gateInfo(phoneInput.value, quote));
    else openIntro();
  });

  function sourceInfo() {
    const f = leadSourceFields();
    return {
      page: f['Submission Page'], landingPage: f['Landing Page'], trafficSource: f['Traffic Source'], referrer: f['Referrer'],
      utmSource: f['UTM Source'], utmMedium: f['UTM Medium'], utmCampaign: f['UTM Campaign'], utmTerm: f['UTM Term'], utmContent: f['UTM Content'],
      ...(arrival ? entrySource(arrival.entry) : {}),
    };
  }

  // Step 7: live prices with free repricing.
  const adjust = $<HTMLFormElement>('[data-qf-adjust]');
  const adjPremium = $('[data-qf-adj-premium]');
  const adjPremiumInput = $<HTMLInputElement>('#qf-adj-premium');
  const adjPremiumError = $('[data-qf-adj-premium-error]');
  /** V4.29: a Desired Monthly Premium as "50.00" ($1 to $9,999.99), or null. */
  const parsePremium = (raw: string) => {
    const t = raw.replace(/[$,\s]/g, '');
    if (!/^\d{1,4}(\.\d{1,2})?$/.test(t)) return null;
    const n = Number(t);
    return n >= 1 && n <= 9999.99 ? n.toFixed(2) : null;
  };
  /** The coverage a card shows: its own (Desired Premium) or the chosen amount. */
  const live = $('[data-qf-live]');
  const applyStatus = $('[data-qf-apply-status]');
  const pricing = steps.get(7)!;
  // Quote Access Funnel V1.0 (src/scripts/quote-access.ts): /get-rates/ and /free-quote/ only (the component is not on /apply/).
  // V4.0: the access code is checked by the server (action access-code; QUOTE_ACCESS_CODE, default 333).
  const gate = createAccessGate(pricing, async (code) => {
    const r = await api({ action: 'access-code', code });
    return r.http === 200 && r.body.status === 'ok' ? 'ok' : r.http === 200 && r.body.status === 'wrong-code' ? 'wrong' : 'error';
  }, async (version) => {
    // V4.0.1: the second texting authorization (checkbox checked + YES, AUTHORIZE TEXT MESSAGES) on the same lead.
    const r = await api({ action: 'sms-consent-access', checked: true, confirmed: true, version });
    return { ok: r.http === 200 && r.body.status === 'ok', queued: r.http === 200 && r.body.codeQueued === true };
  }, async () => {
    // V4.3: TEXT ME MY 3-DIGIT ACCESS CODE: the Funeral Funds Dialer texts the code.
    const r = await api({ action: 'access-code-text' });
    return r.http === 200 && r.body.codeQueued === true;
  });
  /** V4.0: the visitor's summary for the "Creating 13 Personalized Quotes" heading. */
  const gateInfo = (phone: unknown, q: Partial<PriceQuote> = answers, state: string = answers.state ?? ''): Record<string, string> => {
    const d = String(phone ?? '').replace(/\D/g, '').slice(-10);
    return {
      Name: visitorName,
      Phone: d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : '',
      Gender: q.gender === 'female' ? 'Female' : q.gender === 'male' ? 'Male' : '',
      Age: q.age ? `Age ${q.age}` : '',
      Tobacco: q.tobacco === true ? 'Tobacco' : q.tobacco === false ? 'Non-Smoker' : '',
      State: state,
    };
  };
  const cards = new Map(Array.from(root.querySelectorAll<HTMLElement>('[data-qf-card]')).map((el) => [el.dataset.qfCard!, el]));
  const cache = new Map<string, { categories: Category[]; comparison?: CmpRow[] }>();
  // Three-column pricing comparison V1.0 (Randy, December 2026; preview).
  const cmpList = root.querySelector<HTMLElement>('[data-qf-cmp]');
  const cmpStandIns = cmpList?.innerHTML ?? '';
  const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  function renderComparison(rows: CmpRow[] | undefined) {
    if (!cmpList) return;
    if (!rows) {
      cmpList.innerHTML = cmpStandIns;
      return;
    }
    cmpList.innerHTML = rows.length
      ? rows.map((r) => `<li class="qf-cmp__row"><span class="qf-cmp__co">${esc(r.name)}</span>${r.label ? `<span class="qf-cmp__tag">${esc(r.label)}</span>` : ''}${r.wait ? `<span class="qf-cmp__tag">${esc(r.waitLabel ?? '2-Yr Wait')}</span>` : ''}${r.coverageDiffers ? `<span class="qf-cmp__tag">${money(r.coverage)}<span class="visually-hidden"> coverage</span></span>` : ''}<span class="qf-cmp__price">$${esc(r.monthlyPremium)}<span class="visually-hidden"> per month</span></span></li>`).join('')
      : '<li class="qf-cmp__empty">No other rates are available for these choices.</li>';
  }
  let shown: { quote: PriceQuote; categories: Category[] } | null = null;
  let timer: number | undefined;
  let seq = 0;
  let firstView = true;

  // Safe stand-ins for the blurred, locked cards: never real prices, carriers or plans.
  const STAND_INS = ['$38.47', '$52.19', '$71.36'];
  const LOGO_STAND_INS = ['Insurance Co.', 'Life Company', 'Insurance Co.'];
  const PLAN_STAND_INS = ['Whole Life Plan', 'Final Expense Plan', 'Life Insurance Plan'];
  const DEFAULT_LABELS = Array.from(cards.values()).map((el) => el.querySelector('.qf-card__label')!.textContent ?? '');
  const resultsTitle = $('[data-qf-results-title]');
  const resultsLead = $('[data-qf-results-lead]');
  const refNote = $('[data-qf-ref]');
  const blurred = (text: string) => {
    const b = document.createElement('span');
    b.className = 'qf-blur';
    b.setAttribute('aria-hidden', 'true');
    b.textContent = text;
    return b;
  };
  // SAVE THIS QUOTE TO YOUR PHONE (Randy, November 2026; server/quote/vcard.js):
  // the server re-prices the quote on screen and returns a one-time download
  // link for this browser; the phone then offers to add Randy's contact card
  // with the quote in its notes. GA4 quote_downloaded only (no personal data).
  async function saveQuote(btn: HTMLButtonElement, status: HTMLElement) {
    if (!shown || !unlocked || expired || btn.disabled) return;
    btn.disabled = true;
    status.textContent = 'Preparing your quote…';
    let r = await api({ action: 'vcard', quote: shown.quote });
    if (r.http === 401 && (await resumeSession())) r = await api({ action: 'vcard', quote: shown.quote });
    btn.disabled = !shown || expired;
    if (r.http === 200 && r.body.status === 'ok' && typeof r.body.url === 'string' && r.body.url.startsWith('/api/quote-vcard/?t=')) {
      status.textContent = 'Your phone will ask to add the contact. Tap Create New Contact (or Add to Existing Contact) to save it.';
      track('quote_downloaded');
      window.location.href = r.body.url;
      return;
    }
    status.textContent = `Sorry, your quote couldn't be saved just now. Please try again, or call ${funnelPhone}.`;
  }
  for (const el of cards.values()) {
    const btn = el.querySelector<HTMLButtonElement>('[data-qf-save]')!;
    const status = el.querySelector<HTMLElement>('[data-qf-save-status]')!;
    btn.addEventListener('click', () => void saveQuote(btn, status));
  }
  // 10 Easy Questions (Randy, November 2026; src/scripts/quote-application.ts):
  // every card's APPLY NOW opens the same questionnaire (step 9) for the quote on screen.
  // /apply/ (Randy, November 2026, application page URL V1.0): the cards'
  // APPLY NOW opens the permanent page /apply/ (this same funnel) with the
  // displayed quote in sessionStorage (age, sex, tobacco, coverage or budget
  // only); on /apply/ itself it opens the questionnaire in place.
  const applyPage = root.dataset.applyPage === 'true';
  const APPLY_QUOTE_KEY = 'ff:apply-quote';
  let applyQuote: PriceQuote | null = null;
  if (applyPage) {
    try {
      applyQuote = JSON.parse(sessionStorage.getItem(APPLY_QUOTE_KEY) ?? 'null');
    } catch {}
  }
  // V1.5: from APPLY NOW the questions open immediately, before the session
  // check returns (it continues in the background; the quote questions never show).
  // V1.9: the summary above the questions: the displayed quote, plus the visitor's
  // name, phone and state from the verified session (or the form just submitted).
  let who = { name: '', phone: '', state: '' };
  function fillAppSummary(q: PriceQuote | null) {
    const put = (k: string, v: string) => {
      const el = root!.querySelector<HTMLElement>(`[data-qa-sum="${k}"]`);
      if (el) el.textContent = v;
    };
    put('name', who.name);
    put('phone', who.phone);
    put('state', who.state);
    if (!q) return;
    put('gender', q.gender === 'female' ? 'Female' : 'Male');
    put('age', String(q.age));
    put('tobacco', q.tobacco ? 'Smoker' : 'Non-Smoker');
    put('coverage', 'premium' in q && q.premium ? `$${q.premium}/mo` : q.coverage ? money(q.coverage) : '');
  }
  fillAppSummary(applyQuote);
  // Dual-Entry Health Questionnaire V1.7: /apply/ always opens the questionnaire (never the quote form); the details are
  // prefilled from the quote session (questionnaire-info) or left blank for a direct visit.
  if (applyPage) show(9, false);
  delete root.dataset.applyHandoff;
  let applySession = false;
  const app = createApplication(root, {
    api,
    session: () => applySession,
    quote: () => shown?.quote ?? applyQuote,
    resume: () => resumeSession(),
    phone: funnelPhone,
    back: () => {
      show(7, false);
      cards.get('lowest-preferred')?.scrollIntoView({ block: 'start', behavior: 'auto' });
    },
  });
  for (const el of cards.values()) {
    el.querySelector<HTMLButtonElement>('[data-qf-apply-q]')!.addEventListener('click', () => {
      if (!shown || !unlocked || expired) return;
      if (applyPage) {
        fillAppSummary(shown.quote);
        return show(9);
      }
      try {
        sessionStorage.setItem(APPLY_QUOTE_KEY, JSON.stringify(shown.quote));
      } catch {}
      location.assign('/apply/');
    });
  }
  // Insurance Options Page V1.6: "Answer a Few Health Questions" opens the 10 Easy Questions for this quote exactly like
  // APPLY NOW (no new quote or lead; the answers are saved on this lead). Without a current quote it is a plain /apply/ link.
  for (const a of root.querySelectorAll<HTMLAnchorElement>('[data-qf-hq]')) {
    a.addEventListener('click', (e) => {
      if (!shown || !unlocked || expired) return;
      e.preventDefault();
      if (applyPage) { fillAppSummary(shown.quote); show(9); return; }
      try { sessionStorage.setItem(APPLY_QUOTE_KEY, JSON.stringify(shown.quote)); } catch {}
      location.assign('/apply/');
    });
  }
  function lockCards() {
    unlocked = false;
    pricing.dataset.locked = 'true';
    renderComparison(undefined);
    adjust.hidden = true;
    // The representative-rates note shows only with real prices (v4.3).
    refNote.hidden = true;
    // The results headline and its supporting line appear with real prices only.
    resultsTitle.textContent = 'Your quote results';
    resultsTitle.classList.add('visually-hidden');
    resultsLead.hidden = true;
    let i = 0;
    for (const el of cards.values()) {
      el.dataset.state = 'locked';
      const amount = el.querySelector<HTMLElement>('[data-qf-amount]')!;
      amount.innerHTML = `<span class="qf-blur" aria-hidden="true">${STAND_INS[i]}</span><span class="visually-hidden">Loading price</span>`;
      el.querySelector<HTMLElement>('[data-qf-note]')!.textContent = '';
      el.querySelector<HTMLButtonElement>('[data-qf-save]')!.disabled = true;
      el.querySelector<HTMLButtonElement>('[data-qf-apply-q]')!.disabled = true;
      el.querySelector<HTMLElement>('[data-qf-save-status]')!.textContent = '';
      el.querySelector<HTMLElement>('[data-qf-plan]')!.replaceChildren(blurred(PLAN_STAND_INS[i]));
      const timing = el.querySelector<HTMLElement>('[data-qf-timing]')!;
      timing.textContent = '';
      timing.hidden = true;
      el.querySelector('.qf-card__label')!.textContent = DEFAULT_LABELS[i];
      const stand = blurred(LOGO_STAND_INS[i]);
      stand.classList.add('qf-logo-stand');
      el.querySelector<HTMLElement>('[data-qf-logo]')!.replaceChildren(stand);
      i++;
    }
  }

  // The quote session ended (or was never opened for this visit): back to the
  // contact step with every answer kept, to submit again.
  function sessionLost() {
    shown = null;
    lockCards();
    show(6);
    setStatus(contactStatus, 'Please confirm your details to see your rates again.', true);
  }

  function fillAdjust(q: PriceQuote) {
    ($('#qf-adj-age') as HTMLSelectElement).value = String(q.age);
    adjust.querySelector<HTMLInputElement>(`input[name="gender"][value="${q.gender}"]`)!.checked = true;
    adjust.querySelector<HTMLInputElement>(`input[name="tobacco"][value="${q.tobacco ? 'yes' : 'no'}"]`)!.checked = true;
    adjust.querySelectorAll<HTMLInputElement>('input[name="coverage"]').forEach((r) => (r.checked = false));
    if (q.premium) {
      adjust.querySelector<HTMLInputElement>('input[name="coverage"][value="premium"]')!.checked = true;
      adjPremiumInput.value = q.premium.replace(/\.00$/, '');
      adjPremium.hidden = false;
      return;
    }
    // A preset is selected; an amount from the coverage question's Other box selects none.
    const preset = adjust.querySelector<HTMLInputElement>(`input[name="coverage"][value="${q.coverage}"]`);
    if (preset) preset.checked = true;
    adjPremium.hidden = true;
  }
  function readAdjust(): PriceQuote | null {
    const val = (n: string) => adjust.querySelector<HTMLInputElement>(`input[name="${n}"]:checked`)?.value;
    const choice = val('coverage');
    adjPremium.hidden = choice !== 'premium';
    const base = { age: Number(($('#qf-adj-age') as HTMLSelectElement).value), gender: (val('gender') === 'female' ? 'female' : 'male') as Gender, tobacco: val('tobacco') === 'yes' };
    if (choice === 'premium') {
      const raw = adjPremiumInput.value.trim();
      const premium = parsePremium(raw);
      adjPremiumError.hidden = premium !== null || raw === '';
      adjPremiumError.textContent = premium === null && raw !== '' ? 'Enter a monthly amount, such as $50.' : '';
      adjPremiumInput.setAttribute('aria-invalid', String(premium === null && raw !== ''));
      return premium === null ? null : { ...base, premium };
    }
    adjPremiumError.hidden = true;
    adjPremiumInput.removeAttribute('aria-invalid');
    // No coverage choice selected (an Other amount from the coverage question): keep it.
    const coverage = choice ? Number(choice) : shown?.quote.coverage ?? answers.coverage;
    return coverage ? { ...base, coverage } : null;
  }

  function setCard(el: HTMLElement, cat: Category | null, state: string, note: string) {
    el.dataset.state = state;
    // V4.29: with a Desired Premium the card shows the coverage it buys, for that premium.
    const byPremium = state === 'ok' && cat?.premium && cat.coverage;
    // A Desired Premium past the plan's maximum: its message only, in small fine print (Randy).
    const fine = state === 'unavailable' && Boolean(cat?.premium);
    el.toggleAttribute('data-fine', fine);
    el.querySelector<HTMLElement>('[data-qf-amount]')!.textContent =
      fine ? '' : byPremium ? money(cat!.coverage!) : state === 'ok' && cat?.monthlyPremium ? `$${cat.monthlyPremium}` : state === 'pending' ? 'Coming soon' : state === 'loading' ? ' ' : 'Not available';
    el.querySelector<HTMLElement>('.qf-card__per')!.textContent = byPremium ? `coverage for $${cat!.premium}/month` : 'per month';
    el.querySelector<HTMLElement>('[data-qf-note]')!.textContent = note;
    el.querySelector<HTMLButtonElement>('[data-qf-save]')!.disabled = state !== 'ok';
    el.querySelector<HTMLButtonElement>('[data-qf-apply-q]')!.disabled = state !== 'ok';
    if (state === 'loading') return;
    // Verified: everything is shown, nothing blurred.
    // Card text V1.0 (Randy, November 2026): the card keeps its own heading (the page's), never the server label.
    const names = (cat?.carriers ?? []).filter(Boolean) as Carrier[];
    el.querySelector<HTMLElement>('[data-qf-plan]')!.textContent = names.map((n) => n.subtitle ?? n.plan).join(' / ');
    const timing = el.querySelector<HTMLElement>('[data-qf-timing]')!;
    const timings = [...new Set(names.map((n) => n.timing).filter(Boolean))];
    // Layout V1.0 (Randy, November 2026): the card's coverage amount after its coverage term, e.g. "First-Day Coverage - $5,000".
    const shownCoverage = cat?.coverage ?? shown?.quote.coverage;
    // Layout V1.1 (Randy, November 2026): no icons; the waiting-period label reads "2-Year Wait Plan".
    const timingLabel = (t: string) => (t === '2-Year Waiting Period' ? '2-Year Wait Plan' : t);
    timing.textContent = state === 'ok' && timings.length ? `${timings.map((t) => timingLabel(t!)).join(' / ')}${shownCoverage ? ` - ${money(shownCoverage)}` : ''}` : '';
    timing.hidden = !timing.textContent;
    el.querySelector<HTMLElement>('[data-qf-logo]')!.replaceChildren(
      ...names.map((n) => {
        if (n.logo) {
          const img = new Image();
          img.src = n.logo;
          img.alt = n.carrier;
          img.decoding = 'async';
          return img;
        }
        // No authentic logo file yet: the company name in plain text.
        const w = document.createElement('span');
        w.className = 'qf-logo-name';
        w.textContent = n.carrier;
        return w;
      }),
    );
  }
  // CRM coverage synchronization V1.0 (Randy, November 2026): the coverage the
  // visitor settles on is sent to the server 1.5 s after the last change, one
  // request at a time (only the newest waiting quote is kept), with an
  // increasing `seq` the server uses to ignore older requests. It never blocks
  // or delays the prices; a failure is simply dropped (the next change resends).
  const SYNC_DELAY_MS = 1500;
  let syncTimer = 0;
  let syncSent = '';
  let syncSeq = 0;
  let syncBusy = false;
  let syncNext: PriceQuote | null = null;
  function scheduleCoverageSync(quote: PriceQuote) {
    window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(() => {
      syncNext = quote;
      void flushCoverageSync();
    }, SYNC_DELAY_MS);
  }
  async function flushCoverageSync() {
    if (syncBusy || !syncNext) return;
    const quote = syncNext;
    syncNext = null;
    const k = JSON.stringify(quote);
    if (k === syncSent) return;
    syncBusy = true;
    try {
      syncSeq = Math.max(Date.now(), syncSeq + 1);
      const r = await api({ action: 'coverage-sync', quote, seq: syncSeq });
      if (r.http === 200) syncSent = k;
    } catch {
      // Dropped: the quote experience never waits on this.
    } finally {
      syncBusy = false;
      if (syncNext) void flushCoverageSync();
    }
  }
  function render(quote: PriceQuote, categories: Category[], comparison?: CmpRow[]) {
    shown = { quote, categories };
    // V4.0: every real quote (the categories' plans and the comparison rows) for the live-demo cards.
    if (gate) {
      const list: QxQuote[] = [];
      for (const c of categories) {
        if (c.status !== 'ok') continue;
        const car = (c.carriers ?? []).find(Boolean) as Carrier | undefined;
        list.push({ name: car?.carrier ?? c.label, logo: car?.logo ?? null, price: Number(c.monthlyPremium ?? c.premium), coverage: c.coverage ?? quote.coverage ?? 0 });
      }
      for (const r of comparison ?? []) list.push({ name: r.carrier || r.name, price: Number(r.monthlyPremium), coverage: r.coverage });
      gate.setQuotes(list);
      // Live Connect V2.3 (preview): the visitor's real quotes and choices, for the agent's view of this visitor.
      window.dispatchEvent(new CustomEvent('ff:lc-quotes', { detail: { quotes: list, age: quote.age, gender: quote.gender, tobacco: quote.tobacco, coverage: quote.coverage } }));
    }
    renderComparison(comparison);
    // The first quote shown is already on the contact; the server skips an unchanged one without an Agent CRM call.
    scheduleCoverageSync(quote);
    for (const cat of categories) {
      const el = cards.get(cat.id);
      if (el) setCard(el, cat, cat.status, cat.status === 'ok' ? '' : cat.message ?? '');
    }
    const shownLabel = (c: Category) => cards.get(c.id)?.querySelector('.qf-card__label')?.textContent ?? c.label;
    const ok = categories.filter((c) => c.status === 'ok').map((c) => (c.premium && c.coverage ? `${shownLabel(c)} ${money(c.coverage)} coverage for $${c.premium} per month` : `${shownLabel(c)} $${c.monthlyPremium} per month`));
    live.textContent = ok.length ? `Prices updated. ${ok.join('. ')}.` : 'Prices updated.';
    if (firstView) {
      firstView = false;
      track('quote_pricing_view');
    }
  }
  // Pricing reliability v1.3 (Randy, November 2026): every price request has a
  // time limit; a timeout, network error or server error (5xx) is retried
  // automatically a few times; a lost session (another tab of this browser
  // replaced or ended the shared cookie) is re-opened for this page's own
  // accepted lead (action `resume`: no new lead, no Agent CRM call) and the
  // request repeated. Only price requests are repeated, never the submission.
  // If the prices still can't load, a message with Try Again replaces the
  // placeholders (no new questionnaire or lead needed).
  const PRICE_TIMEOUT_MS = 15000;
  const RETRY_DELAYS_MS = [1000, 2500, 5000];
  const retryBox = $('[data-qf-retry-box]');
  const retryMsg = $('[data-qf-retry-msg]');
  const retryBtn = $<HTMLButtonElement>('[data-qf-retry]');
  let resuming: Promise<boolean> | null = null;
  /** Re-open this page's accepted lead's quote session (one request at a time). */
  function resumeSession(): Promise<boolean> {
    if (!leadId) return Promise.resolve(false);
    resuming ??= api({ action: 'resume', lead: leadId })
      .then((r) => r.http === 200 && r.body.status === 'verified')
      .finally(() => {
        resuming = null;
      });
    return resuming;
  }
  function priceStatus(state: 'ok' | 'loading' | 'failed') {
    retryBox.hidden = state === 'ok';
    retryBtn.hidden = state !== 'failed';
    retryMsg.textContent = state === 'loading' ? 'Still loading your rates…' : state === 'failed' ? `Your rates didn't load. Please try again, or call ${funnelPhone}.` : '';
  }
  async function fetchPrices(k: string) {
    const ctl = new AbortController();
    const t = window.setTimeout(() => ctl.abort(), PRICE_TIMEOUT_MS);
    try {
      const res = await fetch('/api/price-explorer/', { method: 'POST', headers: jsonHeaders(), body: k, credentials: 'same-origin', signal: ctl.signal });
      return { http: res.status, body: (await res.json().catch(() => ({}))) as Record<string, any> };
    } catch {
      return { http: 0, body: {} as Record<string, any> };
    } finally {
      window.clearTimeout(t);
    }
  }
  let lastQuote: PriceQuote | null = null;
  async function reprice(quote: PriceQuote) {
    if (expired) return;
    lastQuote = quote;
    const k = JSON.stringify(quote);
    const hit = cache.get(k);
    if (hit) {
      priceStatus('ok');
      return render(quote, hit.categories, hit.comparison);
    }
    const mine = ++seq;
    let resumed = false;
    // A slow answer (e.g. a server cold start) says so instead of silent placeholders.
    const slow = window.setTimeout(() => {
      if (mine === seq && !expired) priceStatus('loading');
    }, 3000);
    try {
      for (let attempt = 0; ; attempt++) {
        const r = await fetchPrices(k);
        if (mine !== seq || expired) return;
        if (r.http === 401) {
          // Once per request: re-open this page's own accepted lead, then repeat the request.
          if (!resumed) {
            resumed = true;
            if (await resumeSession()) {
              if (mine !== seq) return;
              attempt--;
              continue;
            }
          }
          priceStatus('ok');
          return sessionLost();
        }
        if (r.http === 200 && r.body.status === 'ok') {
          cache.set(k, { categories: r.body.categories, comparison: r.body.comparison });
          priceStatus('ok');
          return render(quote, r.body.categories, r.body.comparison);
        }
        const transient = r.http === 0 || r.http >= 500;
        // Timeout, network error or server error: try again a few times.
        if (transient && attempt < RETRY_DELAYS_MS.length) {
          priceStatus('loading');
          await new Promise((ok) => window.setTimeout(ok, RETRY_DELAYS_MS[attempt]));
          if (mine !== seq || expired) return;
          continue;
        }
        if (transient) {
          for (const el of cards.values()) setCard(el, null, 'unavailable', '');
          return priceStatus('failed');
        }
        // A definite answer (bad input, rate limit): shown as before.
        priceStatus('ok');
        for (const el of cards.values()) setCard(el, null, 'unavailable', r.body.message ?? 'Prices are not available right now.');
        return;
      }
    } finally {
      window.clearTimeout(slow);
    }
  }
  retryBtn.addEventListener('click', () => {
    if (!lastQuote) return;
    priceStatus('loading');
    void reprice(lastQuote);
  });
  adjust.addEventListener('change', () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const q = readAdjust();
      if (!q) return;
      track('quote_pricing_adjust');
      // The funnel's own answers keep a coverage amount; a Desired Premium is results-page only.
      Object.assign(answers, { age: q.age, gender: q.gender, tobacco: q.tobacco }, q.coverage ? { coverage: q.coverage } : {});
      saveSteps();
      void reprice(q);
    }, 200);
  });
  adjPremiumInput.addEventListener('input', () => adjust.dispatchEvent(new Event('change')));
  // Desired Premium: the input opens (and takes focus) at once.
  // V12.1 coverage selection history: each deliberate coverage choice by the visitor (a real click or key press,
  // never a rerender, recalculation or refresh) is sent once, at once, with its own id and order. The server prices it
  // with the same engine and queues it for the dialer; keepalive lets it finish when the page closes.
  let selectionN = 0;
  adjust.querySelectorAll<HTMLInputElement>('input[name="coverage"]').forEach((r) =>
    r.addEventListener('change', (e) => {
      adjPremium.hidden = r.value !== 'premium';
      if (r.value === 'premium') adjPremiumInput.focus();
      const q = e.isTrusted && r.checked && Number(r.value) > 0 ? readAdjust() : null;
      if (q?.coverage) {
        const body = JSON.stringify({ action: 'coverage-select', quote: q, selectionId: crypto.randomUUID(), n: ++selectionN, at: new Date().toISOString() });
        fetch('/api/quote/', { method: 'POST', headers: jsonHeaders(), body, credentials: 'same-origin', keepalive: true }).catch(() => {});
      }
    }),
  );
  adjust.addEventListener('submit', (e) => e.preventDefault());

  /** Reveal prices in place (no navigation, no reload). */
  // When this quote access ends (the server's fixed expiry, 12 hours after the unlock).
  let accessExpiresAt = 0;
  // Results countdown (V2.0): 10:00 from the first time this visit's prices
  // appear; a refresh or a pricing change keeps the same end time. At 0:00
  // the prices are hidden (safe stand-ins, as while loading) and
  // Start New Quote begins a fresh visit.
  const countdown = $('[data-qf-countdown]');
  const restart = $<HTMLButtonElement>('[data-qf-restart]');
  let expired = false;
  let stopCountdown: (() => void) | null = null;
  function expireResults() {
    expired = true;
    window.clearTimeout(timer);
    pricing.dataset.expired = 'true';
    adjust.hidden = true;
    refNote.hidden = true;
    let i = 0;
    for (const el of cards.values()) {
      el.querySelector<HTMLElement>('[data-qf-amount]')!.innerHTML = `<span class="qf-blur" aria-hidden="true">${STAND_INS[i++]}</span><span class="visually-hidden">This offer has expired</span>`;
      el.querySelector<HTMLElement>('[data-qf-note]')!.textContent = '';
      el.querySelector<HTMLButtonElement>('[data-qf-save]')!.disabled = true;
      el.querySelector<HTMLButtonElement>('[data-qf-apply-q]')!.disabled = true;
    }
    renderComparison(undefined);
    restart.hidden = false;
  }
  // Quote expiration V1.0 (Randy, November 2026; ends at midnight since December 2026, below): every [data-qf-quote-cd] shows the same
  // countdown, to the server's fixed quote expiry (accessExpiresAt: 24 hours after the
  // unlock, never renewed by a refresh or a return visit). At 00:00:00 the quote has expired:
  // its prices are hidden and Start New Quote requests refreshed rates. Independent of the
  // 10-minute viewing timer above.
  let quoteTick = 0;
  const hms = (ms: number) => {
    const t = Math.max(0, Math.ceil(ms / 1000));
    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(Math.floor(t / 3600))}:${p(Math.floor((t % 3600) / 60))}:${p(t % 60)}`;
  };
  // Midnight expiration (Randy, December 2026): the countdown ends at midnight, in the visitor's
  // local time zone, at the end of the day the quote was generated. The generation time is the
  // server's fixed unlock (accessExpiresAt minus the 24-hour SESSION_MS), so a refresh or a
  // return visit never extends it. Midnight always comes before the server's own 24-hour expiry.
  const QUOTE_ACCESS_MS = 24 * 60 * 60 * 1000; // SESSION_MS in server/quote/session.js
  const midnightAfter = (t: number) => {
    const d = new Date(t);
    d.setHours(24, 0, 0, 0);
    return Math.min(d.getTime(), t + QUOTE_ACCESS_MS);
  };
  function startQuoteCountdown() {
    window.clearInterval(quoteTick);
    if (!accessExpiresAt) return;
    const endsAt = midnightAfter(accessExpiresAt - QUOTE_ACCESS_MS);
    const tick = () => {
      const left = endsAt - Date.now();
      const text = hms(left);
      root!.querySelectorAll<HTMLElement>('[data-qf-quote-cd]').forEach((el) => {
        if (el.textContent !== text) el.textContent = text;
      });
      if (left <= 0) {
        window.clearInterval(quoteTick);
        pricing.dataset.quoteExpired = 'true';
        expireResults();
      }
    };
    tick();
    quoteTick = window.setInterval(tick, 1000);
  }
  restart.addEventListener('click', () => {
    restart.disabled = true;
    void restartQuote(leadId);
  });
  function unlock(quote: PriceQuote, test: boolean, expiresAt?: unknown) {
    if (typeof expiresAt === 'number') accessExpiresAt = expiresAt;
    let pageCd: HTMLElement | null = null;
    unlocked = true;
    pricing.dataset.locked = 'false';
    testBanner.hidden = !test;
    adjust.hidden = false;
    refNote.hidden = false;
    // Randy (November 2026, wording V1.1): the number is a call link. V1.10: /get-rates/
    // results use the funnel's campaign number (data-funnel-phone), every other page keeps 888-862-9456.
    const call = document.createElement('a');
    // Funnel synchronization V1.0: /free-quote/ uses the same results line as /get-rates/.
    const fbResults = !applyPage;
    call.href = fbResults ? `tel:+1${funnelPhone.replace(/\D/g, '')}` : 'tel:8888629456';
    call.textContent = fbResults ? funnelPhone : '888-862-9456';
    call.className = 'qf-tel-mark';
    // Quote expiration V1.0 (Randy, November 2026): /get-rates/ and /free-quote/ read "Call
    // 888-656-4648 to Qualify for These Rates Within <24-hour countdown>"; /apply/ keeps its own line.
    if (fbResults) {
      // Results update (Randy, December 2026): "Book a Consultation: 888-656-4648" (was "Call Now:") and "This Page Closes In"
      // with the 10-minute countdown (the 24-hour countdown stays in the cards).
      pageCd = document.createElement('span');
      pageCd.className = 'qf-cd';
      pageCd.setAttribute('role', 'timer');
      // Insurance Options V1.9: the call line moved to Randy's panel above the cards; only the countdown stays here.
      // V2.8: follow-up sentence, then "Call Us Within <countdown>" centered beneath it.
      const follow = document.createElement('span');
      follow.className = 'qf-follow';
      follow.textContent = "We Follow Up on Every Request With a Phone Call, But You're Welcome to Call Us First.";
      // V4.2: the "Call Us Within" countdown heading is not shown with the quote access experience (the timer still runs).
      if (!gate) { resultsTitle.replaceChildren(follow, 'Call Us Within ', pageCd); resultsTitle.classList.remove('visually-hidden'); }
    }
    else { resultsTitle.replaceChildren('Call ', call, ' for even lower-cost State-specific plans.'); resultsTitle.classList.remove('visually-hidden'); }
    // The 10-minute viewing timer keeps running unchanged but is never shown on these pages.
    resultsLead.hidden = fbResults;
    stopCountdown?.();
    // The hidden 10-minute timer hides the prices at 10 minutes on every page (Randy, December 2026:
    // restored; the visitor runs a new quote or calls). The 72-hour countdown is shown alongside it.
    stopCountdown = runCountdown(fbResults && pageCd ? pageCd : countdown, offerExpiresAt('results'), expireResults);
    if (fbResults) startQuoteCountdown();
    // V1.5: on /apply/ with the questions open, the rates load behind them (no jump to the results).
    if (applyPage && current === 9) {
      fillAdjust(quote);
      void reprice(quote);
      return;
    }
    if (expired) {
      show(7, false);
      return;
    }
    fillAdjust(quote);
    show(7, false);
    // Stay on the page; bring the top of the results into view.
    resultsTitle.focus({ preventScroll: true });
    root!.scrollIntoView({ block: 'start', behavior: 'auto' });
    void reprice(quote);
  }

  // Apply Now -> server records the choice -> carrier-specific questions.
  const intakeTitle = $('[data-qf-intake-title]');
  const intakeSub = $('[data-qf-intake-sub]');
  const intakeQ = $('[data-qf-intake-q]');
  const intakeCount = $('[data-qf-intake-count]');
  const intakeText = $('[data-qf-intake-text]');
  const intakeDone = $('[data-qf-intake-done]');
  const intakeDoneText = $('[data-qf-intake-done-text]');
  const intakeStatus = $('[data-qf-intake-status]');
  let intakeCategory = '';
  let questionId = '';
  let completed = false;

  function intakeFinished(reason: string, flag: string | null) {
    intakeQ.hidden = true;
    intakeDone.hidden = false;
    intakeDoneText.textContent =
      reason === 'guaranteed-issue' ? 'No health questions asked. Your selection was saved.'
      : flag === 'may-not-qualify' ? 'Thank you. Your answers were saved, and Funeral Funds can help you find other coverage.'
      : reason === 'no-question-set' ? 'Your selection was saved.'
      : 'Thank you. Your answers were saved.';
  }
  function finish() {
    if (completed) return;
    completed = true;
    // The funnel's lead is counted when the server accepts it (ff:lead), never on /help/.
    location.assign(lead.formspark.successPath);
  }
  $('[data-qf-intake-finish]').addEventListener('click', finish);

  async function intakeStep(body: Record<string, unknown>) {
    setStatus(intakeStatus, '');
    let r = await api(body);
    if (r.http === 401 && (await resumeSession())) r = await api(body);
    if (r.http === 401) return sessionLost();
    if (r.http !== 200) {
      setStatus(intakeStatus, r.body.message ?? `Sorry, something went wrong. Please call ${funnelPhone}.`, true);
      return;
    }
    if (r.body.status === 'question') {
      const q = r.body.question;
      questionId = q.id;
      intakeQ.hidden = false;
      intakeDone.hidden = true;
      intakeCount.textContent = `Question ${q.index} of ${q.total}`;
      intakeText.textContent = q.text;
      intakeText.focus?.();
      return;
    }
    intakeFinished(r.body.reason, r.body.flag);
  }
  root.querySelectorAll<HTMLButtonElement>('[data-qf-answer]').forEach((btn) =>
    btn.addEventListener('click', () => intakeStep({ action: 'intake-answer', category: intakeCategory, questionId, answer: btn.dataset.qfAnswer })),
  );

  // Start: only this browser's own quote session returns to the live prices;
  // any other (new tab, new visit) starts at the first question.
  // v5.8: the visit's entry; a Male or Female choice made in an article's
  // sidebar is applied here, so the visitor starts at the age question (Back
  // still returns to the choice).
  if (!applyPage) track('quote_funnel_entry');
  if (arrival?.fromSidebar) track('quote_sidebar_select');
  const preselect = arrival?.preselect ?? null;
  if (preselect) {
    answers.gender = preselect;
    root.querySelectorAll('[data-pick="gender"]').forEach((b) => b.setAttribute('aria-pressed', String((b as HTMLElement).dataset.value === preselect)));
    saveSteps();
    complete(1);
    show(2);
  }
  (async () => {
    if (preview) {
      const r = await previewSession(preview).catch(() => null);
      if (r?.http === 200 && r.body.status === 'verified' && r.body.quote) {
        visitorName = String(r.body.firstName ?? '');
        unlock(r.body.quote as PriceQuote, true, r.body.expiresAt);
        const openPreview = () => { if (previewKind === 'video') intro.openPreview(() => resultsTitle.focus({ preventScroll: true })); };
        gate?.setSmsConsent(r.body.smsConsent === true);
        if (gate && previewKind === 'v3') {
          const q = r.body.quote as PriceQuote;
          // V6.1 (preview builds only): the sample quote runs the Live Connect V6.1 flow.
          startTrialFlow('preview-v3', q, '', {});
          return;
        }
        if (gate) gate.start(`preview-${previewKind}`, quoteRef((r.body.quote as PriceQuote).age, r.body.contact?.phone), openPreview, gateInfo(r.body.contact?.phone, r.body.quote as PriceQuote, String(r.body.contact?.state ?? r.body.state ?? '')));
        else openPreview();
        return;
      }
    }
    // Previews only: ?preview=journey always starts a fresh quote at the first question (never resumes the earlier one).
    if (ownerFresh || previewJourney) {
      if (!preselect && current === 1) show(1, false);
      return;
    }
    let { http, body } = await api({ action: 'session' });
    // V1.5: from APPLY NOW, a network error or server hiccup is retried; only a
    // definite "no quote session" answer falls back to the quote form.
    for (const wait of [1000, 2500, 5000]) {
      if (!(applyPage && applyQuote) || (http > 0 && http < 500)) break;
      await new Promise((r) => setTimeout(r, wait));
      ({ http, body } = await api({ action: 'session' }));
    }
    if (http === 200 && body.status === 'verified' && body.quote) {
      visitorName = String(body.firstName ?? '');
      if (typeof body.lead === 'string') leadId = body.lead;
      if (applyPage) {
        applySession = true;
        app.setSession(true);
        app.prefill(applyQuote ?? (body.quote as Record<string, unknown>));
        api({ action: 'questionnaire-info' }).then((r) => { if (r.body?.prefill) app.prefill(r.body.prefill); }).catch(() => {});
        applyQuote ??= quoteReady() ?? (body.quote as PriceQuote);
        if (body.contact) who = { name: String(body.contact.name ?? ''), phone: String(body.contact.phone ?? ''), state: String(body.contact.state ?? '') };
        fillAppSummary(applyQuote);
        const open = current === 9;
        unlock(applyQuote, body.testMode, body.expiresAt);
        if (!open) show(9);
        return;
      }
      const q = quoteReady() ?? (body.quote as PriceQuote);
      unlock(q, body.testMode, body.expiresAt);
      gate?.setSmsConsent(body.smsConsent === true);
      if (gate && TRIAL_ARROW) startTrialFlow(leadId, q, String(body.contact?.phone ?? ''), gateInfo(body.contact?.phone, q, String(body.contact?.state ?? body.state ?? '')));
      else gate?.start(leadId, quoteRef(q.age, body.contact?.phone), () => {}, gateInfo(body.contact?.phone, q, String(body.contact?.state ?? body.state ?? '')));
      return;
    }
    // Only if the visitor hasn't already answered (an answer given while this
    // check was loading must not send them back to the first question).
    // V1.7: no quote session: the same questionnaire, standalone (blank details, the call notice under the button).
    if (applyPage) {
      app.setSession(false);
      if (applyQuote) app.prefill(applyQuote);
      return;
    }
    if (!preselect && current === 1) show(1, false);
  })();
}
