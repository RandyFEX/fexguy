// @ts-check
// Consent disclosures for the quote funnel (/free-quote/,
// Quote System v2.2). The page renders these exact strings from this module
// and the server records the text of the version the visitor saw, so the
// evidence record always holds the wording that was on screen.
//
// v6.0 (Randy, November 2026): the approved launch wording, Randy's preferred
// text with "at the number I provided" added so the consent names the number
// it covers (TCPA prior express written consent identifies the number). The
// box is optional and never pre-checked; consent is recorded only when the
// visitor checks it. Change the version whenever the wording changes, and
// never remove an old version (old evidence refers to it).

//
// v5 (Randy, November 2026, V3.8): no checkbox. The disclosure sits directly
// under SEE MY RATES; clicking the button is the visitor's consent and
// submission (recorded as method 'button-submission'). The page links
// "Privacy Policy" (CONSENT_LINK_TEXT).
//
// v4 (Randy, November 2026, V3.7): the consent box was REQUIRED (never
// pre-checked; SEE MY RATES submits only after the visitor checks it).
// Randy's approved wording; the page links "Privacy Policy" to
// /privacy-policy/ (CONSENT_LINK_TEXT).
//
// v3 (Randy, November 2026): Randy's friendlier opening sentence. The
// subject (life insurance) and the automated-messages disclosure of v2 are
// kept in a second sentence; the rest is unchanged.
// v6 (Randy, December 2026, Telnyx campaign C171S87): the button disclosure covers phone calls only; SMS consent is
// the separate, optional, unchecked checkbox below (SMS_CONSENT_TEXT). v5 stays in CONSENT_VERSIONS for older leads.
// v7 (Randy, December 2026, V13.5.2): the button now reads SEE MY 13 QUOTES INSTANTLY, so the phone-call disclosure names
// that button; otherwise identical to v6.
// v8 (Randy, December 2026, V13.5.8): one consolidated disclosure under the button covers both the phone-call consent
// (clicking the button) and the separate optional SMS checkbox. CONSENT_TEXT is the whole block as shown.
// v9 (Randy, December 2026, V21.2): the SMS sentences moved to their own block under the SMS checkbox; the disclosure
// under the button is the telephone consent only (v8 stays in CONSENT_VERSIONS for older leads).
// v10 (Randy, December 2026, V21.9): the button now reads SEE 13 PRICES INSTANTLY; otherwise identical to v9.
// v11 (Randy, December 2026, V3.4.1): the button now reads CALCULATE 13 PRICES INSTANTLY; otherwise identical to v10.
// v12 (Randy, December 2026, V3.5.1): the button now reads CALCULATE 13 PRICES; otherwise identical to v11.
export const CONSENT_VERSION = 'ff-quote-consent-v12-2026-12';
const CONSENT_V11 =
  'By clicking "Calculate 13 Prices Instantly," you consent to receive phone calls from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase. Privacy Policy | Terms of Use.';
const CONSENT_V10 =
  'By clicking "See 13 Prices Instantly," you consent to receive phone calls from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase. Privacy Policy | Terms of Use.';
export const CONSENT_DISCLOSURE =
  'By clicking "Calculate 13 Prices," you consent to receive phone calls from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase.';
export const CONSENT_TEXT = `${CONSENT_DISCLOSURE} Privacy Policy | Terms of Use.`;
// v13 (Randy, December 2026, Inbound Pricing Funnel V2.3/V2.7): the approved /get-rates/ inbound funnel, whose button
// reads CALCULATE PRICES NOW; otherwise identical to v12. Live only on the owner test page /test/get-rates/ (accepted
// by the server only in owner test mode) until Randy releases it to /get-rates/.
export const CONSENT_VERSION_GET_RATES = 'ff-quote-consent-v13-get-rates-2026-12';
export const CONSENT_DISCLOSURE_GET_RATES =
  'By clicking "Calculate Prices Now," you consent to receive phone calls from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase.';
