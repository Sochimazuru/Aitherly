# 02 — TECHNICAL SPECIFICATION: Aitherly Blueprint

## 1. System architecture

```
                    ┌────────────────────────── VERCEL (Next.js) ──────────────────────────┐
                    │  Public site (hero/pricing/FAQ/legal)  ·  Student dashboard          │
                    │  Academy admin · Internal admin · Paystack checkout · Realtime UI    │
                    └───────────────┬──────────────────────────────┬───────────────────────┘
                                    │ signed URLs / RLS            │ Supabase Realtime (job progress)
                    ┌───────────────▼──────────────────────────────▼───────────────────────┐
                    │                     SUPABASE (Postgres + Storage + Auth)             │
                    │  videos · jobs · analyses · blueprints · llm_calls · credits_ledger  │
                    │  Storage: videos-inbox (uploads, private) · packages (deliverables)  │
                    └───────────────┬──────────────────────────────┬───────────────────────┘
                                    │ worker polls jobs            │ OpenRouter (one key)
                    ┌───────────────▼───────────────┐   ┌──────────▼──────────────────────┐
                    │   RENDER — background worker  │   │  MODELS (stateless, remote):    │
                    │  Docker: python3.11 + ffmpeg  │──▶│  vision: Gemini 2.5 Flash       │
                    │  vendor/rea-video (Apache-2)  │   │  synthesis: Claude Sonnet       │
                    │  vendor/rea-toon  (consent)   │   │  formatting: Flash-Lite/Qwen    │
                    │  WeasyPrint PDF · yt-dlp      │   └─────────────────────────────────┘
                    └───────────────────────────────┘
```

**Division of labor:** Vercel = UI + payments + gating. Supabase = memory (all data, all logs). Render = muscle (ffmpeg + rea-* + PDF). OpenRouter = rented brains. The models never store anything; everything that matters is written to Supabase by our own code.

## 2. Repo layout

```
/ (monorepo)
├── app/                    # existing Aitherly Next.js app (reused design system)
│   ├── app/(marketing)/    # home, pricing, faq, legal
│   ├── app/dashboard/      # student: upload, jobs, blueprint viewer, library, billing
│   ├── app/academy/        # org admin: seats, usage, collections
│   ├── app/admin/          # super admin: jobs, costs, users, abuse
│   └── lib/ai/openrouter.ts# THE only AI gateway (server-side)
├── worker/                 # Python 3.11 Render background worker
│   ├── pipeline/           # stage machine S0–S6
│   ├── prompts/            # versioned prompt templates (v1/…)
│   ├── vendor/rea-video/   # vendored, LICENSE intact (Apache-2.0)
│   ├── vendor/rea-toon/    # vendored ONLY with vendor/CONSENT-rea-toon.md present
│   ├── vendor/CONSENT-rea-toon.md
│   └── tests/fixtures/     # golden video + fixture VIDEO.md
├── supabase/migrations/    # SQL from §7
└── docs/                   # these documents
```

## 3. Ingestion pipeline

### 3.1 Upload mode (launch default)
- Accepted: `.mp4 .mov .mkv .webm .avi`; max 500 MB raw; max duration 20 min; min duration 60 s.
- Validate: extension sniff (magic bytes) + `ffprobe` codec check. Reject audio-only and corrupt files with human-readable errors.
- Normalize: ffmpeg → 720p H.264 + AAC MP4 (CRF 23, `-movflags +faststart`) before storage; keep normalized file only.
- Dedupe: SHA-256 of normalized file → if `videos` row exists with same hash and a delivered blueprint → serve cached blueprint (charge 1 credit or free per plan; cache hit costs us ~$0.01).

### 3.2 Link mode (YouTube / TikTok)
- Gate: mandatory rights attestation checkbox ("I own this video or have the right to analyze it") — state persisted on the job row; unchecked = UI refuses to submit.
- Implementation: `yt-dlp` on the Render worker; download to ephemeral disk; **delete the source file immediately after frame extraction** (job end state: source absent, `videos.source_deleted=true`); never re-host, never expose the file URL.
- Failure modes (geo-block, DRM, private video) return: "Link download failed — upload the video file instead." No retry storm: max 2 attempts.
- Marketing never advertises link-cloning (see 04 §Legal). Links are a convenience for users' own content.

