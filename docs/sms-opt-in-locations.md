# SMS opt-in locations (Telnyx campaign message flow)

For the 10DLC campaign "Message Flow / Call-to-Action" description. Not submitted to Telnyx; the campaign was not resubmitted.

## 1. Quote form (Step 5 contact form): /get-rates/ and /free-quote/

- An optional, unchecked checkbox, "STEP 2: CHECK HERE / TEXT ME", sits beside CALCULATE 13 PRICES.
- The full SMS disclosure, the phone-call disclosure and the Privacy Policy | Terms of Use links are shown directly beneath it.
- Consent is recorded only when the visitor checks the box: at submit, or within the 5-second window after submit.
- Presentation: `sms-split-button-v5`.

## 2. Quote results, 3-digit access code step: /get-rates/ and /free-quote/ (V4.0.1)

Shown only to visitors who did not give SMS consent on the form.

1. Prompt: "We don't have your permission to text you. Would you like to authorize text messages?"
2. The orange button YES, TEXT ME MY ACCESS CODE only expands the authorization section. It does not record consent.
3. The section contains:
   - an unchecked checkbox with the complete disclosure: "I agree to receive marketing text messages from Funeral Funds regarding my insurance inquiry. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out or HELP for help. Mobile information is not shared with third parties for marketing or promotional purposes. SMS consent is not required to receive quotes or purchase insurance."
   - the Privacy Policy | Terms of Use links
   - the button YES, AUTHORIZE TEXT MESSAGES
4. Consent is recorded only when the box is checked and that button is pressed. It is recorded on the existing lead, never as a new lead, with:
   - the timestamp
   - the IP address and user agent
   - the exact disclosure
   - the source
   - presentation `sms-access-step-v1`
5. The first message after this opt-in will be: "Your Funeral Funds access code is 333. Enter this code to unlock your insurance quotes."
   - It is sent only through the existing authorized messaging integration, once outbound messaging is approved and operational.
   - The registered opt-in confirmation message is preserved.

SMS consent is never required: quotes, the access code (by calling) and calls remain available without it.
