# Blueprint Build Package — READ ME FIRST

**What this is:** the complete development blueprint for remaking your Aitherly website into the video Blueprint product, using your existing stack (Vercel + Supabase + OpenRouter + Render) and the open-source engines rea-video + rea-toon.

## File map

| File | What it is | Who consumes it |
|---|---|---|
| `01-CLAUDE-MASTER-DIRECTIVE.md` | The comprehensive Claude Code prompt. Put this at your repo root as `CLAUDE.md` (or paste it as your first message) | Claude Code |
| `02-TECH-SPEC.md` | Architecture, OpenRouter model routing, Supabase schema, ingestion pipeline, LLM-call logging, output package spec, worker implementation, testing | You + Claude Code (the directive tells it to read this) |
| `03-WEBSITE-COPY.md` | Hero rewrite, value proposition, workflow, alternatives comparison, pricing page copy, FAQ — retailored to your current Aitherly voice | Claude Code (implements the pages) + you |
| `04-LEGAL-POLICIES.md` | Privacy Policy (Nigeria NDPA 2023), Terms & Conditions, Acceptable Use, Refund Policy, plus the written-consent email template for the rea-toon author | You → legal pages; template → your inbox |
| `05-GTM-PLAYBOOK.md` | Marketing strategy: academy-first motion, outreach templates, 90-day plan, KPIs, launch checklist | You |

`02`–`05` live in `docs/` inside your repo so Claude Code can read them while building.

## Order of operations (do these BEFORE coding)

1. **Send the rea-toon consent email today** (template at the end of `04-LEGAL-POLICIES.md`). You say you have consent — get it in writing and save the reply as `vendor/CONSENT-rea-toon.md` in the repo. rea-video is Apache-2.0: no permission needed, just keep the LICENSE files intact.
2. **Decide the product name.** Working name in this package: **Aitherly Blueprint** (keeps your existing brand and SEO). Rename decision is yours; a global find-replace handles it later.
3. **Point Claude Code at your existing Aitherly repo** — the directive assumes the codebase is local so it can extract your design tokens (colors, fonts, spacing) instead of guessing.
4. Fill every 【placeholder】 (company legal name, CAC number, contact email) in `04-LEGAL-POLICIES.md` before the site goes live.

## Key numbers baked into this package (verified)

- Cost per AI blueprint: **~$0.26 worst case** (≈₦390); tools-only breakdown: ₦0
- Margin floor for 70%: **₦1,300/credit**
- Breakeven: **~80 blueprints/month** (~₦200k revenue) against ≈$100/mo fixed costs
- Models: Gemini 2.5 Flash (perception) → Claude Sonnet (synthesis) → cheap formatter, all via one OpenRouter key
