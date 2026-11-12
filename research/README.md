# Aitherly research index

Last updated 2026-11-11 (Phase 3.1).

* **What this is:** the evidence base for the architecture in [`../architecture/`](../architecture/architecture-overview.md).
* **Naming:** source products are named here and in `architecture/build-versus-reuse.md` only, for attribution and traceability (naming policy, brief §11).
* **Not done in any phase:** login to either product, HAR capture, live testing of security findings, and changes to either product. Owner access had not been granted at the time of writing.

## Evidence status summary

| Area | CONFIRMED | OBSERVED | INFERRED | UNKNOWN (blocking) |
|---|---|---|---|---|
| Design source (VisionPeek) | Frame protocol, sandbox, editor ops, layer-tree schema, credit costs, plans, BYOK endpoints, Figma export mechanism (from UI copy) | Hosting (single VPS, nginx), headers, `/api/health` | Server credit debit and refund, BYOK test-on-save, reference-site fetching, team routing | Edit persistence, generation transport, BYOK storage, credit ledger, DB engine, team orchestration, Figma plugin |
| Lead/site source (Prospo) | Run client API, thread model, run-list refresh, `AGENT_LOCKED` scope, plans, quotas, top-ups, edit-cost estimator, hosted-site sandbox | Anon read of `websites`, Vercel/Supabase/Stripe stack, CSP | Thread context rebuild, executor, tool logging in `state` | Live-view mechanism, RLS policies, service-role use, API ownership checks, executor, tools, lead source |
| Founder method (MIT repo) | Full structure, licence, calculators, fan-out design, security of scripts; **29/29 tests pass** (Phase 3.1, sandboxed) | — | — | — |

**Security:** 13 findings are classified, and **none is a confirmed vulnerability**. The highest-priority check is PR-S1: tenant isolation of `agent_runs`. The verification plan is in [shared/11](shared/11-owner-access-and-verification.md).

## Investigations

### Phase 1 (exported from the shared doc *Aitherly Technical Investigation*)

| Report | File |
|---|---|
| Report 1: VisionPeek dossier | in the shared doc (superseded in detail by `visionpeek/01–04`) |
| Report 2: Prospo dossier | in the shared doc (superseded in detail by `prospo/05–07`) |
| Report 3: Founder-AI dossier | [founder-ai/report-3-founder-ai-dossier.md](founder-ai/report-3-founder-ai-dossier.md) |
| Report 4: Comparative analysis and capability matrix | [shared/report-4-comparative-analysis.md](shared/report-4-comparative-analysis.md) |
| Report 5: Phase 1 blueprint | in the shared doc. **Superseded** by `../architecture/`. |
| Report 6: Risk register | [shared/report-6-risk-register.md](shared/report-6-risk-register.md) |
| Report 7: Outstanding questions | [shared/report-7-outstanding-questions.md](shared/report-7-outstanding-questions.md) |

### Phase 2 (static evidence closure)

| # | Deliverable | File |
|---|---|---|
| 1 | VisionPeek message protocol specification | [visionpeek/01-message-protocol.md](visionpeek/01-message-protocol.md) |
| 2 | VisionPeek visual editor architecture | [visionpeek/02-visual-editor.md](visionpeek/02-visual-editor.md) |
| 3 | VisionPeek Figma export specification | [visionpeek/03-figma-export.md](visionpeek/03-figma-export.md) |
| 4 | VisionPeek model-provider and credit architecture | [visionpeek/04-model-provider-credits.md](visionpeek/04-model-provider-credits.md) |
| 5 | Prospo agent-run architecture | [prospo/05-agent-run-architecture.md](prospo/05-agent-run-architecture.md) |
| 6 | Prospo runtime update architecture | [prospo/06-runtime-update-architecture.md](prospo/06-runtime-update-architecture.md) |
| 7 | Prospo feature-flag analysis | [prospo/07-feature-flag-agent-locked.md](prospo/07-feature-flag-agent-locked.md) |
| 8 | Authenticated API inventory | [shared/08-authenticated-api-inventory.md](shared/08-authenticated-api-inventory.md) |
| 9 | Security findings | [shared/09-security-findings.md](shared/09-security-findings.md) |
| 10 | Evidence-gap register | [shared/10-evidence-gap-register.md](shared/10-evidence-gap-register.md) |
| — | HAR capture and redaction protocol | [shared/har-capture-protocol.md](shared/har-capture-protocol.md) |