export const CONSENT_TEXT_GET_RATES = `${CONSENT_DISCLOSURE_GET_RATES} Privacy Policy | Terms of Use.`;
// Standalone Health Questionnaire V1.0 (/apply/, December 2026): the same telephone consent, naming that page's
// button (Submit My Answers); recorded under its own version with the questionnaire.
export const QUESTIONNAIRE_CONSENT_VERSION = 'ff-questionnaire-consent-v1-2026-12';
export const QUESTIONNAIRE_CONSENT_DISCLOSURE =
  'By clicking "Submit My Answers," you consent to receive phone calls from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase.';
export const QUESTIONNAIRE_CONSENT_TEXT = `${QUESTIONNAIRE_CONSENT_DISCLOSURE} Privacy Policy | Terms of Use.`;
const CONSENT_V9 =
  'By clicking "See My 13 Quotes Instantly," you consent to receive phone calls from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase. Privacy Policy | Terms of Use.';
const CONSENT_V8 =
  'By clicking "See My 13 Quotes Instantly," you consent to receive phone calls from Funeral Funds at the number provided about your insurance request. By checking the box, you also agree to receive marketing texts about insurance quotes and offers. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out or HELP for help. Mobile information is not shared with third parties for marketing or promotional purposes. SMS consent is optional. Consent is not a condition of purchase. Privacy Policy | Terms of Use.';
const CONSENT_V7 =
  'By clicking "see my 13 quotes instantly", you agree to our Privacy Policy and consent to receive phone calls from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase.';
const CONSENT_V6 =
  'By clicking "see my rates", you agree to our Privacy Policy and consent to receive phone calls from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase.';
const CONSENT_V5 =
  'By clicking "see my rates", you agree to our Privacy Policy and consent to receive phone calls and SMS text messages from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase.';
/** Optional SMS consent checkbox (unchecked by default; not required to see rates). Exact wording shown next to it. */
// V21.2 (Randy, December 2026): prompt line, RECOMMENDED row with the checkbox label, and the SMS disclosure directly
// under the row (all recorded with a checked box). Earlier versions are kept below for older leads.
// V21.5: shorter prompt line (v4 kept below). V21.7: the same line in Title Case (v5 kept below).
// V21.8: "Help" became "Options" (v6 kept below).
// V21.12: new prompt wording (v7 kept below). December 2026: new prompt wording (v8 kept below).
// December 2026: "marketing" added to the checkbox label (v9 kept below).
// Final Quote Form Layout V1.3: no prompt line or RECOMMENDED; the checkbox, its label and the disclosure in one
// paragraph under the Privacy Policy and Terms of Use links (v10 kept below).
export const SMS_CONSENT_VERSION = 'ff-sms-consent-v11-2026-12';
export const SMS_CONSENT_PROMPT = 'Most People Prefer To Get More Options By Text...Is That Okay?';
const SMS_LABEL_V4 = 'I agree to receive text messages from Funeral Funds regarding my insurance inquiry.';
export const SMS_CONSENT_LABEL = 'I agree to receive marketing text messages from Funeral Funds regarding my insurance inquiry.';
export const SMS_DISCLOSURE_TEXT =
  'Message frequency varies. Msg & data rates may apply. Reply STOP to opt out or HELP for help. Mobile information is not shared with third parties for marketing or promotional purposes. SMS consent is not required to receive quotes or purchase insurance.';
