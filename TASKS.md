# Tasks

Status of the build instruction of 2026-11-12. ✅ done and verified · 🟡 partial · ⏭ deferred by decision.

## Foundation
- ✅ Branch `feat/aitherly-v1-demo`, baseline commit of research and architecture.
- ✅ Design and motion skills installed and used (see DECISIONS.md).
- ✅ ADR register updated with the owner's approvals.
- ✅ Monorepo (pnpm, Turborepo), Next.js 15.5, worker, site host, shared packages, zod contracts.
- ✅ Local PostgreSQL 17 (embedded) and Docker Compose file, `.env.example`, `pnpm setup`, `pnpm dev`, health checks, environment validation.
- 🟡 Docker Compose path written but not exercised (no Docker on the build machine).

## Platform
- ✅ Identity (demo provider, hashed sessions), workspaces, memberships, roles and permission matrix, invitations (mock email).
- ✅ Forced RLS on every tenant table, composite same-workspace FKs, immutable workspace_id, fail-closed context, per-module roles.
- ✅ Credit ledger: buckets, expiry, holds, settlement, refunds, sub-reservations, quotas, mock checkout, idempotent webhooks, reconciliation.
- ✅ Audit log, notifications, BYOK with envelope encryption and no fallback.

## Run engine
- ✅ Atomic start (hold + run + job), worker claiming, memoised steps, approvals, user input, cancellation, retry, fan-out, crash recovery, SSE with Last-Event-ID.

## Modules
- ✅ Founder Intelligence: brief, assumptions, validation, buyer panel, advisory board, numbers, strategy, business plan with computed verdict and versions.
- ✅ Design Studio: spaces, generation, sandboxed editor, undo/redo, versions and restore, tokens, viewports, exports (layer-tree JSON, HTML, PNG).
- 🟡 Figma import plugin: documented extension path only (docs/figma-export.md).
- ✅ Agents: registry, team, threads, router, hand-off, fan-out, pipeline, task board, run history.
- ✅ Growth (limited): landing pages, publish with approval, opt-in waitlist, outreach drafts; no sending, no lead collection.

## Quality
- ✅ Unit tests (53), integration tests (62), typecheck (14 packages), ESLint, module boundary and naming check.
- ✅ Browser tests: journeys A–F, public site, notifications, mobile overflow, 26 passing on an isolated stack (`pnpm test:e2e`).
- ✅ Desktop and mobile visual review; screenshots in docs/screenshots/ (`pnpm screenshots`).

## Website and application experience (second brief)
- ✅ Dark cinematic redesign, Geist and Silkscreen, existing logo kept.
- ✅ Video hero homepage, product, how it works, four solution pages, pricing (provisional), about, contact (stored locally).
- ✅ `/app/*` routes, workspace selection, Growth sub-pages (landing pages, waitlist, outreach), settings sections.
- ✅ Notification centre: types, categories, read/unread, dismiss, filters, badge, toasts, preferences (email simulated).
- ✅ PRODUCTION_READINESS.md with every adapter interface.

## Deferred by decision
- ⏭ Real AI providers, payments, email, identity provider, hosting and domain (ADR-005, ADR-013, ADR-014, ADR-016).
- ⏭ Lead collection and automated outreach (Growth Option B).
- ⏭ Public API, vector memory, workflow engine (ADR-022).
