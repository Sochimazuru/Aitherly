# "Guide me" mode for blueprints — design

Date: 2026-11-24 · Owner: founder · Mockup: `Product_lunch_vids/mockup-guide-mode-v1.html` (arrows removed)

## Intent

A first-time creator should, within 10 minutes of opening a blueprint, (1) understand the plan and (2) have made their
first character image. Today the page is a reference document: "How to use" is the last tab and nothing says what to do
first. Free-breakdown users also can't see what a full blueprint would add, so they don't know what they're missing.

## Goals
- A **Guide me** view: one production step at a time, in the order creators actually work.
- A plain-words **plan in 30 seconds** above the steps.
- Free breakdowns show the full-blueprint steps **locked**, each with what's inside, and one button to make the full
  blueprint for the same video.
- The upload box shows, side by side, what each run gives you.

## Non-goals
- No change to what the worker produces; everything comes from data blueprints already have.
- No account-level progress sync (ticks live in the browser for now).
- No per-tool image instructions beyond one optional line (e.g. Midjourney `--ar 2:3`).

## Anti-goals (a failure even if it works)
- Text that overflows or gets cut off on any screen width.
- A static, document-like feel.
- Arrow glyphs (→ ←) in buttons or labels; plain words only ("Back", "Next: the dog").
- Hiding anything for experienced users: the full blueprint is always one switch away.

## Approaches considered
1. **Build it inside the existing viewer (chosen).** A `Guide me | Full blueprint` switch at the top of
   `components/blueprint/viewer.tsx`; Guide me renders a new `GuideMode` component from the same payload. Reuses the
   tool switch, thumbnails and prompts already on the page. Smallest change, nothing to keep in sync.
2. A separate guide page per blueprint. Cleaner URL, but duplicates data loading and splits the experience in two.
3. Guide stored server-side with progress per user. Survives device changes, but needs a migration and API for a
   nicety; deferred.

## Design

**Switch:** `Guide me | Full blueprint` at the top. Guide me is the default the first time this browser opens any
blueprint; afterwards the last choice is remembered (localStorage, wrapped in try/catch).

**Plan in 30 seconds (Guide me, full blueprint):** title-free summary sentence (meta.summary, first sentence or two),
the risk timeline, one line "You'll make N characters and M shots · X should work first try, Y may need a retry ·
about T of video", a progress bar and step pills.

**Steps, in production order, items one at a time with Back / Next:**
1. **Characters** (image tool) — per character: consistency prompt + Copy, "works in any AI image tool (ChatGPT,
   Gemini, Meta AI, Midjourney…)", one optional Midjourney line, a checklist (look/outfit from the character entry;
   full body, plain background, one character; "save it, you'll attach it to every shot they're in"). Skipped when
   there are no characters.
2. **First frames** (image tool) — per scene: thumbnail, id · start · duration, risk dot + first reason, chips
   "Attach: <cast>", first-frame prompt + Copy. Falls back to the scene description when a blueprint has no
   first-frame prompts.
3. **Animate** (video tool, follows the Kling / Veo 3 / Hailuo switch) — per scene: motion prompt for that tool, clip
   plan ("one 5 s clip, trim to 3.2 s"), "how to avoid a retake" on medium/high scenes.
4. **Voice** — voice, tone, pace and the voiceover prompt. Shown only when the blueprint has narration/voice notes;
   otherwise its content folds into Edit.
5. **Edit** — edit notes and the CapCut checklist.

Each step has "✓ I made it" (or "✓ Done · next frame"); ticking advances the item, fills the bar, and the next step
slides in. Progress per blueprint is saved in localStorage.

**Free breakdown in Guide me:** "Your video at a glance" (length, shots, cuts a minute, timeline), "What your free
breakdown gives you" (shots timed to the cut, a frame from each), then the full-blueprint steps locked, each with a
one-line description and a blurred, non-selectable sample line, and one button **Make the full blueprint for this
video · 1 credit** that submits a blueprint job for the same video id (existing `submitJob` supports `videoId`); with no
credits it links to Credits & Billing. "No need to upload again."

**Upload box:** two side-by-side cards replacing the plain mode switch: Free breakdown (shots timed to the cut, a frame
from each, 2 free a month) and Full blueprint · 1 credit (everything in the breakdown; character, first-frame and
motion prompts for your tool; retake warnings, edit and voice notes; step-by-step guide). Selecting a card sets the mode.

**Motion:** cards rise in staggered (≈450 ms, ease-out), progress bar fills, primary button pulses softly; all off under
`prefers-reduced-motion`.

**Text safety:** every text block wraps (`overflow-wrap:anywhere`), prompts wrap and scroll inside their box past ~9
lines, rows use `flex-wrap`; checked at 390 px and 1366 px.

**Also:** remove the "→" used between setup and payoff in the Story tab's open loops (write "pays off at …" instead).

## Left to the builder
- Exact copy for the plan sentence when meta.summary is long (trim at a sentence boundary, ~220 characters).
- Component split and tests (extend `e2e/blueprint.spec.ts`: Guide me default, step advance, locked breakdown view,
  upload cards).
