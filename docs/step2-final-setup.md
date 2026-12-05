# YOUMUSE stage 2: remaining secure setup

Scope: keep original GA4 property 565829690 / G-GTYXBMGHDS. Keep all owner-tested
contact and social entries exactly as they are. Do not inspect/rebind them again.
No SEO, product, article, layout, navigation or public URL changes.

## Existing Alibaba Mail sending (no new mail service)

Open https://qiye.aliyun.com/ with the existing mailbox account. The mailbox
administrator must confirm third-party client / SMTP access for the existing
sender. In mailbox Settings, find account security / third-party client security
password (labels vary by edition). If a new application password is required,
the owner must create and enter it directly in Cloudflare Secrets; never put it
in chat, GitHub, frontend JavaScript or a report. Do not change the mailbox's
normal login password or disable MFA. Existing incoming mail success does not
prove SMTP access. See official settings:
https://help.aliyun.com/en/document_detail/36576.html

Recommended documented general endpoint: smtp.qiye.aliyun.com, implicit TLS 465.
Use the region endpoint confirmed by the mailbox administrator if different;
only official Alibaba hosts in the code allowlist are accepted. There is no
plaintext fallback and no use of port 25. SMTP_USER must equal the authorized
sender; the actual variable name below is SMTP_USERNAME.

## Configure the original Cloudflare Pages project

Open https://dash.cloudflare.com/ → Workers & Pages → youmusehats. Use the
existing account/project, production branch main. Do not change build settings.
Current automated browser is at the sign-in page, so runtime secrets, bindings,
Turnstile settings and deployment history inside the dashboard remain unverified.
No Cloudflare integration plugin was available in discovery.

1. Settings → Variables and Secrets → Production. Add/update these settings.
   Never expose the value of SMTP_PASSWORD or TURNSTILE_SECRET_KEY in a screenshot.

| Name | Type | Value |
| --- | --- | --- |
| INQUIRY_TRANSPORT | Variable | aliyun_smtp |
| SMTP_HOST | Variable | smtp.qiye.aliyun.com, or administrator-confirmed official regional host |
| SMTP_PORT | Variable | 465 |
| SMTP_USERNAME | Variable | info@youmusehats.com if authorized for SMTP |
| INQUIRY_FROM_EMAIL | Variable | Same authorized address as SMTP_USERNAME |
| SMTP_PASSWORD | Secret | Existing or owner-created third-party client security password; enter directly here |
| TURNSTILE_SITE_KEY | Variable | Existing production widget public key restricted to youmusehats.com |
| TURNSTILE_SECRET_KEY | Secret | Matching widget secret; server verifies hostname and action=inquiry |
| INQUIRY_EMAIL_ENABLED | Variable | Keep false during setup; true only when all dependencies are ready for controlled internal acceptance |

2. Storage & databases → D1. Use an existing dedicated inquiry database if one
   exists. Otherwise the owner may create a dedicated database within the current
   account's free allowance; do not accept a paid upgrade. In Console execute the
   schema in docs/inquiry-receipts.sql. Project → Settings → Bindings → add D1
   binding named INQUIRY_RECEIPTS to that database. This is the atomic dedupe
   register for SMTP, containing only UUID, salted fingerprint, state and time.
   Do not delete sending/uncertain rows to force a resend. Review the reference
   in the company inbox first. Accepted records are dedupe tombstones; establish
   an owner-approved retention policy before automatic cleanup.

3. Storage & databases → KV. Use a dedicated namespace and bind INQUIRY_GUARD
   in the same production project. It stores short-lived hashed rate metadata,
   not inquiry fields. KV is a soft rate limit, not atomic deduplication.

4. Account → Turnstile. Reuse a suitable production widget if available. If none
   exists, owner can add one for youmusehats.com in the free plan; never use public
   demo/test secrets in production. Keep hostname restriction. Configure the
   matching keys above. No paid service or new account is required by this code.

