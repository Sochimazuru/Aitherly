# 04 — LEGAL POLICIES (ready to publish after filling placeholders)

> **Before launch:** replace every 【placeholder】. Have a Nigerian lawyer review before charging money — this draft is a strong starting point, not legal advice. Governing law assumes a company registered under CAC, Nigeria.

---

## A. PRIVACY POLICY (Nigeria — NDPA 2023 compliant draft)

**Last updated:** 【date】. **Data Controller:** 【Company Legal Name】 (RC 【number】), 【address】, Nigeria. Contact: 【privacy email】.

**1. What we collect**
- Account data: name, email, sign-in provider (Google/GitHub) identifiers.
- Content you upload: video files or links you submit for analysis, and the derived outputs (breakdowns, blueprints).
- Usage data: job status, pages visited, feature events (via PostHog), error logs (via Sentry).
- Payment metadata: Paystack transaction reference, amount, plan. **We never see or store your card details** — Paystack processes them.

**2. Why we process it (lawful bases under the Nigeria Data Protection Act 2023)**
- To deliver the service you paid for (contract).
- To secure the platform, prevent abuse, and keep records (legitimate interests).
- To comply with Nigerian law (legal obligation).
- Product improvement analytics (consent — withdrawable at any time).

**3. Who we share it with (processors)**
- Supabase (hosting, database, storage), Vercel (web hosting), Render (analysis worker), OpenRouter and its upstream model providers (your video frames and transcripts are sent for analysis), Paystack (payments), Sentry/PostHog (diagnostics). All process on our instructions; none sell your data.

**4. Video content rules**
- Files you upload are stored privately and retained only so you can re-download your package.
- Link-mode sources (YouTube/TikTok links you attest you have rights to) are **deleted immediately after analysis** and never re-hosted.
- You can delete any video or blueprint from your history at any time; deletion removes the content from active systems within 30 days.

**5. Retention**
- Account data: while your account is active + 12 months.
- Uploaded videos: until you delete them or 90 days after your last login, whichever first.
- Analysis outputs and billing records: as required by tax and dispute rules (currently 6 years for payment records).

**6. Your rights (NDPA 2023)**
Access, correction, deletion, restriction, portability, objection, and complaint to the Nigeria Data Protection Commission. Requests: 【privacy email】 — we respond within 14 days.

**7. Security**
Encrypted transport and storage, least-privilege access (row-level security), signed private URLs, audit logs on payment and admin actions.

**8. Children**
The service is not for users under 18.

**9. Changes**
We'll notify material changes by email and in-app 14 days before they take effect.

---

## B. TERMS & CONDITIONS

**Effective:** 【date】. Between 【Company Legal Name】 (RC 【number】) ("we") and you ("User").

**1. The service.** Aitherly Blueprint analyzes reference videos you supply and produces a "production package" (the "Blueprint") consisting of structural analysis, prompts, and planning documents. We are not a video generation service and do not produce, host, or distribute video content.

**2. Accounts.** You must be 18+, provide accurate details, and are responsible for activity under your account.

**3. Credits, plans and billing.**
- Blueprint consumption is metered in credits; plan caps are listed on the Pricing page.
- Payments are in Nigerian naira via Paystack. Subscription plans renew monthly until cancelled; credits do not expire.
- A job that fails due to our error auto-refunds the consumed credit. A delivered Blueprint is a consumed digital good (see Refund Policy).

**4. What the Blueprint is (and is not).** Outputs are analytical and advisory. Generative AI models are non-deterministic: identical prompts produce different results. We do not warrant that videos you create using a Blueprint will match the reference video, perform on any platform, or earn any revenue. No income claims are made or implied.

**5. Acceptable use.** By uploading or linking content you affirm that: (a) you own it or have the right to analyze it; (b) your use of outputs complies with our Acceptable Use & Copyright Policy (Section C); (c) you will not upload content you have no rights to, will not use outputs to reproduce copyrighted material, and will not circumvent caps or rate limits. We may refuse, cancel, or terminate for violations.

**6. Intellectual property.**
- You retain all rights to videos you upload.
- You own the Blueprints generated for you and may use them commercially in your own productions.
- The platform, our analysis pipeline, prompt frameworks, and the shared Blueprint Library are ours. Reference videos you upload are never added to the shared Library without your explicit opt-in.

