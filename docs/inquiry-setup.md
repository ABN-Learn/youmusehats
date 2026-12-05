# YOUMUSE inquiry and analytics setup

> Follow-up: see `docs/step2-final-setup.md` for the current Alibaba SMTP option,
> D1 deduplication, internal/test exclusions and owner-tested immutable links.
> Earlier optional social/Resend instructions below are historical context;
> do not rebind contact/social links or create a new mail service in this phase.

## Scope and backup

Baseline: `215a07dda5952580bc1eba22a291171a308371a5` in `ABN-Learn/youmusehats`.
A complete local Git bundle was verified before edits. No products, articles,
metadata, navigation, public URLs or existing HTML templates were rewritten.
Pages middleware injects one shared script for public HTML, including future
product and article pages. Existing editor APIs remain untouched.

The existing homepage GA4 loader is retained. The shared script recognizes it
and does not add a second loader, config or page_view. Other public templates
use the same owner-supplied Measurement ID `G-GTYXBMGHDS`, with one manual
page_view after `send_page_view:false`. Property `565829690` is retained.
The owner authorized continued use of this ID. On 2026-12-05, the signed-in GA4 UI confirmed this property, stream
16419046735 and Measurement ID. Realtime showed home, category, product,
article and contact page titles, plus page_view and view_item.
The optional analyticsVerified runtime flag is administrative metadata only;
its current false value does not disable tracking or overturn this UI check.

## Existing email service

Public DNS on 2026-12-01 showed MX records `mx1.qiye.aliyun.com` (priority 5),
`mx2.qiye.aliyun.com` (10), `mx3.qiye.aliyun.com` (15), and SPF
`v=spf1 include:spf.qiye.aliyun.com -all`. No DMARC TXT was returned at
`_dmarc.youmusehats.com`. DKIM cannot be declared absent without the mailbox
administrator's actual selector. These records do not prove inbox access,
SMTP authentication, DKIM validity, deliverability or actual receipt.

Cloudflare dashboard was not signed in. No runtime secrets could be inspected.
No mail account, paid service, Turnstile widget or KV namespace was created.

## Mail integration is disabled until configured

The prepared adapter supports the Resend HTTPS email API as an **optional**
transport to the existing `info@youmusehats.com` inbox. It has not been activated
and no customer information was sent to it. Do not create an account or enable
a paid plan without the owner's instruction. If an existing Aliyun SMTP setup
is preferred, obtain the confirmed SMTP host, TLS port, authorized sending
address and SMTP application password through a secure configuration channel;
an SMTP-compatible server/relay adapter must be supplied and tested first.
The current HTTP adapter does not consume SMTP credentials. Do not put SMTP
passwords into RESEND_API_KEY.

For the optional prepared HTTPS adapter, configure the existing Cloudflare
Pages project's **production** runtime settings under Workers & Pages, project,
Settings, Variables and Secrets / Bindings (labels can vary):

| Name | Type | Required setup |
| --- | --- | --- |
| RESEND_API_KEY | Secret | An existing, approved sending-only API credential. Never put it in browser JS, GitHub source or chat. |
| INQUIRY_FROM_EMAIL | Variable | An authorized verified sender at `youmusehats.com`; no invented sender. The recipient remains fixed to `info@youmusehats.com`. |
| TURNSTILE_SITE_KEY | Public variable | Widget restricted to `youmusehats.com`, action `inquiry`. Do not use dummy test keys in production. |
| TURNSTILE_SECRET_KEY | Secret | Matching production widget secret; server verifies hostname and action. |
| INQUIRY_GUARD | KV binding | A dedicated private namespace for short-lived hashed rate and receipt metadata; no inquiry fields are stored here. |
| INQUIRY_EMAIL_ENABLED | Variable | Set `true` only after sender/domain verification, bindings and internal receiving tests are ready. Missing dependencies keep it disabled. |
| GA4_DISABLE | Variable, optional | Set `true` to turn off the new shared tracking. It does not alter the existing homepage legacy snippet. |
| GA4_VERIFIED_MEASUREMENT_ID | Variable, optional | Set to `G-GTYXBMGHDS` only after dashboard confirmation; this records verification state, it is not a substitute for checking the actual stream. |
| YOUMUSE_FACEBOOK_URL | Variable, optional | Owner-confirmed HTTPS business profile URL, not the platform homepage. Leave unset until confirmed. |
| YOUMUSE_INSTAGRAM_URL | Variable, optional | Owner-confirmed HTTPS business profile URL. Leave unset until confirmed. |

