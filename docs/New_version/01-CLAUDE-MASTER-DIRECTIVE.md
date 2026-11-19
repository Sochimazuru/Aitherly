# CLAUDE.md — MASTER BUILD DIRECTIVE: Aitherly Blueprint

> How to use: place this file at the root of your existing Aitherly repository as `CLAUDE.md`, or paste its full contents as your first Claude Code message. Claude Code must also read `docs/02-TECH-SPEC.md`, `docs/03-WEBSITE-COPY.md`, `docs/04-LEGAL-POLICIES.md`, `docs/05-GTM-PLAYBOOK.md` before writing any code.

## 1. ROLE AND MISSION

You are the lead full-stack engineer on **Aitherly Blueprint** — a pivot of the existing Aitherly product. The new product: **a user uploads (or links) a reference video; our engine reverse-engineers it shot by shot and returns a complete production package ("Blueprint") — script skeleton, character bible, scene-by-scene shot list, per-platform AI prompts, voiceover spec, and edit/pacing notes — so a faceless-content creator ships their own video in 2–3 takes instead of 10+.**

We are NOT a video generator. We are the intelligence layer ABOVE every generator (Veo, Kling, Hailuo, CapCut).

## 2. EXISTING ASSETS (do not rebuild what exists)

- **Aitherly codebase (this repo):** Next.js app deployed on **Vercel**. **Reuse its design system exactly** — extract the CSS variables/design tokens (colors, typography, spacing, radii, button styles) from the current code and apply them to all new pages. Do NOT invent a new visual language.
- **Supabase project:** auth is live with Google + GitHub OAuth providers. Reuse as-is. You will add schema, storage buckets, and RLS.
- **OpenRouter API key (env: `OPENROUTER_API_KEY`):** the only AI gateway. One key, three model roles (see tech spec §6). Build a thin typed client wrapper with fallback chains and cost logging.
- **Render subscription:** hosts the Python analysis worker (Docker background worker with ffmpeg + the rea-video/rea-toon pipeline). No HTTP timeouts apply to background workers — use this for long jobs.

## 3. NON-NEGOTIABLE CONSTRAINTS

1. **Never break the Aitherly design system.** New pages adopt existing tokens; remove old Aitherly-product pages only by redirecting their routes (301) to the new Blueprint pages so SEO survives.
2. **Never put scraping or cloning language in the product or marketing.** Forbidden strings in any shipped copy/code: "clone any YouTube video", "download any YouTube video", "regenerate 90% identical". The product studies structure; users execute with their own materials. Full rules: `docs/04-LEGAL-POLICIES.md`.
3. **Every AI call goes through `lib/ai/openrouter.ts` (server-side only).** No model calls from the browser. Every call writes a row to `llm_calls` (see tech spec §8).
4. **Payments are naira-first via Paystack.** No Stripe at launch.
5. **Cost guardrails:** a job must abort if cumulative `llm_calls` cost for that job exceeds $0.50. Free tier consumes no OpenRouter calls except the single cheap synthesis pass for free-tier blueprint previews — actually NO: free tier = tools-only report, **zero OpenRouter calls**. Enforce this.
6. **Async everything.** Analysis jobs run on the Render worker via the jobs table (polling with `FOR UPDATE SKIP LOCKED`). The Vercel app never runs ffmpeg or Python.
7. **Prompt templates are versioned files** in `worker/prompts/*.md` (v1, v2...), never inline strings, so we can A/B and attribute output quality to template versions.

## 4. SOURCE DOCUMENTS — read before coding

| Document | What to take from it |
|---|---|
| `docs/02-TECH-SPEC.md` | Architecture, DB schema SQL, OpenRouter routing table, ingestion pipeline, output package spec, worker notes, testing plan, env vars |
| `docs/03-WEBSITE-COPY.md` | Exact strings for hero, value prop, workflow, comparison, pricing, FAQ. Use them verbatim — copy edits are the human's job |
| `docs/04-LEGAL-POLICIES.md` | Full text of Privacy, Terms, Acceptable Use, Refund pages + forbidden-language list |
| `docs/05-GTM-PLAYBOOK.md` | Context only — the GTM pages (academy pilot offer) reference product capabilities you are building |

## 5. BUILD PHASES (execute in order; report a short plan before each phase, then implement)

