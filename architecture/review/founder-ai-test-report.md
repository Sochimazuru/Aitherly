# Founder-AI verification and golden-test report

Phase 3.1, 2026-11-11.

## 1. Repository identity

| Item | Value |
|---|---|
| Source | `Jakeschincariol/founder-skill` (public GitHub), cloned in Phase 1 into the session scratchpad |
| Commit | `fd9385b0cfe1b96bebce3898fbd506d73eff5a9d` (2026-10-06) |
| Original modified? | **No.** `git status --porcelain` on the original clone returns 0 changes after the run. Tests ran on a separate copy. |
| File hashes | `evidence/founder-ai-file-hashes.txt` (SHA-256 of every `.py` file in skills and tests) |

## 2. Sandbox

| Control | Setting |
|---|---|
| Location | A fresh copy in a new directory, separate from the original clone |
| Network | **None:** `unshare -rn` (a new user and network namespace with no interfaces) |
| Environment | `env -i PATH=/usr/bin:/bin`, with no inherited variables |
| Interpreter | `python3 -I -B`: isolated mode, so the user site, `PYTHON*` variables and the cwd are not on the path, and no bytecode is written |
| Pre-run review | All test files and imports were read before running. Standard library only (`argparse`, `csv`, `glob`, `json`, `math`, `os`, `random`, `re`, `shutil`, `sys`, `tempfile`, `unittest`, `importlib.util`). Writes go to `tempfile.mkdtemp()` only, cleaned up in `tearDown`. |
| Command | `python3 -I -B -m unittest discover -s tests -t tests -v` |

## 3. Environment and dependencies

| Item | Value |
|---|---|
| Python | 3.10.12 (CPython, GCC 11.4.0) |
| Declared minimum | "Python 3.8 or newer. Nothing to pip install." (README l.51) |
| Third-party packages | **None** |
| Runtime-specific dependencies to replace in Aitherly | `${CLAUDE_SKILL_DIR}` paths, Claude Code Agent/Task sub-agents, the file blackboard `founder/`, and the CLI `argparse` entry points. All are host-runtime coupling, not libraries. |

## 4. Results: 29 of 29 passed

Full log: `evidence/founder-ai-unittest.log` (exit 0, 0.088 s).

| Suite | Tests | Result | What it covers |
|---|---|---|---|
| test_compile (`founder-plan/compile.py`) | 4 | 4 pass | Verdict is `Incomplete` without numbers, `Profitable` with good numbers and a panel of 40 out of 100, `Not yet` with a weak panel (12 out of 100) or losing money (price $3) |
| test_panel (`founder-consumer/panel.py`) | 8 | 8 pass | Deterministic deal for a given seed; exact segment quotas (45/40/15) and unique names; a bad profile is refused; brief generation; answer validation and the deletion of junk answers; tally; refusal with no answers |
| test_pricing (`founder-pricing/van_westendorp.py`) | 4 | 4 pass | Ordering and range of the price points; out-of-order and incomplete rows dropped; too few answers refused (the fixture uses 4); a report that places the price inside or above the acceptable range |
| test_repo | 7 | 7 pass | 11 skill folders, frontmatter, referenced tools exist, plugin manifests, README copy, examples parse, no em-dashes |
| test_unit_economics (`founder-cfo/unit_economics.py`) | 6 | 6 pass | The example plan reproduces; price below variable cost is flagged; break-even above capacity is flagged; what-ifs move in the right direction; bad input is refused rather than guessed; the report includes the key numbers |

No failures and no skipped tests.

## 5. Verified calculator outputs (golden values)

These were extracted by `evidence/founder-ai-golden-extract.py`, run in the same sandbox and stored in `evidence/founder-ai-golden-values.json` (SHA-256 `783ac706…e0b9`).

### `unit_economics.analyse(example.json)`

The example is "Moss Matcha Bar", priced per cup.

| Field | Value | Asserted by the tests |
|---|---|---|
| contribution | 4.76 | ✓ (2 dp) |
| margin_at_plan | 0.3769485171051751 | ✓ (rounded to 38%) |
| breakeven_per_day | 185.8543417366947 | ✓ (ceiling 186) |
| year1_revenue | 563160.0 | — |
| year1_profit | 93926.4 | ✓ (rounded 93926) |
| startup | 25280.0 | ✓ |
| payback_month | 8 | ✓ |
| cash_needed | 34092.0 | ✓ (rounded) |
| flags | [] | ✓ |

