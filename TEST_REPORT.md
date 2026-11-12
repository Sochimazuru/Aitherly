# Test report (2026-11-12)

Every result below was produced by actually running the command on this machine on 2026-11-12.

| Suite | Command | Result |
|---|---|---|
| Unit: calculators (golden values), sanitiser XSS corpus, EditOp replay, frame protocol | `pnpm test:unit` | **53 passed** |
| Integration on a separate `aitherly_test` database: tenancy/RLS (14), notifications (7), credits (14), run lifecycle (17), orchestration (10) | `pnpm test:integration` | **62 passed** |
| Typecheck, all 14 packages | `pnpm typecheck` | passed |
| ESLint, module boundaries and naming | `pnpm lint` | passed (239 files) |
| Browser tests on an isolated stack (production build, `aitherly_e2e` database, own worker and site host) | `pnpm test:e2e` | **26 passed** in 4.9 min |

## Browser tests (Playwright, Chromium)

| Spec | Tests | Covers |
|---|---|---|
| `journeys.spec.ts` | 6 | A founder (register, onboarding, brief, assumptions, validation, numbers, plan) · B design (space, generation, frame editing, save, reload, export) · C agents (live progress, history, input, stop, retry) · D approvals (fresh request, approve, run resumes, audit) · E growth (page, publish with approval, opt-in on the site host with no scripts and a strict CSP, outreach draft marked sent manually) · F security (cross-workspace URLs, APIs and record ids return 404; forged workspace cookie returns 404; viewer and member permission checks; CSRF origin check; unauthenticated 401) |
| `site.spec.ts` | 17 | Every public page renders with one H1 and the footer; pricing from the database and marked provisional; growth page makes no scraping or auto-send claims; hero email capsule pre-fills account creation; desktop navigation; mobile drawer (Escape, focus return, scroll lock, navigation); contact form validation and local storage; cross-site contact post refused |
| `notifications.spec.ts` | 1 | Empty state, real notifications from an invitation and a run, badge, category filter, mark read/unread, dismiss persists, mark all read, navigation to the record, preferences (email simulated, approvals locked in-app) |
| `mobile.spec.ts` | 2 | No horizontal scrolling at 390 px on 11 public and 14 application pages; the app menu fits on screen |

## Problems the tests found, and the fixes

- Notification category filter showed stale results after client navigation: the list kept its initial state. Fixed by keying the list to the filter.
- Mobile application pages scrolled sideways: grids without explicit columns sized themselves to unwrapped text. Fixed with `grid-cols-1` on 46 breakpoint-only grids; `mobile.spec.ts` now guards it.
- Mobile site menu: the dark logo disappeared on the dark backdrop. It now turns white while the menu is open.
- Test fixes, not product bugs: a selector matched the closing dialog's text during its exit animation (the test now waits for the dialog to close); Journey D depended on a seeded approval that a previous run had used (it now creates its own); two label selectors were ambiguous; one cookie in Journey F was scoped to the wrong path.

## Earlier rounds

Before this round, Journey A failed under `next dev` (routes and API endpoints compiled lazily, minutes each on the WSL-mounted drive) and B–F never ran. Running against a production build removed that; see DECISIONS D25 and D27.
