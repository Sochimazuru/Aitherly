# Production readiness

> **Status update, 2026-11-13 (staging transition).** The items below were written for the local demo. Since then:
> - **Real authentication:** email/password, Google and GitHub (`AUTH_PROVIDER_SETUP.md`).
> - **Paystack and Flutterwave:** adapters implemented, test mode only, live gated by `PAYMENTS_LIVE_APPROVED`.
> - **Supabase staging:** hardened (Data API off, SSL enforced, verified TLS, role-model fix). The A3 migration is ready to run (`deploy/staging/A3_RUNBOOK.md`).
> - **Hosting prepared:** Vercel for web (`VERCEL_DEPLOYMENT.md`) and Render for the worker and site host (`RENDER_DEPLOYMENT.md`).
> - **Environment matrix:** `ENVIRONMENT_SETUP.md`.
> - **Order of remaining work:** `DEPLOYMENT_CHECKLIST.md`.
>
> Still open for production: real AI providers, a managed KMS for BYOK keys, a transactional email provider, legal pages, a production Supabase project with PITR, monitoring, and the domains.


Status on 2026-11-12: **a local demo, not a production system.** Nothing is deployed. No real AI provider, payment provider, email service, identity provider or public host is connected, and none can be connected by accident: each one sits behind a port whose only implementation is a local mock, and every mock refuses or no-ops on real traffic.

This document records what is real, what is simulated, and exactly what has to change to go live.

---

## 1. Implemented and genuinely functional

These run on real infrastructure locally (PostgreSQL 17, Node processes) with no simulation in the logic itself:

