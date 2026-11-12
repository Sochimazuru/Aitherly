# Changelog

## 0.2.0 · website and application experience (2026-11-12), branch `feat/aitherly-v1-demo`

### Added
- Public website: cinematic video homepage, product, how it works, four solution pages, pricing from the database (marked provisional), about, contact.
- Contact form stored locally (migration 0012) with rate limits, honeypot and same-origin check; no email is sent.
- `/app/*` application URLs with a membership-checked workspace cookie; workspace switching through `/api/v1/workspaces/select`.
- Notification centre (migration 0013): categories, per-user read/unread and dismiss, mark all read, filters, badge, empty states, in-app and simulated email preferences. New types: run started, approval approved/rejected, founder analysis completed, design generation and export completed, milestone, low credit balance, team changes.
- Growth split into Overview, Landing pages, Waitlist (search, unsubscribe, erase with confirmation, CSV export) and Outreach.
- Settings sections: General, Profile, Workspace, Team and permissions (role matrix), Notifications, Usage and plan, AI providers, Security, Integrations (all not connected).
- Login supports `?mode=new&email=` from the homepage capsule.
- `PRODUCTION_READINESS.md`.
- Tests: notification integration tests; browser tests for the public site, contact form, mobile drawer and notification centre; a forged-cookie tenancy check.

- `pnpm test:e2e` runs on an isolated stack (`aitherly_e2e`); `pnpm screenshots` captures docs/screenshots from a fresh seed.
- Migration 0014: only seeded personas appear on the demo sign-in screen; user rows are writable only in name and title.

### Fixed
- Mobile application pages scrolled sideways (46 grids); the mobile app menu was pushed off-screen as a result.
- Notification filters showed stale results after client navigation.
- The site logo was unreadable behind the open mobile menu.

### Changed
- Dark token set, Geist and Silkscreen fonts, logo inherits colour.
- Toasts no longer repeat a message that is already on screen.
- Sign-out form posts redirect to the homepage.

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
