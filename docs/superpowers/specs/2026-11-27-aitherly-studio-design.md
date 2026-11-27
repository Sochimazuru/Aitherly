# Aitherly Studio: design (first channel: Like You're 5)

Date: 2026-11-27. Status: draft for owner approval.
Owner decisions are marked **(owner)**. Calls made by Claude, open to correction, are marked **(call)**.

## 1. Intent

**Aitherly Studio** is an end-to-end, fully automated studio, built inside the Aitherly repo and reusing
Aitherly's pipeline, that researches, writes, animates, narrates, edits, packages,
publishes and learns from long-form videos for the owner's YouTube channel **"Like You're 5"** **(owner)**:
complex technology explained simply, and space told as stories, for **teens and adults** **(owner)**.

Why: grow the owner's own channel, prove AI-engineering skill (portfolio), and possibly sell it later **(owner)**.
The owner's bar: **very high-value, crisp output** and **full automation** **(owner)**.

Visual references **(owner)**: 3Blue1Brown (diagram clarity), Kurzgesagt (illustrated warmth and
humour), What If / whatifscienceshow (cinematic "imagine if" scenes, space).

## 2. Goals

1. Produce a **10–15 minute** long-form video **(owner)** from a topic with no human work required.
2. Look like a premium explainer channel: sharp, consistent characters, seamless scene changes, pro sound.
3. Find its own topics, while accepting a topic from the owner at any time (owner topics jump the queue) **(owner)**.
4. Publish to YouTube with full packaging, plus Shorts cut from each long video.
5. Learn from each video's analytics and get measurably better over time (the vault).
6. Cost per long video in single-digit dollars, measured per run.

## 3. Non-goals (for now)

- Characters that speak. **One narrator only; recurring characters act** **(owner)**.
- TikTok publishing in the first version (Shorts on YouTube first; TikTok added in a later phase) **(call)**.
- Selling it to others, multi-channel, multi-language (design keeps the door open, nothing built for it).
- Live-action or talking-head footage.
- Owning GPUs. Everything heavy runs on rented machines, by the minute.

## 4. Anti-goals (failure even if it "works")

- **Mass-produced or repetitive videos.** YouTube's July 2026 "inauthentic content" rules demonetise them.
  Every video must carry original research, structure and visuals.
- **AI slop:** warped visuals, inconsistent characters, overlapping text, robotic pacing.
- **Copying competitors.** Learn structure, hooks and pacing from proven videos; never reuse their
  scripts, characters or footage.