const SMS_CONSENT_V4 = `Prompt: "Most people prefer we help them via texting on their mobile phone." Checkbox (RECOMMENDED): "${SMS_LABEL_V4}" Disclosure: ${SMS_DISCLOSURE_TEXT}`;
const SMS_CONSENT_V5 = `Prompt: "Most people prefer help via texting on their mobile phone." Checkbox (RECOMMENDED): "${SMS_LABEL_V4}" Disclosure: ${SMS_DISCLOSURE_TEXT}`;
const SMS_CONSENT_V6 = `Prompt: "Most People Prefer Help Via Texting On Their Mobile Phone." Checkbox (RECOMMENDED): "${SMS_LABEL_V4}" Disclosure: ${SMS_DISCLOSURE_TEXT}`;
const SMS_CONSENT_V7 = `Prompt: "Most People Prefer Options Via Texting On Their Mobile Phone." Checkbox (RECOMMENDED): "${SMS_LABEL_V4}" Disclosure: ${SMS_DISCLOSURE_TEXT}`;
const SMS_CONSENT_V8 = `Prompt: "Most People Prefer We Text Them Options...Is That Okay?" Checkbox (RECOMMENDED): "${SMS_LABEL_V4}" Disclosure: ${SMS_DISCLOSURE_TEXT}`;
const SMS_CONSENT_V9 = `Prompt: "Most People Prefer To Get More Options By Text...Is That Okay?" Checkbox (RECOMMENDED): "${SMS_LABEL_V4}" Disclosure: ${SMS_DISCLOSURE_TEXT}`;
const SMS_CONSENT_V10 = `Prompt: "${SMS_CONSENT_PROMPT}" Checkbox (RECOMMENDED): "${SMS_CONSENT_LABEL}" Disclosure: ${SMS_DISCLOSURE_TEXT}`;
export const SMS_CONSENT_TEXT = `Checkbox: "${SMS_CONSENT_LABEL}" Disclosure: ${SMS_DISCLOSURE_TEXT}`;
const SMS_LABEL_V2 = 'Text me my 13 quotes & savings opportunities!';
const SMS_DISCLOSURE_V2 =
  'By checking this box, you agree to receive marketing texts from Funeral Funds about insurance quotes and offers. Frequency varies. Msg & data rates may apply. Reply STOP to opt out or HELP for help. Consent is optional. Mobile information is not shared with third parties for marketing or promotional purposes.';
const SMS_CONSENT_V2 = `Checkbox: "${SMS_LABEL_V2}" Disclosure: ${SMS_DISCLOSURE_V2} Privacy Policy | Terms of Use`;
// v3 (V13.5.8): the same checkbox with the consolidated disclosure (consent v8).
const SMS_CONSENT_V3 = `Checkbox: "${SMS_LABEL_V2}" Disclosure: ${CONSENT_V8}`;
/** Every SMS consent wording ever shown (never remove an entry). v1 was never deployed to production. */
const SMS_CONSENT_V1 =
  'I agree to receive text messages from Funeral Funds about my life insurance inquiry. Message frequency varies. Message and data rates may apply. Reply STOP to opt out or HELP for help. Consent is not required to purchase.';
/** The consent mechanism recorded with every lead (V3.8). */
export const CONSENT_METHOD = 'button-submission';
const CONSENT_V4 =
  'By checking this box, I agree to receive calls and SMS text messages from Funeral Funds about my insurance request, according to the Privacy Policy.';
/** The words in CONSENT_TEXT the page shows as a link to the privacy policy. */
export const CONSENT_LINK_TEXT = 'Privacy Policy';
const CONSENT_V3 =
  'I welcome help from Funeral Funds and agree to receive calls and texts at the number I provided. ' +
  'These calls and texts are about life insurance and may include automated messages. ' +
  'Msg & data rates may apply. Reply STOP to opt out. Consent is not required to get prices or buy insurance.';
const CONSENT_V2 =
  'I agree Funeral Funds may call or text me at the number I provided about life insurance, including automated messages. ' +
  'Msg & data rates may apply. Reply STOP to opt out. Consent is not required to get prices or buy insurance.';
const CONSENT_V1 =
  'Yes, Funeral Funds (Randy VanderVaate) may call and text me at the number I provide about life insurance, ' +
  'including automated texts. Msg & data rates may apply. Reply STOP to opt out. ' +
  'Consent is not required to see prices or to buy.';

