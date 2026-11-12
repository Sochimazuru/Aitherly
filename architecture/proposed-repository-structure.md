# Proposed repository structure

Status: PROPOSED, 2026-11-11. This is a single monorepo (pnpm workspaces + Turborepo). Package scope is `@aitherly/*`. No source-product names appear in any path.

```text
aitherly/
├─ apps/
│  ├─ web/                         # Next.js App Router: UI + /api/v1 + server actions
│  │  ├─ app/
│  │  │  ├─ (auth)/                # sign-in, sign-up, invite accept
│  │  │  ├─ (workspace)/[workspace]/
│  │  │  │  ├─ projects/[project]/
│  │  │  │  │  ├─ founder/          # Founder Intelligence UI
│  │  │  │  │  ├─ design/           # Design canvas + editor
│  │  │  │  │  ├─ growth/           # Growth UI (proposed)
│  │  │  │  │  └─ agents/           # threads for this project
│  │  │  │  ├─ agents/             # agent workspace (all threads), approvals inbox
│  │  │  │  ├─ settings/           # members, roles, AI providers (BYOK), integrations
│  │  │  │  └─ billing/
│  │  │  ├─ admin/                 # platform admin (role-gated)
│  │  │  └─ api/v1/                # thin route handlers → module services
│  │  └─ instrumentation.ts        # Sentry + OpenTelemetry
│  ├─ worker/                      # run executor, job handlers, schedulers, outbox dispatcher
│  └─ site-host/                   # public artefact server on separate domain (strict CSP)
├─ packages/
│  ├─ core/
│  │  ├─ identity/                 # IdP adapter, users, sessions
│  │  ├─ tenancy/                  # workspaces, memberships, invitations, projects
│  │  ├─ authz/                    # can(), roles, policies, RLS session helpers
│  │  ├─ entitlements/             # plans → features/quotas
│  │  ├─ billing/                  # ledger, reservations, quotas, price catalogue, payment adapter
│  │  └─ audit/
│  ├─ infra/
│  │  ├─ db/                       # Drizzle client, per-module roles, migrations runner
│  │  ├─ runs/                     # run engine, steps, events, SSE helpers
│  │  ├─ jobs/                     # queue wrapper (pg-boss/Graphile), idempotency
│  │  ├─ model-gateway/            # provider adapters, routing, metering
│  │  ├─ key-vault/                # envelope encryption, KMS adapter
│  │  ├─ storage/                  # S3-compatible adapter, signed URLs
│  │  ├─ render/                   # sanitiser, srcdoc builder, design-frame runtime, CSP
│  │  ├─ notify/
│  │  ├─ integrations/             # connection store, webhook verify, egress proxy client
│  │  └─ observability/
│  ├─ agents-sdk/                  # AgentDefinition, ToolDefinition, RunContext types
│  ├─ ui/                          # design system for Aitherly's own UI
│  ├─ config/                      # eslint (boundaries), tsconfig, env schema (zod)
│  └─ testing/                     # fixtures, test tenants, LLM fakes, eval harness
├─ modules/
│  ├─ agents/                      # registry, threads, approvals, orchestration strategies
│  │  ├─ public/                   # the ONLY import surface for other modules
│  │  ├─ domain/  services/  repo/  tools/  ui/
│  ├─ design/
│  │  ├─ public/  domain/  services/  repo/  tools/  agents/  export/  ui/
│  ├─ founder-intelligence/
│  │  ├─ public/  domain/  services/  repo/  tools/  agents/  calculators/  ui/
│  └─ growth/                      # proposed (ADR-004)
│     ├─ public/  domain/  services/  repo/  tools/  agents/  ui/
├─ plugins/
│  └─ figma-import/                # Aitherly Figma plugin (Community-published)
├─ db/
│  ├─ migrations/                  # ordered SQL per schema: core_, infra_, agents_, design_, …
│  └─ policies/                    # RLS policies as SQL, tested
├─ evals/                          # per-agent eval sets + golden outputs
├─ docs/
│  ├─ adr/                         # copied from architecture/architecture-decisions.md
│  └─ runbooks/
├─ THIRD_PARTY_NOTICES.md          # incl. MIT notice for the adapted founder method
└─ turbo.json  pnpm-workspace.yaml  .github/workflows/
```

## Dependency rules

These are enforced in CI.

| Rule | Tool |
|---|---|
| `packages/core/**` and `packages/infra/**` must not import `modules/**` | eslint-plugin-boundaries |
| `modules/X/**` may import `modules/Y/public` only | eslint-plugin-boundaries |
| `apps/*` may import any `public` surface plus `packages/*` | eslint-plugin-boundaries |
| `modules/X/repo` may only reference tables in schema `X` | SQL lint + per-module DB role at runtime |
| No `process.env` outside `packages/config/env` | eslint `no-restricted-properties` |
| No client component imports a server-only package | `server-only` / `client-only` markers |

## Module template

Every module follows the same layout:

* **`public/`:** service interface types, tool and agent exports, and events. This is the module's only public surface.
* **`domain/`:** pure types and rules.
* **`services/`:** use cases. Each one calls `authz.can()` first.
* **`repo/`:** data access, scoped to the module's schema.
* **`tools/`:** `ToolDefinition`s.
* **`agents/`:** `AgentDefinition`s.
* **`ui/`:** React components imported by `apps/web`.
