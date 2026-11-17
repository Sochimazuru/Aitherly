# Legal launch checklist (internal)

Status of the legal documents published at `/legal/*` and the work that code cannot do.
Documents: Terms, Privacy, Cookies, AI Use and Output, Data Processing Addendum, Subprocessors,
Legal Notice. Terms, Cookies, AI Use and Output, Subprocessors and Legal Notice remain `2026-11-14`; the Privacy Policy and Data Processing Addendum are updated to `2026-11-17` (`packages/core/src/legal.ts`, `LEGAL_VERSIONS`).

Operator, as published: CLASSY-TEK LTD (RC 1002758), Nigeria. Identity from the CAC status report
supplied by the founder; current active status confirmed by the founder. Documents approved by
the founder for publication. No physical address is published anywhere (founder's instruction);
the address is deliberately not stored in the codebase.

## Implemented controls the documents rely on

| Statement | Where it is implemented |
|---|---|
| Consent to Terms and Privacy recorded at sign-up (version, time, context, IP hash, user agent) | `core.consent_record`, `core.record_consent` (migration 0018); `auth.register`, OAuth account creation |
| Explicit acceptance at checkout, recorded | `CheckoutBody.acceptTerms`; checkout route; `checkout-buttons.tsx` dialog |
| Account deletion completed after 30 days | `core.purge_deleted_users` (0018), worker sweep `legal.purgeDeletedAccounts` |
| Only strictly necessary cookies | `aitherly_session`, `aitherly_ws`, `aitherly_oauth`, `aitherly_oauth_pending`; site host sets none |
| Contact routing to business inboxes with Reply-To | `legal.routeContactMessage`; `email_outbox.reply_to`; Resend `reply_to` |
| AI data handling, no full prompts in logs | `packages/infra/src/gateway`; `infra.usage_event` stores counts and cost only |
| Daily AI spend limits | engine `spendGuard`, `AI_WORKSPACE_DAILY_USD`, `AI_PLATFORM_DAILY_USD` |
| Optional public web research | Idea Validator (market/competitors, may read up to 2 returned pages) and Business Plan Advisor (official sources only); per-agent policies enforced in code; generalized query terms, Tavily key on worker only, source output treated as untrusted; off until DPA, 30-day notice and explicit flags are complete |
| Failed renewal: notice and 3-day grace | `payments/service.ts` (`GRACE_DAYS = 3`, `billing.payment_failed` notification) |

## Blockers before public launch (cannot be resolved in code)

1. **Business inboxes (Zoho).** No Zoho address is configured anywhere in the repository. Create
   these aliases in Zoho Mail (do not change MX, SPF or DKIM records), then set them on Vercel and Render:
   `support@theaitherly.com` → `SUPPORT_EMAIL` and `CONTACT_INBOX`; `privacy@theaitherly.com` →
   `PRIVACY_EMAIL`; `billing@theaitherly.com` → `BILLING_EMAIL`. Until then, the documents route
   requests to the contact form (topics Privacy and Billing), which stores them; someone must
   read `core.contact_message` daily (admin view pending).
2. **NDPC registration.** Under NDPA 2023 s.44 and GAID 2025, data controllers of major
   importance must register with the Nigeria Data Protection Commission and, by tier, designate a
   DPO and file annual Compliance Audit Returns. Determine Aitherly's tier against the GAID
   Schedule thresholds (number of data subjects in a 6-month period) and register if required.
   The documents do not claim a registration or a DPO.
3. **GDPR territorial scope and Article 27.** CLASSY-TEK LTD has no EU establishment. GDPR applies
   under Art. 3(2)(a) if Aitherly offers its service to people in the EU (signs of targeting:
   EU-facing marketing, EUR pricing, accepting EU customers deliberately). If it does, Art. 27
   requires an EU representative unless processing is occasional; SaaS account processing is not
   occasional, so a representative would be required. Decide whether the EU is a target market;
   if yes, appoint a representative and add its details to the Privacy Policy. Same analysis for
   the UK GDPR. The documents do not claim a representative.
4. **Vendor data processing terms.** Confirm each provider's DPA is accepted or signed for the
   production accounts (Supabase, Vercel, Render, Anthropic, Resend, Paystack, Zoho; Tavily before enabling web research), including
   standard contractual clauses where offered. The Privacy Policy relies on these for transfers.
5. **Breach runbook.** The Privacy Policy commits to notifying the NDPC within 72 hours (NDPA s.40)
   and the DPA to notifying customers within 48 hours. Name an incident owner and keep a breach
   register.
6. **Data subject requests.** Access and portability requests are fulfilled on request (no
   self-service export of account data yet; waitlist CSV export exists). Write the internal
   procedure and target 30 days.
7. **Refunds.** Terms: unused top-ups refundable within 14 days; mis-charges in full; prorated for
   material outages. Refunds are issued in the Paystack dashboard; the refund webhook removes the
   matching credits. Confirm the person responsible.
8. **Tax.** No VAT or other tax is added at checkout. Confirm Nigerian VAT obligations for digital
   services (and any foreign obligations if selling abroad) before live payments.

## Address publication

Not published. No jurisdiction Aitherly currently targets has been identified as requiring a
geographic address on these pages for its present activities. Revisit only if one of these arises:
EU consumer-law trader information (Directive 2011/83/EU Art. 6(1)(c) requires the trader's
geographical address in distance contracts with EU consumers) if the EU becomes a target market,
or an Art. 27 GDPR representative is appointed (that representative's address would then be listed).

## Primary sources consulted

- Nigeria Data Protection Act 2023 (NDPC): https://ndpc.gov.ng/wp-content/uploads/2024/03/Nigeria_Data_Protection_Act_2023.pdf
- NDPA General Application and Implementation Directive 2025: https://ndpc.gov.ng/wp-content/uploads/2025/03/NDP-ACT-GAID-2025-MARCH-20TH.pdf
- GDPR: https://eur-lex.europa.eu/eli/reg/2016/679/oj
- Federal Competition and Consumer Protection Act 2018 (fair terms, disclosure, no waiver of consumer rights)
- Anthropic commercial API retention: https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organizations-data

The two NDPC PDFs could not be machine-read on this workstation; specific provisions (s.40 72-hour
breach notice, s.44 registration, GAID tiers and audit returns) were confirmed from professional
summaries citing the texts. Re-check section numbers against the official PDFs during legal review.