// The Unlock Your Rates panel (v5.0) shows, under the orange button, one sentence
// ending in the masked number ("We'll text a 6-digit verification code to
// (***) ***-1234."), then Change Number, then the rates line. The evidence
// record keeps both lines as VERIFY_NOTICE_TEXT under this version, with the
// number written as (***) ***-XXXX (the full number is stored separately).
// The page imports them from here, so the panel and the evidence can't drift apart.
export const VERIFY_NOTICE_VERSION = 'ff-quote-verify-notice-v4-2026-11';
export const VERIFY_NOTICE_LEAD = "We'll text a 6-digit verification code to";
export const VERIFY_NOTICE_RATES = 'Message and data rates may apply.';
export const VERIFY_NOTICE_TEXT = `${VERIFY_NOTICE_LEAD} (***) ***-XXXX. ${VERIFY_NOTICE_RATES}`;
const VERIFY_NOTICE_V3 = "We'll text a 6-digit verification code to your mobile number. Message and data rates may apply.";
const VERIFY_NOTICE_V1 = 'We will text a 6-digit code to this number to verify it. Msg & data rates may apply.';
const VERIFY_NOTICE_V2 = "We'll text a 6-digit verification code to your mobile number. Msg & data rates may apply.";

/** Text of every version ever shown (never remove an entry: old evidence refers to it). */
// Contact Randy form V1.2 (Randy, December 2026): the About page form's telephone consent, the quote
// disclosure with only the button name adapted (STEP 1: CLICK HERE / REQUEST RANDY CONTACT ME).
export const CONTACT_CONSENT_VERSION = 'ff-contact-consent-v1-2026-12';
export const CONTACT_CONSENT_DISCLOSURE =
  'By clicking "Request Randy Contact Me," you consent to receive phone calls from Funeral Funds at the number provided about your insurance request. Consent is not a condition of purchase.';
export const CONTACT_CONSENT_TEXT = `${CONTACT_CONSENT_DISCLOSURE} Privacy Policy | Terms of Use.`;
// Future Follow-Up Request V2.0 (Randy, December 2026): /future/, the same disclosure with only the button name and
// the contact purpose adapted (STEP 1: CLICK HERE / REQUEST FOLLOW-UP).
export const FUTURE_CONSENT_VERSION = 'ff-future-consent-v1-2026-12';
export const FUTURE_CONSENT_DISCLOSURE =
  'By clicking "Request Follow-Up," you consent to receive phone calls from Funeral Funds at the number provided about your follow-up request. Consent is not a condition of purchase.';
export const FUTURE_CONSENT_TEXT = `${FUTURE_CONSENT_DISCLOSURE} Privacy Policy | Terms of Use.`;
export const CONSENT_VERSIONS = { 'ff-quote-consent-v1-draft-2026-11': CONSENT_V1, 'ff-quote-consent-v2-2026-11': CONSENT_V2, 'ff-quote-consent-v3-2026-11': CONSENT_V3, 'ff-quote-consent-v4-2026-11': CONSENT_V4, 'ff-quote-consent-v5-2026-11': CONSENT_V5, 'ff-quote-consent-v6-2026-12': CONSENT_V6, 'ff-quote-consent-v7-2026-12': CONSENT_V7, 'ff-quote-consent-v8-2026-12': CONSENT_V8, 'ff-quote-consent-v9-2026-12': CONSENT_V9, 'ff-quote-consent-v10-2026-12': CONSENT_V10, 'ff-quote-consent-v11-2026-12': CONSENT_V11, [CONSENT_VERSION]: CONSENT_TEXT, [CONSENT_VERSION_GET_RATES]: CONSENT_TEXT_GET_RATES };
export const VERIFY_NOTICE_VERSIONS = { 'ff-quote-verify-notice-v1-2026-11': VERIFY_NOTICE_V1, 'ff-quote-verify-notice-v2-2026-11': VERIFY_NOTICE_V2, 'ff-quote-verify-notice-v3-2026-11': VERIFY_NOTICE_V3, [VERIFY_NOTICE_VERSION]: VERIFY_NOTICE_TEXT };
export const SMS_CONSENT_VERSIONS = { 'ff-sms-consent-v1-2026-12': SMS_CONSENT_V1, 'ff-sms-consent-v2-2026-12': SMS_CONSENT_V2, 'ff-sms-consent-v3-2026-12': SMS_CONSENT_V3, 'ff-sms-consent-v4-2026-12': SMS_CONSENT_V4, 'ff-sms-consent-v5-2026-12': SMS_CONSENT_V5, 'ff-sms-consent-v6-2026-12': SMS_CONSENT_V6, 'ff-sms-consent-v7-2026-12': SMS_CONSENT_V7, 'ff-sms-consent-v8-2026-12': SMS_CONSENT_V8, 'ff-sms-consent-v9-2026-12': SMS_CONSENT_V9, 'ff-sms-consent-v10-2026-12': SMS_CONSENT_V10, [SMS_CONSENT_VERSION]: SMS_CONSENT_TEXT };
/** V13.5.4: SMS checkbox presentation, recorded with each lead so check rates can be compared. Leads before this
 *  field existed showed the green treatment (V13.5.2). Never remove an entry. */
