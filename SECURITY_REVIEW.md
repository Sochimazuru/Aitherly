# Security review: production-readiness changes (14 November 2026)

Scope: everything added on `feat/aitherly-production-transition` since `82232f9` (real AI
gateway, legal and consent, invitations, product tour, FAQ, admin and CRM, analytics,
production configuration), plus a re-check of the cross-cutting controls they rely on.
Method: code reading, targeted greps, and the integration tests listed for each item.

## Checked and holding

| Area | Control | Evidence |
|---|---|---|
| Tenant isolation | Forced RLS on every tenant table; new global tables are classified and have RLS with no policies (definer access only): `core.consent_record`, `infra.product_event`; `infra.model_price` is read-only reference data | `tenancy.test.ts` catalogue gate (14 tests) |
| Least privilege | New role `app_admin` has **no table privileges**; it can only execute the admin definer functions. App roles cannot call admin functions. `app_login` holds no table privileges of its own | `admin.test.ts`, `tenancy.test.ts` |
| Admin authorisation | Checked on the server for every page and action: ADMIN_EMAILS allow-list, verified, non-demo, not deleting; empty list = nobody; non-admins get 404; every view/action audited | `admin.test.ts` |
| AI keys and prompts | Platform key server-side only; BYOK keys envelope-encrypted, used only inside `useSecret`, never falls back to the platform key; error messages never include keys; usage rows store counts and cost, not prompts | `ai-live.test.ts` |
| Prompt injection | Workspace data sent as tagged JSON; the closing tag is escaped; every system prompt carries data-handling rules; outputs are schema-validated, post-processed, and screen HTML is sanitised before storage | `ai-live.test.ts`, existing sanitiser tests |
| Spend abuse | Per-workspace and platform daily caps checked before every platform call; unpriced models refused; per-process concurrency limit | `ai-live.test.ts` |
| Consent and evidence | Consent rows written only through a definer function; not readable by app roles; IP stored as a truncated hash | `legal.test.ts` |
| Invitations | Tokens are 192-bit random, stored as SHA-256; acceptance requires the signed-in user's verified email to match; expiry and revocation enforced | `invitations.test.ts` |
| Tour state | Writes keyed by the session's own user id (no user id accepted from the client) | `tour.test.ts` |
| Account deletion | Erasure runs in a definer function after 30 days; shared workspaces kept | `legal.test.ts` |
| Analytics privacy | No cookies, IPs or device ids; workspace slugs and UUIDs stripped from paths; referrer reduced to hostname; DNT and GPC honoured; event names allow-listed; same-origin and burst-limited | `admin.test.ts`, route code |
| CSRF | Every mutating route checks the Origin (`route`, `publicRoute`, `accountRoute`, events, admin API) | `apps/web/lib/server` |
| Open redirects | `returnTo` / `next` accepted only as `/app/...` paths | `auth/service.ts` `safeReturn`, login and workspace-select routes |
| XSS | The only `dangerouslySetInnerHTML` is the FAQ JSON-LD, with `<` escaped | grep |
| Client bundles | No `NEXT_PUBLIC_` configuration exists; all secrets are server-side | grep |
| Public identity | The company's physical address is not stored anywhere in the codebase | grep, `legal.test.ts` |

## Fixed in this review

- **HSTS** was missing: production builds now send `Strict-Transport-Security: max-age=63072000; includeSubDomains`.
- **CSP** was missing: added `frame-ancestors 'self'; base-uri 'self'; form-action 'self'; object-src 'none'` on all pages and API responses.
- **KEK rotation** was only possible in code: `AITHERLY_LOCAL_KEK_PREVIOUS` now lets old keys decrypt existing secrets after a rotation.
- **Mock invitation email** meant invitations could never be accepted: replaced with real, single-use, email-bound invitations.

## Residual risks (accepted or owner actions)

1. **In-memory burst limiters** (contact form, events beacon) are per server instance; on Vercel
   they reduce bursts but are not a global limit. The durable limits live in the database
   (contact form per address and global). Add an edge rate limit (Vercel Firewall) at launch.
2. **CSP does not restrict scripts** (Next.js inline runtime needs nonces). A nonce-based
   `script-src` via middleware is a follow-up.
3. **Legacy Supabase anon/service_role keys** are still enabled on staging (Data API disabled, so
   they grant nothing); disable them, and never enable them on production.
4. **Local KMS**: the KEK lives in hosting secret managers. A cloud KMS adapter would add key
   access logging and hardware-backed keys.
5. **Admin allow-list** depends on email ownership; admins should use accounts with Google or
   GitHub sign-in plus a strong password, and the list should stay short.