### Phase 3

| Deliverable | File |
|---|---|
| Owner access checklist and security verification plan | [shared/11-owner-access-and-verification.md](shared/11-owner-access-and-verification.md) |
| Architecture (11 documents) | [../architecture/architecture-overview.md](../architecture/architecture-overview.md) |

### Phase 3.1 (architecture validation)

| Deliverable | File |
|---|---|
| Consistency report (26 findings) | [../architecture/review/architecture-consistency-report.md](../architecture/review/architecture-consistency-report.md) |
| Database ownership review | [../architecture/review/database-ownership-review.md](../architecture/review/database-ownership-review.md) |
| Tenancy and RLS review | [../architecture/review/tenancy-and-rls-review.md](../architecture/review/tenancy-and-rls-review.md) |
| Transaction integrity review | [../architecture/review/transaction-integrity-review.md](../architecture/review/transaction-integrity-review.md) |
| Mermaid validation (9/9 pass) | [../architecture/review/mermaid-validation-report.md](../architecture/review/mermaid-validation-report.md) |
| Founder-AI test report (29/29 pass) | [../architecture/review/founder-ai-test-report.md](../architecture/review/founder-ai-test-report.md) |
| Growth decision paper | [../architecture/review/growth-module-decision-paper.md](../architecture/review/growth-module-decision-paper.md) |
| Approval register | [../architecture/review/architecture-approval-register.md](../architecture/review/architecture-approval-register.md) |

## Contradictions and corrections found in the Phase 3 review

| # | Earlier statement | Correction | Where corrected |
|---|---|---|---|
| 1 | The Phase 1 risk summary called the frame-messaging risk resolved because of the parent's source check | The check is necessary but not sufficient (VP-S2). Still Low. | `shared/09` |
| 2 | Report 2 said Prospo uses Supabase Realtime | The library is bundled, but no app subscription exists. Live view UNKNOWN. | `prospo/06` |
| 3 | Report 4 described "5 fixed role agents" in the design source | The UI lets users rename, add and remove agents (`team.editSub`), so the team is **editable**, not fixed | here; `architecture/build-versus-reuse.md` BR-D8 |
| 4 | Report 4 credited the lead/site source with "live progress" | The live mechanism is UNKNOWN. Only the list refresh is confirmed. | `prospo/06` |
| 5 | Report 6 rated the `websites` anon read **High**; Phase 2 rated it **Medium** | Reconciled: High if rows are listable, Medium if reads are slug-bound. The policy is unverified. | `architecture/security-architecture.md` Part B |
| 6 | The Report 5 blueprint used the module names "Studio" and "Prospect" | Replaced by Aitherly names (ADR-015). Growth is proposed as a separate module (ADR-004). | `architecture/architecture-decisions.md` |
| 7 | The proposed "Aitherly Agents = Prospo-derived execution" | The runtime is shared infrastructure. Agents owns the registry, threads and approvals. | ADR-004, `architecture/module-boundaries.md` |
| 8 | Report 3 said the founder repo "carefully avoids impersonation" | The prompts use neutral lens names, but the README and plugin description market it as "trained on" three named people | `architecture/review/founder-ai-test-report.md` §7 |

## Evidence files

* **Code files:** `*/evidence/` holds prettier-formatted copies (prettier 3.3.3) of the public chunks the specs cite. Spec line numbers refer to these copies.
* **Hashes:** see `EVIDENCE-SHA256.txt`.
* **UI strings:** `visionpeek/evidence/vp_i18n_en.tsv` is the English UI string catalogue from the public RSC payload.
* **Secrets:** none, no keys and no personal data are stored here.

Labels: **CONFIRMED** = code; **OBSERVED** = behaviour or headers; **INFERRED** = strongly supported; **UNKNOWN** = needs access.
