# Security architecture

Status: PROPOSED, 2026-11-11.

* **Part A** covers the controls Aitherly will build in.
* **Part B** classifies the risks inherited from the source products. Those are **unverified**: none was tested, and none is called a vulnerability until owner verification confirms it (research `shared/11`).

## Part A: Aitherly controls

### A1. Trust boundaries

```mermaid
flowchart LR
  subgraph T0["Untrusted"]
    B[Browser / user input]
    LLMOUT[Model output]
    WEB[Fetched web pages · places data]
    PUBV[Public visitors]
  end
  subgraph T1["Aitherly app origin"]
    WEBAPP[web: API + UI]
  end
  subgraph T2["Isolated origins"]
    SB[Opaque-origin sandbox frames]
    SH[site-host · separate registrable domain]
  end
  subgraph T3["Trusted backend"]
    W[worker]
    DB[(Postgres + RLS)]
    VAULT[KMS / key vault]
  end
  B -->|session, CSRF-safe| WEBAPP
  WEBAPP -->|can + set app.workspace_id| DB
  LLMOUT -->|sanitize| SB
  WEB -->|egress proxy, untrusted wrapper| W
  PUBV --> SH
  W --> VAULT
```

### A2. Controls by area

| Area | Control |
|---|---|
| Authentication | Managed IdP (ADR-005). Session cookie: httpOnly, Secure, SameSite=Lax. MFA available, and enforced for workspace owners on paid plans. The Figma plugin gets personal access tokens with a single scope, stored hashed. |
| Authorization | One `authz.can(principal, action, resource)` in every service method. Roles: owner, admin, member, viewer. Platform admin is a separate flag, with every action audited. Agents act as the starting user, limited to their declared tools. |
| Tenant isolation | `workspace_id` on every tenant row. RLS is forced, keyed by a per-transaction setting. There is a DB role per module. The browser has no direct database access (ADR-006). An automated cross-tenant test suite runs in CI (implementation spec §7). |
| Generated content | Sanitiser allowlist (no scripts, no `on*` handlers, no `javascript:` URLs, no `<iframe>`/`<object>`, no `<base>`). Opaque-origin sandbox plus CSP in srcdoc. Self-hosted, pinned libraries. Published content only on `site-host` (separate domain, strict CSP, no cookies). Forms on published sites post to a site-host endpoint with rate limits and spam protection. |
| Frame protocol | `MessageChannel` with an init nonce, zod validation of every message, request ids, and ops instead of HTML from the frame (api-contracts §4) |
| BYOK and secrets | Envelope encryption: AES-256-GCM, a random 96-bit nonce per secret, a per-workspace data key wrapped by a KMS key-encryption key, and `kek_id` stored for rotation. A key is decrypted only inside `vault.use()` in the worker, and is never returned to clients (last 4 characters only). Logger redaction covers `sk-`, `AIza` and JWT patterns. A test call on save validates the key. |
| Model endpoints | Every run start passes `can()`, the entitlement check, a credit reservation and per-workspace and per-user rate limits. The platform keys have provider-side spend caps. |
| Credits | A ledger with row locks and idempotency keys. Server-side price catalogue (no client-side prices, which fixes PR-S5). Reconciliation job: the ledger must match the sum of settled runs. |
| Egress and SSRF | All fetch tools go through an egress proxy. It blocks private, loopback, link-local and metadata IPs (rechecked after DNS resolution and after every redirect), allows only http/https, and caps size and time. |
| Prompt injection | Tool results are wrapped as untrusted data. Tools with external effects require approval. Agents cannot raise their own permissions. System prompts are not exposed to the client. |
| Personal data | Growth leads: lawful-basis field, retention expiry, opt-out handling, erasure endpoint, encrypted form submissions. Data export and account deletion exist for all users. A record of processing activities is maintained. |
| Audit | Append-only `audit.events` records role changes, key changes, billing changes, approvals, publishes, admin actions, exports and deletions. |
| Platform headers | CSP with nonces on the app, HSTS, `X-Content-Type-Options`, `frame-ancestors 'self'`, a strict `Permissions-Policy`, and no information leakage from the health endpoint (fixes Risk #13). |
| Supply chain | Lockfile, Renovate, `npm audit` in CI, SRI on any third-party script, no canary runtime builds in production |
| Operations | Point-in-time recovery backups with restore drills, Sentry on client and server, OTel traces, secret scanning in CI, and least-privilege CI deploy tokens |

## Part B: Inherited risk classification

**How to read this table:**

* **Severity** is the impact *if the issue is confirmed*.
* **Likelihood** is a prior estimate from static evidence.
* **Status:** none is a confirmed vulnerability.

| ID | Product area | Issue | Evidence | Severity | Likelihood | Status | Recommended action (source product) | Aitherly design response |
|---|---|---|---|---|---|---|---|---|
| PR-S1 | Agent runs | Browser reads `agent_runs` with no user filter; isolation rests on RLS | CONFIRMED code; RLS UNKNOWN | Critical if no RLS | Low–Medium | Unverified | Run the policy SQL (research `shared/11` PQ1) and a two-test-account check | Server-side access only, forced RLS, cross-tenant tests |
| PR-S2 | Websites | Anon key reads `html_content` and `user_id` by slug | OBSERVED | High if listable, Medium if slug-bound | Medium | Partially observed | Narrow view or server route; drop `user_id` from public reads | `SECURITY DEFINER` publish function on site-host |
| PQ4 | Service role | Where it is used, and whether it is guarded | UNKNOWN (not in public chunks) | High | Low | Unverified | Grep and review (P10) | No service role in the web tier; per-module roles |
| PQ5/6 | API routes | Ownership checks on stop, nudge, websites and billing | UNKNOWN | High | Unknown | Unverified | Code review plus cross-tenant test with test accounts | `can()` in every service plus RLS |
| PQ7 | Agent tools | Outbound actions without approval | UNKNOWN | High | Unknown | Unverified | Review the tool definitions | Approval policy per permission |
| PR-S3 | Hosted sites | Permissive iframe sandbox (popups escape the sandbox, top navigation) | CONFIRMED | Low–Medium | Medium | Confirmed configuration | Drop `allow-popups-to-escape-sandbox` | Separate domain, scripts stripped |
| PR-S4 | Flag | `AGENT_LOCKED` is client-side only | CONFIRMED client | Info | — | Confirmed design | Server-side check if it is relied on | Entitlements enforced server-side |
| PR-S5 | Billing | Plan limits and edit cost computed in the client | CONFIRMED client; server UNKNOWN | Medium if the server trusts the client | Low | Unverified | Review the server debit path | Server-side price catalogue |
| VP-S1 | Preview | Generated HTML runs scripts and has network access, including on public share pages | CONFIRMED code | Medium | Medium | Confirmed configuration; sanitisation UNKNOWN | Strip scripts; add CSP meta | Sanitise before storage; static share pages |
| VP-S2/S3 | Frame protocol | No sender check in the frame; `*` targetOrigin | CONFIRMED / INFERRED | Low | Low | Confirmed configuration | MessageChannel and validation | `design-frame/1` protocol |
| VP-S4 | Preview | CDN scripts without SRI | CONFIRMED | Medium (supply chain) | Low | Confirmed configuration | Self-host or add SRI | Self-hosted, pinned |
| VP-S5 / VQ7 | Generation | Reference-site fetch (SSRF, injection) | INFERRED | High if no guards | Unknown | Unverified | Review the fetcher (V8) | Egress proxy |
| VP-S7 / VQ4 | BYOK | Key protection beyond the UI claim | UNKNOWN | High | Unknown | Unverified | Review (V5); do not migrate ciphertexts blindly | Envelope encryption with KMS |
| VQ5 | Model endpoints | Authorization and rate limits before model calls | UNKNOWN (a rate-limit string exists) | High | Unknown | Unverified | Review (V3) | Guarded run start |
| VQ6 | Credits | Ledger atomicity and refunds | INFERRED | Medium | Unknown | Unverified | Review (V6) | Reservation ledger |
| Risk #2 | Hosting | Single VPS, unknown backups | OBSERVED | High | Medium | Observed | Confirm backups and run a restore test now | Managed DB with point-in-time recovery |
| Risk #3 | Privacy | Third-party personal data and cold outreach without a documented lawful basis | CONFIRMED policy text | High (legal) | Medium | Confirmed gap in the documents | Legitimate-interest assessment, retention, opt-out | Growth data controls |
