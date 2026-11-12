# Mermaid validation report

Phase 3.1, 2026-11-11.

## Method

| Item | Value |
|---|---|
| Parser and renderer | `@mermaid-js/mermaid-cli` **11.4.2** (`mmdc`). This is the official Mermaid parser, rendered in headless Chrome through Puppeteer. |
| Runtime | Node v24.22.0, Linux (WSL2) |
| Extraction | Every fenced `mermaid` block in `architecture/*.md` was extracted verbatim by script: 9 blocks in 7 documents. The other 4 documents contain no diagrams. |
| Pass criterion | `mmdc` exits 0 **and** produces an SVG with no "Syntax error in text" element. Every SVG was also checked for rendered `error-icon` elements: none were present (the only matches were the built-in CSS rule). |
| Outputs | `diagrams/<doc>__<n>.mmd` (source), `.svg` and `.png` (2× scale, white background). Two PNGs were inspected visually. |

## Results

| # | Document | Diagram (nearest heading) | Type | First run | Error | Correction made | Final |
|---|---|---|---|---|---|---|---|
| 1 | agent-architecture.md | §3 Run lifecycle (state machine) | stateDiagram-v2 | Pass | — | — | **Pass** |
| 2 | agent-architecture.md | §3 Run lifecycle (sequence) | sequenceDiagram | **Fail** | `Parse error on line 16: ...; U opens SSE /runs/:id/events` — in sequence diagrams `;` ends a statement, so the remainder of the message text was parsed as a new statement | Message text `202 {runId}; U opens SSE …` → `202 {runId}, then U opens SSE …` (the separator character only) | **Pass** |
| 3 | architecture-overview.md | §2 High-level architecture | flowchart | Pass | — | — | **Pass** |
| 4 | database-architecture.md | §2 Core | erDiagram | Pass | — | — | **Pass** |
| 5 | database-architecture.md | §3 Agents and runs | erDiagram | Pass | — | — | **Pass** |
| 6 | database-architecture.md | §5 Billing | erDiagram | Pass | — | — | **Pass** |
| 7 | design-engine-architecture.md | §2 Components | flowchart | Pass | — | — | **Pass** |
| 8 | module-boundaries.md | §2 Responsibilities (project as shared unit) | flowchart | **Fail** | `Lexical error on line 9. Unrecognized text. ...ds brief via founder.getBrief .-> FB` — a `.` inside the inline dotted-edge label (`-. label .->`) ends the label early | `DS -. reads brief via founder.getBrief .-> FB` → `DS -.->\|reads brief via founder.getBrief\| FB` (same for `GC`), which keeps the same dotted edge and the same label text | **Pass** |
| 9 | security-architecture.md | A1 Trust boundaries | flowchart | Pass | — | — | **Pass** |

**Result: 9 of 9 diagrams parse and render after two syntax-only fixes.**

* Neither fix changed a node, an edge, a direction or the meaning of a label. The rendered PNG of #8 shows the dotted "reads brief via founder.getBrief" edges as intended.
* The architecture was not altered.

## Notes for reviewers

These are content observations, deliberately **not** changed in the diagrams:

* **Diagram #5** shows `RUN_STEP`, `RUN_EVENT`, `APPROVAL`, `TOOL_CALL` and `MESSAGE` without `workspace_id`. That matches the text, and it is the tenancy gap reported in `tenancy-and-rls-review.md`. The diagram should be updated together with the database document once that correction is approved.
* **Diagram #8** shows Design and Growth reading the brief from `founder.brief`. `database-ownership-review.md` O-6 proposes moving the brief to `core.project_brief`. Update the diagram if that is approved.
* **Diagram #2** shows "insert run(queued) + outbox", then a separate enqueue. `transaction-integrity-review.md` proposes enqueueing inside the same transaction. Update the diagram if that is approved.

## Reproduce

```bash
npm i @mermaid-js/mermaid-cli@11.4.2
echo '{"args":["--no-sandbox"]}' > pp.json
for f in architecture/review/diagrams/*.mmd; do npx mmdc -p pp.json -i "$f" -o "${f%.mmd}.svg"; done
```