- **Cloning a real person's voice.** The narrator is a designed voice.
- **Gaming the algorithm** (clickbait the video doesn't deliver, fake engagement).
- **A system that needs babysitting** to finish a video.

## 5. Constraints

- **Cadence:** 1 long video per week plus 4–5 Shorts for months 1–3; 2 long videos a week after ~8 videos
  if retention holds **(call, owner agreed to the plan in conversation)**. Never daily long-form.
- **Budget:** hard cap **$10 per long video** by default (Shorts included), with per-stage caps. The run
  stops and reports if a cap would be exceeded **(call)**.
- **Accounts already available:** RunPod (GPU/CPU by the minute), OpenRouter (LLMs, vision models),
  Kling consumer credits (manual only: no API), VoiceStudio on the owner's PC. A dedicated OpenRouter key
  with its own credit limit will be used, never Aitherly's production key.
- **The owner's PC is unreliable for heavy work** (WSL crashes): nothing heavy runs locally.
- **Licences:** only components whose licence allows commercial use of the output (see
  `Product_lunch_vids/Studio-System/repo-research.md`); weights licences checked before adoption.
- **YouTube API:** uploads stay private until the app passes YouTube's API audit; quota ~10,000 units/day
  (an upload costs ~1,600).
- **Not made for kids** (`selfDeclaredMadeForKids: false`) **(owner: teens and adults)**.
- AI disclosure label set on every upload where realistic AI footage is used.

## 6. Approaches considered

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| **A** | **Scene-type studio:** a director labels each scene diagram, illustrated or cinematic; each type has its own maker; one shared edit, voice and brand | Three makers to build, but each uses the right tool: sharp and cheap for most scenes, realism only where it pays | **Chosen (owner)** |
| B | AI video for every shot (Wan/Kling on illustrated stills) | Simplest pipeline, but costly over 10–15 min, characters drift, reads as AI slop | Rejected |
| C | Fork TheoremExplainAgent and extend it | Fastest start, but built around Manim only; illustrated and cinematic would fight its design; research-grade code | Rejected; borrow its best parts instead |

## 7. How it works: the pipeline

```
TOPIC FINDER ─► DIRECTOR ─► [auto gate 1: script + labelled scene list]
   ─► VOICE ─► MAKERS (diagram | illustrated | cinematic, in parallel) ─► CHECKER
   ─► EDITOR ─► [auto gate 2: final cut] ─► PACKAGER ─► PUBLISHER ─► ANALYST ─► VAULT
                      (every stage reads from and writes to THE VAULT)
```

### 7.0 One-time: Brand kit (runs before video 1)
The channel has no brand yet **(owner)**, so the first job is to make one, with the owner reviewing it:
- Palette (6–8 colours), two fonts (headings, body), line weights, corner style.
- **Mascot + a small recurring cast** (e.g. 3–4 characters) **(call on the number)**, each as a
  **character sheet**: front, side, back, 6–8 poses, 5 expressions, all as transparent layered PNGs
  (body, head, arms) so code can animate them. Characters act, never speak **(owner)**.
- Intro sting (3–5 s), end screen template, thumbnail template, lower-third and caption style.
- Narrator voice: the system generates 3 designed candidate voices; the owner picks one once; its
  profile is frozen for all videos **(call: owner picks once, then it is fixed)**.
- Stored in the vault as `brand/` with a style guide note that every maker reads.

### 7.1 Topic finder
- Inputs: trending tech and space topics (YouTube Data API search in the niche, Google Trends),
  a watch-list of competitor channels in the vault, **Aitherly blueprints** of their top videos
  (structure, hooks, pacing), and the channel's own analytics.
- Scores each idea: demand, "explain it like I'm 5" fit, visual potential, competition, series fit.
- Keeps a ranked **topic backlog** in the vault; avoids repeats; alternates tech and space.
- An owner topic (via a note in the vault inbox or a chat message) jumps the queue **(owner)**.

### 7.2 Director
- Researches the topic (GPT Researcher / STORM patterns): facts with sources, saved to the vault.
- Writes the script for teens and adults: simple words, playful, never childish; hook in the first
  30 s built from what worked in proven blueprints; a clear payoff at the end.
- Splits the script into scenes and **labels each scene** using the rulebook:
  - **Diagram:** a concept, number, process or cause-and-effect.
  - **Illustrated:** a story, analogy, character moment or "meet X".
  - **Cinematic:** scale, awe, realism, a real place (space, Earth, a city).
  - Mix rules: cinematic ≤ 15% of runtime; never 3 diagram scenes in a row; open on a cinematic or
    illustrated hook; a recurring character appears at least every ~2 minutes.
- Each scene gets: narration text, what the viewer must see, type, characters used, transition in/out,
  and an estimated length.
- Borrowed from TheoremExplainAgent: per-scene implementation plans generated concurrently.

### 7.3 Voice
- One narrator, frozen profile **(owner)**. Engine chosen in Phase 1 by a blind test between
  MOSS-TTS, Kokoro and VoiceStudio/OmniVoice **(call)**.
- Narration is generated per scene with **word-level timestamps** (whisperX alignment) so animation
  and captions land on the exact word.
- Pronunciation dictionary in the vault (brand names, technical terms).

### 7.4 Makers (run per scene, in parallel)
**Diagram maker** (3Blue1Brown look)
- Writes Manim code per scene, following the brand style guide.
- Borrowed from Code2Video: the **named 6x6 layout grid**, the rule-based error fixer, the
  vision-model critic that watches the render and fixes layout.
- Borrowed from TheoremExplainAgent: **Manim docs lookup** before coding; **voice-synced animation**
  (animations wait on narration bookmarks); safe margins and spacing rules; a banned-mistakes list.

**Illustrated maker** (Kurzgesagt look)
- Builds scenes from the **brand kit's characters and props**, plus new backgrounds/props generated
  in the house style (Qwen-Image / Qwen-Image-Edit using the brand style references).
- Animates them in code (same engine as diagrams, so diagrams can be layered on top):
  parallax layers, camera moves, pose swaps, bobbing, blinks, pop-ins, squash and stretch.
- New props and backgrounds are checked for style match against the brand references before use.

**Cinematic maker** (What If / space look)
- First frame from an image model in a realistic, brand-graded style; motion with **Wan 2.2**
  (LTX-2 as a second engine) on a rented GPU.
- **Clip checker** (our edge): a vision model checks each clip against the shot description and a
  defect list (warping, extra limbs, melting edges, stray text, flicker). Failures are regenerated,
  with **more retries for high-risk shots** (Aitherly risk scores) and within the stage budget.
  If a shot still fails, the director swaps it for an illustrated version rather than ship slop.
- Finish: **SeedVR2** upscale to the output resolution, **RIFE** for smooth motion, colour grade to the
  brand palette.

### 7.5 Checker (the quality gatekeeper)
- Per scene: layout (overlaps, cut-off text), style match, visual defects, sync with narration.
- Across scenes: jarring jumps in brightness, colour, pace; repeated visuals; dead stretches.
- Every failure goes back to the maker with a specific fix request; every result is logged.

### 7.6 Editor
- Assembles scenes on the narration timeline; designed transitions (match cuts, zoom-throughs,
  recurring objects); never a plain hard cut between different scene types without a reason.
- Music: a fixed channel theme plus per-video score (ACE-Step 1.5); ducking under the voice.
- Sound effects per scene (MMAudio for cinematic clips if its weights licence allows; a vetted
  free library otherwise).
- Captions from the narration text (script-corrected timing, the MoneyPrinterTurbo method),
  uploaded as a caption file rather than burned in (burned in for Shorts) **(call)**.
- Loudness −14 LUFS; intro sting, end screen.

### 7.7 Automatic gates
- **Gate 1** (script + labelled scene list) and **Gate 2** (final cut).
- At each gate an **AI reviewer** scores the work against a written checklist (facts sourced, hook strength,
  pacing, mix rules, visual defects). Fail means sent back with reasons.
- The owner gets a **preview link** and a time window (default 12 h at Gate 1, 24 h at Gate 2) to step in;
  silence means continue **(call)**. Windows can be shortened to zero once the system earns trust.
- Notifications by Telegram bot **(call)**.

### 7.8 Packager and Growth Engine
- 3 title options and 3 thumbnail options (thumbnails built from brand-kit characters + bold text,
  not raw AI frames). One is used at upload; YouTube's Test & Compare is used to pick a winner
  (if it can't be set via the API, the owner applies the alternatives in Studio once) **(call; builder verifies)**.
- Description, chapters (from scene list), tags, end screen, playlist/series placement.
- **Shorts:** 4–5 per long video; diagram and illustrated scenes are **re-rendered natively in 9:16**
  (not cropped), each pointing to the long video.

### 7.9 Publisher
- YouTube Data API (OAuth). Scheduled at the channel's best time (learned from analytics).
- Until the API audit passes: upload private and send the owner a one-tap "make public" link; apply for
  the audit in parallel.
- Sets made-for-kids = false and the AI disclosure flag where realistic AI footage is used.

### 7.10 Analyst
- At 48 h and 7 days: CTR, average view duration, **retention curve mapped to scenes**, returning viewers,
  Shorts-to-long conversion.
- Writes **lessons** to the vault (e.g. "diagram stretches over 60 s lose 12% of viewers"), and updates the
  rulebooks the director, packager and topic finder read. Every rule change is logged with its evidence.

## 8. The vault

A folder of Markdown notes (opens in Obsidian), kept in a **private Git repo** for backup and history **(call)**.
```
vault/
  Channel.md            hub: who it's for, voice, rules, links to everything
  brand/                style guide, palette, fonts, characters (sheets + notes), voice profile
  jobs/                 step-by-step procedures each stage follows (director rulebook, edit rules, QC checklist)
  topics/               backlog (ranked), inbox (owner topics), done
  videos/<slug>/        research, script, scene list, run log (every take, verdict, cost), analytics, lessons
  lessons/              consolidated rules learned across videos
  daily/                run journals with an index at the top
```
Rules: append before creating; one hub note per area; every note linked from its hub; no secrets.

## 9. Where the code lives and where it runs

**Code (owner):** inside the Aitherly monorepo as its own folder `studio/` (a separate Python package),
so it reuses Aitherly directly: blueprint pipeline, camera-motion measurement, risk scores, vision checks,
RunPod and OpenRouter helpers. Product name: **Aitherly Studio**; *Like You're 5* is its first channel.

**Walls between the studio and the live product (call):**
- Its own deploy (a separate Render service); it never deploys or restarts the production web app or worker.
- Its own secrets (a studio-only OpenRouter key with a credit limit, its own YouTube OAuth), never Aitherly's.
- Its own database and storage bucket; no access to customer data.
- Changes under `studio/` don't trigger the web app's builds (deploy ignore rules), and studio tests run
  separately from the product's tests.
- Same repo rules as Aitherly: work on branches, main only via PR, production deploys need owner approval.

**Runtime (call):**

- **Control plane:** a small always-on studio worker plus a weekly scheduled job on Render (~$7/month),
  with job state in the studio's own Postgres and media in its own storage. Nothing heavy runs here.
- **The owner's PC only views** (vault in Obsidian, preview links); nothing runs on it.
- **Heavy work:** RunPod machines created per job and deleted after: CPU machines for Manim rendering and
  voice, a GPU for cinematic shots, upscaling and music.
- **Models via OpenRouter:** a strong model for directing and scripting, a strong coder for Manim, the best
  measured vision model for checking (Aitherly's vision A/B is the starting point), cheap models for
  small tasks. Model choice per role is config, not code.
- Python orchestrator built as an explicit, resumable pipeline (each stage saves its output; a crashed run
  resumes from the last finished stage), with agent loops inside the stages that need them
  (critic, fixer, clip checker). Same pattern as the Aitherly worker.

## 10. Build phases

Each phase ends with something usable.
1. **Foundations + brand kit:** `studio/` package, its walls (deploy, secrets, database), config, budget ledger, RunPod launcher, vault skeleton; brand kit made
   and approved; narrator chosen.
2. **First real video:** director, voice, diagram maker, illustrated maker, checker, editor (owner gives the
   topic). Target: one 10–15 min video the owner would publish.
3. **Cinematic maker** with clip checking, retries, upscaling; designed transitions.
4. **Packager + publisher + Shorts.**
5. **Topic finder + analyst + learning loop**; automatic gates with time windows; weekly schedule.

## 11. Success measures

- A 10–15 min video produced end to end with no human action, in under ~8 hours of wall time.
- Cost per long video ≤ $10, logged per stage.
- Owner rates the first 4 videos "would publish as is" (the quality bar is the owner's eye).
- Zero shipped visual defects that the checker should have caught (owner spot-checks).
- After 8 videos: average view duration and CTR trending up, with lessons in the vault explaining why.

## 12. Risks

- **Illustrated animation quality** is the hardest part: code-animated puppets can look stiff.
  Mitigation: strong pose library, motion rules, Phase 2 owner review; fall back to richer camera work.
- **Character consistency** of newly generated props/backgrounds: style-match checks against brand refs.
- **Manim code generation failures** (the research systems fail on some scenes): docs lookup, error fixer,
  critic loop, and a simpler-scene fallback.
- **YouTube policy changes and API audit delays.**
- **Cost overruns:** hard caps and a per-stage ledger.

## 13. Left to the builder

- Exact model per role (measured, not guessed), engine for each maker's internals, storage provider,
  folder layout of the code, test strategy, and the transition library.
- Whether Test & Compare can be driven by the API.
- Rendering resolution/frame rate trade-off (1080p60 vs 4K) based on measured render time and cost.
