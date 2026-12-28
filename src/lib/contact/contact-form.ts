// Contact Randy form V1.2 (Randy, December 2026): the About page's REACH OUT TO RANDY form, placed by
// <div data-contact-randy></div> in the page Markdown (src/lib/lead/quote-form-plugin.ts). The quote funnel's
// contact step reused: the same four fields and requirements (First Name, Last Name, Email Address, Mobile
// Number), its two-step split button (STEP 1: CLICK HERE / REQUEST RANDY CONTACT ME, green; STEP 2: CHECK HERE /
// the optional TEXT ME box, unchecked), its curved arrow and its consent text (only the button name adapted).
// Script: src/scripts/contact-randy.ts. Server: POST /api/quote/ actions contact and contact-sms.
import { FOLLOW_UP_INTERVALS } from '../../../server/quote/followup.js';
import { CONTACT_CONSENT_DISCLOSURE, CONTACT_CONSENT_VERSION, FUTURE_CONSENT_DISCLOSURE, FUTURE_CONSENT_VERSION, SMS_CONSENT_LABEL, SMS_CONSENT_VERSION, SMS_CONSENT_WINDOW_SECONDS, SMS_DISCLOSURE_TEXT } from '../../../server/quote/consent.js';

const field = (id: string, label: string, attrs: string) =>
  `<div class="cr-field"><label class="cr-label" for="cr-${id}">${label}</label><input class="cr-input" id="cr-${id}" ${attrs} required aria-describedby="cr-${id}-error" /><p class="cr-error" id="cr-${id}-error" hidden></p></div>`;