## 4. Pipeline stages (the stage machine)

| Stage | Name | Engine | Input → Output | Est. cost | Est. time |
|---|---|---|---|---|---|
| S0 | Normalize + dedupe | ffmpeg | raw file → 720p mp4 + sha256 | ₦0 | 1–3 min |
| S1 | Tools-only breakdown | rea-video (offline) | mp4 → scene cuts, motion, audio stems, draft VIDEO.md | ₦0 | 2–6 min |
| S2 | Vision pass | OpenRouter → Gemini 2.5 Flash | keyframes (1fps + 60s hook re-scan) → scene metadata JSON | ~$0.07 | 1–2 min |
| S3 | Retention synthesis | OpenRouter → Claude Sonnet | VIDEO.md + scene JSON + transcript → blueprint.json (script skeleton, character bible, shot list, retention anatomy, VO spec, edit notes) | ~$0.14 | 1–2 min |
| S4 | Platform formatting | OpenRouter → Flash-Lite/Qwen | blueprint.json → per-platform prompt blocks (Veo 3 JSON, Kling/Hailuo text, Midjourney/Flux char refs, CapCut checklist, ElevenLabs VO spec) | ~$0.01 | <1 min |
| S5 | Package assembly | Python + WeasyPrint | blueprint.json → Blueprint.pdf + BLUEPRINT.md + blueprint.json + prompts/ bundle → Storage `packages/` | ₦0 | <1 min |
| S6 | Delivery + ledger | worker | mark job delivered, deduct credit, Realtime push, (Phase 2: WhatsApp) | ₦0 | — |

**Abort rules:** duration > 20 min at S0 → reject; cumulative `llm_calls.cost_usd` > $0.50 mid-job → abort with partial refund of credit; rea-* crash after 3 retries → `failed` + credit refunded automatically.

## 5. rea-video / rea-toon integration

- rea-video (Apache-2.0): vendored as-is; call its CLI/pipeline programmatically; configure its OpenAI-compatible vision endpoint env to OpenRouter (`OPENROUTER_API_KEY`, base `https://openrouter.ai/api/v1`); its `report.html` + `VIDEO.md` outputs feed S2/S3.
- rea-toon (PolyForm Noncommercial): adds characters, lines/speakers, dramatic beats, emotion ledger — used for drama-style content (relationship stories, Bible stories, series). **Gate: `vendor/CONSENT-rea-toon.md` must exist** (signed email from the author saved in repo). If absent, pipeline runs rea-video only and skips the drama layer.
- Both engines run one video per worker process; horizontal scale = more Render worker instances polling the same jobs table.

## 6. OpenRouter model routing

Verify exact model slugs on openrouter.ai/models before pinning (slugs change); pin per environment via env vars:

| Role | Primary | Fallback | Params | Budget/call |
|---|---|---|---|---|
| S2 vision (frames→scene JSON) | `google/gemini-2.5-flash` | `google/gemini-2.5-flash-lite` → `qwen/qwen2.5-vl-72b-instruct` | temp 0.2, max_out 4k, JSON mode | $0.15 |
| S3 synthesis (blueprint) | `anthropic/claude-sonnet-4.5` (check if `claude-sonnet-5.5` is live — it was announced at $2/$10) | `google/gemini-2.5-pro` | temp 0.4, max_out 14k, structured JSON | $0.25 |
| S4 formatting | `google/gemini-2.5-flash-lite` | `openai/gpt-5-nano` | temp 0.3 | $0.02 |

- Fallback chain executes on 429/5xx/timeout; every attempt logged to `llm_calls` (including fallbacks) with `model` actually used.
- **Upgrade path (documented, not built):** when monthly vision spend > $200, move S2 to direct Google Gemini API for native video Files API ingestion (263 tok/s, better temporal understanding, no per-image overhead).
- Credit-exhaustion contingency: keys are per-role env vars; swapping to direct vendor keys touches only `lib/ai/openrouter.ts` and `worker/pipeline/clients.py`.

## 7. Database schema (Supabase Postgres)