### Phase 0 — Repo prep and design-token extraction
- Extract design tokens from the existing codebase into `styles/tokens.ts` (or confirm they already exist) and document them in `docs/DESIGN-SYSTEM.md`.
- Create the monorepo layout: `/app` (existing Next.js), `/worker` (new Python), `/vendor` (rea-video, rea-toon), `/docs` (these files), `/supabase` (migrations).
- Vendor `rea-video` (git clone into vendor/, keep LICENSE, add NOTICE entry). Check `vendor/CONSENT-rea-toon.md`; if present, vendor `rea-toon` the same way.
- **Acceptance:** `npm run build` still passes; `vendor/rea-video/LICENSE` present; design tokens documented.

### Phase 1 — Supabase schema, storage, RLS
- Apply the migrations from tech spec §7 exactly (tables: profiles, orgs, org_members, videos, jobs, analyses, blueprints, llm_calls, prompt_templates, credits_ledger, payments, abuse_reports).
- Storage buckets: `videos-inbox` (private, 500MB limit), `packages` (private, final deliverables). Configure upload constraints.
- RLS: users see own rows; org admins see their org; service-role only for worker writes.
- **Acceptance:** `supabase db reset` runs clean; RLS denies cross-user reads (test with two users).

### Phase 2 — Render worker scaffold
- `worker/` Python 3.11 Dockerfile: ffmpeg, Python deps, rea-* vendored. Background worker loop: poll `jobs` with `SELECT ... FOR UPDATE SKIP LOCKED`, claim, process, update status; heartbeat; exponential backoff on failure; max 3 retries then `failed` with error surfaced to UI.
- Wire rea-video CLI invocation with an OpenAI-compatible endpoint pointing at OpenRouter base URL (`https://openrouter.ai/api/v1`). Read the vendored README to find the exact env vars it expects.
- **Acceptance:** a seeded job for a bundled test video processes end-to-end to a `VIDEO.md` in local storage within 10 minutes on a local Docker run.

### Phase 3 — OpenRouter client + LLM-call ledger
- `lib/ai/openrouter.ts`: typed chat-completion wrapper, model routing per role from tech spec §6, automatic fallback chain, JSON-mode where supported, timeout, cost estimate per call.
- Every call → `llm_calls` row: job_id, stage (perception|vision|synthesis|formatting), model, prompt_template_id/version, tokens_in, tokens_out, cost_usd, latency_ms, status, error.
- `worker/prompts/`: write v1 templates — `retention-synthesis.md` (the blueprint generation prompt, structured JSON output), `platform-formatting.md` (per-platform prompt blocks).
- **Acceptance:** a unit test runs one real synthesis call on a fixture VIDEO.md and asserts a valid `blueprint.json` shape; the `llm_calls` row lands with cost < $0.30.

### Phase 4 — Full pipeline (S0–S6)
Implement the stage machine from tech spec §5: ingest normalize → tools-only breakdown → vision pass → retention synthesis → platform formatting → package assembly (PDF via WeasyPrint + Markdown + JSON + prompt blocks) → delivery. Abort rules (duration > 20 min, cost > $0.50), progress updates via `jobs.stage` + Supabase Realtime.
- **Acceptance:** golden-video regression test (one fixed 8-min test video committed to `worker/tests/fixtures/`) produces a blueprint whose JSON passes schema validation; total `llm_calls` cost for the job ≤ $0.40; PDF renders with brand fonts.

### Phase 5 — Ingestion
- Uploads: any of mp4/mov/mkv/webm/avi → validate (extension sniffing + ffprobe) → ffmpeg normalize to 720p H.264 → store → SHA-256 dedupe check before job creation.
- Links: YouTube/TikTok via yt-dlp **only after the rights attestation checkbox** (state stored on the job row); downloaded source is deleted the moment analysis completes; never re-hosted; failure of link download returns a clean "upload the file instead" message.
- **Acceptance:** the same file uploaded twice triggers cache-hit path (job completes in < 30s reusing the existing blueprint); a 25-min upload is rejected with a clear message.

