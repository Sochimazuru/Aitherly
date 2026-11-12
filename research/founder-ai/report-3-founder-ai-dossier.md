<!-- Exported 2026-11-11 from the shared doc 'Aitherly Technical Investigation' (rev 13) for Phase 3. Content unchanged; formatting converted. -->

# Report 3: Founder-AI repository dossier
Founder-AI is not an application. It is a Claude Code plugin of 11 prompt-only skills (`SKILL.md` files) plus 4 standard-library Python calculators, MIT-licensed. The "agents" are Claude Code sub-agents started by the prompts themselves. Its value to Aitherly is the method (prompts, schemas, deterministic calculators), not runnable infrastructure (CONFIRMED, full read of commit `fd9385b`).

### Repository structure (CONFIRMED)

| Path | Lines | Role |
|---|---|---|
| `.claude-plugin/plugin.json`, `marketplace.json` | 39 | Claude Code plugin manifest, v1.0.0, MIT |
| `skills/founder-board/SKILL.md`, `lenses.md` | 195 | Board: 3 parallel sub-agents, one lens each (Offers, Monopoly, Product) |
| `skills/founder-competitors/SKILL.md` | 77 | Competitor scout from public sources, a fixed CSV schema, every fact linked |
| `skills/founder-consumer/SKILL.md`, `panel.py` | 550 | Simulated buyer panel: up to 100 sub-agents in waves of 10 |
| `skills/founder-pricing/SKILL.md`, `van_westendorp.py` | 257 | Van Westendorp price-sensitivity analysis |
| `skills/founder-offer/SKILL.md` | 75 | Offer stack, re-tested on the panel |
| `skills/founder-cfo/SKILL.md`, `unit_economics.py`, `example.json` | 399 | Unit economics, break-even, year 1 monthly, payback, what-ifs |
| `skills/founder-marketing`, `-brand`, `-ops`, `-launch` | 285 | Prompt-only planning skills |
| `skills/founder-plan/SKILL.md`, `compile.py` | 266 | Compiles the plan; the verdict is computed in code |
| `tests/*.py` | 408 | `unittest` suites for every tool plus repo-consistency checks |

### How it works

- **Execution model:** a file-based blackboard. Every skill reads and writes `founder/` in the user's project (`idea.md`, `board/*.md`, `competitors.md`, `customer.json`, `pitch.md`, `panel/{cards,briefs,answers}`, `numbers.json`, `business-plan.md`). The recommended order is board → competitors → consumer → pricing → offer → cfo → marketing → brand → ops → launch → plan, but each skill can run alone.

- **Agent hierarchy:** the host Claude session is the orchestrator and moderator. Only two skills fan out: Board (3 `general-purpose` sub-agents, one message) and Consumer (N buyer sub-agents in waves of 10, each given one brief file and told to write one JSON answer). Sub-agents cannot see the conversation, so every brief is written to stand alone (`founder-board/SKILL.md` Step 1).

- **Determinism where it matters:** `panel.py` deals persona cards from a seeded RNG (`random`), validates every answer against a fixed schema (`_answer_ok`) and deletes invalid saves (`panel.py:248`). `compile.py` computes the Profitable / Not yet / Incomplete verdict from four checks; the prompt forbids writing it by hand. `unit_economics.py` errors on a missing field instead of guessing.

- **Tools required from the host:** file read and write, Bash (`python3`), the Agent/Task tool, and web search or fetch for competitors and brand (implied by "public sources, every fact linked"; no tool is named). There are no `allowed-tools` restrictions in frontmatter, no MCP servers, no environment variables, no API keys and no third-party Python packages (CONFIRMED).

### Scripts: security review (CONFIRMED by reading)

- Imports are standard library only: `argparse`, `csv`, `glob`, `json`, `os`, `sys`, `math`, `random`, `importlib.util`. There is no `subprocess`, `eval`, `exec`, socket or HTTP code.

- `compile.py:48` loads `unit_economics.py` with `importlib.util.spec_from_file_location`. It is a fixed sibling path, but in a hosted product it would execute whatever file sits there, so the directory must be immutable.

- File writes are confined to the paths passed on the command line; the only deletion is the rejected answer file. Tests use `tempfile.mkdtemp` and clean up.

- The tests were **not run**: the sandbox blocked execution of downloaded code. Pass/fail is UNKNOWN.

### Limitations

- It depends on the Claude Code runtime: `${CLAUDE_SKILL_DIR}`, the Agent tool, wave sizes tuned to roughly 10 parallel tool calls, and permission prompts per file. It will not run as-is inside a web app.

- **Cost:** a full panel is 100 or more LLM sub-agent calls per run (the skill itself warns about this and suggests `--quick`, which runs 20).

- **Validity:** simulated buyers lean agreeable. The repo says to treat buy rate as an upper bound and never as testimonials, and that caveat must carry into any product.

- The board lenses summarise named authors' books. The repo carefully avoids impersonation ("the Offers lens", never the person) and states it is not affiliated with them. Aitherly must keep that rule and avoid using the names in marketing.

### Licence
MIT, © 2026 Jake Schincariol. Prompts and code may be reused and changed. The copyright and permission notice must ship with substantial portions, for example in a `THIRD_PARTY_NOTICES` file and an About-page credit.

### Integration recommendation
**Adapt, don't embed.** Port it as a "Founder" module on Aitherly's agent layer:

- Turn each `SKILL.md` into a versioned agent definition: system prompt, input and output schema, and allowed tools.

- Swap the `founder/` folder for typed project artefacts in Postgres, scoped to a workspace.

- Run the four Python calculators as pure, sandboxed functions. Either port them to TypeScript with the existing tests as the spec, or call them in a locked-down Python worker with no network and a read-only code directory.

- Run the board and panel fan-out on the job queue with a concurrency cap and a per-run credit budget; replace the waves of 10 with queue parallelism.

- Feed it from VisionPeek's project brief and competitor data so the founder does not re-enter the idea.
It is the natural "validate before you build" front door for VisionPeek's "design and plan" flow.