```sql
-- profiles extends auth.users (created by trigger on signup)
create table profiles (
  id uuid primary key references auth.users(id),
  role text not null default 'student',            -- student | academy_admin | super_admin
  credits int not null default 0,
  plan text not null default 'free',               -- free | payg | pro | academy
  whatsapp_opt_in boolean default false,
  created_at timestamptz default now()
);

create table orgs (                                -- academies
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid references profiles(id),
  seat_limit int not null default 0,
  monthly_seat_cap int not null default 5,         -- blueprints per seat per month
  created_at timestamptz default now()
);

create table org_members (
  org_id uuid references orgs(id),
  user_id uuid references profiles(id),
  seat_role text default 'student',                -- student | instructor
  primary key (org_id, user_id)
);

create table videos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id),
  org_id uuid references orgs(id),
  storage_path text,                                -- normalized mp4 in videos-inbox
  sha256 text not null,                             -- cache/dedupe key
  duration_sec int, size_bytes bigint,
  source_kind text not null default 'upload',       -- upload | link
  source_url text,                                  -- only when link mode; NOT public
  source_deleted boolean default false,
  created_at timestamptz default now()
);
create index videos_hash on videos(sha256);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  video_id uuid references videos(id),
  user_id uuid references profiles(id),
  status text not null default 'queued',           -- queued|running|delivered|failed|cached
  stage text,                                       -- S0..S6
  attestation boolean default false,               -- rights checkbox (link mode)
  error text, attempts int default 0,
  cost_usd numeric default 0,
  claimed_by text, claimed_at timestamptz,
  created_at timestamptz default now(), delivered_at timestamptz
);

create table analyses (
  id uuid primary key default gen_random_uuid(),
  video_id uuid references videos(id),
  kind text not null,                              -- tools_only | vision | toon
  video_md text,                                   -- VIDEO.md content
  scene_json jsonb,
  created_at timestamptz default now()
);

create table blueprints (
  id uuid primary key default gen_random_uuid(),
  video_id uuid references videos(id),
  payload jsonb not null,                          -- full structured blueprint (see §9)
  version text not null,                           -- prompt-template version used
  published boolean default false,                 -- true = appears in Library
  created_at timestamptz default now()
);

create table llm_calls (                           -- THE data-analysis ledger
  id uuid primary key default gen_random_uuid(),
  job_id uuid references jobs(id),
  stage text not null,                             -- perception|vision|synthesis|formatting
  model text not null,
  prompt_template text, prompt_template_version text,
  tokens_in int, tokens_out int,
  cost_usd numeric, latency_ms int,
  status text,                                     -- ok | fallback | error
  error text,
  created_at timestamptz default now()
);
create index llm_calls_job on llm_calls(job_id);
create index llm_calls_day on llm_calls(created_at);

create table prompt_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null, version text not null,       -- retention-synthesis v1
  content text not null,                           -- actual template text (audit trail)
  created_at timestamptz default now()
);

create table payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id), org_id uuid references orgs(id),
  provider text default 'paystack',
  reference text unique, plan text, amount_ngn bigint,
  status text default 'pending',                   -- pending|success|failed
  raw_event jsonb, created_at timestamptz default now()
);

create table credits_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references profiles(id), org_id uuid references orgs(id),
  delta int not null,                              -- +grant/-consume
  reason text not null,                            -- purchase|monthly_cap|consumption|refund|admin_grant
  ref text, created_at timestamptz default now()
);

create table abuse_reports (
  id uuid primary key default gen_random_uuid(),
  video_id uuid references videos(id), reporter_email text,
  reason text, status text default 'open',
  created_at timestamptz default now()
);
```

**Storage buckets:** `videos-inbox` (private, 500MB/file), `packages` (private; signed download URLs, 7-day expiry). RLS: owner reads own rows; org admin reads org rows; worker uses service role only.

## 8. llm_calls — data analysis plan

This table is the asset nobody else has. Queries we run monthly (ship as saved SQL in `supabase/analytics/`):

1. **Cost per blueprint by stage:** `select job_id, stage, sum(cost_usd) from llm_calls group by 1,2` → trend the S3 synthesis share; triggers prompt-template optimization when synthesis > 60% of cost.
2. **Cache-hit rate:** `delivered jobs / (delivered + cached)` — the margin lever; GTM uses this before annual academy discounts.
3. **Model quality A/B:** join `llm_calls.model` to downstream blueprint edit-rates (how often users regenerate after a blueprint) per model version — pick synthesis model on evidence, not vibes.
4. **Latency percentiles per stage** → worker capacity planning.
5. **Failure taxonomy:** group `error` by stage → top-3 error classes get automated fixes first.