**7. Availability.** We target 99% monthly uptime but provide the service "as is." We are not liable for third-party platform changes (generator pricing, models, policies) that affect your results.

**8. Limitation of liability.** To the maximum extent permitted by Nigerian law, our total liability is capped at the amount you paid us in the 3 months before the claim. We are not liable for indirect or consequential losses (lost revenue, lost content, wasted generator credits).

**9. Termination.** You may cancel anytime; unused prepaid credits within an active billing period are refundable per the Refund Policy. We may suspend/terminate for breach, with notice where practicable.

**10. Governing law & disputes.** Federal Republic of Nigeria. Disputes go to mediation, then the courts of 【jurisdiction, e.g., Lagos】.

---

## C. ACCEPTABLE USE & COPYRIGHT POLICY

**Our line:** we study *how videos are made* — structure, pacing, technique — like a film-school breakdown. We do not copy *what they contain*.

**You must NOT:**
1. Upload or link content you don't own or have rights to analyze.
2. Use outputs to reproduce a third party's video, script, narration, music, characters, or likeness.
3. Re-upload, re-host, or publicly share the raw files of others obtained via the service.
4. Misuse link mode: attestation is a legal declaration; false attestation is grounds for immediate termination.
5. Circumvent caps, credits, rate limits, or attempt to extract the analysis pipeline or prompt templates.

**Our commitments:**
- Link-mode sources are deleted immediately after analysis and never re-hosted.
- We respond to copyright takedown notices at 【legal email】 within 48 hours: content under dispute is disabled pending resolution; repeat infringers lose accounts.
- Counter-notice procedure: reply with your attestation and basis of rights; we restore unless the claimant files court action within 10 business days.

---

## D. REFUND POLICY

1. **Unused credits:** refundable in full within 7 days of purchase, in naira, to the originating Paystack instrument.
2. **Used blueprints:** non-refundable once delivered (digital good, immediate value).
3. **Failed jobs:** auto-refund of the consumed credit to your balance — no request needed.
4. **Student Pro subscriptions:** cancel anytime; the current month is not pro-rated; renewal stops immediately.
5. **Academy contracts:** per signed agreement.
6. Chargebacks filed before contacting support void the refund path for that transaction. Contact: 【support email】.

---

## E. COOKIE NOTICE (short)

We use strictly necessary cookies (session, auth) and optional analytics cookies (PostHog) to understand feature usage. You can decline analytics cookies; the product works either way.

---

## F. OPEN-SOURCE ATTRIBUTION (footer requirement)

This product's analysis engine builds on open-source software:
- **rea-video** by JuneYaooo — Apache License 2.0. License text vendored unmodified.
- **rea-toon** by JuneYaooo — PolyForm Noncommercial 1.0.0, used under written permission dated 【date of permission】 (on file).
- ffmpeg — LGPL/GPL as configured.
We thank the open-source community. This product is not endorsed by the upstream authors.

---

## G. TEMPLATE — written consent request for rea-toon (send TODAY if not already in writing)

**To:** JuneYaooo (via GitHub or email per their profile)
**Subject:** Written permission request — commercial use of rea-toon

> Hi,
>
> I'm building a commercial product (Aitherly Blueprint — a video-structure analysis service for content creators in Nigeria) and want to use **rea-toon** for its drama/character analysis layer, alongside **rea-video** (Apache-2.0 — no permission needed, and attribution will be kept intact).
>
> Since rea-toon is licensed under PolyForm Noncommercial 1.0.0, I'm requesting your **written permission** for commercial use, including modified versions, as the license allows.
>
> In return, I'm glad to: credit rea-toon and rea-video visibly in the product footer and about page; share any improvements I make to the drama-analysis pipeline back to the upstream repo (or keep them private, at your preference — please state it); and give you free access to the product for your own use.
>
> Please reply with a simple written confirmation (email or a comment on this message is fine), stating whether attribution and upstreaming are required and any conditions you'd like. I'll keep your reply on file as the permission record.
>
> Thank you — rea-video's VIDEO.md format is excellent work.
>
> 【Your name】, 【product URL】, 【contact email】

**When the reply arrives:** save it verbatim as `vendor/CONSENT-rea-toon.md` in the repo. Claude Code's build is gated on this file existing before rea-toon is imported.
