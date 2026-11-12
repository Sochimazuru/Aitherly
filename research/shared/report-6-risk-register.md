<!-- Exported 2026-11-11 from the shared doc 'Aitherly Technical Investigation' (rev 13) for Phase 3. Content unchanged; formatting converted. -->

# Report 6: Technical risk register
The two items to act on before any Aitherly work are Prospo's browser-side read of `websites` and VisionPeek's single-server hosting with unknown backups. Both are cheap to check and expensive if wrong.

| # | Issue | Product | Severity | Evidence | Business impact | Recommended response |
|---|---|---|---|---|---|---|
| 1 | Public site page reads `websites` (incl. `user_id`, full HTML) with the anon key; RLS policy breadth unknown | Prospo | High (pending verification) | OBSERVED query in bundle | Possible enumeration of every customer's sites and IDs | Owner checks the RLS policy now; serve public sites via a server route or a narrow view |
| 2 | Single Hostinger VPS, no CDN; DB likely co-located; backups unknown | VisionPeek | High | OBSERVED IP, headers; UNKNOWN backups | Outage or data loss takes down the whole product | Confirm backups and restore test; add uptime monitoring; plan the move in stage 2 |
| 3 | Processing third-party personal data (sole traders) and enabling cold WhatsApp/SMS outreach; privacy policy lacks lawful basis, retention, sub-processors | Prospo | High (legal) | CONFIRMED privacy page text | GDPR/UK PECR complaints, platform bans | Legitimate-interest assessment, retention limit, opt-out handling, updated policy |
| 4 | Source of Google Maps data unknown (API vs scraping) | Prospo | Medium–High | UNKNOWN | ToS breach could cut off the core feature | Confirm; if scraping, move to a licensed source |
| 5 | Visitor tracking (approx. location) on hosted client sites without visitor notice | Prospo | Medium | CONFIRMED privacy text, OBSERVED `/api/track-open` | ePrivacy exposure for agencies' clients | Cookieless aggregate counts or a notice in generated sites |
| 6 | No client-side error monitoring or analytics; webhook state needs manual "sync" | VisionPeek | Medium | OBSERVED absence; `/api/billing/sync` | Silent failures; paid users stuck on the wrong plan | Sentry; idempotent webhook handler with reconciliation job |
| 7 | React canary builds in production | Both | Medium | OBSERVED version strings | Unannounced breaking changes on upgrade | Pin to stable React with Next.js stable |
| 8 | Authorization split across serverless functions and browser-side Supabase queries | Prospo | Medium | OBSERVED | Policy drift between two enforcement points | Server-side data access only in Aitherly |
| 9 | Founder panel fan-out: 100+ LLM calls per run | Founder-AI | Medium (cost) | CONFIRMED SKILL.md | Margin loss if credit-priced naively | Default to quick panel; cap concurrency; price per run |
| 10 | Simulated buyers presented as demand evidence | Founder-AI | Medium (trust) | CONFIRMED repo caveat | Users over-trust results | Keep the "upper bound, not testimonials" labelling in UI |
| 11 | LLM-generated HTML with third-party CDN scripts, no SRI | Both | Low–Medium | OBSERVED | Supply-chain risk in previews and exported/hosted sites | Self-host Tailwind and icon assets; strip scripts on publish |
| 12 | `robots.txt` points to `http://localhost:3000/sitemap.xml` | VisionPeek | Low | OBSERVED | SEO; signals config drift | Fix the base URL env var |
| 13 | Public `/api/health` reveals DB state and latency | VisionPeek | Low | OBSERVED | Minor recon aid | Return only `ok`, or restrict |
| 14 | Stale legal pages ("Join the waitlist", July 2026) | Prospo | Low | OBSERVED | Credibility, compliance drift | Refresh with the paid-product reality |
| 15 | Founder-AI tests not executed in this review | Founder-AI | Low | Execution blocked | Unverified calculators | Run `python3 -m unittest` in a sandbox before porting |