const CSS = `
.cr{margin:var(--space-6) 0;border:2px solid var(--color-primary);border-radius:var(--radius);background:#f7f3e8;overflow:hidden;overflow:clip;scroll-margin-top:var(--space-4)}
.cr .cr__head{margin:0;padding:var(--space-3);background:var(--color-primary);color:#fff;text-align:center;font-weight:900;font-size:1.375rem;line-height:1.2;letter-spacing:.02em}
.cr .cr__body{padding:var(--space-4) var(--space-3)}
.cr .cr__sub{margin:0 0 var(--space-3);text-align:center;color:var(--color-primary);font-weight:700;font-size:1.0625rem;line-height:1.35}
.cr .cr-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--space-2) .625rem;margin-bottom:var(--space-4)}
@media (max-width:21.5rem){.cr .cr-grid>.cr-field:nth-child(n+3){grid-column:1/-1}}
.cr .cr-field{display:grid;gap:.25rem}
.cr .cr-label{display:block;margin:0;padding:0;font-weight:700;font-size:1.0625rem;color:var(--color-text)}
.cr .cr-input{width:100%;min-width:0;min-height:3.125rem;font-size:1.25rem;padding:0 .625rem;border:2px solid #8a8f8b;border-radius:var(--radius);background:#fff;color:var(--color-text)}
.cr p.cr-error{margin:0;color:var(--color-error);font-weight:600;font-size:1rem}
.cr .qf-cgroup{position:relative}
.cr .qf-split{display:grid;grid-template-columns:2fr 1fr;grid-template-rows:auto auto auto auto;column-gap:3px;row-gap:0}
.cr .qf-split__sec{grid-row:1/span 2;display:grid;grid-template-rows:subgrid;row-gap:2px;justify-items:center;align-items:center;margin:0;padding:.5rem .25rem;border:0;background:var(--color-cta);color:var(--color-on-cta);font-weight:800;text-align:center;line-height:1.1;cursor:pointer;min-height:4.25rem;font-family:inherit}
.cr .qf-split__left{grid-column:1;width:100%;border-radius:.5rem 0 0 .5rem;background:var(--color-primary);color:#fff}
.cr .qf-split__right{grid-column:2;border-radius:0 .5rem .5rem 0}
.cr .qf-split__sec:hover{filter:brightness(.93)}
.cr .qf-split__sec:disabled{opacity:.7;cursor:wait}
.cr .qf-split__step{align-self:end;font-size:clamp(.625rem,2.6vw,.8125rem);font-weight:800;letter-spacing:0}
.cr .qf-split__main{align-self:start;display:flex;align-items:center;justify-content:center;min-height:1.75rem;font-size:clamp(.75rem,3.4vw,1.0625rem);font-weight:900;letter-spacing:.01em;white-space:nowrap}
.cr .qf-split__row{gap:.3rem;font-size:clamp(.9375rem,4.3vw,1.5rem)}
.cr .qf-split__row input{flex:none;width:1.75rem;height:1.75rem;margin:0;appearance:none;-webkit-appearance:none;border:2px solid #fff;border-radius:.3rem;background:#fff;box-shadow:0 0 0 2px rgba(0,0,0,.35);cursor:pointer;display:grid;place-content:center}
.cr .qf-split__row input:checked::after{content:'';width:.95rem;height:.5rem;border:solid #173f35;border-width:0 0 4px 4px;transform:translateY(-2px) rotate(-45deg)}
.cr .qf-split__row input:focus-visible{outline:3px solid #173f35;outline-offset:2px}
.cr p.qf-split__disc{grid-column:1/-1;margin:0;padding:2px 4px 0;font-size:12px;line-height:1.3;color:#5b6560;text-align:center;text-wrap:pretty}
.cr p.qf-split__disc[data-cr-sms-para]{grid-row:3;padding-top:2.5rem}
.cr p.qf-split__links{grid-row:4}
.cr .qf-split__links a{color:#5b6560}
.cr .qf-arrow{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none;z-index:1}
.cr .qf-arrow__path{transform-box:fill-box}
.cr .qf-cgroup:not([data-arrow='cta']):not([data-arrow='sms']) .qf-arrow{display:none}
.cr .qf-cgroup[data-window='on'] .qf-arrow{animation:qf-arrow-bounce .28s ease-in-out infinite alternate}
@keyframes qf-arrow-bounce{from{transform:translate(calc(var(--qf-ax,0px)*-.6),calc(var(--qf-ay,-10px)*-.6)) scale(1);filter:drop-shadow(0 0 2px rgba(211,47,47,.6))}to{transform:translate(calc(var(--qf-ax,0px)*1.6),calc(var(--qf-ay,-10px)*1.6));filter:drop-shadow(0 0 10px rgba(255,214,0,1)) drop-shadow(0 0 4px rgba(211,47,47,1))}}
.cr .qf-cgroup[data-window='on'] .qf-arrow__path{animation:qf-arrow-flash .36s steps(1) infinite;stroke-width:9}
.cr .qf-cgroup[data-window='on'] #cr-arrow-head path{animation:qf-arrow-flash-fill .36s steps(1) infinite}
.cr .qf-cgroup[data-window='on'] .qf-arrow__halo{stroke-width:14}
@keyframes qf-arrow-flash{0%{stroke:#d32f2f}50%{stroke:#ffd600}}
@keyframes qf-arrow-flash-fill{0%{fill:#d32f2f}50%{fill:#ffd600}}
.cr .qf-cgroup[data-arrow='sms'] .qf-split__row input:not(:checked){animation:qf-box-ring .48s ease-out infinite}
@keyframes qf-box-ring{0%{box-shadow:0 0 0 2px rgba(0,0,0,.35),0 0 0 0 rgba(255,214,0,1)}100%{box-shadow:0 0 0 2px rgba(0,0,0,.35),0 0 0 12px rgba(255,214,0,0)}}
@media (prefers-reduced-motion:reduce){.cr .qf-cgroup[data-window='on'] .qf-arrow{animation-duration:1.4s}.cr .qf-cgroup[data-window='on'] .qf-arrow__path,.cr .qf-cgroup[data-window='on'] #cr-arrow-head path,.cr .qf-cgroup[data-window='on'] .qf-split__row input{animation:none}}
.cr p.cr-status{margin:var(--space-3) 0 0;text-align:center;font-weight:600}
.cr p.cr-status:empty{display:none}
.cr p.cr-status.is-error{color:var(--color-error)}
.cr .cr__done{text-align:center;color:var(--color-primary)}
.cr .cr__done[hidden]{display:none}
.cr p.cr__thanks{margin:0 0 var(--space-3);font-weight:900;font-size:1.375rem;line-height:1.3}
.cr p.cr__call-lead{margin:0 0 var(--space-2);font-size:1rem}
.cr a.cr__call{display:inline-flex;align-items:center;justify-content:center;min-height:var(--tap-target,44px);padding:var(--space-2) var(--space-5,1.5rem);border-radius:var(--radius);background:var(--color-cta);color:var(--color-on-cta);font-weight:900;font-size:1.25rem;text-decoration:none}
.cr a.cr__call:hover{filter:brightness(.9);color:var(--color-on-cta)}
`.replace(/\n/g, '');