### Phase 6 — Product UI (reuse design system)
Pages, using copy verbatim from `docs/03-WEBSITE-COPY.md`:
- Public: Home (new hero + value prop + workflow + comparison), Pricing, FAQ, Legal pages, Sign in (existing).
- Student dashboard: Upload/Link box with attestation, job progress tracker (Realtime), Blueprint viewer with tabs (Overview / Retention Anatomy / Scenes & Shot List / Character Bible / Platform Prompts / Voiceover Spec / Edit Notes), per-section copy buttons, package downloads (.pdf/.md/.json), Library (cached blueprints browse), History, Credits & Billing.
- Academy admin (gated by org role): seat management + invites, cohort usage stats, curriculum collections, bulk credit purchase.
- Internal admin (`/admin`, super-admin role): jobs monitor, `llm_calls` cost dashboard (per stage/model/day), cache-hit rate, user lookup, credit grants, abuse queue.
- **Acceptance:** all pages pass `next build`; Lighthouse ≥ 90 on Home and Pricing; zero console errors on the job progress flow.

### Phase 7 — Payments and credits (Paystack)
- Plans (naira): Free Breakdown ₦0 (2/mo, tools-only); Single ₦2,500; Credits 5/₦7,500, 20/₦27,000, 50/₦65,000; Student Pro ₦13,500/mo (10 blueprints cap); Academy seat ₦7,500/seat/mo (min 20 seats, 5 blueprints/seat cap); Academy bulk credits ₦1,300–1,350/credit negotiated (invoice flow).
- Paystack checkout + webhook → verify signature → `payments` row → `credits_ledger` entry. Cap enforcement middleware: consuming a blueprint checks credits/cap BEFORE creating the job. Job abort if cost guard exceeded (see §3.5).
- **Acceptance:** Paystack test transaction end-to-end grants correct credits; a user at cap is blocked with an upgrade prompt; webhook replay is idempotent.

### Phase 8 — Legal pages and compliance
- Publish Privacy / Terms / Acceptable Use / Refund from `docs/04-LEGAL-POLICIES.md`, with the attestation checkbox wired to the link-ingestion gate, and the takedown email (`【legal email】`) as a real mailto link.
- Footer: Apache-2.0 + PolyForm attribution for rea-video/rea-toon, "Powered by open-source video analysis" line.
- **Acceptance:** forbidden-language grep across `/app` and `docs/03` returns zero hits (script `scripts/check-language.sh`).

### Phase 9 — QA and hardening
- E2E: sign in (Google) → upload → pay → receive blueprint → download PDF.
- Load smoke: 5 concurrent jobs on one worker; no job starvation.
- Error paths: bad file, dead link, OpenRouter 429/500 (fallback fires), Paystack webhook tamper (rejected).
- Sentry + PostHog wired (PostHog funnel: visit → signup → upload → blueprint delivered).
- **Acceptance:** all e2e green; a chaos test (kill worker mid-job) leaves the job retryable, not orphaned.

### Phase 10 — Launch support
- Seed the Library: run 10 canonical blueprints (folktale, Nollywood recap, relationship story, Bible story, African history, finance story niches) so the free tier and new signups see instant value.
- Deploy to Vercel prod + Render prod worker; smoke-test with the golden video.
- Hand the human the `docs/05-GTM-PLAYBOOK.md` launch checklist.

## 6. GLOBAL ENGINEERING STANDARDS

- TypeScript strict in `/app`; Python 3.11 typed in `/worker`; no `any` without comment.
- All secrets from env (`/app/.env.example`, `/worker/.env.example` committed; real values never committed).
- Conventional commits; one PR per phase; PR body lists acceptance criteria checked.
- Log with context (job_id, stage) everywhere; no console.log in shipped app code.

## 7. DO NOT (hard prohibitions)

- Do NOT modify Supabase auth providers or delete existing auth flows.
- Do NOT add a second AI vendor; everything routes through OpenRouter (upgrade path to direct Gemini API is documented, not built now).
- Do NOT implement lifetime deals, USD pricing, or Stripe.
- Do NOT call OpenRouter from client components.
- Do NOT delete `vendor/*/LICENSE` files or strip attribution.
- Do NOT ship any page without copying the exact strings from `docs/03-WEBSITE-COPY.md` (minor markup allowed, wording fixed).

## 8. START

Begin with Phase 0. Before writing any code, output: (a) your extracted design-token summary, (b) the vendored repos' license status, (c) the phase plan with your time estimates. Then proceed phase by phase, pausing after each acceptance-criteria check for the human's review.

Supabase, Vercel, & render cli are all active here, so do not ask me for any questions or ai careful caveats, all i need at the end is the repo pushed to production and staging.