Redeploy the same existing project after settings changes. Preserve the current
build command, domain, repository and audience. Verify outgoing-domain DNS in
the approved mail service without deleting existing Aliyun MX or SPF records;
do not publish two SPF records. Mail-service acceptance is not inbox delivery.

When mail is disabled, existing WhatsApp form handlers remain in place. No
generate_lead event is emitted for these WhatsApp redirects. When enabled,
capture-phase submission prevents the old handler from opening WhatsApp in
parallel. Success is displayed only after the server validates input,
Turnstile, and the provider's successful acceptance response with an ID.
Unconfirmed responses show failure, retain fields and permit a same-ID retry.
The provider idempotency key prevents duplicate emails for same-payload retries
within its supported 24-hour period. No automatic retries or customer replies.

## Events and business stages

| Stage | Event or record | Meaning |
| --- | --- | --- |
| Page visit | page_view | One pageview per document; existing homepage behavior preserved. |
| Product visit | view_item with items[].item_id | A product was viewed, not an inquiry. |
| Quote entry | quote_click | A quote button or inquiry link was clicked. |
| Email entry | email_click | Opens the existing business mailto link, not proof an email was sent. |
| WhatsApp entry | whatsapp_click | A business WhatsApp link was clicked, not proof a message was sent. |
| Form engagement | form_start | First focus in a known inquiry form, once per form. |
| Submission accepted | generate_lead | Server-confirmed acceptance for email delivery, one event per reference. Not inbox delivery or a qualified lead. |
| Submission failed | inquiry_error | Client could not confirm submission. Does not increment generate_lead. |
| Qualified inquiry | CRM: qualified | A staff member verified requirements and a reachable buyer; not inferred from clicks. |
| Quotation sent | CRM: quoted | Staff records quotation ID, timestamp and status. |
| Sample order | CRM: sample_order | Confirmed sample order, linked to the inquiry reference. |
| Sale | CRM: won | Confirmed commercial order with currency/value; not an automatic website event. |

Only generate_lead should be considered for a submission key event after
inbox/delivery tests. Do not mark email_click, whatsapp_click or quote_click as
successful inquiries. No GA4 key-event settings were changed. On 2026-12-05, enhanced-measurement
outbound clicks and form interactions were disabled in the existing stream: the
former can expose WhatsApp query contents, and the latter is not a confirmed lead.
Other enhanced-measurement settings were retained. Custom click/form events remain.
Keep the private inquiry register in an existing CRM or private spreadsheet:
reference, received_at, channel, campaign, company, country, contact, requirement,
owner, qualification_status, quotation_id/date, sample_order_id/date,
bulk_order_id/date, value/currency, next_action/date. Never expose this register
in public assets or use email/phone as GA4 IDs or event parameters.

## Tests and remaining verification

Run `node --test tests/*.test.mjs`. Tests mock all external mail/verification
calls and must never send real mail. They cover input/origin/size validation,
spam checks, rate limiting, idempotency, error redaction, pageview deduplication,
event separation, privacy and success/failure form states. KV is eventually
consistent, so its rate counter is a soft limit, not a strict atomic quota.

Production deployment 3576514 passed Cloudflare Pages checks on 2026-12-05.
All five public page types showed one shared config and one GA loader;
Realtime confirmed all five page titles and product view_item.
Quote modal opened in the live browser. Custom click events still require
per-event live Realtime acceptance; local tests alone are insufficient. On inner pages `?ym_test=1` suppresses new tracking during layout
checks. This does not suppress the original homepage tag. No tests should
manufacture a successful lead in production. Use only the company-controlled
inbox for an authorized internal delivery test, and clearly label it as QA.

Google account visible in the signed-in browser: `guangxingxing8@gmail.com`.
Existing access worked on 2026-12-05, including stream configuration and
Realtime. No additional GA4 authorization is currently required. If access
is later lost, restore Editor on property `565829690` to this same account;
do not create a new property or switch accounts.

Facebook and Instagram public searches and repository links did not establish
owner-confirmed business profiles. This means **unconfirmed**, not proof no
accounts exist. Leave the new URL variables empty. Existing placeholders are
not silently replaced by guessed profiles.

Rollback: remove the new middleware and shared script in a revert of the
release commit. A mail-only emergency stop is INQUIRY_EMAIL_ENABLED=false.
Do not restore the whole backup over later unrelated changes.