// Future Follow-Up Request V2.0 (Randy, December 2026): /future/ uses this form with the fourteen follow-up buttons
// under the fields, the orange STEP 1 (REQUEST FOLLOW-UP, as on the /get-rates/ quote funnel) and its own disclosure.
const FUTURE_CSS = `
.cr.cr--future{margin:0}
.cr--future .qf-split__left{background:var(--color-cta);color:var(--color-on-cta)}
.cr--future .fu{margin:0 0 var(--space-4);padding:0;border:0;min-width:0}
.cr--future .fu__legend{display:block;width:100%;margin:0 0 var(--space-2);padding:0;text-align:center;font-weight:900;font-size:1.1875rem;color:var(--color-primary)}
.cr--future .fu__row{display:flex;flex-wrap:wrap;justify-content:center;gap:.375rem}
.cr--future .fu__row+.fu__row{margin-top:.5rem}
.cr--future .fu__btn{flex:0 0 calc((100% - 3 * .375rem) / 4);min-width:0;min-height:2.75rem;margin:0;padding:0;border:1px solid rgba(23,63,53,.35);border-radius:.375rem;color:#173f35;font:inherit;font-weight:800;font-size:clamp(.75rem,3.6vw,.9375rem);line-height:1;white-space:nowrap;cursor:pointer}
.cr--future .fu__btn[data-kind='day']{background:#d4dfd5}
.cr--future .fu__btn[data-kind='week']{background:#eaddc4}
.cr--future .fu__btn:hover{filter:brightness(.95)}
.cr--future .fu__btn[aria-pressed='true']{background:#173f35;border-color:#173f35;color:#fff}
.cr--future .fu__btn:focus-visible{outline:3px solid var(--color-focus,#173f35);outline-offset:2px}
@media (min-width:36rem){.cr--future .fu__btn{flex-basis:calc((100% - 6 * .375rem) / 7);font-size:.9375rem}}
`.replace(/\n/g, '');

const intervalRow = (kind: 'day' | 'week') =>
  `<div class="fu__row">` +
  FOLLOW_UP_INTERVALS.filter((x) => x.kind === kind).map((x) => `<button type="button" class="fu__btn" data-kind="${kind}" data-fu-pick="${x.id}" aria-pressed="false">${x.label}</button>`).join('') +
  `</div>`;