| Area | What works |
|---|---|
| Multi-tenancy | Workspaces, memberships, four roles (owner, admin, member, viewer). Postgres row-level security on every tenant table, fail-closed when no workspace is set, composite foreign keys, a workspace-immutability trigger and a tenant-table registry checked by tests. |
| Authorisation | Server-side policy per action (`packages/core/src/authz.ts`), enforced in every API route; same-origin check on every mutation. |
| Run engine | Five-transaction run lifecycle (reserve, start, step, suspend, finalize), memoised steps, resumable after a crash, lease recovery, fan-out child runs with sub-reservations, approvals and input suspensions, cancellation, retries, ordered events over SSE with `Last-Event-ID` resume. |
| Credits | Reserve before work, settle what was consumed, release the remainder, full refund for platform failures with no usable output, BYOK steps at 0 credits with no fallback to the platform key, low-balance warnings. |
| Founder Intelligence | Briefs with versions, assumptions with provenance, market/competitor analysis records, simulated buyer panel (labelled simulated), deterministic unit-economics calculators, opportunity score, versioned plan. |
| Design Studio | Spaces, screens, versions with restore, sandboxed preview (`allow-scripts` only, nonce'd MessageChannel, hashed CSP), visual edit operations shared between client and server, HTML sanitiser, exports (layer-tree JSON, HTML, PNG). |
| AI Agents | Threads, a team router, hand-offs, idea sprint fan-out, launch pipeline, approvals inbox, run history. |
| Growth | Landing pages from the brief, publishing behind an approval, a separate-origin site host with a strict CSP and no scripts, consented waitlist sign-ups with the exact consent text stored, unsubscribe with suppression, erase, CSV export, outreach drafts that are only ever marked sent by a person. |
| Notifications | Persisted in Postgres with categories, per-user read and dismissed state, per-user in-app and email preferences, filters, badge, toasts with de-duplication. |
| Public website | Homepage, product, how it works, four solution pages, pricing (from the database), about, contact (stored locally with rate limits). |
| Secrets | Envelope encryption (AES-256-GCM data keys wrapped by a KEK through the `KmsAdapter` port); only the last four characters of a key are ever shown. |
| Audit | Insert-only audit log of consequential actions. |

Evidence: see `TEST_REPORT.md` for the unit, integration and browser results actually executed.

## 2. Currently mocked

| Capability | Mock | Where |
|---|---|---|
| AI models (platform and BYOK) | Deterministic per-task responders; streaming is simulated | `packages/infra/src/gateway/index.ts`, `modules/*/src/mock.ts` |
| Provider key verification | Format check only, offline | `mockVerifyKey` in the gateway |
| Payments | `MockPaymentProvider`: a local checkout page and an HMAC-signed local webhook | `packages/core/src/billing.ts` |
| Email | `mockEmail`: logs a masked recipient and subject, returns `delivered: false` | `packages/infra/src/adapters/index.ts` |
| Identity | `DemoIdentityProvider`: seeded personas and self-created demo accounts | `packages/core/src/identity.ts` |
| Hosting and domains | `localHosting`: pages served by `apps/site-host` on localhost:4100 | `packages/infra/src/adapters/index.ts` |
| KMS | Local KEK from `.env` | `packages/infra/src/vault.ts` |
| Business data / lead sources | `disabledBusinessData`: always throws. This is a product decision, not a placeholder. | `packages/infra/src/adapters/index.ts` |

## 3. External services still to integrate

Identity provider, payment provider, transactional email, AI model providers (at least one platform provider), cloud KMS, managed PostgreSQL, application hosting for web and worker, a separate host and domain for published pages, error tracking, and log/trace collection.

## 4. Required credentials and account ownership

Every account below must be opened and owned by the company (not an individual), with at least two owners and hardware-key MFA. Credentials go into the host's secret store, never into the repository.

| Service | Credentials needed | Owner decision |
|---|---|---|
| Identity provider | Client id, client secret, issuer URL, redirect URIs | Which provider |
| Payments | Secret key, webhook signing secret, product and price ids | Which provider, legal entity, tax setup |
| Email | API key, verified sending domain (SPF, DKIM, DMARC) | Which provider, sending domain |
| AI providers | Platform API keys per provider, organisation ids, spending limits | Which providers, monthly budget |
| KMS | Key ARN or resource name, service identity allowed to wrap/unwrap | Cloud and region |
| Database | Connection strings for `app_login`, `site_login` and the migration owner | Managed provider, region |
| Hosting | Deploy tokens (least privilege, CI only) | Which host |
| Domains | Registrar access for the app domain and a separate registrable domain for published pages | Names |
| Error tracking | DSN | Which provider |

## 5. Security work before production

1. Remove demo sign-in from the production build path entirely (it already refuses to construct unless `NODE_ENV !== production` or a localhost-only local build flag is set; production must set neither).
2. Pen-test the tenancy boundary and the design-preview sandbox; repeat the RLS isolation suite against the managed database.
3. Move the KEK to a cloud KMS and re-wrap all data keys (`rewrapWorkspaceSecrets` exists for this).
4. Serve published pages from their own registrable domain behind a CDN (ADR-013), never a subdomain of the app.
5. Add a shared rate limiter (see §14) in place of the per-process burst limiter.
6. Secret scanning and dependency audit in CI; signed, reproducible builds.
7. Session hardening: `Secure` cookies (already set on HTTPS), session rotation on privilege change, idle timeout.
8. Content-Security-Policy review for the app pages (the site host and design preview already use strict policies).
9. Webhook endpoints: verify signatures with the provider's secret, reject replays by event id (the ingestion is already idempotent per event id).

## 6. Database migrations and backups

- Migrations are ordered, forward-only SQL files in `db/migrations` (0001–0013), applied by `db/migrate.ts` and recorded in a migrations table. Production runs them from CI with the owner role before the new application version starts; every migration must be backwards compatible with the running version (expand, then contract).
- Roles: application processes connect as `app_login` / `site_login` (NOINHERIT, no BYPASSRLS); only the migration job uses the owner role.
- Backups: managed point-in-time recovery with at least 14 days retention, daily logical dumps to separate storage, and a documented restore drill run before launch and quarterly afterwards.
- Seed data (`db/seed.ts`) is demo-only and must never run in production.

## 7. Identity provider plan

Port (`packages/core/src/identity.ts`):

```ts
export interface IdentityAssertion { provider: string; subject: string; email: string; name: string; isDemo: boolean }
export interface IdentityProvider {
  readonly id: string;
  /** Verifies a sign-in attempt and returns the asserted identity. */
  verify(input: unknown): Promise<IdentityAssertion>;
}
```

A real adapter verifies an OIDC authorization-code callback (state, nonce, PKCE, ID token signature and audience) and returns `isDemo: false`. `signIn(assertion)` already maps `provider + subject` to a user and issues the hashed session token. Steps: add an `/api/v1/auth/callback/[provider]` route that calls the adapter, add sign-in buttons behind a config flag, migrate nothing (demo users stay flagged `is_demo` and are excluded in production).

## 8. AI provider plan

Port (`packages/infra/src/gateway/index.ts`):

```ts
export type ProviderId = "openai" | "anthropic" | "gemini";
export interface GatewayRequest {
  task: string; input: Record<string, unknown>; tier: ModelTier;
  provider: ProviderId | "platform"; secretId?: string | null; workspaceId: string;
  onDelta?: (delta: string) => Promise<void> | void; signal?: AbortSignal;
}
export interface ModelResult { text: string; data: any; provider: string; model: string;
  keySource: "platform" | "byok"; tokensIn: number; tokensOut: number; mock: true }
export async function complete(req: GatewayRequest): Promise<ModelResult>;
```

To add a real provider: implement one function per provider that takes a `GatewayRequest`, the resolved model id and a plaintext key (obtained only inside `useSecret`), streams through `onDelta`, honours `signal`, and returns a `ModelResult` with real token counts. Change `mock: true` to `mock: boolean`. Keep the BYOK rule: a failing workspace key throws `ProviderError` and is never retried with the platform key (covered by an integration test). Prompts per `task` replace the mock responders one module at a time; the agents' input and output schemas stay as they are, so outputs are still validated. Set per-provider spending limits and add a kill switch (`AITHERLY_PROVIDER_MODE`, which currently only accepts `mock`).

Key storage (`packages/infra/src/vault.ts`):

```ts
export interface KmsAdapter {
  readonly keyId: string;
  wrap(dek: Buffer): { wrapped: Buffer; iv: Buffer };
  unwrap(wrapped: Buffer, iv: Buffer, keyId: string): Buffer;
}
```

A cloud KMS adapter implements `wrap`/`unwrap` with the provider SDK (the interface is synchronous today; a real KMS needs it made `async`, a contained change inside `vault.ts`).

## 9. Billing plan

Port (`packages/core/src/billing.ts`):

```ts
export interface PaymentProvider {
  readonly id: string;
  createCheckout(i: { workspaceSlug: string; workspaceId: string; item: { plan?: string; topup?: string } }): Promise<{ url: string; sessionId: string }>;
  verifyWebhook(body: string, signature: string | null): boolean;
}
export interface ProviderEvent { provider: string; eventId: string; type: "checkout.completed"; workspaceId: string; plan?: string; topup?: string }
```

A real adapter creates a hosted checkout session and verifies the provider's webhook signature. `applyProviderEvent` already applies each provider event exactly once. Additions needed: subscription renewal, cancellation, failed payment and refund events; tax; invoices; mapping plan keys to provider price ids. Plans and prices in `billing.plan` are provisional demo values and need an owner decision.

## 10. Email and notification delivery

Port (`packages/infra/src/adapters/index.ts`):

```ts
export interface EmailProvider { readonly id: string;
  send(m: { to: string; subject: string; text: string }): Promise<{ delivered: false; reason: string }> }
```

A real adapter widens the result to `{ delivered: boolean; messageId?: string; reason?: string }`. Delivery must go through the outbox (`infra.outbox`) and the worker, never inline in a request. Notification emails read `core.notification_preference.email`, which users can already set; today it is stored and nothing is sent. Required before enabling: verified sending domain, unsubscribe links, bounce and complaint handling, and a per-user daily cap. Growth outreach stays manual: Aitherly will not send outreach email on users' behalf.

## 11. Domain and hosting decisions still required

The application domain; a separate registrable domain for published landing pages (ADR-013); custom domains for customers (not supported yet; `HostingProvider.customDomainsSupported` is `false`); the hosting provider (ADR-016); the region for data residency.

Port:

```ts
export interface HostingProvider { readonly id: string; publicUrl(slug: string): string; customDomainsSupported: boolean }
```

## 12. Deployment architecture

- `apps/web`: Next.js server (stateless, horizontally scalable).
- `apps/worker`: long-lived Node workers claiming jobs from Postgres (`SKIP LOCKED`), at least two instances; runs the outbox and the sweeper.
- `apps/site-host`: separate service on the published-pages domain, reading only through `infra.resolve_published` / `infra.submit_form` as `site_login`.
- Managed PostgreSQL with PITR; a connection pooler in transaction mode is compatible because tenant context is set per transaction with `SET LOCAL`.
- CDN in front of the site host and static assets.
- CI: typecheck, lint, boundary check, unit and integration tests against a disposable Postgres, browser journeys against a production build, then migrations, then deploy.

## 13. Monitoring and error tracking

Server and client error tracking with secret redaction (`redactSecrets` already scrubs logs), OpenTelemetry traces across web, worker and database, structured logs, and alerts on: run failure rate, queue depth and lease recoveries, credit reconciliation drift (`billing.reconcile`), webhook failures, 5xx rate, and database saturation.

## 14. Rate limiting and abuse protection

Implemented now: per-address and global limits for the contact form in the database; a per-process burst limiter on the contact API; idempotency keys on every credit-spending route; quotas per plan (published pages, panel size, design spaces); consent and suppression for waitlists; honeypot on the contact form.

Before production: a shared limiter (Redis or the edge) per IP and per user on sign-in, run starts, publishing and public forms; bot protection on the site host's join form; per-workspace concurrency caps on runs; provider spend caps.

## 15. Privacy and legal review

Privacy policy and terms; a data processing agreement with each sub-processor; records of processing; data subject requests (waitlist erase exists; account export and deletion still to build); retention periods for runs, events, audit logs and contact messages; consent wording on published pages; cookie notice (only essential cookies are used today); review of marketing claims (the site avoids fabricated customers, testimonials and history, and labels illustrative examples); AI disclosure on generated content (provenance labels exist in the product).

## 16. Production acceptance criteria

1. All unit, integration and browser journeys pass against a production build on the target infrastructure.
2. The RLS isolation suite passes against the managed database with the production roles.
3. Demo sign-in cannot be reached in the deployed build (verified by test).
4. A real sign-in, a real checkout (test mode), a real model call and a real email (to an internal address) each succeed, and each failure mode (declined card, bad key, bounced email) is handled visibly.
5. Restore drill completed within the target recovery time.
6. External penetration test with no open high or critical findings.
7. Error tracking, alerts and on-call in place.
8. Legal documents published; sub-processor list complete.

## 17. Phased migration from local demo to production

| Phase | Scope | Exit criteria |
|---|---|---|
| 0. Now | Local demo, all ports mocked | This document and the test report |
| 1. Infrastructure | Managed Postgres, hosting for web/worker/site host, domains, CI pipeline, error tracking; still mock providers; private staging only | Journeys pass on staging; restore drill done |
| 2. Identity | Real OIDC provider on staging; demo sign-in disabled there | Sign-in, sign-out, session expiry tested |
| 3. AI | One platform provider behind the gateway with spend caps; prompts replace mock responders module by module; BYOK enabled last | Output schemas validated; BYOK no-fallback test passes with a real failing key |
| 4. Billing | Payment provider in test mode, then live with a single plan | Webhook idempotency and refunds verified |
| 5. Email | Transactional email for invitations and opted-in notifications | Bounce handling and unsubscribe verified |
| 6. Public launch | Published pages on their own domain behind a CDN; legal review complete | Acceptance criteria in §16 met |

Each phase changes one adapter at a time behind an existing port. A real integration is enabled only by an explicit configuration change (for example a provider mode other than `mock`), never by default.
