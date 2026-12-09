// V1.2 Personalized Text Proposal (Randy, December 2026): the section above the quote results
// (src/components/quote/QuoteFunnelPage.astro) and VIEW MY PROPOSAL at the bottom. Server: server/quote/handler.js
// actions proposal-info, proposal-image and proposal-send. The rates below never depend on this section.
// Personalized Proposal Launch V1.0: while proposal texting is off (server/quote/proposal.js PROPOSAL_TEXTING), the
// page renders a VIEW MY PROPOSAL button at the top instead of the text section; both buttons open the same proposal.

type Headers = () => Record<string, string>;
const SAMPLE_SRC = '/images/proposal-sample.png';
const SAMPLE_MS = 3000;

import { toE164US } from '../../server/quote/phone.js';

// The same check as the server (server/quote/phone.js).
const validPhone = (v: string) => toE164US(v) !== null;

export function initProposal(root: HTMLElement, headers: Headers) {
  const results = root.querySelector<HTMLElement>('[data-step="7"]');
  const views = [...root.querySelectorAll<HTMLButtonElement>('[data-qf-prop-view]')];
  const dlg = root.querySelector<HTMLDialogElement>('[data-qf-prop-dlg]');
  if (!results || !views.length || !dlg) return;
  const box = root.querySelector<HTMLElement>('[data-qf-prop]'); // only while proposal texting is on
  const img = dlg.querySelector<HTMLImageElement>('[data-qf-prop-img]')!;
  const msg = dlg.querySelector<HTMLElement>('[data-qf-prop-msg]')!;
  const save = dlg.querySelector<HTMLAnchorElement>('[data-qf-prop-save]')!;
  let loaded = false;
  let timer = 0;
  let objectUrl = '';

  const post = (body: Record<string, unknown>) =>
    fetch('/api/quote/', { method: 'POST', headers: headers(), body: JSON.stringify(body), credentials: 'same-origin' });

  function closeDialog() {
    clearTimeout(timer);
    if (dlg!.open) dlg!.close();
  }
  dlg.querySelector('[data-qf-prop-close]')!.addEventListener('click', closeDialog);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDialog(); });
  dlg.addEventListener('close', () => clearTimeout(timer));

  function open(src: string, alt: string, canSave: boolean) {
    clearTimeout(timer);
    msg.textContent = '';
    img.alt = alt;
    if (src) img.src = src; else img.removeAttribute('src');
    save.hidden = !canSave;
    if (canSave) save.href = src;
    if (!dlg!.open) dlg!.showModal();
  }

  // VIEW MY PROPOSAL (top and bottom): no consent needed; nothing sent; stays open until closed; can be saved.
  async function viewProposal() {
    if (objectUrl) { open(objectUrl, 'Your personalized proposal', true); return; }
    open('', 'Your personalized proposal', false);
    msg.textContent = 'Loading your proposal...';
    try {
      const res = await post({ action: 'proposal-image' });
      if (res.status !== 200) throw new Error('unavailable');
      const blob = await res.blob();
      objectUrl = URL.createObjectURL(blob);
      open(objectUrl, 'Your personalized proposal', true);
    } catch {
      msg.textContent = 'Your proposal is not available right now. Please try again.';
    }
  }
  for (const v of views) v.addEventListener('click', () => void viewProposal());

  // V1.3 text proposal section (inactive while proposal texting is off).
  function initTexting(box: HTMLElement) {
    const form = box.querySelector<HTMLFormElement>('[data-qf-prop-form]')!;
    const phone = box.querySelector<HTMLInputElement>('[data-qf-prop-phone]')!;
    const consent = box.querySelector<HTMLInputElement>('[data-qf-prop-consent]')!;
    const send = box.querySelector<HTMLButtonElement>('[data-qf-prop-send]')!;
    const err = box.querySelector<HTMLElement>('[data-qf-prop-error]')!;
    const done = box.querySelector<HTMLElement>('[data-qf-prop-done]')!;
    let sending = false;

    // V1.3: the button stays clickable; only a send in progress disables it.
    const choice = consent.closest('label')!;
    const update = () => { send.disabled = sending; if (consent.checked) { choice.removeAttribute('data-invalid'); consent.removeAttribute('aria-invalid'); } };
    phone.addEventListener('input', () => { err.hidden = true; update(); });
    consent.addEventListener('change', update);

    const showDone = (text: string) => {
      form.hidden = true;
      done.textContent = text;
      done.hidden = false;
    };

    // View a Sample Report: closes by itself after 3 seconds, or with the close button.
    box.querySelector('[data-qf-prop-sample]')!.addEventListener('click', () => {
      open(SAMPLE_SRC, 'Sample personalized proposal', false);
      timer = window.setTimeout(closeDialog, SAMPLE_MS);
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validPhone(phone.value)) { err.textContent = 'Please enter a valid 10-digit US mobile number.'; err.hidden = false; return; }
      if (sending) return;
      // V1.3: no affirmative SMS consent: highlight the unchecked box in red and focus it; nothing is sent or recorded.
      if (!consent.checked) { choice.setAttribute('data-invalid', ''); consent.setAttribute('aria-invalid', 'true'); consent.focus(); return; }
      sending = true;
      update();
      try {
        const res = await post({ action: 'proposal-send', phone: phone.value, consent: true, consentVersion: form.dataset.consentVersion });
        const data = await res.json().catch(() => ({}));
        if (res.status === 200 && data.status === 'ok') {
          showDone(data.duplicate ? 'Your proposal has already been sent.' : 'Thank you! Your proposal is on its way by text.');
          done.focus();
          return;
        }
        err.textContent = typeof data.message === 'string' ? data.message : 'Something went wrong. Please try again.';
        err.hidden = false;
      } catch {
        err.textContent = 'Something went wrong. Please try again.';
        err.hidden = false;
      }
      sending = false;
      update();
    });

    return {
      show(data: { phone?: unknown; sent?: unknown }) {
        phone.value = typeof data.phone === 'string' ? data.phone : '';
        if (data.sent) showDone('Your proposal has been sent.');
        update();
        box.hidden = false;
      },
      reset() {
        sending = false;
        box.hidden = true;
        form.hidden = false;
        done.hidden = true;
        consent.checked = false;
        choice.removeAttribute('data-invalid');
        err.hidden = true;
        update();
      },
    };
  }
  const texting = box ? initTexting(box) : null;

  async function load() {
    if (loaded) return;
    loaded = true;
    try {
      const res = await post({ action: 'proposal-info' });
      const data = await res.json().catch(() => ({}));
      if (res.status !== 200 || data.offered !== true) return;
      texting?.show(data);
      for (const v of views) v.hidden = false;
    } catch {
      loaded = false;
    }
  }

  // Start New Quote locks the results: the buttons (and section) reset for the next quote.
  function reset() {
    loaded = false;
    for (const v of views) v.hidden = true;
    if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = ''; }
    texting?.reset();
    closeDialog();
  }

  // The buttons load once the results are shown (and only for a verified quote session).
  const check = () => {
    if (results.dataset.locked === 'true') { if (loaded) reset(); return; }
    if (!results.hidden) void load();
  };
  new MutationObserver(check).observe(results, { attributes: true, attributeFilter: ['hidden', 'data-locked'] });
  check();
}