export function contactFormHtml(opts: { variant?: 'future' } = {}): string {
  const future = opts.variant === 'future';
  return (
    `<section class="cr${future ? ' cr--future' : ''}" id="${future ? 'future-follow-up' : 'contact-randy'}" aria-labelledby="${future ? 'future-title' : 'cr-title'}" data-contact-randy${future ? ' data-form="future"' : ''} data-consent-version="${future ? FUTURE_CONSENT_VERSION : CONTACT_CONSENT_VERSION}" data-sms-consent-version="${SMS_CONSENT_VERSION}" data-sms-window="${SMS_CONSENT_WINDOW_SECONDS}" data-pagefind-ignore>` +
    `<style>${CSS}${future ? FUTURE_CSS : ''}</style>` +
    (future ? '' : `<h2 class="cr__head" id="cr-title">REACH OUT TO RANDY</h2>`) +
    `<div class="cr__body">` +
    (future ? '' : `<p class="cr__sub">Ask questions, request a policy review, or get help finding affordable burial insurance.</p>`) +
    `<form class="cr__form" novalidate data-cr-form>` +
    `<div class="cr-grid">` +
    field('first', 'First Name', 'name="firstName" type="text" autocomplete="given-name" maxlength="30"') +
    field('last', 'Last Name', 'name="lastName" type="text" autocomplete="family-name" maxlength="30"') +
    field('email', 'Email Address', 'name="email" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="254"') +
    field('phone', 'Mobile Number', 'name="phone" type="tel" inputmode="tel" autocomplete="tel-national"') +
    `</div>` +
    (future ? `<fieldset class="fu" aria-describedby="cr-followUp-error"><legend class="fu__legend">When Would You Like Me to Follow Up?</legend>${intervalRow('day')}${intervalRow('week')}<p class="cr-error" id="cr-followUp-error" hidden></p></fieldset>` : '') +
    `<div class="qf-cgroup" data-cr-cgroup><div class="qf-split">` +
    `<button class="qf-split__sec qf-split__left" type="submit" aria-describedby="cr-disclosure" data-cr-submit><span class="qf-split__step">STEP 1: CLICK HERE</span><span class="qf-split__main">${future ? 'REQUEST FOLLOW-UP' : 'REQUEST RANDY CONTACT ME'}</span></button>` +
    `<label class="qf-split__sec qf-split__right" for="cr-sms"><span class="qf-split__step">STEP 2: CHECK HERE</span><span class="qf-split__main qf-split__row"><input type="checkbox" id="cr-sms" name="smsConsent" aria-describedby="cr-sms-label cr-sms-disclosure" data-cr-sms /><span>TEXT ME</span></span></label>` +
    `<p class="qf-split__disc" data-cr-sms-para><span id="cr-sms-label">${SMS_CONSENT_LABEL}</span> <span id="cr-sms-disclosure">${SMS_DISCLOSURE_TEXT}</span> | <span id="cr-disclosure">${future ? FUTURE_CONSENT_DISCLOSURE : CONTACT_CONSENT_DISCLOSURE}</span></p>` +
    `<p class="qf-split__disc qf-split__links"><a href="/privacy-policy/" target="_blank" rel="noopener">Privacy Policy<span class="visually-hidden"> (opens in a new tab)</span></a> | <a href="/terms-of-use/" target="_blank" rel="noopener">Terms of Use<span class="visually-hidden"> (opens in a new tab)</span></a></p>` +
    `</div>` +
    `<svg class="qf-arrow" data-cr-arrow aria-hidden="true" focusable="false"><defs><marker id="cr-arrow-head" viewBox="0 0 12 12" refX="7" refY="6" markerWidth="4" markerHeight="4" markerUnits="strokeWidth" orient="auto"><path d="M0 0 12 6 0 12 3 6z" fill="#d32f2f" stroke="#fff" stroke-width="1" /></marker></defs><path class="qf-arrow__halo" data-cr-arrow-halo d="" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="round" /><path class="qf-arrow__path" data-cr-arrow-path d="" fill="none" stroke="#d32f2f" stroke-width="7" stroke-linecap="round" marker-end="url(#cr-arrow-head)" /></svg>` +
    `</div>` +
    `<p class="cr-status" role="status" aria-live="polite" tabindex="-1" data-cr-status></p>` +
    `</form>` +
    (future
      ? `<div class="cr__done" data-cr-done hidden tabindex="-1"><p class="cr__thanks">Thank you! Randy will follow up with you on <span data-fu-date></span>.</p>`
      : `<div class="cr__done" data-cr-done hidden tabindex="-1"><p class="cr__thanks">Thank you! Randy will contact you shortly.</p>`) +
    `<p class="cr__call-lead">Prefer to talk now?</p><a class="cr__call" href="tel:8888629456">Call 888-862-9456</a></div>` +
    `</div></section>`
  );
}
