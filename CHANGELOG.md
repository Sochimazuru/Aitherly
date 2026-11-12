# Changelog

## 0.1.0 · local demo (2026-11-12), branch `feat/aitherly-v1-demo`

### Added
- Monorepo: `apps/web`, `apps/worker`, `apps/site-host`, `packages/{config,contracts,db,core,infra,platform}`, `modules/{founder-intelligence,design,agents,growth}`.
- 11 SQL migrations: schema per module, `runtime` schema, forced RLS with the fail-closed policy on every tenant table, composite same-workspace foreign keys, immutable `workspace_id`, per-module roles, security-definer system functions, demo price configuration.
- Run engine: atomic start (hold + run + job), memoised steps, approvals, user input, fan-out with sub-reservations, settlement and refund policy, lease recovery, SSE with Last-Event-ID.
- Founder Intelligence, Design Studio with sandboxed editor, Agents workspace, limited Growth, approvals inbox, billing with mock checkout, settings with BYOK, onboarding, notifications.
- Seed with two workspaces and five demo roles, produced by running the real agents.
- Tests: unit (calculators, sanitiser, ops replay, frame protocol), integration (tenancy, credits, run lifecycle, orchestration), Playwright journeys A–F.
- ADR register updated with the owner's approvals.

### Fixed during the build
- Buyer panel replay was non-deterministic when segments were created in the same run.
- Child-run idempotency keys collided across batches of children, causing an endless resume loop.
- Missing grants for `billing.v_balance` and `core.user` name reads.
- Landing-page preview blocked by two `frame-ancestors` directives.
- Generated copy cut mid-phrase; audience and problem now use whole clauses.