5. Redeploy the same project from main so production bindings/variables apply.
   Check the deploy's success and the live page config's emailEnabled=true.
   Missing dependencies keep the original WhatsApp preview handler intact; this
   is not a successful server-email implementation until configured and tested.

The existing optional Resend path is retained for backward compatibility only.
No new service/account/key is created and no switch to it is needed. SMTP path
does not use RESEND_API_KEY. Existing MX/SPF/social settings must remain intact.

## Acceptance procedure (company inbox only)

1. Open the original contact form with ?ym_test=1 so internal mail QA is excluded
   from GA4. This marker persists for this tab session, including later pages.
2. Enter synthetic details such as name YOUMUSE Internal QA, reply address
   info@youmusehats.com, and message INTERNAL QA — NOT CUSTOMER ORDER. Submit once.
3. Expected: pending disabled button; then accepted-for-delivery message and UUID.
   In company inbox/spam verify the same UUID, details and Reply-To. SMTP final
   250 is provider acceptance, not proof of inbox receipt. Record both separately.
4. Double-click/retry the same submission. Expected one email, one reference.
   D1 unique claim rejects parallel sends. Ambiguous SMTP completion blocks
   another send and shows a reference; owner checks delivery before resolving.
5. In a controlled test environment use an invalid SMTP credential or simulated
   mail failure, never break the live customer's production configuration.
   Expect clear failure, preserved fields, no generate_lead and safe retry after
   correction. Do not interpret a failed Turnstile or missing-config 503 as a
   tested successful email path.
6. Repeat only the inquiry form steps on an actual phone/mobile viewport. This
   environment does not currently expose a viewport/device control API, so code
   tests and desktop form checks must not be reported as mobile acceptance.
7. Only after actual inbox acceptance succeeds: run one deliberately marked QA
   analytics test, confirm one generate_lead, then GA4 Admin → Data display →
   Events → Key events → New key event → generate_lead (or star existing event).
   Retain once-per-event counting. Never mark quote_click/form_start/contact
   clicks as successful inquiries. Current task has NOT activated this key event.
   Return to test exclusion after the deliberate event check.

## Internal and test traffic management

The middleware prepends traffic-control.js synchronously before the existing
homepage GA tag. It sets the standard ga-disable-G-GTYXBMGHDS flag before the
legacy config runs; the shared loader also respects it. No original HTML edited.

- Internal team browser: https://youmusehats.com/?ym_internal=1 once. Exclusion
  persists in that browser's localStorage across pages and sessions.
- Undo only this browser's internal marker: ?ym_internal=0, then navigate/reload.
- Temporary QA: ?ym_test=1. Exclusion persists in sessionStorage across pages.
- End QA session marker explicitly: ?ym_test=0. Does not undo internal exclusion.
- Preview hostnames: disabled before the retained homepage tag as well.
- Private browsing, another device or cleared storage requires setting again.
- This does not classify every employee automatically; no office IP has been
  supplied or inferred. Storage blocked: current-page query opt-out still works.
- Historical QA events cannot be retroactively removed by this change. Do not
  mistake today's verification sessions for new buyers.

If the owner later supplies a confirmed fixed office egress IP, add an internal
traffic rule on this same GA4 stream and use a Testing-state filter first.
Do not guess an office IP from the cloud browser. Active exclusion is irreversible
for future excluded data, so verify matching first. This task did not activate
an account-wide destructive exclusion filter.
Official guide: https://support.google.com/analytics/answer/10104470?hl=en

## Evidence limits and rollback

Realtime has shown quote_click and form_start; neither generated a key event.
Local tests verify one manual page_view per document, no second homepage config,
same-ID retry behavior, SMTP protocol, uncertain delivery handling and exclusion.
No captured per-request GA network trace yet; realtime totals after multiple
visits cannot prove absence of all duplicates.

Run node --test tests/*.test.mjs. External mail/socket/verification services are
mocked in tests. Never count mock success as actual inbox delivery.
Mail-only rollback: INQUIRY_EMAIL_ENABLED=false; preserve all existing links.
Code rollback: revert only the scoped release commit, not other people's work.
