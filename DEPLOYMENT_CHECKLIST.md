# Staging deployment checklist

Each step names who acts and the gate it needs. Nothing public, no live payments, no DNS changes without explicit approval.

| # | Step | Who | Gate | Status |
|---|---|---|---|---|
| 1 | Repository on GitHub, branch `feat/aitherly-production-transition` | Claude | — | Done |
| 2 | Supabase staging: Data API disabled, SSL enforced (A5, A6) | Claude | Approved | Done; verified 2026-11-13 |
| 3 | A3: 16 migrations and login-role passwords (`deploy/staging/A3_RUNBOOK.md`) | **Owner runs the script**, Claude verifies | Approved | **Ready to run** |
| 4 | Vercel project `aitherly-web`: Production Branch `main`, preview protection, Preview env vars, Dublin region (`VERCEL_DEPLOYMENT.md`) | Owner (dashboard) | Approval to create the project | Prepared |
| 5 | First protected preview deployment; set `WEB_URL` and `AUTH_URL`; redeploy | Owner, then Claude verifies | — | After 4 |
| 6 | Render Blueprint: two services, Frankfurt, auto-deploy off (`RENDER_DEPLOYMENT.md`, about $14/month compute) | Owner (dashboard) | **Explicit approval to apply** | Prepared; needs 3 and 5 |
| 7 | Google and GitHub OAuth apps for staging (`AUTH_PROVIDER_SETUP.md`) | Owner | Credentials | Not started |
| 8 | Transactional email (Resend domain + DNS records in Wix) | Owner | DNS approval | Not started |
| 9 | Paystack **test** keys (rotated) in Vercel and the Render worker; test webhook URL with protection bypass | Owner | Approval | Not started |
| 10 | Staging validation (below) | Claude | — | After 5–9 |
| 11 | Domains: root, `www`, `app` (exact records from Vercel); published pages on a **separate** domain | Owner | DNS approval | Not started |
| 12 | Production: separate Supabase project with PITR, `main` branch, live keys | Owner | Separate approvals | Not started |

## Staging validation (step 10)

- [ ] Vercel build succeeds; the protected preview loads; `/login` shows Google/GitHub as available or unavailable, matching the configured credentials.
- [ ] Database connections use verified TLS; Supabase rejects non-TLS connections.
- [ ] Render site host `/health` returns 200; a published page is served from its own origin; a missing page returns 404.
- [ ] Render worker logs `ready`, completes a queued run (mock AI) and stops cleanly on redeploy.
- [ ] Tenant isolation: the cross-workspace probe and forced-RLS catalogue checks pass on staging.
- [ ] The Data API exposes nothing (REST and GraphQL probes).
- [ ] Email verification and password recovery delivered by the real provider.
- [ ] Google and GitHub sign-in, and linking from Settings → Security.
- [ ] Paystack test checkout, verification and webhook (signature, duplicate, refund) on staging.
