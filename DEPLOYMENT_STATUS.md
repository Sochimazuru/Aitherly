# Deployment status

**Not deployed.** By the owner's decision of 2026-11-12, this build is local only.

| Component | State |
|---|---|
| Hosting provider (ADR-016) | Deferred. Locally: `apps/web` and `apps/worker` as long-lived Node processes, `apps/site-host` on port 4100. |
| Public domain (ADR-013) | Deferred. Published pages are reachable only on localhost. |
| Database | Local PostgreSQL 17. Migrations are ordered SQL files ready for a managed Postgres. |
| Identity provider (ADR-005) | Deferred. Demo sign-in only, refused in production mode. |
| Payments (ADR-014) | Mock provider only. Nothing can be charged. |
| Email | Mock adapter only. Nothing is sent. |
| AI providers | Mock adapters only. No external calls; no keys required. |
| Secrets | Local KEK in `.env` (never committed). A cloud KMS adapter implements the same `KmsAdapter` port later. |

Before any deployment: choose the providers above, replace the mock adapters, run `next build` with a real identity provider, put the site host behind its own registrable domain and a CDN, and run the security checks in `architecture/implementation-specification.md` §7.
