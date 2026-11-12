# Build versus reuse

Status: PROPOSED, 2026-11-11.

This is the **only** architecture document that names the source products, as the brief requires for attribution and traceability (§11). Everything Aitherly builds uses Aitherly names, regardless of where it came from.

**Decisions:**

* **Reuse:** port the code or design almost unchanged.
* **Adapt:** keep the concept and the core logic, and change the structure.
* **Rebuild:** keep the requirement, and write new code.
* **Replace:** use a different vendor or approach.
* **Retire:** do not carry it over.
* **Investigate:** owner access is required before deciding.

**Evidence labels** carry over from `../research/`: C = CONFIRMED, O = OBSERVED, I = INFERRED, U = UNKNOWN.

## Source A: VisionPeek (AI design studio)

| ID | Component | Evidence | Decision | Aitherly target | Technical reason | Business reason |
|---|---|---|---|---|---|---|
| BR-D1 | In-frame editor kernel (select, highlight, text/class/icon/delete/duplicate/move) | C, `visionpeek/02` | **Adapt** | `infra/render` design-frame runtime | Small and dependency-free. Change positional paths to `data-aid`, swap postMessage for MessageChannel, and emit ops instead of HTML. | Proven editing UX at zero model cost |
| BR-D2 | srcdoc builder (design system → Tailwind `@theme`) | C | **Adapt** | `render.buildSrcdoc` | Add CSP, self-hosted assets and profiles | Consistent theming across screens and exports |
| BR-D3 | DOM → layer-tree exporter | C, `visionpeek/03` | **Adapt** | `design/export` `layer-tree/1` | Fix colour parsing, gradients, borders and auto-layout. Add a version field. | "Editable layers, not screenshots" is a selling point |
| BR-D4 | Figma plugin ("VisionPeek Import", development mode) | U, G-VP-4 | **Investigate**, then Adapt or Rebuild | `plugins/figma-import` (Community) | Source not seen. A development-mode install is poor UX. | Community listing removes setup friction |
| BR-D5 | Generation pipeline (brief → research → direction → per-screen drawing; stop keeps finished screens) | I from UI strings | **Investigate**, then Adapt | `design.screen_generator` pipeline agent | Orchestration code unknown (V3) | Core value of the Design module |
| BR-D6 | Design-quality prompt rules | O (marketing and UI copy) | **Investigate**, then Adapt | Agent prompts | Prompts not seen | Quality is the differentiator |
| BR-D7 | AI element edit ("change only this element") | C (instruction template) | **Adapt** | `screen_editor` with `targetAid` | Use a stable id instead of an outerHTML snippet | Cheap, precise edits |
| BR-D8 | Team agents (PM, Designer, Software, Ads, Advisor; editable team; router; hand-offs; tasks; outputs) | I (UI strings only) | **Investigate**, then Rebuild on the run engine | Agents module: `router` + `handoff` strategies; agents registered by Design, Founder and Growth | Orchestration unknown. Must run on the shared runtime. | Cross-module team experience |
| BR-D9 | BYOK flow (save, test, switch, delete; subscriber-only) | C endpoints, UNKNOWN storage | **Adapt** the API shape, **Rebuild** storage | `core` AI providers + `infra/key-vault` | The encryption implementation is unverified (VQ4) | Lets heavy users bring their own cost |
| BR-D10 | Credit table (generate 3 / edit 2 / paywall 2 / report 3 / agent 1 / consult 0) and refund-on-failure | C constants | **Adapt** as price-catalogue seed values | `billing.price_catalog` | Must move server-side, with versioning | Transparent per-action pricing |
| BR-D11 | Paywall strategy and project report features | I (UI) | **Investigate**, then Adapt | Design / Founder Intelligence agents | Prompts unknown | Paid-tier value |
| BR-D12 | Custom auth (server actions, password and Google) | C action names | **Replace** | Managed IdP (ADR-005) | Not a differentiator. Password-hash migration is needed. | One login |
| BR-D13 | Payments (merchant of record) | O | **Investigate** (ADR-014) | Billing adapter | Depends on the legal entity | Tax handling |
| BR-D14 | i18n catalogue (TR/EN, flat keys) | C | **Adapt** the approach | `next-intl`-style catalogues | Same pattern; new keys | TR and EN markets |
| BR-D15 | Single VPS + nginx hosting | O | **Retire** | Managed hosting | Single point of failure (Risk #2) | Reliability |
| BR-D16 | Account export and delete | C endpoints | **Adapt** | Core privacy endpoints | — | GDPR/KVKK |
| BR-D17 | Public share pages `/p/<slug>` and explore gallery | C/O | **Adapt** | site-host static share pages | Must not run generated scripts (VP-S1) | Virality and showcase |
| BR-D18 | Admin panel (users, plans, +100 credits) | I (UI strings) | **Rebuild** | `apps/web/admin`, audited | Ledger-based adjustments only | Support operations |

## Source B: Prospo (local-business lead and site agent)

| ID | Component | Evidence | Decision | Aitherly target | Technical reason | Business reason |
|---|---|---|---|---|---|---|
| BR-G1 | Run model: `agent_runs` with JSONB `state {log, current, items, reply, waiting}`, stop and nudge | C client, U server | **Adapt** the concept, **Rebuild** the code | `infra/runs` (runs, steps, events, threads, approvals) | Generalise with a status enum, steps, events, leases and budgets. Replace the thread-in-JSON field with a `thread_id` column. | One runtime for all modules |
| BR-G2 | Thread = root run plus follow-up runs | C | **Adapt** | `agents.thread` + `message` | First-class thread rows | Conversational UX |
| BR-G3 | Browser-side Supabase reads of `agent_runs` and `websites` | C/O | **Retire** | Server-side API only | PR-S1/PR-S2 risk pattern | Trust |
| BR-G4 | Live run view (mechanism UNKNOWN) and the sidebar refresh via a custom event | U / C | **Rebuild** | SSE over `run_events` (ADR-008) | The source mechanism is unknown, and a custom event fires only in one tab | Live progress is core to the agent UX |
| BR-G5 | Agent executor, tools, prompts ("bob") | U | **Investigate** | Growth agents and tools | P3, P5 | Lead-generation value |
| BR-G6 | Lead discovery (Maps-based source) | U (Risk #4) | **Investigate**, then probably **Replace** with a licensed places-data vendor | `growth.places_search` tool | ToS and licensing | Legal durability of the core feature |
| BR-G7 | Generated demo sites, publishing, custom domains, forms, `track-open` | C/O | **Adapt** | Growth + `infra/render` + site-host | Separate domain, scripts stripped, cookieless analytics, encrypted form storage | Agency value: demo sites win clients |
| BR-G8 | Outreach drafts (WhatsApp, email) | O (feature list) | **Adapt** with an approval gate | `growth.outreach_draft` + approvals | Lawful basis and opt-out checks | Conversion, with compliance |
| BR-G9 | Plans, quotas (leads, sites), top-ups that never expire, 7-day trial | C constants | **Adapt** as entitlements, quotas and topup grants | `billing` | Quotas are separate from credits (ADR-010) | Proven packaging |
| BR-G10 | Client-side edit-cost regex estimator | C | **Retire** as a pricing authority; it may stay as a UI hint only | Server price rule | PR-S5 | Billing integrity |
| BR-G11 | `AGENT_LOCKED` build-time flag | C | **Replace** | Server-side entitlement or feature flag | A client-only flag is not a control | Per-plan packaging |
| BR-G12 | Supabase Auth (email, Google, magic link) | C | **Reuse** (provisional, ADR-005) | `core/identity` adapter | Existing users stay in place | Migration cost |
| BR-G13 | Stripe checkout, portal and top-ups | C endpoints | **Investigate** (ADR-014) | Billing adapter | — | — |
| BR-G14 | Sentry + Vercel Analytics | O | **Reuse** the pattern | `infra/observability` | — | Operability |
| BR-G15 | Third-party analytics script on the app | O | **Investigate** | — | Privacy review | — |

## Shared patterns (both sources)

| ID | Component | Decision | Note |
|---|---|---|---|
| BR-S1 | Sandboxed HTML renderer (two implementations) | **Adapt** into one `infra/render` | Profiles: `editor`, `preview`, `public` |
| BR-S2 | Next.js App Router on React canary | **Replace** with stable releases | Risk #7 |
| BR-S3 | Credit concepts (two incompatible ledgers) | **Rebuild** as one ledger with buckets | Not merged without owner semantics (ADR-010) |

## Founder-AI skill (MIT): separate assessment

**What it actually is** (research Report 3, full read of commit `fd9385b`):

* 11 `SKILL.md` prompt skills;
* 4 standard-library Python calculators (`panel.py`, `van_westendorp.py`, `unit_economics.py`, `compile.py`);
* `unittest` suites;
* a file-blackboard workflow under `founder/`;
* fan-out through Claude Code sub-agents.

It has no network code, no third-party dependencies and no runtime of its own.

**Licence:** MIT, © 2026 Jake Schincariol.

* Reuse and modification are permitted.
* The copyright and permission notice must accompany substantial portions.
* Obligations: ship `THIRD_PARTY_NOTICES.md`, add an About-page credit, and keep the notice in ported files' headers.

| ID | Component | Decision | Target |
|---|---|---|---|
| BR-F1 | 11 skill prompts | **Adapt** into versioned agent definitions with input and output schemas | `modules/founder-intelligence/agents` |
| BR-F2 | `founder/` file blackboard | **Replace** with typed rows (`founder.*` schema) | DB |
| BR-F3 | `unit_economics.py`, `van_westendorp.py` | **Adapt** (port to TypeScript) and use the source tests as golden tests | `calculators/` tools at 0 credits |
| BR-F4 | `panel.py` (seeded persona dealing, answer validation) | **Adapt** (port) | `fanout` strategy + validator |
| BR-F5 | `compile.py` (computed verdict) | **Adapt** (port) | `pipeline` final step; the verdict can never be authored by the LLM |
| BR-F6 | Claude Code sub-agent fan-out in waves of 10 | **Replace** | Child runs with a concurrency cap and budget |
| BR-F7 | Board lenses (summaries of named authors' frameworks) | **Adapt**, keeping the no-impersonation rule | Lens names neutral in the UI and marketing |
| BR-F8 | Honesty caveats ("upper bound, not testimonials") | **Reuse** verbatim in meaning | A mandatory output field |
| BR-F9 | Claude Code plugin packaging | **Retire** for the product. It may stay as a separate developer offering only if wanted. | — |

**Best integration model:** *adapt as native agents* (ADR-011), not embed.

* **Why not embed:** embedding would require a Claude Code runtime per user.
* **Why not rewrite:** a rewrite would discard a tested method that its licence lets Aitherly adapt.
* **Prerequisite:** run the source test suite in a sandbox before porting (G-FA-1).