### `unit_economics.sensitivity`

| Scenario | Year-1 profit | Break-even / day |
|---|---|---|
| Base plan | 93,926.4 | 185.85 |
| Price −10% | 37,610.4 | 215.25 |
| Volume −20% | 11,445.1 | 185.85 |
| Unit costs +15% | 71,313.4 | 196.64 |

### `van_westendorp.analyse` on the test fixture of 40 rows

| Point | Value |
|---|---|
| PMC (point of marginal cheapness) | 3.52 |
| OPP (optimal price point) | 3.52 |
| IPP (indifference price point) | 5.02 |
| PME (point of marginal expensiveness) | 7.49 |

### `panel.deal(customer.example.json, n=100, seed=7)`

| Item | Value |
|---|---|
| SHA-256 of the canonical JSON of all 100 cards | `4805ca5e99cadfcc163e22bf93d2035c40fc7e615d95ae9029b35bb6a9de6e3d` |
| First card | P001 "Mason", 34, Early-career professional, income 82,000, "Health-first" |

## 6. Porting implications for Aitherly Founder Intelligence

| Item | Finding | Golden-test strategy |
|---|---|---|
| `unit_economics` | Pure arithmetic over floats | **Exact-value golden tests.** Port to TypeScript and compare every field of `analyse()` and every `sensitivity()` row against the stored JSON. Floats are IEEE-754 in both languages; Python's `round()` uses banker's rounding, so the port must reproduce it where rounding appears in the report. |
| `van_westendorp` | Grid and interpolation; `round(p, 4)` on the grid | Exact golden values for the fixture rows (4 points), plus the property tests (ordering, inside the answer range) |
| `compile` | The verdict is computed from four checks | Port all 4 scenarios as table-driven tests. The verdict must remain computed, never authored by the LLM. |
| `panel.deal` | Uses CPython's `random.Random(seed)` (Mersenne Twister) with `shuffle`, `randint`, `uniform` and `randrange` | **Cross-language exact reproduction is not available without reimplementing CPython's PRNG algorithms.** Recommendation: use **property-based** golden tests (exact quotas, unique names, ranges, same-seed determinism *within Aitherly*), not the Python card hash. Keep the Python hash only if exact parity with the source becomes a requirement. This amends ADR-011 ("tests as golden tests"). |
| `panel` answer validation | `_answer_ok` schema check, invalid answers deleted | Port as zod validation. Invalid child-run outputs are discarded and counted. |
| test_repo (7 tests) | Plugin-packaging checks (README copy, manifests, em-dashes) | **Not ported.** They concern the plugin packaging, which Aitherly retires. |

## 7. Licence and attribution

* **Licence:** MIT. `LICENSE` reads "Copyright (c) 2026 Jake Schincariol"; `plugin.json` has `"license": "MIT"`.
* **Obligations:** include the copyright and permission notice with substantial portions, by:
  * shipping `THIRD_PARTY_NOTICES.md`;
  * adding a header comment in each ported calculator ("Adapted from founder-skill, MIT, © 2026 Jake Schincariol");
  * crediting it on the About page.
* **Correction to research Report 3.** Report 3 said the repository "carefully avoids impersonation". That is true of the board **prompts**, which refer to "the Offers lens". However:
  * the README and the plugin description market the skills as a board "**trained on the frameworks of Alex Hormozi, Peter Thiel and Steve Jobs**";
  * `lenses.md` cites "Source: Alex Hormozi", "Source: Peter Thiel" and a biography of Steve Jobs.
* **Implications:**
  * Aitherly must **not** reuse that marketing copy or present named people as endorsing or powering the product.
  * The lens summaries should be reviewed (by the owner, or legally) before reuse, keeping neutral lens names.
  * MIT covers the repository's own text; it grants no rights in third parties' names or works.

## 8. Conclusion

* **Tests:** Founder-AI passes all 29 of its existing tests in an isolated, network-less sandbox.
* **Calculators:** they are deterministic, have no dependencies, and are suitable for porting with the golden values above.
* **Amendments to ADR-011:**
  1. Use property-based golden tests for `panel.deal`.
  2. Exclude the packaging tests.
  3. Add the marketing-copy restriction.
