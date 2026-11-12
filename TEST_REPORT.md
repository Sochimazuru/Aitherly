# Test report (2026-11-12)

| Suite | Command | Result |
|---|---|---|
| Unit: calculators (golden values), sanitiser XSS corpus, EditOp replay, frame protocol | `pnpm test:unit` | 53 passed |
| Integration: tenancy/RLS (14), credits (14), run lifecycle (17), orchestration (10) | `pnpm test:integration` | 55 passed |
| Module boundaries and naming | `node scripts/check-boundaries.mjs` | passed (207 files) |
| Web typecheck | `tsc` in apps/web | passed |
| Browser journeys A–F | `pnpm test:e2e` | **Journey A failed after 5.8 min** (trace and screenshot in `test-results/`). Journeys B–F did not run: the suite is serial and stops at the first failure. Not yet diagnosed. |

Bugs found by the tests and fixed: non-deterministic replay in the buyer panel agent; child-run idempotency keys colliding across batches (caused an endless resume loop).
