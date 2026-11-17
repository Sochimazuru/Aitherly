# Agent ecosystem research (2026-11-17)

Internal report behind the specialist catalogue, workflow presets and Design Studio pipeline.

## 1. msitarzewski/agency-agents (MIT, commit 8ae6164)

Method: shallow clone; every agent file in the 18 division folders parsed (front matter plus the Core
Mission, Critical Rules, Workflow and Success Metrics sections) by an inventory script; the `strategy/`
playbooks, runbooks, coordination templates and `examples/` workflows read in full.

| Division | Agents | Aitherly category (default) |
|---|---|---|
| engineering | 66 | Engineering |
| specialized | 59 | Industry and regional (founder-relevant ones re-mapped) |
| marketing | 37 | Marketing and content |
| game-development | 21 | Games and immersive |
| gis | 13 | Geospatial |
| security | 12 | Security, privacy and compliance |
| design | 10 | Design and brand |
| sales | 9 | Sales and acquisition |
| testing | 9 | Quality and review |
| paid-media | 7 | Marketing and content |
| project-management | 7 | Strategy and operations |
| academic | 6 | Research and validation |
| product | 6 | Product and delivery |
| spatial-computing | 6 | Games and immersive |
| support | 6 | Customers and UX research (re-mapped per role) |
| finance | 5 | Finance and business model |
| healthcare | 3 | Industry and regional |
| research | 1 | Research and validation |
| **Total** | **283** | |

`strategy/` and `integrations/` contain no agent definitions (playbooks and tool-conversion outputs).

The full inventory (every agent, upstream path, Aitherly id and name, category, relevance, tier,
instructions, mapped existing agent) is the generated catalogue:
`modules/agents/src/catalogue/specialists.generated.json`, built by
`scripts/catalogue/build-specialist-catalogue.py`. Attribution: `modules/agents/src/catalogue/THIRD_PARTY_NOTICE.md`.

Patterns adopted:
- **Phased pipeline with quality gates** (NEXUS phases 0–6): workflow presets are staged; stages marked
  as quality gates run a reality check. Upstream allows up to 3 Dev↔QA retries; Aitherly bounds this to
  one revision per workflow to keep credits predictable.
- **Reality Checker defaults to "needs work"** unless evidence supports a pass: the Launch Reality
  Checker returns `needs_work` when work rests on untested assumptions (no saved numbers, no market data).
- **Standard handoff template** (from, to, context, deliverable, acceptance criteria): Aitherly hand-offs
  carry previous findings, the task, the expected deliverable and a credit estimate.
- **Activation modes** (Full / Sprint / Micro): presets with default and optional steps, plus single
  specialists through the team channel.
- **Specialist instructions** (mission, rules, workflow, success metrics): condensed into each
  catalogue entry's instructions and used as the system role of `agents.specialist`.

Not adopted: per-tool install/convert scripts, memory integrations, multi-week timelines.

## 2. Other open-source projects (architecture-level review)

Licences as reported by the GitHub API on 2026-11-17. No code was copied from these projects; no
dependency was added. They informed patterns only.

| Project | Licence (GitHub) | Pattern used in Aitherly |
|---|---|---|
| OpenHands/OpenHands | MIT | Plan before acting; bounded agent loops; every action recorded (Aitherly: run steps, tool calls, approvals) |
| stackblitz-labs/bolt.diy | MIT | Generate → inspect → fix cycle for generated UI (Design Studio review and refinement) |
| firecrawl/open-lovable | MIT | Product understanding before page generation (Design Studio discovery stage) |
| abi/screenshot-to-code | MIT | Iterative refinement of generated markup against a target (bounded refinement, new version per fix) |
| onlook-dev/onlook | Apache-2.0 | Visual editing on top of tokens and code (Aitherly already has element editing and tokens; kept) |
| crewAIInc/crewAI | MIT | Role + task + process (sequential/parallel) composition (presets: stages run in order, steps in parallel) |
| langchain-ai/langgraphjs | MIT | Explicit state and checkpoints; not adopted: Aitherly's run engine already has durable steps, suspensions and idempotent resume |
| vercel/ai | NOASSERTION | Typed structured outputs with schemas (Aitherly already validates every model output with zod task specs) |
| microsoft/autogen | CC-BY-4.0 | Multi-agent conversation with a selector; Aitherly's router selects deterministically to keep cost at zero |

Decision: keep Aitherly's own run engine, model gateway (OpenRouter, ZDR), approvals and credit
accounting. Adding a second orchestration framework would duplicate durable execution, accounting and
permission checks that already exist and are tested.