// V21.2: prompt line + RECOMMENDED label + arrow + oversized box, disclosure under the row.
// Final Quote Form Layout V1.3: small gray box inline at the start of one disclosure paragraph, under the links.
// V3.4 Split Button (December 2026): the checkbox beside TEXT ME in the STEP 1 (OPTIMUM) half of the orange button,
// the complete disclosure directly under it with a curved arrow to the checkbox.
export const SMS_PRESENTATION_VERSION = 'sms-split-button-v5';
/** V4.0.1/V4.1: the second opt-in location, on the results page at the 3-digit access code step (only for visitors
 *  without SMS consent). V4.1: an unchecked checkbox (with the Step 5 flashing arrow), the full disclosure, the Privacy
 *  Policy | Terms of Use links and one button, YES, TEXT ME MY ACCESS CODE; consent is recorded only with the box checked
 *  and that button pressed. v1 (V4.0.1, preview only) is kept in the list. */
export const SMS_ACCESS_PRESENTATION_VERSION = 'sms-access-step-v2';
export const SMS_ACCESS_CONSENT_SOURCE = 'Quote results page, 3-digit access code step (/get-rates/ or /free-quote/): checkbox + YES, TEXT ME MY ACCESS CODE';
export const SMS_ACCESS_CONSENT_TEXT = `Prompt: "We don't have your permission to text you. Check the box below to authorize text messages and receive your access code." Checkbox: "${SMS_CONSENT_LABEL} ${SMS_DISCLOSURE_TEXT}" Privacy Policy | Terms of Use Button: "YES, TEXT ME MY ACCESS CODE"`;
export const SMS_PRESENTATION_VERSIONS = ['sms-checkbox-green-v1', 'sms-checkbox-orange-v2', 'sms-checkbox-recommended-v3', 'sms-checkbox-inline-v4', SMS_PRESENTATION_VERSION, 'sms-access-step-v1', SMS_ACCESS_PRESENTATION_VERSION];
/** V3.4: seconds the curved arrow invites the optional SMS consent after CALCULATE 13 PRICES INSTANTLY with the box unchecked
 *  (the one setting; the lead is saved first, the results open when this ends, the box is checked or the button is
 *  clicked again; inactivity is never consent). */
export const SMS_CONSENT_WINDOW_SECONDS = 5;

// V1.2 Personalized Text Proposal (Randy, December 2026): on the quote results, the visitor reconfirms the mobile
// number, checks the box (unchecked by default) and taps SEND PROPOSAL NOW, with the SMS disclosure directly below.
export const PROPOSAL_CONSENT_VERSION = 'ff-proposal-sms-consent-v1-2026-12';
export const PROPOSAL_BUTTON = 'SEND PROPOSAL NOW';
export const PROPOSAL_CONSENT_TEXT = `Checkbox: "${SMS_CONSENT_LABEL}" Button: "${PROPOSAL_BUTTON}" Disclosure: ${SMS_DISCLOSURE_TEXT} Privacy Policy | Terms of Use`;