## 9. The output package (what the user receives)

One job produces ONE package, four formats, stored in `packages/` and viewable in-dashboard:

| File | Contents |
|---|---|
| `Blueprint.pdf` | Styled document (brand tokens): cover, retention anatomy (hook pattern, open loops, pacing map), scene-by-scene table, character bible, platform prompts, VO spec, edit notes |
| `BLUEPRINT.md` | Same content, markdown — for users who edit or feed it to their own AI tools |
| `blueprint.json` | Structured: `{meta, retention:{hook_pattern, open_loops[], pacing}, characters[], scenes[]{id, duration, shot, motion, on_screen, narration_summary}, platform_prompts{veo3_json, kling, hailuo, capcut_checklist, midjourney_char_refs}, voiceover_spec, edit_notes}` |
| `prompts/` bundle (zip) | Copy-paste-ready blocks per platform, one file each |

`payload` in `blueprints` = the same JSONB — the dashboard viewer renders tabs directly from it; the PDF is a projection of it. PDF generation: one HTML template (brand CSS) + WeasyPrint on the worker.

## 10. Worker implementation notes (Render)

- Runtime: Render **background worker**, Docker; `python:3.11-slim` + `ffmpeg` + WeasyPrint system deps.
- Job claim loop: `SELECT ... FOR UPDATE SKIP LOCKED LIMIT 1` on `jobs WHERE status='queued'`; set `claimed_by` (worker id), `claimed_at`; heartbeat updates `claimed_at`; stale jobs (heartbeat > 10 min old) are re-queued automatically by a cron-ish sweep.
- Concurrency: 1 job per worker instance at MVP; scale = more instances (Render horizontal scaling).
- Memory: ffmpeg normalize streams to disk, never RAM; vision pass sends ≤ 40 keyframes per call batch (1fps sampled + hook re-scan); cap video at 20 min to bound cost/time.
- Timeouts: OpenRouter call timeout 120s with 1 retry inside fallback chain.

## 11. Security, abuse, observability

- Signed upload URLs (client → Storage direct, 500MB cap); server validates before job creation. No public bucket URLs ever.
- Rate limits: free tier 2 breakdowns/mo enforced in middleware; uploads ≤ 5/hour/user; link mode ≤ 10/day/user.
- Sentry (worker + app), PostHog funnel: `visit → signup → upload_submitted → blueprint_delivered → pdf_downloaded`.
- Secrets: Vercel env for app; Render env for worker; `.env.example` documents every var (supabase url/anon/service, openrouter key, paystack secret+public, sentry dsn, posthog key, app url).

## 12. Testing

- **Golden-video regression:** one committed 8-min fixture video → full pipeline in CI (nightly, OpenRouter calls allowed, assert cost ≤ $0.40, blueprint JSON schema-valid, PDF > 100KB).
- Unit: dedupe hash, cap enforcement, fallback chain, attestation gate, Paystack webhook signature + idempotency.
- E2E (Playwright): Google sign-in → upload → progress → viewer tabs → PDF download.
- Cost simulation: replay a recorded `llm_calls` fixture set and assert monthly P&L per user stays inside margin model.

## 13. Environment variables (complete list)

`SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE (worker only), OPENROUTER_API_KEY, OPENROUTER_BASE_URL, PAYSTACK_SECRET_KEY, PAYSTACK_PUBLIC_KEY, SENTRY_DSN, POSTHOG_KEY, APP_URL, WORKER_ID, MODEL_VISION, MODEL_SYNTHESIS, MODEL_FORMAT, JOB_COST_LIMIT_USD=0.50`

## 14. Milestones

| Week | Deliverable |
|---|---|
| 1 | Phases 0–1 (repo prep, schema, RLS, storage) |
| 2 | Phase 2–3 (worker scaffold, OpenRouter client, ledger) |
| 3 | Phase 4 (full pipeline + golden test green) |
| 4 | Phase 5–6 (ingestion + dashboard UI) |
| 5 | Phase 7–8 (Paystack, legal pages) |
| 6 | Phase 9–10 (QA, library seeding, launch) |
